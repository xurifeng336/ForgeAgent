import { Server } from "socket.io";
import WorkspaceContext, { type FileScope } from "./workspace-context.js";
import AgentSession from "./agent-session.js";
import Terminal from "../clients/terminal.js";
import path from "node:path";
import express from 'express'
import os from 'os'
import fs from "node:fs/promises"
import cors from 'cors'
import { installDependencyWithProtect, type DependencyItem } from "../utils/dependency-check.js";
import mcpClient from "../clients/mcp-client.js";
import ShellClient from "../clients/shell-client.js";
const http = express()
import multer from 'multer'
import { v4 as uuidv4 } from 'uuid';
import skillClient from "../clients/skill-client.js";
import { llmBaseUrl } from "../utils/llm-client.js";
import { checkForUpgrade, runInstaller } from "../utils/upgrade-check.js";
import pathWin from 'node:path/win32'
import pathPosix from 'node:path/posix'
import { processManager } from "../utils/process-manager.js";
import dotenv from 'dotenv'
import taskClient from "../clients/task-client.js";

// 加载 .env 如果环境变量已存在，dotenv 默认不会覆盖它们。
dotenv.config();

function isAbsolutePath(value: string) {
    return path.isAbsolute(value)
        || pathWin.isAbsolute(value)
        || pathPosix.isAbsolute(value)
}


export interface AgentRunTimeOptions {
    /** 当前应用版本 */
    version: string

    /** 是否正式环境 */
    isProduction: boolean

    /** 是否运行在 Electron 中 */
    isElectron: boolean
}


let httpBaseUrl = process.env.HTTP_BASE_URL

export const AgentRunMode: "client" | "server" = process.env.AgentRunMode as ("client" | "server") || "client"

export let agentRuntime: AgentRunTime = null as any

export default class AgentRunTime {

    private workspaces: Map<string, WorkspaceContext> = new Map<string, WorkspaceContext>()
    private io: Server | null = null
    
    constructor(private readonly options: AgentRunTimeOptions) {
        agentRuntime = this
    }

    public async stop(){
      await  processManager.killAll();
    }

