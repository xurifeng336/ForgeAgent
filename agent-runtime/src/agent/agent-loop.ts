import type AgentSession from "./agent-session.js";
import type WorkspaceContext from "./workspace-context.js";
import fs from "node:fs/promises"
import path from "node:path"
import { getShellEnvironment } from "../clients/shell-environment.js";
import type { LLMMessage , UserMessage } from "../types/types.js";
import {v4 as uuidv4} from 'uuid';
import { getContextWindow, getLLMModelInfo, llmClient } from "../utils/llm-client.js";
import type { ChatCompletionCreateParamsStreaming } from "openai/resources";
import ShellClient from "../clients/shell-client.js";
import { RESOURCES_DIR } from "../utils/path-utils.js";
import taskClient from "../clients/task-client.js";
import agentManager from "./agent-manager.js";

export type ToolCallAction = {
    index?: number
    id?: string
    type?: string
    function: {
       name: string
       arguments: string
    },
    extra_content?: any
}


export default class AgentLoop {

    private async callActions(workSpaceContext:WorkspaceContext,actions:ToolCallAction[],session:AgentSession,responseCompleteHooks: Array<() => Promise<void>>):Promise<{role:"tool",tool_call_id:string,content:string}[]>{
        const results:{role:"tool",tool_call_id:string,content:string}[] = []
        for(const action of actions){
            
            let content:string = "";
            try{
                if(session.activeResponse.stopRequest){
                    
                    content = JSON.stringify({
                        success: false,
                        error: `用户主动请求终止当前任务，本工具未执行，请停止后续工具调用。`,
                        suggestion:`自然地向用户确认终止原因，询问用户是希望调整当前方案、修改需求，还是不再继续。`
                    })

                }else{

                    const args = JSON.parse(action.function.arguments)
                    if(!args || typeof args !== "object" || Array.isArray(args)){
                        throw new Error("工具调用参数为空或无效，禁止执行。");
                    }
                    
                    if(action.function.name === "file_imageRead"){
                        // args.model = session.getModel()
                    }else if(action.function.name === "task_manageScheduledTask"){
                        args.sessionId = session.sessionId;
                        args.workspacePath = workSpaceContext.workspacePath;
                        if(args.action == "runNow"){
                            const job = taskClient.jobs.get(session.sessionId);
                            if(job){
                                responseCompleteHooks.push(async()=>{
                                    job.trigger()
                                })
                            }
                        }
                    }
                    let res = await workSpaceContext.toolManager.callToolWithPrefix(
                                                                    action.function.name,
                                                                    args,
                                                                    {
                                                                        signal:session.activeResponse.abortController?.signal,
                                                                        agent:session
                                                                    }
                                                                );
                    res = res || {success:false,message:"工具已执行，但未返回结果。"}
                    content = JSON.stringify(res);
                }
            }catch(e){
                content = JSON.stringify({
                    success:false,
                    message: e instanceof Error ? e.message : String(e)
                })
            }
            results.push({"role":"tool",tool_call_id:action.id||'',content})
            // console.log(`\n\ntool call -> action：${JSON.stringify(action)} \n----------------> res:\n${content}\n`)
        }
        return results
    }  

    
    private async loadSystemPrompt(name:string): Promise<string> {

        const filePath = path.join(RESOURCES_DIR,`prompts/system/${name}`)

        return await fs.readFile(filePath, "utf-8")
    }


