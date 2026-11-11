import type FileClient from "../clients/file-client.js";
import type { McpClient } from "../clients/mcp-client.js";
import type ShellClient from "../clients/shell-client.js";
import type { SkillClient } from "../clients/skill-client.js";
import taskClient from "../clients/task-client.js";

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

        const allTools = [...tools,...fileTools,...shellTools,...skillTools,...taskTools];
        return this.mcpToolsToOpenAITools(allTools)
    }

    public async callToolWithPrefix(toolNameWithPrefix:string,aguments:object){
        if(toolNameWithPrefix.startsWith("mcp_")){            
            return this.mcpClient.callToolWithPrefix(toolNameWithPrefix.substring("mcp_".length),aguments);
        }else if(toolNameWithPrefix.startsWith("file_")){            
            return this.fileClient.runWithName(toolNameWithPrefix.substring("file_".length),aguments);
        }else if(toolNameWithPrefix.startsWith("shell_")){            
            return this.shellClient.runWithName(toolNameWithPrefix.substring("shell_".length),aguments as any);
        }else if(toolNameWithPrefix.startsWith("skill_")){            
            return this.skillClient.runWithName(toolNameWithPrefix.substring("skill_".length),aguments as any);
        }else if(toolNameWithPrefix.startsWith("task_")){            
            return taskClient.runWithName(toolNameWithPrefix.substring("task_".length),aguments as any);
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