    public start(port: number) {

        const uploadLimiter = multer({
            limits: {
                fileSize: 1024 * 1024 * 1024,
                files: 1000
            }
        })

        const httpPort = port + 1
        httpBaseUrl = httpBaseUrl || `http://localhost:${httpPort}`

        http.use(cors())
        http.use(express.json())
        http.use('/preview/:scope/:spaceId', (req, res, next) => {
            const spaceId = req.params.spaceId;
            const scope = req.params.scope
            const workspace = Array.from(this.workspaces.values()).find(workspace => workspace.spaceId == spaceId)
            if (!workspace) {
                res.status(404).send('Workspace Not Found')
                return
            }
            express.static(workspace.getFileScopeRootPath(scope as FileScope))(req, res, next)
        })

        http.post("/getPreviewUrl", async (req, res) => {
            const {fPath,scope} = req.body
            if(!isAbsolutePath(fPath)){
                res.status(400).send('fPath must be absolute path')
                return
            }
            if(!scope || (scope !== "workspace" && scope !== "skills")){
                res.status(400).send('scope must be "workspace" or "skills"')
                return
            }
            const workspace = scope == "workspace"
                ? Array.from(this.workspaces.values()).find(workspace => fPath.includes(workspace.workspacePath))
                : this.workspaces.values().next().value;
            if (!workspace) {
                res.status(404).send('Workspace Not Found')
                return
            }

            const rootPath = path.resolve(
                workspace.getFileScopeRootPath(scope)
            )
            
            const fullPath = path.resolve(
                isAbsolutePath(fPath) ? fPath : path.resolve(rootPath, fPath)
            )

            // 计算相对于作用域根目录的路径
            const relativePath = path.relative(rootPath, fullPath)

            const result = await workspace.fileClient.read({
                path: fullPath
            })

            // 转成 URL 路径并编码中文、空格等字符
            const previewPath = relativePath
                .split(path.sep)
                .map(encodeURIComponent)
                .join('/')
            let previewUrl = `${httpBaseUrl}/preview/${scope || 'workspace'}/${workspace.spaceId}/${previewPath}`
            
            // 禁止预览根目录以外的文件
            if (
                relativePath === '..' ||
                relativePath.startsWith(`..${path.sep}`) ||
                path.isAbsolute(relativePath)
            ) {
                previewUrl = ''
            }

            res.json({
                ...result,
                success:true,
                fullPath,
                previewUrl
            })  
        })

        http.post("/encodeApiKey", async (req, res) => {
            const {apiKey} = req.body
            const streamRes = await fetch(llmBaseUrl+"/forgeAgent/encodeApiKey",{
                method:"POST",
                headers: {
                    "Content-Type": "application/json",
                    "api-key":apiKey
                }
            })
            const data:any = await streamRes.json()
            if(data.success){
                res.json({success:true,result:data.result})
            }else{
                res.json({success:false,error:data.error})
            }
        })

        http.post("/loadModelsConfig", async (req, res) => {
            const modelsDir =  ShellClient.getRuntimeModelsDirectory()
            // 确保文件夹存在
            await fs.mkdir(
                modelsDir,
                {
                    recursive: true
                }
            )
            const configPath = path.join(modelsDir,"models.json")
            try{
                const content = await fs.readFile(configPath, "utf-8")
                const config = JSON.parse(content)
                res.json({success:true,result:config})
            }catch(e){
                res.json({success:false,error:String(e)})
            }
                   
        })

        http.post("/saveModelsConfig", async (req, res) => {
            const { config } = req.body
            const modelsDir =  ShellClient.getRuntimeModelsDirectory()
            // 确保文件夹存在
            await fs.mkdir(
                modelsDir,
                {
                    recursive: true
                }
            )
            const configPath = path.join(modelsDir,"models.json")
            try{
                await fs.writeFile(configPath,JSON.stringify(config,null,2));
                res.json({success:true,result:"保存成功"})
            }catch(e){
                res.json({success:false,error:String(e)})
            }
        })

        http.post("/listSkills", async (req, res) => {
            const skills = await skillClient.listSkills()
            res.json({
                success: true,
                result: skills
            })
        })

        http.post('/deletSkill', async (req, res) => {
           const { id } = req.body
           const skillPath = path.join(ShellClient.getRuntimeSkillsDirectory(), id)
           try{
              await fs.rm(skillPath, { recursive: true, force: true })
              res.json({success:true,result:"删除成功"})
           }catch(error: any){
              res.json({success:false,result:"删除失败",error})
           }
        })

        http.post('/disableSkill', async (req, res) => {
           const { id, disabled } = req.body
           await skillClient.disableSkill(id, disabled)
           res.json({success:true,result:"状态已更新"})
        })

        http.post('/updateSkillEnv', async (req, res) => {
           const { id, env } = req.body
           await skillClient.updateSkillEnv(id, env)
           res.json({success:true,result:"env已更新"})
        })

        http.post('/uploadSkill', uploadLimiter.array('files'), async (req, res) => {
            const skillsPath = path.resolve(
                ShellClient.getRuntimeSkillsDirectory()
            )

            const files = req.files as Express.Multer.File[] 

            let tempPath = ''

            try {
                if (!files?.length) {
                    return res.status(400).json({
                        success: false,
                        error: '没有上传文件',
                    })
                }

                // paths 与 files 按顺序一一对应
                const paths = JSON.parse(req.body.paths || '[]')

                if (
                    !Array.isArray(paths) ||
                    paths.length !== files.length ||
                    paths.some(p => typeof p !== 'string')
                ) {
                    return res.status(400).json({
                        success: false,
                        error: '上传文件路径信息无效',
                    })
                }

                const normalizedPaths: string[] = []
                let skillName = ''

                for (const relativePath of paths) {
                    // 统一分隔符，兼容 Windows 和 Unix
                    const normalized = relativePath.replace(/\\/g, '/')

                    // 禁止绝对路径、盘符、空路径和路径穿越
                    if (
                        !normalized ||
                        normalized.startsWith('/') ||
                        /^[a-zA-Z]:/.test(normalized) ||
                        normalized.includes('\0')
                    ) {
                        throw new Error(`非法文件路径：${relativePath}`)
                    }

                    const segments = normalized.split('/')

                    if (
                        segments.some(
                            (part:any) => !part || part === '.' || part === '..'
                        )
                    ) {
                        throw new Error(`非法文件路径：${relativePath}`)
                    }

                    // 本接口一次只上传一个 Skill 文件夹
                    if (!skillName) {
                        skillName = segments[0]
                    } else if (segments[0] !== skillName) {
                        throw new Error('一次只能上传一个 Skill 文件夹')
                    }

                    normalizedPaths.push(segments.join('/'))
                }

                if (
                    !skillName ||
                    skillName === '.' ||
                    skillName === '..' ||
                    /[<>:"|?*\x00-\x1f]/.test(skillName) ||
                    /[. ]$/.test(skillName)
                ) {
                    throw new Error('Skill 文件夹名称无效')
                }

                // 必须包含根目录下的 SKILL.md
                if (!normalizedPaths.includes(`${skillName}/SKILL.md`)) {
                    throw new Error('上传的 Skill 缺少根目录下的 SKILL.md')
                }

                // 确保目标根目录存在
                await fs.mkdir(skillsPath, { recursive: true })

                const targetPath = path.join(skillsPath, skillName)

                // 不自动覆盖已有 Skill，防止误删或覆盖用户文件
                try {
                    await fs.lstat(targetPath)
                    return res.status(409).json({
                        success: false,
                        error: `Skill "${skillName}" 已存在`,
                    })
                } catch (error) {
                    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
                        throw error
                    }
                }

                // 临时目录必须与最终目录处于同一文件系统
                tempPath = path.join(skillsPath, `.upload-${uuidv4()}`)
                await fs.mkdir(tempPath, { recursive: true })

                for (let i = 0; i < files.length; i++) {
                    const relativePath = normalizedPaths[i]
                    const segments = relativePath?.split('/') || []

                    // 已经验证过相对路径，去掉最外层 Skill 文件夹
                    const filePath = path.resolve(
                        tempPath,
                        ...segments.slice(1)
                    )

                    const relative = path.relative(tempPath, filePath)

                    if (
                        !relative ||
                        relative === '..' ||
                        relative.startsWith(`..${path.sep}`) ||
                        path.isAbsolute(relative)
                    ) {
                        throw new Error(`文件路径超出目标目录：${relativePath}`)
                    }

                    await fs.mkdir(path.dirname(filePath), {
                        recursive: true,
                    })

                    const writeFile = files[i];
                    if(writeFile?.buffer){
                        // wx：禁止在临时目录中覆盖重复文件路径
                        await fs.writeFile(filePath, writeFile?.buffer, {
                            flag: 'wx',
                        })
                    }
                }

                // 安装前再次检查目标，避免覆盖已有 Skill
                try {
                    await fs.lstat(targetPath)

                    return res.status(409).json({
                        success: false,
                        error: `Skill "${skillName}" 已存在`,
                    })
                } catch (error) {
                    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
                        throw error
                    }
                }

                // 同一文件系统内重命名，避免暴露未完整写入的 Skill
                await fs.rename(tempPath, targetPath)
                tempPath = ''

                return res.json({
                    success: true,
                    result: 'Skill 上传成功',
                    data: {
                        name: skillName,
                        path: targetPath,
                        fileCount: files.length,
                    },
                })
            } catch (error) {
                console.error('上传 Skill 失败:', error)
                return res.status(400).json({
                    success: false,
                    error: error instanceof Error
                        ? error.message
                        : 'Skill 上传失败',
                })
            } finally {
                if (tempPath) {
                    await fs.rm(tempPath, {
                        recursive: true,
                        force: true,
                    }).catch(console.error)
                }
            }
        })