    private async buildSystemPrompt(workSpaceContext:WorkspaceContext,session:AgentSession):Promise<string>{
        let systemPrompt = await this.loadSystemPrompt("sys-prompt.md")   
        const skills = await workSpaceContext.skillClient.listSkills(false);
        systemPrompt = systemPrompt.replace("{AVAILABLE_SKILLS}",JSON.stringify(skills))
                                   .replace("{SHELL_ENV}","```json\n"
                                                            +JSON.stringify(getShellEnvironment(),null, 2)+
                                                          "\n```")
                                   .replace("{DEPEND_COMMAND}",(await ShellClient.getRuntimeDependencyCommands())
                                                                            .map(command => `- ${command}`)
                                                                            .join("\n")
                                           )
        if(process.platform === "win32"){
            systemPrompt = systemPrompt.replace("{LibreOffice_Use}",`
#### LibreOffice（soffice）使用规范：
- 必须使用 \`soffice.cmd\` 命令。
- 不能带 \`-env:UserInstallation\`。
- 必须使用 \`--headless\` ，避免打开图形化界面。
                `)
        }else{
           systemPrompt = systemPrompt.replace("{LibreOffice_Use}","")
        }
        return systemPrompt
    }


    private async buildLLMMessageFromUserMessage(userMessage:UserMessage,workspaceContext:WorkspaceContext):Promise<LLMMessage>{
        if(userMessage.attachments && userMessage.attachments.length > 0){
            userMessage.attachments.forEach(attachment => {
                attachment.path = path.resolve(workspaceContext.workspacePath, attachment.path)
            })
            const llmMessage:LLMMessage = {
                                            role:"user",
                                            content:userMessage.content + "\n" + JSON.stringify(userMessage.attachments),
                                          }
            return llmMessage
        }
        return {role:"user",content:userMessage.content}
    }
  

    childReplyPeddingMessages:string[] = []
    waitingChild = {
        resolve: undefined as (() => void) | undefined
    };

    async onChildAgentReply( result:string, session:AgentSession){
        if(!session.issubAgent()){
            this.childReplyPeddingMessages.push(result)
            const resolve = this.waitingChild.resolve;
            this.waitingChild.resolve = undefined;
            resolve?.();
        }
    }
    

