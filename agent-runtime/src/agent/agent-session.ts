import type { Socket } from "socket.io"
import type { UserMessage, LLMMessage, MessageSource } from "../types/types.js"
import SessionStore from "./session-store.js"
import type { ToolCallAction } from "./agent-loop.js"
import path from "node:path"
import fs from "node:fs/promises"
import { v4 as uuidv4 } from "uuid"



export default class AgentSession {

    private userMessages: UserMessage[] = []

    private llmMessages: LLMMessage[] = []

    private readonly sessionStore: SessionStore

    private sockets = new Map<string, Socket>()

    private isAgentRunning = false

    private currentMessageSource:MessageSource = "user"

    activeResponse = {
        isComplete: true,
        completeBuffer: "",
        replyUUID: "",
        stopRequest:false,
        abortController: undefined as AbortController|undefined
    };

    private config: {
        sessionTitle:string|null,
    } = {
        sessionTitle: null
    }

    constructor(
        private readonly workspacePath: string,
        public readonly sessionId: string
    ) {
        this.sessionStore = new SessionStore(
            workspacePath,
            sessionId
        )
    }

    public setCurrentMessageSource(source:MessageSource|undefined|null){
        if(!source){
            source = "user";
        }
        this.currentMessageSource = source;
    }

    public getCurrentMessageSource():MessageSource{
        return this.currentMessageSource;
    }


    public getSessionTitle():string|null|undefined{
        return this.config.sessionTitle
    }

    public async setSessionTitle(title:string|null){
        const needSave = this.config.sessionTitle !== title
        this.config.sessionTitle = title
        if(needSave){
            await this.sessionStore.saveConfig(this.config)
        }
    }

    public isRunning(){
        return this.isAgentRunning;
    }

    public setRunning(isRunning: boolean){
        this.isAgentRunning = isRunning
    }


    public addSocket(socket: Socket) {
        this.sockets.set(socket.id, socket)
    }

    public removeSocket(socket: Socket) {
        this.sockets.delete(socket.id)
    }

    public getSocketSize(): number {
        return this.sockets.size
    }

    public getSockets(){
        return Array.from(this.sockets.values());
    }

    public emit(event: string, data:any){
        for (const socket of this.sockets.values()) {
            socket.emit(event, data)
        }
    }

    /**
     * 初始化 Session
     */
    public async init(): Promise<void> {

        this.config = await this.sessionStore.loadConfig() as any
        this.userMessages = await this.sessionStore.loadUserMessages()
        this.llmMessages = await this.sessionStore.loadLLMMessages()
        
    }

    /**
     * 添加用户消息
     */
    public async appendUserMessage(message: UserMessage): Promise<void> {

        this.userMessages.push(message)
        await this.sessionStore.appendUserMessage(
            message
        )
    }

    /**
     * 添加 LLM 消息
     */
    public async appendLLMMessage(msg: LLMMessage,actions?:ToolCallAction[]): Promise<void> {
        if(this.currentMessageSource == 'scheduled'){
            return;
        }
        const message:LLMMessage = structuredClone(msg);
        if(message.role === "assistant" && message.tool_calls && message.tool_calls.length > 0){
            // 改写 file.write file.edit 等的写入内容
            for(const tool of message.tool_calls){
                if( tool.function.name === "file_renderShortVideo"||
                    tool.function.name === "file_renderImage"     ||
                    tool.function.name === "file_writePptx"       ||
                    tool.function.name === "file_writeExcel"      ||
                    tool.function.name === "file_writeDocx"       ||
                    tool.function.name === "file_edit"            ||
                    tool.function.name === "file_write"           ||
                    tool.function.name === "shell_executeShell"
                ){
                    const args = tool.function.arguments ;
                    if (typeof args === "string"  && args.length > 1000) {
                        const releasePath = path.join(this.workspacePath,".agent","generated", `args_release`, `${uuidv4()}.json`);
                        await fs.mkdir(path.dirname(releasePath), { recursive: true });
                        await fs.writeFile(releasePath, args, "utf-8");
                        tool.function.arguments = JSON.stringify({});
                        tool.function.arguments_status = JSON.stringify({
                            "message":"<arguments_released></arguments_released>",
                            "release_path": releasePath,
                            "suggestion": "使用 file_read 工具读取 release_path 指定的文件。"
                        })
                    }
                }
            }
        }
        if(message.role === 'tool' && actions && actions.length > 0){
            const toolId = message.tool_call_id;
            const action = actions.find(ac=>ac.id == toolId);
            if(action){
                 // 改写 file.read 的返回内容
                if(action.function.name === "file_read"){
                    message.content = JSON.stringify({
                        "message": "<content_released></content_released>",
                        "suggestion": "使用 file_read 重新读取。"
                    })
                }// 改写 file.imageRead 的返回内容
                else if(action.function.name === "file_imageRead"){
                    message.content = JSON.stringify({
                        "message": "<content_released></content_released>",
                        "suggestion": `使用 file_imageRead 重新读取。`
                    })
                }// 改写 skill.loadSkill 的返回内容
                else if(action.function.name === "skill_loadSkill"){
                    message.content = JSON.stringify({
                        "message": "<content_released></content_released>",
                        "suggestion": `使用 skill_loadSkill 重新读取。`
                    })
                }// 改写 mcp/shell 返回内容
                else if(action.function.name.startsWith("mcp_") || action.function.name.startsWith("shell_")){
                   const content = message.content;
                   // 如果内容过长，进行 release 处理
                   if(content.length > 1000){
                      const type = action.function.name.startsWith("mcp_") ? "mcp": "shell";
                      const releasePath = path.join(this.workspacePath,".agent","generated", `${type}_release`, `${uuidv4()}.json`);
                      await fs.mkdir(path.dirname(releasePath), { recursive: true });
                      await fs.writeFile(releasePath, content, "utf-8");
                      message.content = JSON.stringify({
                        "release_path": releasePath,
                        "message": "<content_released></content_released>",
                        "suggestion": "使用 file_read 工具读取 release_path 指定的文件。"
                      })
                   }
                }
            }
        }
        this.llmMessages.push(message)
        await this.sessionStore.appendLLMMessage(
            message
        )
    }


    /**
     * 获取用户消息
     */
    public getUserMessages(): UserMessage[] {
        return this.userMessages
    }

    /**
     * 获取 LLM 上下文
     */
    public getLLMMessages(): LLMMessage[] {
        return this.llmMessages
    }
}
