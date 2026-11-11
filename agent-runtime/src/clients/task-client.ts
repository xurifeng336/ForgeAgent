
import { Cron } from 'croner'
import ShellClient from './shell-client.js'
import path from 'node:path'
import fs from 'node:fs/promises'
import { io } from 'socket.io-client'
import {v4 as uuidv4} from 'uuid'

export interface ScheduledTask {
    sessionId: string
    workspacePath:string
    name: string
    prompt: string
    cron: string
    status: 'open' | 'pause'
}

interface ManageScheduledTaskArgs {
    action: 'create' | 'update' | 'delete' | 'list' | 'runNow'
    sessionId: string
    workspacePath:string
    name?: string
    prompt?: string
    cron?: string
    status?: 'open' | 'pause'
}

interface TaskResult {
    success: boolean
    message: string
    error?: string,
    data?:any
}

class TaskClient {
    
    jobs = new Map<string, Cron>()

    public async runWithName(name: string, args: any) {
        if(name === "manageScheduledTask"){
            return await this.manageScheduledTask(args);
        }
    }

    public toolsSchema(): any[] {
        return [
            {
                "name": "manageScheduledTask",
                "description": `
管理当前会话关联的定时任务，支持创建、修改、删除、查询。

操作说明：
- create：创建定时任务，必须提供 name、prompt、cron。
- update：修改当前会话的定时任务，只需提供需要修改的字段。
- delete：删除当前会话的定时任务。
- list： 查询当前会话关联的定时任务。
- runNow：立即运行一次任务。
- status：任务状态，open 表示运行，pause 表示暂停。

注意：
1. 一个会话只能关联一个定时任务。
2. 修改任务时，未提供的字段保持不变。
3. 创建任务时默认 status 为 open。
4. cron 使用标准 Cron 表达式。
5. 用户要求调整执行时间、执行内容、暂停、恢复或停止任务时，应调用此工具，而不是仅在对话中回复。
                `,
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": ["create", "update", "delete", "list"],
                            "description": "操作类型：create 创建任务，update 修改任务，delete 删除任务，list 查询当前会话关联的定时任务，runNow 立即运行一次任务。"
                        },
                        "name": {
                            "type": "string",
                            "description": "任务名称，用于会话列表展示。创建时必填。"
                        },
                        "prompt": {
                            "type": "string",
                            "description": "定时任务每次触发时交给 Agent 执行的完整指令。创建时必填。"
                        },
                        "cron": {
                            "type": "string",
                            "description": `
任务执行时间或调度规则，支持两种格式：
- 标准 Cron 表达式，用于周期性任务，例如：0 8 * * * 表示每天早上 8 点。
- ISO 8601 日期时间格式，用于一次性任务，例如：2026-11-12T09:00:00 表示指定日期时间执行一次。
创建时必填。`
                        },
                        "status": {
                            "type": "string",
                            "enum": ["open", "pause"],
                            "description": "任务状态：open 运行，pause 暂停。"
                        }
                    },
                    "required": ["action"],
                    "additionalProperties": false
                }
            },
        ]
    }
        

    private getConfigFile() {
        return path.join(
            ShellClient.getRuntimeTasksDirectory(),
            'tasks.json'
        )
    }

    // 读取任务
    public async loadTasks(): Promise<ScheduledTask[]> {
        const configFile = this.getConfigFile()

        try {
            const content = await fs.readFile(configFile, 'utf-8')
            const tasks = JSON.parse(content)

            if (!Array.isArray(tasks)) {
                throw new Error('任务配置格式错误')
            }

            return tasks as ScheduledTask[]
        } catch (e: any) {
            if (e.code === 'ENOENT') {
                return []
            }
        }
        return [];
    }

    // 保存任务（原子写入）
    private async saveTasks(tasks: ScheduledTask[]) {
        const configFile = this.getConfigFile()
        const dir = path.dirname(configFile)

        await fs.mkdir(dir, { recursive: true })

        const tempFile = `${configFile}.tmp`

        await fs.writeFile(
            tempFile,
            JSON.stringify(tasks, null, 4),
            'utf-8'
        )

        await fs.rename(tempFile, configFile)
    }

    public async manageScheduledTask(args: ManageScheduledTaskArgs): Promise<TaskResult> {

        try {
            const { action, sessionId , workspacePath} = args

            if (!sessionId) {
                return {
                    success: false,
                    message: '缺少 sessionId'
                }
            }

            const tasks: ScheduledTask[] = await this.loadTasks()

            const index = tasks.findIndex(
                item => item.sessionId === sessionId
            )

            // 创建任务
            if (action === 'create') {

                if (index !== -1) {
                    return {
                        success: false,
                        message: '当前会话已经存在定时任务'
                    }
                }

                if (!args.name || !args.prompt || !args.cron) {
                    return {
                        success: false,
                        message: '创建任务需要提供 name、prompt 和 cron'
                    }
                }

                const task: ScheduledTask = {
                    sessionId,
                    workspacePath,
                    name: args.name,
                    prompt: args.prompt,
                    cron: args.cron,
                    status: args.status ?? 'open'
                }

                tasks.push(task)
                await this.saveTasks(tasks)

                try {
                    if (task.status === 'open') {
                        this.register(task)
                    }
                } catch (e) {
                    await this.saveTasks(
                        tasks.filter(item => item.sessionId !== sessionId)
                    )
                    throw e
                }

                return {
                    success: true,
                    message: '定时任务创建成功'
                }
            }

            // 修改任务
            if (action === 'update') {

                if (index === -1) {
                    return {
                        success: false,
                        message: '定时任务不存在'
                    }
                }

                const oldTask:ScheduledTask = { ...(tasks[index] as ScheduledTask) }
                const newTask: ScheduledTask = {
                    ...oldTask,
                    ...(args.name !== undefined && { name: args.name }),
                    ...(args.prompt !== undefined && { prompt: args.prompt }),
                    ...(args.cron !== undefined && { cron: args.cron }),
                    ...(args.status !== undefined && { status: args.status })
                }

                if (!newTask.name || !newTask.prompt || !newTask.cron) {
                    return {
                        success: false,
                        message: '任务配置不能为空'
                    }
                }

                tasks[index] = newTask
                await this.saveTasks(tasks)

                try {
                    this.unregister(sessionId)

                    if (newTask.status === 'open') {
                        this.register(newTask)
                    }
                } catch (e) {
                    // 调度失败，恢复原配置
                    tasks[index] = oldTask
                    await this.saveTasks(tasks)

                    this.unregister(sessionId)

                    if (oldTask.status === 'open') {
                        this.register(oldTask)
                    }

                    throw e
                }

                return {
                    success: true,
                    message: '定时任务修改成功'
                }
            }

            // 删除任务
            if (action === 'delete') {

                if (index === -1) {
                    return {
                        success: false,
                        message: '定时任务不存在'
                    }
                }

                tasks.splice(index, 1)
                await this.saveTasks(tasks)

                this.unregister(sessionId)

                return {
                    success: true,
                    message: '定时任务删除成功'
                }
            }

            // 查询会话关联的定时任务
            if (action === 'list'){
                return {
                    success:true,
                    message:"",
                    data:tasks[index] ?? null
                }
            }

            if(action === 'runNow'){
                return {
                    success:true,
                    message:"任务将在当前响应结束后立即执行。"
                }
            }

            return {
                success: false,
                message: '不支持的操作'
            }

        } catch (e: any) {
            return {
                success: false,
                message: '定时任务操作失败',
                error: e.message
            }
        }
    }

    // 注册 Cron
    register(task: ScheduledTask) {

        this.unregister(task.sessionId)

        const job = new Cron(
            task.cron,
            {
                timezone: 'Asia/Shanghai'
            },
            async() => {
                const socket = io(`http://localhost:8972/chat`,{ 
                                                                transports: ['websocket'],
                                                                forceNew:true,
                                                                query:{
                                                                    workspacePath:task.workspacePath,
                                                                    sessionId:task.sessionId
                                                                }
                                                              }
                                );
                socket.on("connected",()=>{
                    socket.emit("message",{
                        uuid:uuidv4(),
                        content:task.prompt,
                        from:"client",
                        complete:true,
                        source:"scheduled"
                    })
                })
                socket.on('disconnect', ()=> {
                    console.log(task.name ,'---> 主动从session会话断开 !');
                });
                // 无论发送成功与否，2秒后释放链接
                setTimeout(async()=>{
                    socket.disconnect();
                    // 任务执行后，一次性任务需要删除任务
                    const onceDate = job.getOnce();
                    if(onceDate){
                        await this.manageScheduledTask({
                            action:"delete",
                            sessionId:task.sessionId,
                            workspacePath:task.workspacePath
                        })
                    }
                },2000);
            }
        )

        this.jobs.set(task.sessionId, job)
    }

    // 注销 Cron
    unregister(sessionId: string) {
        const job = this.jobs.get(sessionId)

        if (job) {
            job.stop()
            this.jobs.delete(sessionId)
        }
    }

    // Runtime 启动时调用
    public async start() {
        
        const tasks = await this.loadTasks()

        for (const task of tasks) {
            if (task.status !== 'open') continue;

            const job = new Cron(task.cron, {
                timezone: 'Asia/Shanghai'
            });

            const onceDate = job.getOnce();

            // 已过期的一次性任务直接删除
            if (onceDate && Date.now() > onceDate.getTime()) {
                await this.manageScheduledTask({
                    action: "delete",
                    sessionId: task.sessionId,
                    workspacePath: task.workspacePath
                });
                continue;
            }

            this.register(task);
        }

        console.log(`已加载 ${this.jobs.size} 个定时任务`)
        
    }

    // Runtime 关闭时调用
    public stop() {
        for (const job of this.jobs.values()) {
            job.stop()
        }
        this.jobs.clear()
    }
}

const taskClient = new TaskClient()

export default taskClient
