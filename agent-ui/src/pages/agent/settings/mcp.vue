<template>
    <div style="width: 100%;height: 100%;display: flex">
        <div style="height: 100%;width: 300px;overflow: auto;display: flex;flex-direction: column;border-right: 1px solid #2d2d30">
            <div style="display: flex;justify-content: space-between;align-items: center;padding: 5px;">

                <button v-if="!editting" @click="editting=true">
                    <n-icon style="display: flex;">
                        <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 16 16"><g fill="none"><path d="M5 6c0-.65.219-1.41.699-1.996C6.166 3.433 6.899 3 7.999 3c.65 0 1.409.219 1.995.7c.572.467 1.004 1.2 1.004 2.3a.5.5 0 0 0 .5.5c.13 0 .258.008.386.024a2.553 2.553 0 0 1 1.55-.527a3.969 3.969 0 0 0-1.458-.47c-.112-1.158-.638-2.02-1.348-2.602C9.84 2.281 8.848 2 7.998 2C6.6 2 5.583 2.567 4.926 3.37a4.203 4.203 0 0 0-.897 2.153C1.965 5.734 1 7.32 1 8.499c0 .572.142 1.332.686 1.954c.556.635 1.46 1.045 2.813 1.045h2.448c.118-.164.25-.32.394-.463l.537-.537H4.499c-1.146 0-1.742-.34-2.06-.704c-.331-.378-.44-.868-.44-1.295c0-.736.689-2 2.5-2A.5.5 0 0 0 5 6zm9.543 1.454a1.56 1.56 0 0 0-2.207 0L8.05 11.742a2.776 2.776 0 0 0-.73 1.29l-.304 1.21a.61.61 0 0 0 .74.74l1.21-.303a2.777 2.777 0 0 0 1.29-.73l4.288-4.288a1.56 1.56 0 0 0 0-2.207z" fill="currentColor"></path></g></svg>
                    </n-icon>
                </button>

                <button v-if="editting" @click="cancelEditting">

                    <n-icon style="display: flex;">
                     <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><path d="M9 13L5 9l4-4M5 9h11a4 4 0 0 1 0 8h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>    
                    </n-icon>

                </button>

                <button v-if="editting" @click="addItem">

                    <n-icon style="display: flex;">
                    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 20 20"><g fill="none"><path d="M10.5 2.75a.75.75 0 0 0-1.5 0V9H2.75a.75.75 0 0 0 0 1.5H9v6.25a.75.75 0 0 0 1.5 0V10.5h6.25a.75.75 0 0 0 0-1.5H10.5V2.75z" fill="currentColor"></path></g></svg>   
                    </n-icon>

                </button>

                <button v-if="editting" @click="updateConfig">
                    <n-icon style="display: flex;">
                    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 12 12"><g fill="none"><path d="M9.765 3.205a.75.75 0 0 1 .03 1.06l-4.25 4.5a.75.75 0 0 1-1.075.015L2.22 6.53a.75.75 0 0 1 1.06-1.06l1.705 1.704l3.72-3.939a.75.75 0 0 1 1.06-.03z" fill="currentColor"></path></g></svg>    
                    </n-icon>
                </button>

            </div>
            <div style="overflow: auto;flex: 1">
                <div v-for="item in mcpItems" style="border-radius: 10px;
                                                 background-color: #161616;
                                                 margin: 10px 0px;
                                                 margin-right: 7px;
                                                 padding: 10px">

                    <div>
                        <span style="font-size: small;color:#556161;margin-right: 10px">服务类型:</span>
                        <n-checkbox value="streamableHttp" label="http" :disabled="!editting" 
                                    @update:checked="item.type = 'streamableHttp'"
                                    :checked="item.type == 'streamableHttp'"/>
                        <n-checkbox value="stdio" label="stdio" 
                                    @update:checked="item.type = 'stdio'"
                                    :disabled="!editting" :checked="item.type == 'stdio'"/>
                    </div>

                    <div style="margin-top: 10px;">
                        <span style="font-size: small;color:#556161;margin-bottom: 5px;display: block">服务名称:</span>
                        <n-input v-model:value="item.serverName" placeholder="请输入服务名称" :disabled="!editting"></n-input>
                    </div>
                    
                    <div style="margin-top: 10px;" v-if="item.type=='streamableHttp'">
                        <span style="font-size: small;color:#556161;margin-bottom: 5px;display: block">服务地址:</span>
                        <n-input v-model:value="item.url" placeholder="请输入服务地址" :disabled="!editting"></n-input>
                    </div>
                    
                    <div style="margin-top: 10px;" v-if="item.type == 'stdio'">
                        <span style="font-size: small;color:#556161;margin-bottom: 5px;display: block">启动命令:</span>
                        <n-input v-model:value="item.command" placeholder="请输入启动命令" :disabled="!editting"></n-input>
                    </div>

                    <div style="margin-top: 10px;" v-if="item.type == 'stdio'">
                        <span style="font-size: small;color:#556161;margin-bottom: 5px;display: block">环境变量:</span>
                        <n-dynamic-input
                            preset="pair"
                            v-model:value="item.envModel"
                            :disabled="!editting"
                            key-placeholder="key"
                            value-placeholder="value"
                        >
                           <template #create-button-default>
                             添加
                           </template>
                        </n-dynamic-input> 
                    </div>

                    <div style="margin-top: 15px;display: flex;justify-content: space-between;align-items: center;">
                        <div>
                            <span style="font-size: small;color:#556161;margin-right: 10px">是否启用:</span>
                            <n-switch
                                checked-value="启用"
                                unchecked-value="禁用"
                                size="small"
                                @update:value="item.disabled = !item.disabled"
                                :value = "item.disabled ? '禁用' : '启用'"
                                :disabled="!editting"
                                />
                        </div>
                        <n-button text size="tiny" v-if="editting" @click="mcpItems = mcpItems.filter(it => it != item)">删除</n-button>
                        <n-button text size="tiny" v-if="!editting" @click="getToolList(item.serverName)">Tool List</n-button>
                    </div>
                
                </div>

                <div v-if="mcpItems.length == 0" style="width: 100%;height: 100%;display: flex;
                                                        justify-content: center;
                                                        font-size: small;
                                                        align-items: center;">
                    暂无mcp实例
                </div>
            </div>
        </div>
        <div style="flex: 1;height: 100%;overflow: auto;display: flex;flex-direction: column">
            <div v-for="tool in toolList" style="border-bottom: 2px solid #2d2d30;padding: 13px">
                <span style="font-size: small">{{ tool }}</span>
            </div>
            <div style="width: 100%;height: 100%;display: flex;
                                                        justify-content: center;
                                                        font-size: small;
                                                        align-items: center;"
                 v-if="toolList.length == 0">
                <span style="font-size: small">MCP Tool List 会写入系统提示词，对于非常用工具，建议关闭，以节省Token消耗。</span>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { onMounted, ref,onBeforeUnmount } from 'vue';
