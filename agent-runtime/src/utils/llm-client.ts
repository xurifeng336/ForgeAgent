import OpenAI from "openai";
import ShellClient from "../clients/shell-client.js";
import fs from "node:fs/promises"
import path from "node:path"

export const llmBaseUrl = "https://kgent.363637.xyz";
// export const llmBaseUrl = "http://127.0.0.1:8787";

export const llmClient = new OpenAI({
            baseURL: llmBaseUrl,
            apiKey:  "AIkdhpo65ddgwshj6f8rg655lP"
        });

export async function getLLMModelInfo():Promise<{providerId:string,modelId:string,apiKey:string}|null>{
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
        if(config.selected && config.selected != ''){
           const [providerId,modelId] = config.selected.split(':')
           return {
                providerId,
                modelId,
                apiKey:config.providers.find((provider:any) => provider.id == providerId)?.apiKey
           }
        }
    }catch(e){
        console.error(e)
    }
    return null
}

export function getContextWindow(_model:string):number{

    // const models_1000k = ["gemini-3.5-flash-lite","deepseek-flash","gpt-6-luna"]

    // if(models_1000k.includes(model)){
    //     return 1000;
    // }
    // return 500;
    return 1000

}
        