        http.post('/uploadFolder', uploadLimiter.array('files'), async (req, res) => {
            const {spaceId,rPath} = req.body
            const space = Array.from(this.workspaces.values()).find(workspace => workspace.spaceId == spaceId)
            if(!space){
                return res.json({
                    success: false,
                    error: 'workSpace不存在',
                })
            }
            const files = req.files as Express.Multer.File[] 
            const spacePath = space.workspacePath

            try {
                if (!files?.length) {
                    return res.status(400).json({
                        success: false,
                        error: '没有上传文件',
                    })
                }

                // paths 与 files 按顺序一一对应
                const paths = JSON.parse(req.body.paths || '[]')

                if (
                    !Array.isArray(paths) ||
                    paths.length !== files.length ||
                    paths.some(p => typeof p !== 'string')
                ) {
                    return res.status(400).json({
                        success: false,
                        error: '上传文件路径信息无效',
                    })
                }


                // 确保目标根目录存在
                await fs.mkdir(spacePath, { recursive: true })

                for (let i = 0; i < files.length; i++) {
                    const filePath = paths[i]
                    const targetPath = path.join(spacePath, rPath,filePath)
                    await fs.mkdir(path.dirname(targetPath), {
                        recursive: true,
                    })
                    const writeFile = files[i];
                    if(writeFile?.buffer){
                        // wx：禁止在临时目录中覆盖重复文件路径
                        await fs.writeFile(targetPath, writeFile?.buffer, {
                            flag: 'wx',
                        })
                    }
                }

                return res.json({
                    success: true,
                    result: '上传成功',
                    data: {
                        fileCount: files.length,
                    },
                })
            } catch (error) {
                console.error('上传失败:', error)
                return res.json({
                    success: false,
                    error: error instanceof Error
                        ? error.message
                        : '上传失败',
                })
            } finally {

            }
        })

        http.post('/getMcpConfig', async (req, res) => {
           const config = await mcpClient.getConfig()
           res.json({success:true,result:config})
        })

