
import fs from "node:fs/promises"
import path from "node:path"
import {v4 as uuidv4} from 'uuid';
import McpStdioProcess from "./mcp-stdio-process.js";
import ShellClient from "./shell-client.js";

export type McpConfig = {
    serverName: string,
    type: "streamableHttp"|"stdio",
    url: string,
    command: string,
    disabled: boolean,
    env?: Record<string,string>,
}

 class McpClient {

    private clients:MCPConnctor[] = [];
    private configLoaded = false

    async allTools():Promise<any[]>{
        await this.checkAndloadConfig();
        return this.clients.map(connector=>{
            return {serverName:connector.mcpConfig.serverName,tools:connector.tools.map((tool: { name: string; })=>({...tool,name:connector.mcpConfig.serverName + "_" + tool.name  }))}
        });
    }


    async callToolWithPrefix(toolNameWithPrefix:string,params:object):Promise<any>{
        await this.checkAndloadConfig();
        const connector = this.clients.filter(client=>toolNameWithPrefix.startsWith(client.mcpConfig.serverName))?.[0];
        if(connector){
            return await connector.callTool(toolNameWithPrefix.replace(connector.mcpConfig.serverName+"_",""),params);
        }
        return null;
    }

    async resetConfig(){
        for (const client of this.clients) {
          try {
            await client.stop();
          } catch (error) {
            console.error(error);
          }
        }
        this.configLoaded = false;
        this.clients = [];
        this.checkAndloadConfig();
    }
    
    public async writeConfig(config: McpConfig[]) {
        const configFolder = ShellClient.getRuntimeMcpConfigDirectory();
        try {
            await fs.mkdir(configFolder, { recursive: true });
            const configPath = path.join(configFolder,"mcp.json")
            await fs.writeFile(configPath,JSON.stringify(config));
            await this.resetConfig();
        } catch (error) {
            console.error("mcp config update error:",error);
        }
    }

    public async getConfig() : Promise<McpConfig[]> {
        const configPath = path.join(ShellClient.getRuntimeMcpConfigDirectory(),"mcp.json")

        let mcpServerConfigs: McpConfig[] = []
        try {

            const content = await fs.readFile(configPath, "utf-8")
            const configs = JSON.parse(content) as McpConfig[]
            mcpServerConfigs = configs

        } catch (error: any) {
            console.error(error)
        }

        return mcpServerConfigs
    }

    async checkAndloadConfig() {
        if(this.configLoaded){
          return;
        }

        this.configLoaded = true;

        let mcpServerConfigs: McpConfig[] = await this.getConfig()

        for (const config of mcpServerConfigs) {
            if(config.disabled){
              continue;
            }
            const connector = new MCPConnctor(config);
            try {
                const success = await connector.register();
                if(success){
                  this.clients.push(connector);
                }
            } catch (error) {
                console.error(error);
            }
        }
        
    }
    
}

class MCPConnctor{
   mcpConfig:McpConfig
   mcpSessionId:string|null|undefined = null;
   mcpCookie:string|null|undefined = null;
   stdioProcess:McpStdioProcess|null = null
   tools:any = []
   disabled = false

   

   constructor(mcpConfig:McpConfig) {
      this.mcpConfig = mcpConfig
      if(this.mcpConfig.type === "stdio"){
        this.stdioProcess = new McpStdioProcess(this.mcpConfig.command,this.mcpConfig);
      }
   }

   async stop(){
      if(this.stdioProcess){
        this.stdioProcess.kill();
      }
   }

   private async stdioRegister():Promise<boolean>{
     
      try{
          await this.stdioProcess?.start();
          // 1. MCP initialize 握手
          const initId = uuidv4();
          const initParam = {
              jsonrpc: "2.0",
              id: initId,
              method: "initialize",
              params: {
                  protocolVersion: "2025-03-26",
                  capabilities: {},
                  clientInfo: {
                      name: "ForgeAgent",
                      version: "1.0.0"
                  }
              }
          };

          const initRes = await this.stdioProcess?.write(
              initParam,
              initId
          );

          if (!initRes?.result) {
              throw new Error("MCP initialize failed");
          }


          // 2. tools list
          const tools_id = uuidv4();
          const  toolsParam = {
                "method":"tools/list",
                "jsonrpc":"2.0",
                "id":tools_id
          }
          const toolsRes = await this.stdioProcess?.write(toolsParam,tools_id);
          if(toolsRes){
            this.tools = toolsRes?.result?.tools
          }
      }catch(e){
          console.error(e);
      }
      return true;
   }

