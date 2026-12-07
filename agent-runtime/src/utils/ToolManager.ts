import agentManager from "../agent/agent-manager.js";
import type AgentSession from "../agent/agent-session.js";
import type FileClient from "../clients/file-client.js";
import type { McpClient } from "../clients/mcp-client.js";
import type ShellClient from "../clients/shell-client.js";
import type { SkillClient } from "../clients/skill-client.js";
import taskClient from "../clients/task-client.js";
import { processManager } from "./process-manager.js";

export default class ToolManager{
  
    constructor(private readonly mcpClient:McpClient,private readonly skillClient:SkillClient,private readonly shellClient:ShellClient,private readonly fileClient:FileClient  ){

    }


    public async toolsScheme(){
        const mcpTools = await this.mcpClient.allTools();
        const tools = mcpTools.map(serverTool=>(serverTool.tools.map((tool:any)=>({...tool,name:"mcp_"+tool.name})))).flatMap(tool=>tool) ;
        const fileTools = this.fileClient.tools().map(tool=>({...tool,name:"file_"+tool.name}))
        const shellTools = this.shellClient.toolsSchema().map(tool=>({...tool,name:"shell_"+tool.name}));
        const skillTools = this.skillClient.tools().map(tool=>({...tool,name:"skill_"+tool.name}));

        const taskTools = taskClient.toolsSchema().map(tool=>({...tool,name:"task_"+tool.name}));

        const multiAgentTools = agentManager.schemaTools().map(tool=>({...tool,name:"agent_"+tool.name}));

        const allTools = [...tools,...fileTools,...shellTools,...skillTools,...taskTools,...multiAgentTools];
        return this.mcpToolsToOpenAITools(allTools)
    }

    public async callToolWithPrefix(
            toolNameWithPrefix:string,
            aguments:object,
            options?:{
                signal?:globalThis.AbortSignal|undefined,
                agent?:AgentSession
            }
        ):Promise<any>{

        const cancelledResult = JSON.stringify({
            success: false,
            error: `用户主动请求终止当前任务，本工具未执行，请停止后续工具调用。`,
            suggestion: `自然地向用户确认终止原因，询问用户是希望调整当前方案、修改需求，还是不再继续。`
        });

        const abortSignal: globalThis.AbortSignal | undefined = options?.signal;

        // 已取消，直接拦截
        if (abortSignal?.aborted) {
            return cancelledResult;
        }

        if(toolNameWithPrefix.startsWith("mcp_")){            
            return await this.mcpClient.callToolWithPrefix(toolNameWithPrefix.substring("mcp_".length),aguments);
        }else if(toolNameWithPrefix.startsWith("file_")){            
            return await this.fileClient.runWithName(toolNameWithPrefix.substring("file_".length),aguments);
        }else if(toolNameWithPrefix.startsWith("shell_")){   
            const _aguments = aguments as any;
            let shellPid: number | undefined;
            let onAbort: (() => void) | undefined;
            const cancelPromise = new Promise(resolve => {
                if (!abortSignal) return;
                onAbort = () => {
                    // 终止 Shell 进程
                    if (shellPid) {
                        processManager.kill(shellPid);
                    }
                    resolve(cancelledResult);
                };
                abortSignal.addEventListener('abort', onAbort, { once: true });
            });
            // 获取 Shell PID
            if (abortSignal) {
                _aguments.onProcess = (pid: number | undefined) => {
                    shellPid = pid;
                    // 如果用户已经取消，立即终止刚启动的进程
                    if (abortSignal?.aborted && shellPid) {
                        processManager.kill(shellPid);
                    }
                };
            }
            const promise = this.shellClient.runWithName(
                toolNameWithPrefix.substring("shell_".length),
                _aguments
            );
            try {
                if (!abortSignal) return await promise;
                return await Promise.race([promise, cancelPromise]);
            } finally {
                if (onAbort) {
                    abortSignal?.removeEventListener('abort', onAbort);
                }
            }
        }else if(toolNameWithPrefix.startsWith("skill_")){            
            return await this.skillClient.runWithName(toolNameWithPrefix.substring("skill_".length),aguments as any);
        }else if(toolNameWithPrefix.startsWith("task_")){            
            return await taskClient.runWithName(toolNameWithPrefix.substring("task_".length),aguments as any);
        }else if(toolNameWithPrefix.startsWith("agent_")){            
            return await agentManager.runWithName(toolNameWithPrefix.substring("agent_".length),aguments as any,options?.agent as AgentSession);
        }else{
            return {
                success: false,
                error: `不支持的工具名称：${toolNameWithPrefix}，请检查工具名称并重试。`,
            }
        }

    }

    private mcpToolsToOpenAITools(tools: any[]) {
        return tools.map(tool => ({
            type: "function" as const,
            function: {
                name: tool.name,
                description: tool.description ?? "",
                parameters: tool.inputSchema
            }
        }))
    }
}

