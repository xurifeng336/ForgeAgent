<template>

    <div style="display: flex;margin-bottom: 8px;margin-left: 6px;margin-right: 6px;margin-top: 8px;flex-wrap: wrap;gap: 5px;"
         v-if="referedFiles.length > 0">
        <div v-for="file in referedFiles" 
             style="background: #3c3c3c;
                    border-radius: 10px;
                    font-size: small;
                    padding: 3px 8px;
                    padding-right: 7px;
                    display: flex;
                    color: #cccccc;
                    cursor: pointer;
                    align-items: center;
                   ">
            <span  v-if="file.type == 'directory'" style="display: flex;align-items: center;margin-right: 4px">
                <n-icon size="18px">
                    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 16 16"><g fill="none"><path d="M2 5v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H7.175l-1.113-.89A.5.5 0 0 0 5.75 3H4a2 2 0 0 0-2 2zm1 0a1 1 0 0 1 1-1h1.575l.868.694l-.886.806H3V5zm4.593 0H12a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6.5h2.75a.5.5 0 0 0 .336-.13L7.593 5z" fill="currentColor"></path></g></svg>
                </n-icon> 
            </span>
            <span v-if="file.type == 'file'" style="display: flex;align-items: center;margin-right: 2px">
                <n-icon size="16px">
                    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v4a1 1 0 0 0 1 1h4"></path><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"></path><path d="M9 17v-5"></path><path d="M12 17v-1"></path><path d="M15 17v-3"></path></g></svg>
                </n-icon>   
            </span>   
            <span  style="font-size: small;"
                   @click="previewReferenceFile(file)">{{file.name}}</span>
            <n-icon style="margin-left: 7px;padding-left: 5px; border-left: 1.5px solid #6d6d6d;"
                    @click="removeReferenceFile(file)">
                <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512"><path d="M289.94 256l95-95A24 24 0 0 0 351 127l-95 95l-95-95a24 24 0 0 0-34 34l95 95l-95 95a24 24 0 1 0 34 34l95-95l95 95a24 24 0 0 0 34-34z" fill="currentColor"></path></svg>    
            </n-icon>
        </div>
    </div>
    <div style="border-top-left-radius: 1rem;border-top-right-radius: 1rem; padding-top: 1rem;background: var(--input-bg);box-shadow: 0 0 1px rgba(0, 0, 0, 0.5)">
        <textarea 
                  ref="textareaRef"
                  :placeholder="placeHolder"
                  v-model="userEnter"
                  rows="3"
                  @keydown="keyDown"
                  @keyup="keyUp"
                  style="resize:none;
                            width:100%;
                            border: 0px;
                            padding: 0 0.7rem;
                            max-height: 150px;
                            color: var(--color);
                            background: var(--input-bg);
                            box-sizing:border-box;
                            font-size: 1rem;">
        </textarea>
        <div style="display: flex;justify-content: space-between;align-items: center;margin-top: 8px;">
            <a-config-provider :theme="{algorithm:darkTheme? theme.darkAlgorithm : theme.defaultAlgorithm}" >
                <div style="display: flex;justify-content: space-between;padding: 0px 0.5rem;align-items: center;padding-bottom: 0.5rem;width: 100%;">
                        
                        <div style="display: flex;align-items: center;flex: 1;">
                            <a-tag color="default" @click="showSettings=true" style="cursor: pointer;">
                                    模型：{{ selectedModel ? selectedModel.modelId : '未设置' }}
                            </a-tag>
                        </div>

                        <div style="flex: 1;display: flex;justify-content: center;align-items: center;">
                            <n-button size="tiny" 
                                    ghost  
                                    :loading="stopRequestLoading"
                                    @click="stopReqeust"
                                    v-if="!canSend"
                                    text >
                                停止本次回答
                            </n-button>
                        </div>
                       
                        <div style="display: flex;align-items: center;flex: 1;justify-content: flex-end;">
                            
                            <span style="font-size: 10px;margin-right: 10px;color: #9cdcfe;">{{ usage }}</span>
                            <!-- <a-button type="primary" 
                                    :disabled="!canSend || userEnter.length==0"
                                    shape="circle" 
                                    size='small' 
                                    style="align-items: center;display: flex;justify-content: center;margin-left: 15px;"
                                    @click="sendClick" >
                                <template #icon>
                                    <ArrowUpOutlined style="font-size: 11px;font-weight: bold"/>
                                </template>
                            </a-button> -->
                        </div>
                </div>
            </a-config-provider>
            
        </div>
    </div>

    <n-modal
        v-model:show="showSettings"
        style="box-shadow: none !important;"
    >
      <div style="width: 60vw;
                  height: 80vh;
                  display: flex;
                  border-radius: 10px;
                  padding: 0px 0px;
                  padding-top: 0px;
                  padding-left: 12px;
                  background-color: var(--background-color);
                  flex-direction: column;">
            <ModelProvider></ModelProvider>      
      </div>
    </n-modal>
    
       
   
</template>