   private async httpRister():Promise<boolean>{
      const initializeRes = await fetch(this.mcpConfig.url,{
          method: 'POST',
          headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json,text/event-stream',
              'MCP-Protocol-Version': '2025-03-26'
          },
          body: JSON.stringify(
            {
              "method":"initialize",
              "params":{"protocolVersion":"2025-03-26",
                        "capabilities":{},
                        "clientInfo":{
                            "name":"ForgeAgent",
                            "version":"3.26.7"
                          }
                        },
              "jsonrpc":"2.0",
              "id":uuidv4()
            }
          )
      })
      if(!initializeRes.ok){
        return false;
      }
      const setCookie = initializeRes.headers.get("set-cookie");
      if(setCookie){
        this.mcpCookie =  setCookie.split(";")[0];
      }

      const sessionId = initializeRes.headers.get("Mcp-Session-Id");
      if(sessionId){
        this.mcpSessionId = sessionId;
      }

      let listToolsHeader:any = {
                                  'Content-Type': 'application/json',
                                  'Accept': 'application/json,text/event-stream',
                                  'MCP-Protocol-Version': '2025-03-26'
                                }
      if(this.mcpSessionId){
        listToolsHeader = {...listToolsHeader,"Mcp-Session-Id":this.mcpSessionId};
      }    
      if(this.mcpCookie){
        listToolsHeader = {...listToolsHeader,"Cookie":this.mcpCookie};
      }                    
      const listToolsRes = await fetch(this.mcpConfig.url,{
                                                  method: 'POST',
                                                  headers: listToolsHeader,
                                                  body: JSON.stringify(
                                                    {
                                                      "method":"tools/list",
                                                      "jsonrpc":"2.0",
                                                      "id":uuidv4()
                                                    }
                                                  )
                                                }
                                       )
      if(!listToolsRes.ok){
        return false;
      }

      const listToolsData:any = await listToolsRes.json();
      this.tools = listToolsData.result.tools;                           
      return true;
   }

   async register():Promise<boolean>{

      if(this.mcpConfig.type == "streamableHttp"){
        return this.httpRister();
      }else if(this.mcpConfig.type == "stdio"){
        return this.stdioRegister();
      }
      return false
   }

   private async httpCallTool(toolName:string, params:object):Promise<object|null> {
      let callToolHeader:any = {
                                  'Content-Type': 'application/json',
                                  'Accept': 'application/json,text/event-stream',
                                  'MCP-Protocol-Version': '2025-03-26'
                               }
      if(this.mcpSessionId){
        callToolHeader = {...callToolHeader,"Mcp-Session-Id":this.mcpSessionId};
      }    
      if(this.mcpCookie){
        callToolHeader = {...callToolHeader,"Cookie":this.mcpCookie};
      }       
      const toolCallRes = await fetch(this.mcpConfig.url,{
                                                  method: 'POST',
                                                  headers: callToolHeader,
                                                  body: JSON.stringify(
                                                            {
                                                              "method":"tools/call",
                                                              "params":{
                                                                name:toolName,
                                                                arguments:params
                                                              },
                                                              "jsonrpc":"2.0",
                                                              "id":uuidv4()
                                                            }
                                                          )
                                                        })
      
      if(toolCallRes.ok){
        let toolCallData:any = await toolCallRes.json();
        return toolCallData;
      }
      return null;
   }

   private async stdioCallTool(toolName:string, params:object):Promise<object|null> {
      const call_id = uuidv4();
      const callParam = {
                        "method":"tools/call",
                        "params":{
                            "name":toolName,
                            "arguments":params
                        },
                        "jsonrpc":"2.0",
                        "id":call_id
                    }
      try{
        const toolRes = await this.stdioProcess?.write(callParam,call_id);
        return toolRes
      }catch(e){}
      
      return null;
   }

   async callTool(toolName:string, params:object):Promise<object|null> {
      if(this.mcpConfig.type == "streamableHttp"){
        return this.httpCallTool(toolName, params);
      }else if(this.mcpConfig.type == "stdio"){
        return this.stdioCallTool(toolName, params);
      }
      return null
   }
   
}

const mcpClient = new McpClient();
export type {McpClient}
export default mcpClient