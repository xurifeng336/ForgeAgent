import ShellClient from "../clients/shell-client.js"
import type AgentSession from "./agent-session.js"
import type Terminal from "../clients/terminal.js"
import fs from "node:fs/promises"
import path from "node:path"
import {v4 as uuidv4} from 'uuid';
import ToolManager from "../utils/ToolManager.js"
import FileClient from "../clients/file-client.js"
import ModelProcessorClient from "../clients/model-processor-client.js"
import mcpClient, { type McpClient } from "../clients/mcp-client.js"
import skillClient,  { type SkillClient } from "../clients/skill-client.js"

export type FileScope = "workspace" | "skills" | null | undefined

export default class WorkspaceContext {

    pythonVenvChecked = false
  
    workspacePath: string 
    spaceId: string
    mcpClient:McpClient 
    shellClient:ShellClient 
    skillClient:SkillClient 
    toolManager:ToolManager
    fileClient:FileClient
    modelProccessorClient:ModelProcessorClient

    sessions: Map<string, AgentSession> = new Map<string, AgentSession>()

    terminals: Map<string, Terminal> = new Map<string, Terminal>()

    constructor(workspacePath:string) {
        this.workspacePath = workspacePath
        this.spaceId = uuidv4()

        this.shellClient = new ShellClient(workspacePath)
        this.skillClient = skillClient
        this.mcpClient = mcpClient
        this.modelProccessorClient = new ModelProcessorClient(workspacePath)
        this.fileClient = new FileClient(workspacePath,this.modelProccessorClient)
        this.toolManager = new ToolManager(this.mcpClient,this.skillClient,this.shellClient,this.fileClient)
    }

    public getFileScopeRootPath(scope:FileScope):string{
        switch(scope){
            case "workspace":
                return this.workspacePath
            case "skills":
                return ShellClient.getRuntimeSkillsDirectory()
            default:
                return this.workspacePath
        }
    }

    async setSessionTitle(sessionId:string,newTitle: any) :Promise<boolean> {

        const session = this.sessions.get(sessionId)
        
        if (session) {
            await session.setSessionTitle(newTitle)
            return true
        }else{
            const configPath = path.join(
                    this.workspacePath,
                    ".agent",
                    "datas",
                    "sessions",
                    `${sessionId}.config.json`
            )

            try {

                const content = await fs.readFile(
                    configPath,
                    "utf-8"
                )

                const config = JSON.parse(content)

                config.sessionTitle = newTitle

                await fs.writeFile(
                    configPath,
                    JSON.stringify(config),
                    "utf-8"
                )

            } catch (e) {
                console.error(`session ${sessionId} config not found`,e)
            }
        }

        return false;

    }

    // // 创建 workspace 下的 python 虚拟环境
    // async checkAndCreateRuntimePythonVenv() {
    //     if(this.pythonVenvChecked){
    //         return
    //     }
        
    //     this.pythonVenvChecked = true

    //     const venvPath = path.join(
    //         this.workspacePath,
    //         ".agent",
    //         ".venv"
    //     )

    //     const isWindows = process.platform === "win32"

    //     const venvPython = path.join(
    //         venvPath,
    //         isWindows ? "Scripts" : "bin",
    //         isWindows ? "python.exe" : "python"
    //     )

    //     // 1. 检查虚拟环境是否已经存在
    //     try {
    //         await fs.access(venvPython)

    //         return {
    //             success: true,
    //             created: false,
    //             pythonPath: venvPython
    //         }
    //     } catch {
    //         // 不存在，继续创建
    //     }

    //     // 2. 检查系统是否有可用的 Python
    //     const pythonCommand = isWindows
    //         ? "python"
    //         : "python3"

    //     const check = await this.shellClient.executeShell(`${pythonCommand} --version`)

    //     if (!check.success) {
    //         return {
    //             success: false,
    //             created: false,
    //             error: "未找到可用的 Python 环境，无法创建虚拟环境。"
    //         }
    //     }

    //     // 3. 确保 .agent 目录存在
    //     await fs.mkdir(
    //         path.join(this.workspacePath, ".agent"),
    //         { recursive: true }
    //     )

    //     // 4. 创建虚拟环境
    //     const result = await this.shellClient.executeShell(`${pythonCommand} -m venv "${venvPath}"`)

    //     if (!result.success) {
    //         return {
    //             success: false,
    //             created: false,
    //             error: result.stderr || "创建 Python 虚拟环境失败"
    //         }
    //     }

    //     // 5. 验证虚拟环境是否创建成功
    //     try {
    //         await fs.access(venvPython)

    //         return {
    //             success: true,
    //             created: true,
    //             pythonPath: venvPython
    //         }
    //     } catch {
    //         return {
    //             success: false,
    //             created: false,
    //             error: "Python 虚拟环境创建命令已执行，但未找到 Python 解释器。"
    //         }
    //     }
    // }

    public async listSessions(): Promise<{sessionId:string,sessionTitle:string,updateTime:Date}[]> {
        const sessionsPath = path.join(
            this.workspacePath,
            ".agent",
            "datas",
            "sessions"
        )

        // 确保 sessions 目录存在
        await fs.mkdir(sessionsPath, {
            recursive: true
        })

        const files = await fs.readdir(sessionsPath)

        const configs = files.filter(
            file => file.endsWith(".config.json")
        )

        const sessions = await Promise.all(
            configs.map(async file => {

                const configPath = path.join(
                    sessionsPath,
                    file
                )

                const id = file.replace(".config.json", "")

                const content = await fs.readFile(
                    configPath,
                    "utf-8"
                )

                const config = JSON.parse(content)

                let updateTime: Date

                // 默认使用 config 时间
                const configStat = await fs.stat(configPath)
                updateTime = configStat.mtime


                // 优先使用 llm.jsonl 时间
                const llmPath = path.join(
                    sessionsPath,
                    `${id}.llm.jsonl`
                )

                try {

                    const llmStat = await fs.stat(llmPath)

                    updateTime = llmStat.mtime

                } catch {
                    // llm文件不存在，保持config时间
                }

                return {
                    sessionId: id,
                    sessionTitle: config.sessionTitle ?? "Untitled",
                    updateTime
                }
            })
        )


        sessions.sort(
            (a, b) =>
                b.updateTime.getTime() -
                a.updateTime.getTime()
        )


        return sessions
    }

}