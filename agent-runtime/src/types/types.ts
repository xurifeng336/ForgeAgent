
export type MessageSource = 'user' | 'scheduled'

export type UserMessage= {
    uuid:string,
    content:string,
    from:"server"|"client",
    model:string,
    agentMode:"DISCUSS"|"NORMAL",
    complete:boolean,
    source?:MessageSource
    attachments?:{name:string,path:string,type:"file"|"directory"}[]
}

export type LLMContent = {type: "text",text: string} | { type: "file", file_id: string,filename?: string} | {type:"image_url",image_url:{url:string}}

export type LLMMessage = {
    role:"user"|"system"|"assistant",
    content:string | LLMContent[] | null,
    tool_calls?:any[]|undefined
}|{role:'tool',tool_call_id:string,content:string}


export type Action = {
    id:string,
    type:"tool"|"skill"|"shell"|"file",
    name:string,
    message:string,
    arguments:object|string
}

export type ParseActionResult = 
    {
        success: true
        actions: Action[]
    }|{
        success: false
        error: string
    }| null

export type ActionCallResult = {
    id:string,
    result:string,
    error?:string
}