<script setup lang="ts">
    import utils from '@/utils/utils';
    import {nextTick, onBeforeUnmount, onMounted, ref ,watch} from 'vue'
    import { theme } from 'ant-design-vue';
    import { eventBus } from '@/pages/agent/event/event-bus';
    import ModelProvider from "@/pages/agent/settings/model-provider.vue"
    import { agentHttpBaseUrl } from '@/utils/pro-config';
    import {useMessage} from 'naive-ui'
    import type SocketClient from '@/utils/socket-client';

     const props = defineProps<{
        placeHolder:string,
        canSend:boolean,
        darkTheme:boolean,
        chatClient?:SocketClient
    }>()

    const stopRequestLoading = ref(false)

    function stopReqeust(){
        if(stopRequestLoading.value){
            return;
        }
        stopRequestLoading.value = true;
        props.chatClient?.fetch({
            method:"stop_request",
            params:{}
        })
    }

    const message = useMessage()

    const showSettings = ref(false)

    const selectedModel = ref<{
        providerId:string,
        modelId:string,
        apiKey:string
    }|null>(null)

    const textareaRef = ref<HTMLTextAreaElement | null>(null)

    function handlePaste(e: ClipboardEvent) {
        const items = e.clipboardData?.items
        if (!items) return

        for (let i = 0; i < items.length; i++) {
            const item = items[i]
            if (item.kind === 'file' && item.type.startsWith('image/')) {
                e.preventDefault()

                const file = item.getAsFile()
                if (file) {
                    const reader = new FileReader()

                    reader.onload = () => {
                        const dataUrl = reader.result as string
                        // 这里就是最终结果
                        // data:image/png;base64,iVBORw0KGgo...
                        // TODO: 发给 Runtime
                        eventBus.emit('chat:paste-image-request',dataUrl)
                    }

                    reader.onerror = () => {
                        console.error('读取图片失败:', reader.error)
                    }

                    reader.readAsDataURL(file)
                }

                return
            }
        }
    }
    
    
   

    let usedModel = ref( localStorage.getItem("usedModel")?localStorage.getItem("usedModel"):"deepseek-flash")
    let useTk = ref(loadUseTk())

    let referedFiles = ref<{ path: string,name:string,type:string }[]>([])

    function handleReferenceFile(file: { path: string,name:string,type:string }) {
        referedFiles.value.push(file)
    }

    function removeReferenceFile(file: { path: string,name:string,type:string }) {
        referedFiles.value = referedFiles.value.filter(f=>f.path != file.path)
    }

    function previewReferenceFile(file: { path: string,name:string,type:string }){
        if(file.type === 'directory'){
            return;
        }
        eventBus.emit('file:file-preview',file.path)
    }
    
    const emit = defineEmits(['sendSocket'])
    let userEnter = ref("");
    let shiftDown = false;

    const usage = ref<string|null>(null)

    async function sendClick(){
        if(!selectedModel.value || !selectedModel.value.modelId || !selectedModel.value.apiKey){
            message.info("请先配置模型。")
            return
        }
        if(props.canSend){
            // 先把终止任务的loading去掉，避免影响下次任务
            stopRequestLoading.value = false;

            emit('sendSocket',userEnter.value,useTk.value,usedModel.value,[...referedFiles.value])
            referedFiles.value = []
            userEnter.value = ""
            await nextTick()
            handleInputChange({} as Event)
        }
    }

    function keyUp(event:any){
        if(event.code == 'ShiftLeft' || event.code == 'ShiftRight'){
            shiftDown = false
        }
    }

    function keyDown(event:any){
        if(event.code == 'ShiftLeft' || event.code == 'ShiftRight'){
            shiftDown = true
        }
        if(event.code == 'Enter' && !utils.isMobile() && !shiftDown){
            event.preventDefault();
            sendClick();
        }
    }

    async function listProviders(){
        const streamRes = await fetch(agentHttpBaseUrl + '/loadModelsConfig', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({})
        })
        const res = await streamRes.json()
        if(res.success){
            const config = res.result;
            if(config.selected && config.selected != ''){
                const [providerId,modelId] = config.selected.split(':')
                selectedModel.value = {
                    providerId,
                    modelId,
                    apiKey: config.providers.find((p:any)=>p.id == providerId)?.apiKey
                }
            }else{
                selectedModel.value = null
            }
        }
    }


    function loadUseTk():boolean{
        if(localStorage.getItem("useTk") == undefined){
            localStorage.setItem("useTk","true")
        }
        return localStorage.getItem("useTk") == 'true'
    }

    function handleUsage(usageInfo:string){
        usage.value = usageInfo
    }

    function handleInputChange(_event: Event) {
        const textarea = textareaRef.value
        if (!textarea) return

        textarea.style.height = 'auto'

        textarea.style.height = Math.min(
            textarea.scrollHeight,
            200
        ) + 'px'
    }

    function handleModelChange() {
        listProviders()
    }

    onMounted(()=>{
        window.addEventListener('paste', handlePaste)

        eventBus.on('chat:reference-file', handleReferenceFile)
        eventBus.on('chat:paste-image-response', handleReferenceFile)
        eventBus.on('chat:usage', handleUsage)
        eventBus.on('chat:modelChange', handleModelChange)

        textareaRef.value?.addEventListener('input', handleInputChange)

        listProviders()
    })

    onBeforeUnmount(()=>{
        window.removeEventListener('paste', handlePaste)
        eventBus.off('chat:reference-file', handleReferenceFile)
        eventBus.off('chat:paste-image-response', handleReferenceFile)
        eventBus.off('chat:usage', handleUsage)
        eventBus.off('chat:modelChange', handleModelChange)

        textareaRef.value?.removeEventListener('input', handleInputChange)
    })

    watch(useTk,(value)=>{
        localStorage.setItem("useTk",value+'')
    })

</script>

<style scoped>
  textarea:focus {
    outline: none; /* 移除浏览器默认的焦点轮廓 */
  }
</style>