        http.post('/getToolList', async (req, res) => {
           const serverName = req.body?.serverName
           const allTools = await mcpClient.allTools()
           const tools = allTools.filter(tool=>tool.serverName == serverName).flatMap(tool=>tool.tools);
           res.json({success:true,result:tools})
        })

        http.post('/writeMcpConfig', async (req, res) => {
           const config = req.body;
           try {
               await mcpClient.writeConfig(config)
               res.json({success:true,result:"mcp config update success"})
           }catch (error) {
               res.json({success:false,result:"mcp config update error",error:error})
           }
        })
       
        http.post('/listDirectory', async (req, res) => {
            const normalizeDirectoryPath = (directoryPath: string): string => {
                if (!directoryPath) return ''

                // 统一路径分隔符
                directoryPath = directoryPath.replace(/\\/g, '/')

                // Linux / macOS
                if (process.platform !== 'win32') {
                    if (!directoryPath.startsWith('/')) {
                        directoryPath = '/' + directoryPath
                    }
                }

                return path.normalize(directoryPath)
            }

            const isDirectory = async (path: string): Promise<boolean> => {
                try {
                    return (await fs.stat(path)).isDirectory()
                } catch {
                    return false
                }
            }

            try {

                let directoryPath = req.body?.path

                directoryPath = normalizeDirectoryPath(directoryPath)

                if (directoryPath === '@default') {
                    directoryPath = path.join(os.homedir(), 'Desktop')
                }

                // "" 表示文件系统根入口
                if (!await isDirectory(directoryPath)) {

                    if (process.platform === 'win32') {

                        const drives = []

                        for (let i = 65; i <= 90; i++) {

                            const drive = String.fromCharCode(i) + ':\\'

                            try {
                                await fs.access(drive)

                                drives.push({
                                    name: drive,
                                    isDirectory: true
                                })

                            } catch {
                                // 盘符不存在，忽略
                            }
                        }

                        res.json({
                            success: true,
                            path: '',
                            result: drives
                        })

                        return
                    }else if(process.platform === 'linux') {
                        directoryPath = '/workspaces'
                        await fs.mkdir(directoryPath, { recursive: true })
                    }else{
                        directoryPath = os.homedir()
                    }
                }

                const entries = await fs.readdir(
                    directoryPath,
                    {
                        withFileTypes: true
                    }
                )

                const directories = await Promise.all(
                    entries
                        .filter(entry => entry.isDirectory())
                        .map(async entry => {

                            try {
                                const stat = await fs.stat(
                                    path.join(directoryPath, entry.name)
                                )

                                return {
                                    name: entry.name,
                                    isDirectory: true,
                                    createdTime: stat.birthtimeMs
                                }

                            } catch {
                                // 无权限读取属性时，仍然保留目录
                                return {
                                    name: entry.name,
                                    isDirectory: true,
                                    createdTime: 0
                                }
                            }

                        })
                )
                // 新创建的排在前面
                directories.sort((a, b) =>
                    b.createdTime - a.createdTime
                )

                res.json({
                    success: true,
                    path: directoryPath,
                    result: directories
                })

            } catch (e) {

                console.error('listDirectory error:', e)

                res.status(500).json({
                    success: false,
                    error: String(e)
                })

            }

        })

        http.post('/createDirectory', async (req, res) => {

            try {
                const { path } = req.body
                await fs.mkdir(path, { recursive: true })
                res.json({
                    success: true
                })
            } catch (e) {

                console.error('listDirectory error:', e)

                res.status(500).json({
                    success: false,
                    error: String(e)
                })

            }

        })

        http.post('/installDependency', async (req, res) => {
            const checkList:DependencyItem[] = req.body;
            const errorList = []
            if(process.platform === 'linux'){
                res.json({
                    success: true,
                    message: '服务端无需安装依赖....',
                })
                return;
            }
            console.log("installDependency:",req.body)
            for (const item of checkList) {
                try {
                    const result = await installDependencyWithProtect(item)
                    console.log("dependencies_check",result)
                } catch (error: any) {
                    const errorItem =  {
                                            name: item.name,
                                            version: item.version,
                                            installed: false,
                                            action: 'install',
                                            message: error?.message ?? String(error)
                                        }
                    errorList.push(errorItem)
                    console.log("dependencies_check",errorItem)
                }
            }
            const success = errorList.length == 0
            res.json({
                success,
                message: success ? 'success' : 'failed',
                error: success ? undefined : errorList
            })
        })

        http.listen(httpPort, '0.0.0.0', () => {
            // 服务已启动就加载 mcp ，避免开始聊天的时候才加载，导致卡太久
            mcpClient.allTools().then(tools=>{
                console.log("agent server started ，start mcp server:",tools)
            })
            console.log(`http server started on port ${httpPort}`)
        })

