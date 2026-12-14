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
import type { AgentStatus } from "./agent-session.js"
import type { Socket } from "socket.io"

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

    private sockets = new Map<string, Socket>()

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

    public addSocket(socket: Socket) {
        this.sockets.set(socket.id, socket)
    }

    public removeSocket(socket: Socket) {
        this.sockets.delete(socket.id)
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

    public async listSessions(): Promise<{
        sessionId: string,
        sessionTitle: string,
        agentStatus:AgentStatus,
        updateTime: Date,
        childAgents: {
            sessionId: string,
            sessionTitle: string
        }[]
    }[]> {
        const sessionsPath = path.join(
            this.workspacePath,
            ".agent",
            "datas",
            "sessions"
        )

        await fs.mkdir(sessionsPath, {
            recursive: true
        })

        const files = await fs.readdir(sessionsPath)

        const configs = files.filter(
            file => file.endsWith(".config.json")
        )

        // 读取所有 Session 配置
        const sessionMap = new Map<string, {
            sessionId: string,
            sessionTitle: string,
            agentStatus:AgentStatus,
            updateTime: Date,
            parentSessionId?: string,
            childSessionIds?: string[]
        }>()

        await Promise.all(
            configs.map(async file => {
                const id = file.replace(".config.json", "")

                const configPath = path.join(
                    sessionsPath,
                    file
                )

                const content = await fs.readFile(
                    configPath,
                    "utf-8"
                )

                const config = JSON.parse(content)

                const configStat = await fs.stat(configPath)

                let updateTime = configStat.mtime

                const llmPath = path.join(
                    sessionsPath,
                    `${id}.llm.jsonl`
                )

                try {
                    const llmStat = await fs.stat(llmPath)
                    updateTime = llmStat.mtime
                } catch {
                    // 保持 config 文件时间
                }

                sessionMap.set(id, {
                    sessionId: id,
                    sessionTitle: config.sessionTitle ?? "Untitled",
                    agentStatus: config.agentStatus ?? "idle",
                    updateTime,
                    parentSessionId: config.parentSessionId,
                    childSessionIds: config.childSessionIds
                })
            })
        )

        // 建立父子 Session 关系
        const sessions = Array.from(sessionMap.values())
            .filter(session => !session.parentSessionId)
            .map(session => {
                const childIds = new Set(session.childSessionIds ?? [])

                // 同时兼容 Child 的 parentSessionId 反向关联
                for (const child of sessionMap.values()) {
                    if (child.parentSessionId === session.sessionId) {
                        childIds.add(child.sessionId)
                    }
                }

                return {
                    sessionId: session.sessionId,
                    sessionTitle: session.sessionTitle,
                    updateTime: session.updateTime,
                    agentStatus: session.agentStatus,
                    childAgents: Array.from(childIds)
                        .map(id => sessionMap.get(id))
                        .filter((child): child is NonNullable<typeof child> => !!child)
                        .map(child => ({
                            sessionId: child.sessionId,
                            sessionTitle: child.sessionTitle,
                            agentStatus: child.agentStatus,
                        }))
                }
            })

        // 按更新时间倒序
        sessions.sort(
            (a, b) =>
                b.updateTime.getTime() -
                a.updateTime.getTime()
        )

        return sessions
    }

    public notifyClientsUpdateSessionList(){
        this.sockets.forEach(socket => {
            socket.emit("session:list:updated", {})
        })
    }
}