    async run(agentContext:{ 
                             message:UserMessage, 
                             workSpaceContext:WorkspaceContext,
                             session:AgentSession 
                           } ){

        // 回复完成后，要执行的钩子函数
        const responseCompleteHooks: Array<() => Promise<void>> = [];

        if(!agentContext.session.activeResponse.isComplete){
            agentContext.session.emit("message",{
                uuid:uuidv4(),
                content:"对话未结束，不能发起新对话。",
                from:"server",
                complete:true
            })
            return;
        }

        const activeResponse = agentContext.session.activeResponse;
        activeResponse.isComplete = false;
        activeResponse.stopRequest = false;
        activeResponse.abortController = new AbortController();
        activeResponse.completeBuffer = "";
        activeResponse.replyUUID = uuidv4();
        // 本轮未被释放的工具调用数 (已执行，未释放)
        let theRoundUnreleasedToolCount = 0
        let frontBuffer = ""


        // 设置当前任务消息来源
        agentContext.session.setCurrentMessageSource(agentContext.message.source)

        // 给前端回复个空字符串，让显示loading
        agentContext.session.emit("message",{uuid:activeResponse.replyUUID,
                                             content:"\n\n",
                                             from:"server",
                                             complete:false
                                            });
        
        const modelInfo = await getLLMModelInfo()
        const model = modelInfo?.modelId || "";
        if(!agentContext.session.getSessionTitle()){
            agentContext.session.setSessionTitle(agentContext.message.content)
        }
        agentContext.session.setRunning(true);
        
        
        const systemPrompt = await this.buildSystemPrompt(agentContext.workSpaceContext,agentContext.session);
        // console.log(systemPrompt)

        let theRoundLLMMessages:LLMMessage[] = [];
        // 添加系统提示词
        theRoundLLMMessages.push({role:"system",content:systemPrompt});

        // 定时任务不追加历史上下文，其他来源要添加历史上下文
        if(agentContext.session.getCurrentMessageSource() !== "scheduled"){
            // 添加历史上下文消息
            theRoundLLMMessages.push(...agentContext.session.getLLMMessages());
            // 检查工具调用和结果配对情况，补充丢失的工具调用结果
            const checkLastToolCallsAndResults = async()=>{
                    // 从末尾查找最后一条包含 tool_calls 的 assistant 消息
                    const assistantMessageIndex = theRoundLLMMessages.findLastIndex(
                        message => message.role === "assistant" && message.tool_calls?.length
                    );

                    if (assistantMessageIndex === -1) return;

                    const assistantMessage = theRoundLLMMessages[assistantMessageIndex];

                    // 当前 assistant 消息中声明的 tool_call ID
                    const toolCallIds = (assistantMessage as any).tool_calls.map(
                        (toolCall:any) => toolCall.id
                    );

                    // 收集该 assistant 消息之后已经返回的工具结果
                    const returnedToolCallIds = new Set(
                        theRoundLLMMessages
                            .slice(assistantMessageIndex + 1)
                            .filter(message => message.role === "tool")
                            .map(message => message.tool_call_id)
                    );

                    // 为缺失的工具结果补充错误消息
                    for (const toolCallId of toolCallIds) {
                        if (returnedToolCallIds.has(toolCallId)) continue;
                        const lostLLM:LLMMessage = {
                            role: "tool",
                            tool_call_id: toolCallId,
                            content: "工具执行异常：程序意外退出，未能获取工具执行结果。"
                        }
                        theRoundLLMMessages.push(lostLLM);
                        await agentContext.session.appendLLMMessage(lostLLM);
                    }
            }
            await checkLastToolCallsAndResults();
        }

        // 添加用户llm消息。并持久化
        const userLLMMessage = await this.buildLLMMessageFromUserMessage(agentContext.message,agentContext.workSpaceContext);
        theRoundLLMMessages.push(userLLMMessage);
        await agentContext.session.appendLLMMessage(userLLMMessage);

        // 子agent的汇报消息，不持久化用户消息，因为子agent的汇报不出现在右边用户消息展示区
        if(agentContext.session.getCurrentMessageSource() !== "childAgent"){
            // 持久化用户消息
            await agentContext.session.appendUserMessage(agentContext.message);
        }else{
            const childReply = agentContext.message.content;
            // 给前端发送子任务报告结果
            agentContext.session.emit("message", {
                uuid: activeResponse.replyUUID,
                content: childReply,
                from: "server",
                complete: false
            });
            activeResponse.completeBuffer += childReply;
            frontBuffer += childReply;
        }

        while(!activeResponse.isComplete){

            let toolCallStarted = false;
            let hasPreviousToolCall = false
            
            let thinkingStarted = false

            const toolCalls = new Map<string, ToolCallAction>()
            const tools = await agentContext.workSpaceContext.toolManager.toolsScheme();

            try{
                
                const request:ChatCompletionCreateParamsStreaming = {
                    model,
                    messages: theRoundLLMMessages as any[],
                    stream: true,
                    stream_options: {
                       include_usage: true
                    },
                    tools,
                    tool_choice:"auto"
                }
                if (model === "gpt-6-luna" || model === "gpt-6-sol") {
                    request.reasoning_effort = "none"
                }

                let stream  = await llmClient.chat.completions.create(request,
                    {
                        headers: {
                            "X-Model-Info": JSON.stringify(modelInfo)
                        }
                    }
                );

                const assistantOut:LLMMessage = {role:"assistant",content:"",tool_calls:[]};
                
                for await (const chunk of stream) {
                    if (chunk.usage) {
                       const total_tokens = chunk.usage.total_tokens
                       // 实时给前端发送数据
                       agentContext.session.emit("chat:usage",{total_tokens,contextWindow:getContextWindow(model)});
                    }

                    const delta = chunk.choices?.[0]?.delta as any
                    if (!delta) {
                        continue
                    }

                    // 思考内容
                    if (delta?.reasoning_content) {
                        if (!thinkingStarted) {
                            thinkingStarted = true
                            agentContext.session.emit("thinking",true);
                        }
                    }else{
                        // thinking 流完了，如果 thinkingStarted == true ，需要补发最后的结束标识
                        if(thinkingStarted){
                            thinkingStarted = false
                            agentContext.session.emit("thinking",false);
                        }   
                    }

                    // 普通文本
                    if (delta.content) {
                        // 实时给前端发送数据
                        activeResponse.completeBuffer += delta.content
                        assistantOut.content += delta.content
                        frontBuffer += delta.content
                        if(frontBuffer.length >= 50){
                            agentContext.session.emit("message",{uuid:activeResponse.replyUUID,
                                                                content:frontBuffer,
                                                                from:"server",
                                                                complete:false
                                                                });
                            frontBuffer = ""
                        }
                    }

                    // Tool Calls
                    if (delta.tool_calls) {
                        if (!toolCallStarted) {
                            toolCallStarted = true
                            activeResponse.completeBuffer += "\n\n```json\n"
                            frontBuffer += "\n\n```json\n"
                        }
                        for (const toolCall of delta.tool_calls) {

                            let toolKey: string
                            // 优先 index
                            if (toolCall.index !== undefined && toolCall.index !== null) {
                                toolKey = `index:${toolCall.index}`
                            }
                            // 没有 index，再使用 id
                            else if (toolCall.id) {
                                toolKey = `id:${toolCall.id}`
                            }
                            // 两个都没有，无法确定属于哪个 tool call
                            else {
                                continue
                            }

                            if (toolCall.function?.name) {
                                if (hasPreviousToolCall) {
                                    activeResponse.completeBuffer += " | "
                                    frontBuffer += " | "
                                }
                                activeResponse.completeBuffer += `"${toolCall.function.name}":`
                                frontBuffer += `"${toolCall.function.name}":`

                                hasPreviousToolCall = true
                            }
                            if (toolCall.function?.arguments) {
                                activeResponse.completeBuffer += toolCall.function.arguments
                                frontBuffer += toolCall.function.arguments
                            }

                            let current:ToolCallAction | undefined = toolCalls.get(toolKey)

                            if (!current) {
                                current = {
                                    index: toolCall.index,
                                    id: toolCall.id as string,
                                    type: toolCall.type as string,
                                    function: {
                                        name: toolCall.function?.name ?? "",
                                        arguments: toolCall.function?.arguments ?? ""
                                    },
                                    extra_content: (toolCall as any).extra_content
                                }
                                toolCalls.set(toolKey, current)
                            } else {
                                if (toolCall.id) {
                                    current.id = toolCall.id
                                }
                                if (toolCall.type) {
                                    current.type = toolCall.type
                                }
                                if (toolCall.function?.name) {
                                    current.function.name = toolCall.function.name
                                }
                                if (toolCall.function?.arguments) {
                                    current.function.arguments += toolCall.function.arguments
                                }
                                if ((toolCall as any).extra_content) {
                                    current.extra_content = (toolCall as any).extra_content
                                }
                            }

                            if (frontBuffer.length >= 200) {
                                agentContext.session.emit("message",{uuid:activeResponse.replyUUID,
                                                                     content:frontBuffer,
                                                                     from:"server",
                                                                     complete:false
                                                                    });
                                frontBuffer = ""
                            }
                        }
                    }

                    if (chunk.choices[0]?.finish_reason) {
                        console.log('[LLM] finish_reason:', chunk.choices[0].finish_reason)
                    }
                }

                // 流完了，如果 toolCallStarted == true ，需要补发最后的结束标识
                if(toolCallStarted){
                    activeResponse.completeBuffer += "\n```\n\n"
                    frontBuffer += "\n```\n\n"
                }
                // 只要流完了，就要把 fontBuffer 发给前端，避免最后一段内容没有发出去
                agentContext.session.emit("message",{uuid:activeResponse.replyUUID,
                                                     content:frontBuffer,
                                                     from:"server",
                                                     complete:false
                                                    });

                frontBuffer = ""

                if(toolCalls.size > 0){
                    assistantOut.tool_calls = Array.from(toolCalls.values())
                     // 找到工具后，让前端先换个行
                    agentContext.session.emit("message",{uuid:activeResponse.replyUUID,
                                                         content:"\n\n",
                                                         from:"server",
                                                         complete:false
                                                        });
                    activeResponse.completeBuffer += "\n\n"

                    // 把模型请求的toolCall内容注入到上下文，不然模型不知道自己说了啥。并持久化(file会改写)
                    const actionLLM:LLMMessage = assistantOut
                    theRoundLLMMessages.push(actionLLM)
                    await agentContext.session.appendLLMMessage(actionLLM);

                    const actionResults = await this.callActions( agentContext.workSpaceContext, Array.from(toolCalls.values()), agentContext.session,responseCompleteHooks);
                    for(const actionResult of actionResults){
                        theRoundUnreleasedToolCount++;
                        //本轮添加工具结果 ， 并持久化 (file会改写)
                        theRoundLLMMessages.push(actionResult)
                        await agentContext.session.appendLLMMessage(actionResult,Array.from(toolCalls.values()));
                    }

                    const childReply = this.childReplyPeddingMessages.shift();
                    // 收到子 Agent 报告，添加 LLM 继续发送大模型
                    if (childReply) {
                        const childReplyLLM = {
                            role: "user",
                            content: childReply,
                        } as LLMMessage;

                        theRoundLLMMessages.push(childReplyLLM);
                        // 持久化此子agent结果报告 LLM
                        await agentContext.session.appendLLMMessage(childReplyLLM);

                        // 给前端发送子任务报告结果
                        agentContext.session.emit("message", {
                            uuid: activeResponse.replyUUID,
                            content: childReply,
                            from: "server",
                            complete: false
                        });
                        activeResponse.completeBuffer += childReply;
                        frontBuffer += childReply;
                    }

                }else{

                    assistantOut.tool_calls = undefined;
                     // 将最终回复注入上下文。并持久化
                    const resLLM:LLMMessage = assistantOut
                    theRoundLLMMessages.push(resLLM)
                    await agentContext.session.appendLLMMessage(resLLM);

                    if (agentContext.session.issubAgent()) {
                        activeResponse.isComplete = true;
                        activeResponse.stopRequest = false;
                    } else {

                        let childReply: string | undefined;

                        while (!childReply) {
                            // 优先消费已收到的子 Agent 报告
                            childReply = this.childReplyPeddingMessages.shift();
                            if (childReply) break;

                            // 检查所有子 Agent 是否完成
                            const childAgentsRes = await agentManager.listChildAgents(
                                {},
                                agentContext.session
                            );

                            // 用户主动结束 或者 所有子 Agent 完成，结束本轮
                            const allDone = activeResponse.stopRequest || 
                                            childAgentsRes.childAgents.every(
                                                childAgent => childAgent.status === "done"
                                            );

                            if (allDone) {
                                activeResponse.isComplete = true;
                                activeResponse.stopRequest = false;
                                break;
                            }

                            // 等待子 Agent 消息，最多等待 5 秒
                            await new Promise<void>((resolve) => {
                                let timer: NodeJS.Timeout | undefined;
                                const finish = () => {
                                    if (timer) {
                                        clearTimeout(timer);
                                        timer = undefined;
                                    }
                                    if (this.waitingChild.resolve === finish) {
                                        this.waitingChild.resolve = undefined;
                                    }
                                    resolve();
                                };
                                this.waitingChild.resolve = finish;
                                // 注册定时器
                                timer = setTimeout(finish, 5000);
                                // 防止注册等待期间消息到达
                                if (this.childReplyPeddingMessages.length > 0) {
                                    finish();
                                }
                            });
                        }

                        // 收到子 Agent 报告，继续发送大模型
                        if (childReply) {
                            const childReplyLLM = {
                                role: "user",
                                content: childReply,
                            } as LLMMessage;

                            theRoundLLMMessages.push(childReplyLLM);
                            // 持久化此子agent结果报告 LLM
                            await agentContext.session.appendLLMMessage(childReplyLLM);

                            // 给前端发送子任务报告结果
                            agentContext.session.emit("message", {
                                uuid: activeResponse.replyUUID,
                                content: childReply,
                                from: "server",
                                complete: false
                            });
                            activeResponse.completeBuffer += childReply;
                            frontBuffer += childReply;
                        }
                    }

                    if(activeResponse.isComplete){
                        // 持久化最终回复，用于查询历史消息
                        await agentContext.session.appendUserMessage({uuid:activeResponse.replyUUID,
                                                                  content:activeResponse.completeBuffer,
                                                                  model,
                                                                  from:"server",
                                                                  complete:true
                                                                 });
                        // 给前端发送完成标识符
                        agentContext.session.emit("message",{uuid:activeResponse.replyUUID,
                                                         content:"",
                                                         from:"server",
                                                         complete:true
                                                        });
                    
                        // 回复完成，执行所有完成后要执行的钩子
                        for (const hook of responseCompleteHooks) {
                            try{
                                await hook()
                            }catch(e){
                                console.error(e);
                            }
                        }
                    }
                }

                if(!activeResponse.isComplete){
                    // 用户提问的本轮未释放工具调用达到阈值的时候，触发一次工具释放操作。(定时任务的暂时不处理)
                    const maxUnreleasedToolCount = 20;
                    if(agentContext.session.getCurrentMessageSource() === 'user' && theRoundUnreleasedToolCount > maxUnreleasedToolCount ){
                        const sysPrompt = theRoundLLMMessages.at(0) as LLMMessage;
                        theRoundLLMMessages = [sysPrompt];
                        theRoundLLMMessages.push(...agentContext.session.getLLMMessages());
                        console.log(`\n本轮 [已执行/未释放] 工具调用数 > ${maxUnreleasedToolCount}，触发 Rumtime 释放本轮工具调用及结果。\n`)
                        theRoundUnreleasedToolCount = 0;
                        theRoundLLMMessages.push({
                            role:"user",
                            content:`
- Runtime 已释放部分历史工具调用参数及执行结果。
- 后续如果需要使用已释放的工具参数或结果，必须先按照对应记录中的恢复说明读取原始内容，恢复成功后才能继续。
- 禁止根据上下文记忆重新构造已释放的原始参数或结果。
- 与后续任务无关的释放内容无需恢复。`
                        })
                    }
                }

                // if(!agentContext.session.issubAgent()){
                //     console.log("theReoundLLM",JSON.stringify(theRoundLLMMessages.filter(m=>m.role !== "system"),null,2))
                // }

            }catch(e){

                if(toolCallStarted){
                    activeResponse.completeBuffer += "\n```\n\n"
                    frontBuffer += "\n```\n\n"
                }
                
                activeResponse.isComplete = true
                activeResponse.stopRequest = false;

                let errorContent = `\n\n\`\`\`log\n${e instanceof Error ? e.message : String(e)}\n\`\`\`\n`
                activeResponse.completeBuffer += errorContent
                frontBuffer += errorContent
                // 持久化completeBuffer，用于查询历史消息
                await agentContext.session.appendUserMessage({ uuid:activeResponse.replyUUID,
                                                               content:activeResponse.completeBuffer,
                                                               model,
                                                               from:"server",
                                                               complete:true
                                                              });
                // 给前端发送错误消息
                agentContext.session.emit("message",{ uuid:activeResponse.replyUUID,
                                                      content:frontBuffer,
                                                      from:"server",
                                                      complete:true
                                                    });
                frontBuffer = ""
                console.log(`\nsession id:${agentContext.session.sessionId} error ------->: ${e} \n`);
            }
           
        }

        agentContext.session.setRunning(activeResponse.isComplete)
    }

}
