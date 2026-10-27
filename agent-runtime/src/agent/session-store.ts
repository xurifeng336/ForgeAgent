import fs from "node:fs/promises"
import path from "node:path"

import type { UserMessage, LLMMessage } from "../types/types.js"

export default class SessionStore {

    constructor(
        private readonly workspacePath: string,
        private readonly sessionId: string
    ) {}

    /**
     * 获取 Session 存储目录
     */
    private async getSessionsPath(): Promise<string> {

        const sessionsPath = path.join(
            this.workspacePath,
            ".agent",
            "datas",
            "sessions"
        )

        await fs.mkdir(
            sessionsPath,
            {
                recursive: true
            }
        )

        return sessionsPath
    }

    /**
     * 获取用户消息文件
     */
    private async getUserMessageFile(): Promise<string> {

        const sessionsPath = await this.getSessionsPath()

        return path.join(
            sessionsPath,
            `${this.sessionId}.user.jsonl`
        )
    }

    /**
     * 获取 LLM 消息文件
     */
    private async getLLMMessageFile(): Promise<string> {

        const sessionsPath =  await this.getSessionsPath()

        return path.join(
            sessionsPath,
            `${this.sessionId}.llm.jsonl`
        )
    }

    private async getConfigFile(): Promise<string> {

        const sessionsPath =  await this.getSessionsPath()

        return path.join(
            sessionsPath,
            `${this.sessionId}.config.json`
        )
    }

    public async saveConfig(config: Object):Promise<void> {    

        const file =  await this.getConfigFile()
        await fs.writeFile(
            file,
            JSON.stringify(config),
            "utf-8" 
        )
    }

    public async loadConfig():Promise<Object> {

        const file =  await this.getConfigFile()

        try {
            const content = await fs.readFile(file,"utf-8")
            return JSON.parse(content)

        } catch (error: any) {
            // Session 第一次创建，文件不存在
            if (error.code === "ENOENT") {
                return {}
            }
            console.error("session store loadConfig error：",
                            {
                                workspacePath: this.workspacePath,
                                sessionId: this.sessionId,
                                file,
                                error
                            }
                        ) 
        }
        return {}
    }

    /**
     * 保存一条用户消息
     */
    public async appendUserMessage(message: UserMessage): Promise<void> {

        const file = await this.getUserMessageFile()

        await fs.appendFile(
            file,
            JSON.stringify(message) + "\n",
            "utf-8"
        )
    }

    /**
     * 保存一条 LLM 消息
     */
    public async appendLLMMessage( message: LLMMessage): Promise<void> {

        const file = await this.getLLMMessageFile()

        await fs.appendFile(
            file,
            JSON.stringify(message) + "\n",
            "utf-8"
        )
    }

    /**
     * 加载所有用户消息
     */
    public async loadUserMessages():Promise<UserMessage[]> {

        const file =  await this.getUserMessageFile()

        return this.loadJsonl<UserMessage>( file )
    }

    /**
     * 加载所有 LLM 消息
     */
    public async loadLLMMessages(): Promise<LLMMessage[]> {

        const file =  await this.getLLMMessageFile()

        return this.loadJsonl<LLMMessage>(
            file
        )
    }

    /**
     * 通用 JSONL 加载
     */
    private async loadJsonl<T>(file: string): Promise<T[]> {

        try {
            const content = await fs.readFile(file,"utf-8")
            return content
                .split("\n")
                .filter(line => line.trim() !== "")
                .map(line => JSON.parse(line) as T)

        } catch (error: any) {
            // Session 第一次创建，文件不存在
            if (error.code === "ENOENT") {
                return []
            }
            console.error("session store loadJsonl error：",
                            {
                                workspacePath: this.workspacePath,
                                sessionId: this.sessionId,
                                file,
                                error
                            }
                        ) 
        }

        return [];
    }
}