        // 每隔一分钟检查一次 agent session ，如果非运行状态并且socket 连接数为0 则删除，释放内存
        setInterval(() => {
            this.workspaces.forEach(workspaceContext => {
                workspaceContext.sessions.forEach(session => {
                    if(!session.isRunning() && session.getSocketSize() == 0) {
                        workspaceContext.sessions.delete(session.sessionId)
                    }
                })
            })
        }, 1000*60)

        this.io = new Server(port, {
            maxHttpBufferSize: 100 * 1024 * 1024
        })

        const workSpace = this.io.of('/workspace')

        let isUpgradeChecking = false
        let isUpgradeInstalling = false

        workSpace.on('connection', async(socket) => {

            const workspacePath = socket.handshake.query.workspacePath
            if (!workspacePath) {
                socket.emit('error', 'workspacePath is required')
                return
            }
            // Workspace
            let workspaceContext = this.getOrCreateWorkspaceContext(workspacePath as string)
            workspaceContext.addSocket(socket)

            socket.on("terminal", async(msg:{terminalId:string,method:string,data:any}) => {
                const terminalId = msg.terminalId
                if(msg.method === 'init'){ // 终端初始化
                    if(!workspaceContext.terminals.has(terminalId)) {
                      const terminal = new Terminal(workspacePath as string)  
                      await terminal.start()
                      terminal.on("exit",()=>{
                        workspaceContext.terminals.delete(terminalId);
                      })
                      workspaceContext.terminals.set(terminalId,terminal)
                    }
                    const {cols,rows} = msg.data;
                    const shell = workspaceContext.terminals.get(terminalId)
                    shell?.resize(cols,rows)
                    // console.log("terminal init:",{cols,rows});

                    const history = shell?.getHistory()
                    if(history) {
                        // 初始化成功，给客户端补最近记录
                        // console.log("terminal history:",history);
                        socket.emit('terminal', {
                            method:'output',
                            terminalId:msg.terminalId,
                            data:history
                        })
                    }
                }else if(msg.method === 'input'){ // 终端输入
                    const shell = workspaceContext.terminals.get(terminalId)
                    // console.log("terminal input:",msg.data);
                    // shell输出 -> 浏览器
                    shell?.on('data',(data) => {
                        // console.log("terminal output:",data);
                        socket.emit('terminal', {
                            method:'output',
                            terminalId:msg.terminalId,
                            data
                        })
                    })
                    shell?.write(msg.data)
                }else if(msg.method === 'resize'){ // 终端resize
                    const {cols,rows} = msg.data;
                    const shell = workspaceContext.terminals.get(terminalId)
                    // console.log("terminal resize:",{cols,rows});
                    shell?.resize(cols,rows)
                }
            })

            socket.on('fetchRequest', async(request:{requestId:string,method:string,params:any}) => {
                
                if(request.method == "file_list"){
                    const {rPath,scope} = request.params
                    const fullPath =  path.resolve(workspaceContext.getFileScopeRootPath(scope), rPath)
                    const result = await workspaceContext.fileClient.list({path:fullPath})
                    socket.emit('fetchResponse', {requestId:request.requestId,data:result})
                }else if(request.method == "file_explore"){
                    const {rPath,scope} = request.params
                    const fullPath =  path.resolve(workspaceContext.getFileScopeRootPath(scope), rPath)
                    console.log("file_explore fullPath:",fullPath)
                    const result = workspaceContext.fileClient.revealInFileManager(fullPath)
                    socket.emit('fetchResponse', {requestId:request.requestId,data:result})
                }else if(request.method == "file_mkdir"){
                    // 例如:  ./src/utils
                    const {rPath,scope} = request.params
                    const fullPath =  path.resolve(workspaceContext.getFileScopeRootPath(scope), rPath)
                    let res = {}
                    try {
                        await fs.mkdir(fullPath)

                        res =  {
                            success: true,
                            path: fullPath
                        }
                    } catch (error) {
                        res =  {
                            success: false,
                            error: String(error)
                        }
                    }
                    socket.emit('fetchResponse', {requestId:request.requestId,data:res})
                }else if(request.method == "file_create"){
                    // 例如:  ./src/App.vue
                    const {rPath,scope} = request.params
                    const fullPath =  path.resolve(workspaceContext.getFileScopeRootPath(scope), rPath)
                    let res = {}
                    try {
                        await fs.writeFile(fullPath, "", {
                            flag: "wx"
                        })

                        res =  {
                            success: true,
                            path: fullPath
                        }
                    } catch (error) {
                        res =  {
                            success: false,
                            error: String(error)
                        }
                    }
                    socket.emit('fetchResponse', {requestId:request.requestId,data:res})
                }else if(request.method == "file_rename"){
                    const {rPath, newName,scope } = request.params
                    const fullPath =  path.resolve(workspaceContext.getFileScopeRootPath(scope), rPath)
                    // 新路径：保持原来的父目录，只替换文件名
                    const newPath = path.join(
                        path.dirname(fullPath),
                        newName
                    )

                    const isNewPathExists = async(path:string)=>{
                        try {
                            await fs.access(resolvedNewPath)
                            return true
                        } catch {
                            // 目标不存在，继续
                            return false
                        }
                    }

                    // 防止 newName 导致路径跑出 workspace
                    const resolvedNewPath = path.resolve(newPath)
                    let res = {}
                    try {
                        // 原文件/文件夹不存在会直接失败
                        await fs.access(fullPath)
                        // rename 本身在目标已存在时，
                        const exists = await isNewPathExists(resolvedNewPath)
                        if(exists) {
                            throw new Error("Target already exists")
                        }
                        await fs.rename(
                            fullPath,
                            resolvedNewPath
                        )

                        res =  {
                            success: true,
                            path: resolvedNewPath
                        }

                    } catch (error) {
                        res =  {
                            success: false,
                            error: String(error)
                        }
                    }
                    socket.emit('fetchResponse', {requestId:request.requestId,data:res})
                }else if(request.method == "file_delete"){
                    const {rPath,scope} = request.params
                    const fullPath =  path.resolve(workspaceContext.getFileScopeRootPath(scope), rPath)
                    const agentPath = path.resolve(workspaceContext.workspacePath, ".agent")
                    let res = {}
                    try {
                        // 不允许删除 workspace 根目录
                        if (fullPath === workspacePath) {
                            throw new Error("Cannot delete workspace root")
                        }
                        // 不允许删除 .agent 目录以及其内部任何文件
                        if (
                            fullPath === agentPath ||
                            fullPath.startsWith(agentPath + path.sep)
                        ) {
                            throw new Error("Cannot delete .agent directory or its contents")
                        }
                        await fs.rm(fullPath, {
                            recursive: true,
                            force: false
                        })
                        res =  {
                            success: true,
                            path: fullPath
                        }
                    } catch (error) {
                        res =  {
                            success: false,
                            error: String(error)
                        }
                    }
                    socket.emit('fetchResponse', {requestId:request.requestId,data:res})
                }else if(request.method == "file_image_past"){
                    const {image} = request.params
                    let res = {}
                    try {
                        // image:
                        // data:image/png;base64,iVBORw0KGgo...
                        const match = image.match(/^data:(image\/[^;]+);base64,(.+)$/)

                        if (!match) {
                            throw new Error("无效的图片 Base64 数据")
                        }

                        const mimeType = match[1]
                        const base64 = match[2]

                        const extMap: Record<string, string> = {
                            "image/png": ".png",
                            "image/jpeg": ".jpg",
                            "image/webp": ".webp",
                            "image/gif": ".gif",
                            "image/bmp": ".bmp"
                        }

                        const ext = extMap[mimeType] ?? ".png"

                        // .agent/snapshots
                        const snapshotsPath = path.join(
                            workspaceContext.workspacePath,
                            ".agent",
                            "snapshots"
                        )

                        // 不存在就自动创建
                        await fs.mkdir(snapshotsPath, {
                            recursive: true
                        })

                        // 文件名
                        const fileName = `screenshot-${Date.now()}${ext}`

                        const filePath = path.join(
                            snapshotsPath,
                            fileName
                        )

                        // 保存图片
                        await fs.writeFile(
                            filePath,
                            Buffer.from(base64, "base64")
                        )

                        // 返回相对于 workspace 的路径
                        const relativePath = path.relative(
                            workspaceContext.workspacePath,
                            filePath
                        )

                        res = {
                            success: true,
                            path: relativePath,
                            name: fileName,
                            type:"file"
                        }

                    } catch (e) {
                        res =  {
                            success: false,
                            error: String(e)
                        }
                    }
                    socket.emit('fetchResponse', {requestId:request.requestId,data:res})
                }else if(request.method == "file_read"){

                    const { rPath, scope } = request.params

                    const rootPath = path.resolve(
                        workspaceContext.getFileScopeRootPath(scope)
                    )

                    const fullPath = path.resolve(
                        isAbsolutePath(rPath) ? rPath : path.resolve(rootPath, rPath)
                    )

                    // 计算相对于作用域根目录的路径
                    const relativePath = path.relative(rootPath, fullPath)

                    const result = await workspaceContext.fileClient.read({
                        path: fullPath
                    })

                    // 转成 URL 路径并编码中文、空格等字符
                    const previewPath = relativePath
                        .split(path.sep)
                        .map(encodeURIComponent)
                        .join('/')
                    let previewUrl = `${httpBaseUrl}/preview/${scope || 'workspace'}/${workspaceContext.spaceId}/${previewPath}`
                    
                    // 禁止预览根目录以外的文件
                    if (
                        relativePath === '..' ||
                        relativePath.startsWith(`..${path.sep}`) ||
                        path.isAbsolute(relativePath)
                    ) {
                       previewUrl = ''
                    }

                    socket.emit('fetchResponse', {
                        requestId: request.requestId,
                        data: {
                            ...result,
                            fullPath,
                            previewUrl
                        }
                    })
                }else if(request.method == "file_save"){
                    const {rPath,newContent,scope} = request.params
                    const fullPath = isAbsolutePath(rPath) ? rPath :  path.resolve(workspaceContext.getFileScopeRootPath(scope), rPath)
                    const result = await workspaceContext.fileClient.runtimeWrite({path:fullPath,content:newContent,mode:"overwrite"})
                    socket.emit('fetchResponse', {requestId:request.requestId,
                                                  data:{
                                                    ...result,
                                                    fullPath
                                                  }})
                }else if(request.method == "his_sessions"){
                   const sessions = await workspaceContext.listSessions();
                   const tasks = await taskClient.loadTasks()
                   for (const session of sessions) {
                      const task = tasks.find(task=>task.sessionId == session.sessionId);
                      if(task){
                        task.prompt = "";
                        task.workspacePath = ""
                        session.sessionTitle = task.name;
                        (session as any).task = task;
                      }
                   }
                   socket.emit('fetchResponse', {requestId:request.requestId,data:sessions})
                }else if(request.method == 'session_delete'){
                    const { sessionId } = request.params
                    let res: any = {}

                    try {
                        // 校验 Session ID
                        const validateSessionId = (id: string) => {
                            if (!id || path.basename(id) !== id) {
                                throw new Error('Invalid sessionId')
                            }
                        }
                        validateSessionId(sessionId)

                        // 递归收集所有子 Session
                        const sessionIds: string[] = []
                        const visited = new Set<string>()

                        const collectChildSessions = async (id: string) => {
                            if (visited.has(id)) return

                            validateSessionId(id)
                            visited.add(id)

                            sessionIds.push(id)

                            const session = await this.getOrCreateSession(
                                workspacePath as string,
                                id
                            )

                            const childSessionIds = session.getChildSessionIds()

                            for (const childId of childSessionIds) {
                                await collectChildSessions(childId)
                            }
                        }

                        await collectChildSessions(sessionId)

                        // 加载定时任务
                        const tasks = await taskClient.loadTasks()

                        // 删除所有 Session 绑定的定时任务
                        for (const id of sessionIds) {
                            const task = tasks.find(task => task.sessionId === id)

                            if (task) {
                                await taskClient.manageScheduledTask({
                                    action: "delete",
                                    sessionId: id,
                                    workspacePath: workspaceContext.workspacePath
                                })
                            }
                        }

                        // 删除 Session 文件（子 Session 优先，主 Session 最后）
                        const sessionsPath = path.join(
                            workspaceContext.workspacePath,
                            '.agent',
                            'datas',
                            'sessions'
                        )

                        for (const id of sessionIds.reverse()) {
                            const files = [
                                `${id}.llm.jsonl`,
                                `${id}.user.jsonl`,
                                `${id}.config.json`
                            ]

                            await Promise.all(
                                files.map(async file => {
                                    try {
                                        await fs.unlink(path.join(sessionsPath, file))
                                    } catch (error: any) {
                                        if (error.code !== 'ENOENT') {
                                            throw error
                                        }
                                    }
                                })
                            )
                        }

                        res = {
                            success: true,
                            sessionId,
                            deletedSessionIds: sessionIds
                        }

                    } catch (e) {
                        res = {
                            success: false,
                            error: String(e)
                        }
                    }

                    socket.emit('fetchResponse', {
                        requestId: request.requestId,
                        data: res
                    })
                }else if(request.method == "set_session_title"){
                    const {sessionId,newTitle} = request.params
                    const tasks = await taskClient.loadTasks()
                    const task = tasks.find(task=>task.sessionId == sessionId);
                    // 更新sessionTitle 的时候，要更新 session 绑定的 task name
                    if(task){
                        await taskClient.manageScheduledTask({
                            action:"update",
                            sessionId,
                            workspacePath:workspaceContext.workspacePath,
                            name:newTitle
                        })
                    }
                    const sucsess = await workspaceContext.setSessionTitle(sessionId,newTitle)
                    socket.emit('fetchResponse', {requestId:request.requestId,data:sucsess})
                }else if(request.method == "getSpaceInfo"){
                    socket.emit('fetchResponse', {requestId:request.requestId,data:{
                        spaceId:workspaceContext.spaceId,
                        workspacePath:workspaceContext.workspacePath
                    }})
                }

            })

            socket.on("upgrade", async(request:{method:string,params:any}) => {
                if(request.method == "check"){
                    if(isUpgradeChecking) return
                    isUpgradeChecking = true
                    try{
                        const result = await checkForUpgrade(this.options);
                        socket.emit('upgrade', {method:"check_res",data:result})
                    }finally{
                        isUpgradeChecking = false
                    }
                }else if(request.method == "install"){
                    if(isUpgradeInstalling) return
                    isUpgradeInstalling = true
                    const {installerPath} = request.params
                    runInstaller(installerPath,{
                        started:() => {
                        },
                        completed:() => {
                            isUpgradeInstalling = false
                        },
                        error:(error:Error) => {
                            isUpgradeInstalling = false
                        }
                    }).catch((error) => {
                        isUpgradeInstalling = false
                        console.error('安装异常:', error)
                    });
                }
            })

            socket.on('disconnect', () => {
                workspaceContext.removeSocket(socket)
            })

            // 所有服务端都注册完了，给客户端发送connected
            socket.emit("connected", {});

        })