import {useMessage} from "naive-ui";
import { agentHttpBaseUrl } from '@/utils/pro-config';
const message = useMessage()

type McpConfig = {
    serverName: string,
    type: "streamableHttp"|"stdio",
    url: string,
    command: string,
    disabled: boolean,
    env?: Record<string,string>,
    envModel?:{key:string,value:string}[]
}

const mcpItems = ref<McpConfig[]>([])

const editting = ref(false)

const toolList = ref([])

function addItem(){
    mcpItems.value = [{
        serverName: "",
        type: "streamableHttp",
        url: "",
        command: "",
        disabled: false,
    },...mcpItems.value]
}

async function updateConfig(){
    for(const item of mcpItems.value){
        const serverName = item.serverName.trim()
        if (/\s/.test(serverName)) {
            // 包含空白字符
            message.info("服务名称不能包含空白字符")
            return
        }
        if(item.type == "streamableHttp"){
            if(item.url == "") {
                message.info("请输入服务地址")
                return;
            }
        }else{
            if(item.command == "") {
                message.info("请输入启动命令")
                return;
            }
        }

        if(item.envModel && item.envModel.length > 0){
            const env:Record<string,string> = {}
            for(const envItem of item.envModel){
                if(envItem.key.trim() == "" || envItem.value.trim() == ""){
                    message.info("环境变量key和value都不能为空")
                    return;
                }
                env[envItem.key] = envItem.value
            }
            item.env = env
        }
    }
    const streamRes = await fetch(agentHttpBaseUrl+"/writeMcpConfig",{
        method:"POST",
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(mcpItems.value.map(item => {
            // 不要给服务端传envModel字段
            const {envModel,...rest} = item
            return rest
        }))
    })
    const res = await streamRes.json();
    editting.value = false
    if(res.success){
        await loadConfig();
    }
    
}

async function loadConfig(){
    const resStream = await fetch(agentHttpBaseUrl+"/getMcpConfig",{
        method:"POST",
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
    })
    const res = await resStream.json();
    if(res.success){
        const items:McpConfig[] = res.result    
        for(const item of items){
            // 将env对象转换为envModel数组
            if(item.env){
                const envModel:{key:string,value:string}[] = []
                for(const key in item.env){
                    envModel.push({key,value:item.env[key]})
                }
                item.envModel = envModel
            }else{
                item.envModel = []
            }
        }
        mcpItems.value = items
    }
}

async function getToolList(serverName:string){
    const resStream = await fetch(agentHttpBaseUrl+"/getToolList",{
        method:"POST",
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({serverName})
    })
    const res = await resStream.json();
    if(res.success){
        toolList.value = res.result
    }
}

async function cancelEditting(){
    editting.value = false
    await loadConfig();
}

onMounted(() => {
    loadConfig()
})

onBeforeUnmount(() => {
    console.log("mcp settings onBeforeUnmount")
})

</script>

<style scoped>

</style>