import type { UserMessage } from "../types/types.js";
import { agentRuntime } from "./agent-runtime.js";
import AgentSession, { type AgentStatus } from "./agent-session.js";
import {v4 as uuidv4} from 'uuid';

class AgentManager {


    public schemaTools(){
        return [
            {
                name: "createChildAgent",
                description: "创建一个新的子 Agent。子 Agent 拥有独立的 Session 和 LLM 上下文。",
                inputSchema: {
                    type: "object",
                    properties: {
                        name: {
                            type: "string",
                            description: "子 Agent 的名称，用于区分不同的子 Agent，例如 backend、frontend、testing。"
                        }
                    },
                    required: ["name"],
                    additionalProperties: false
                }
            },
            {
                name: "listChildAgents",
                description: "获取当前主 Agent 创建的所有子 Agent，以及它们当前的运行状态。",
                inputSchema: {
                    type: "object",
                    properties: {},
                    additionalProperties: false
                }
            },
            {
                name: "sendChildAgentTask",
                description: "向指定的子 Agent 分配任务。子 Agent 必须处于 idle 或 done 状态才能接受新任务。任务提交后会异步执行，主 Agent 可以继续处理其他工作。",
                inputSchema: {
                    type: "object",
                    properties: {
                        sessionId: {
                            type: "string",
                            description: "目标子 Agent 的 Session ID。"
                        },
                        task: {
                            type: "string",
                            description: "需要子 Agent 执行的具体任务。应明确任务目标、要求和交付内容。"
                        }
                    },
                    required: ["sessionId", "task"],
                    additionalProperties: false
                }
            },
            {
                name: "replyParentAgent",
                description: "子 Agent 完成当前任务后，必须调用此工具向父 Agent 提交最终执行结果。result 应包含任务摘要、执行结果、产出内容、问题与风险以及后续建议。不要提交执行日志或完整思考过程。",
                inputSchema: {
                    type: "object",
                    properties: {
                        taskId: {
                            type: "string",
                            description: "当前任务的 Task ID，由 Runtime 在任务消息中提供，必须使用该 ID。"
                        },
                        result: {
                            type: "string",
                            description: "任务最终交付报告。按照工具描述约定的结构组织内容。"
                        }
                    },
                    required: ["taskId", "result"],
                    additionalProperties: false
                }
            }
        ]
    }

    async runWithName(name: string, args: any,agent:AgentSession): Promise<any> {
        if(name === "createChildAgent"){
           return await this.createChildAgent(args,agent)
        }else if(name === "listChildAgents"){
           return await  this.listChildAgents(args,agent)
        }else if(name === "sendChildAgentTask"){
           return await this.sendChildAgentTask(args,agent)
        }else if(name === "replyParentAgent"){
           return await this.replyParentAgent(args,agent)
        }
    }

    public async createChildAgent(params:{
        name:string
    },agent:AgentSession){

        if(agent.issubAgent()){
            throw new Error("子 agent 不能继续创建子 agent");
        }

        const workspacePath = agent.workspacePath;

        const childSessionId = uuidv4();
        // Session
        const childSession = await agentRuntime.getOrCreateSession(workspacePath,childSessionId);
        // 设置名字
        await childSession.setSessionTitle(params.name as string)
        // 设置父session id
        await childSession.setParentSessionId(agent.sessionId as string)

        // 父agent添加子agent id
        agent.addChildSessionId(childSessionId as string)

        return {
            name: params.name,
            sessionId: childSessionId,
            success: true
        };
    }

    public async listChildAgents(params:{},agent:AgentSession){
        if(agent.issubAgent()){
            throw new Error("子 agent 没有 child agent");
        }
        const childAgents:{
                        sessionId:string,
                        name:string|null|undefined,
                        status:AgentStatus
                       }[] = [];
        for (const childId of agent.getChildSessionIds()) {
            const childSession = await agentRuntime.getOrCreateSession(agent.workspacePath,childId);
            childAgents.push({
                sessionId: childId,
                name: childSession.getSessionTitle(),
                status: childSession.getAgentStatus(),
            });
        }   
        return {
            success:true,
            childAgents
        }
    }

    public async sendChildAgentTask(params:{
        sessionId:string,
        task:string,
    },agent:AgentSession){
        if(agent.issubAgent()){
            throw new Error("子agent不能发送任务");
        }
        const taskId = uuidv4();
        const workSpaceContext = agentRuntime.getOrCreateWorkspaceContext(agent.workspacePath);
        const childAgent = await agentRuntime.getOrCreateSession(agent.workspacePath,params.sessionId);
        if(childAgent.getAgentStatus() === "running"){
            throw new Error(`ChildAgent ${childAgent.sessionId} is currently running and cannot accept a new task.`);
        }
        const userMessage:UserMessage = {
            uuid:taskId,
            content:params.task+`
                \n
                当前任务 taskId: ${taskId},
                \n
                任务结束后，必须通过工具 agent_replyParentAgent({taskId: ${taskId}, result: '回复内容'}) 回复主 agent 任务结果。
            `,
            from:"client",
            source:"parentAgent",
            model:"",
            complete:true,
        }
        childAgent.agentLoop.run({
            message: userMessage,
            workSpaceContext,
            session: childAgent,
        })
        return {
            taskId,
            sessionId: params.sessionId,
            success: true
        };
    }

    public async replyParentAgent(params:{
        taskId:string,
        result:string
    },agent:AgentSession){
        if(!agent.issubAgent()){
            throw new Error("主agent不能回复任务");
        }
        const workSpaceContext = agentRuntime.getOrCreateWorkspaceContext(agent.workspacePath);
        const parentAgent = await agentRuntime.getOrCreateSession(agent.workspacePath,agent.getParentSessionId() as string);
        const agentResult = `
\n\n
- ${agent.getSessionTitle()} 任务结果：

\`\`\`\`\`json
${JSON.stringify({
    taskId: params.taskId,
    result: params.result,
}, null, 2)}
\`\`\`\`\`
\n\n
`;
        // 如果主agent是运行状态，直接汇报，否则启动主agent run，通过message形式触发。
        if(parentAgent.getAgentStatus() === "running"){
            parentAgent.agentLoop.onChildAgentReply(agentResult,parentAgent)
        }else{
            parentAgent.agentLoop.run({
                message: {
                    uuid: uuidv4(),
                    content: agentResult,
                    from:"client",
                    source:"childAgent",
                    model:"",
                    complete:true,
                },
                workSpaceContext,
                session: parentAgent,
            })
        }
        
        return {
            taskId: params.taskId,
            sessionId: agent.sessionId,
            success: true
        };
    }

}

const agentManager = new AgentManager();
export default agentManager