        // 监听 '/chat' 命名空间
        const chatSpace = this.io.of('/chat')
        chatSpace.on('connection', async(socket) => {

            const workspacePath = socket.handshake.query.workspacePath
            if (!workspacePath) {
                socket.emit('error', 'workspacePath is required')
                return
            }

            const sessionId = socket.handshake.query.sessionId
            if (!sessionId) {
                socket.emit('error', 'sessionId is required')
                return
            }

            // Workspace
            let workspaceContext = this.getOrCreateWorkspaceContext(workspacePath as string)

            // Session
            let session = await this.getOrCreateSession(workspacePath as string, sessionId as string)
            session.addSocket(socket)

            socket.on('message', async(message) => {
                // 给 message 补充一个 socketId 让知道是来自哪个socket的
                message.socketId = socket.id
                try{
                    await session.agentLoop.run({message:message,workSpaceContext:workspaceContext, session:session})
                }catch(e){
                    console.log(e)
                }
            })

            socket.on('fetchRequest', async(request:{requestId:string,method:string,params:any}) => {
                if(request.method == "his_messages"){
                    let userMessages = session.getUserMessages()
                    if(!session.activeResponse.isComplete){
                        // 主动发送未结束消息，避免进来看不到最新回复
                        userMessages = [...userMessages,{ 
                                            uuid:session.activeResponse.replyUUID,
                                            content:session.activeResponse.completeBuffer,
                                            from:"server",
                                            complete:false,
                                            model:"",
                                          }
                                        ]
                    }   
                    socket.emit('fetchResponse', {requestId:request.requestId,data:userMessages})
                }else if (request.method === "stop_request"){
                    // 主agent的取消，要向下同步到每个子agent。子agent的取消不能向上同步到主
                    session.activeResponse.stopRequest = true;
                    session.activeResponse.abortController?.abort();
                    const childSessionIds = session.getChildSessionIds();
                    if(childSessionIds.length > 0 ){
                        for (const childSessionId of childSessionIds) {
                            const childAgent = await this.getOrCreateSession(session.workspacePath,childSessionId);
                            if(childAgent){
                                childAgent.activeResponse.stopRequest = true;
                                childAgent.activeResponse.abortController?.abort();
                            }
                        }
                    }
                }
            })

            socket.on('disconnect', () => {
                session.removeSocket(socket)
            })

            // 所有服务端都注册完了，给客户端发送connected
            socket.emit("connected", {});
           
        })

        // 启动定时任务 
        taskClient.start().catch(err => {
            console.error('TaskScheduler 初始化失败:', err)
        });

    }

    public getOrCreateWorkspaceContext(workspacePath:string):WorkspaceContext{
        let workspaceContext = this.workspaces.get(workspacePath as string)
        if (!workspaceContext) {
            workspaceContext = new WorkspaceContext(workspacePath as string)
            this.workspaces.set(workspacePath as string, workspaceContext)
        }
        return workspaceContext;
    }

    public async getOrCreateSession(workspacePath:string,sessionId:string):Promise<AgentSession>{
        let workspaceContext = this.getOrCreateWorkspaceContext(workspacePath as string)
        // Session
        let session = workspaceContext.sessions.get(sessionId as string)

        if (!session) {
            session = new AgentSession(workspacePath as string, sessionId as string)
            await session.init()
            workspaceContext.sessions.set(sessionId as string, session)
        }
        return session;
    }
}