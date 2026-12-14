<template>

    <div style="width: 100%; height: 100%; min-height: 0;">
        <div style="width: 100%; height: 100%;display: flex;">
            <n-split direction="horizontal" style="height: 100%;width: 100%;" default-size="250px" :max="0.5" min="250px">
                <template #1>
                    <n-split direction="vertical" style="height: 100%" :default-size="0.5" >
                        <template #1>
                            <SessionList :space-client="spaceClient" @selected="(sessionId)=>onSessionSelected(sessionId)"
                                            :new-session="newSession"
                                            :workspace-path="workspacePath"></SessionList>
                        </template>
                        <template #2>
                            <FileList :space-client="spaceClient" @on-selected="onFileSelected" ></FileList>
                        </template>
                    </n-split>
                </template>

                <template #2>
                    <div style="width: 100%;height: 100%;display: flex;">
                        <n-split direction="horizontal" style="height: 100%;flex: 1;min-width: 0;" 
                                    :size="chatToolSpliteSize"
                                    :on-update:size="onUpdateChatToolSpliteSize"
                                    v-on:drag-start="(_e) => isChatToolSpliteDragging = true"
                                    v-on:drag-end="(_e) => isChatToolSpliteDragging = false"    
                                    min="450px">
                                <template #1>
                                    <div style="width: 100%;
                                                height: 100%;
                                                display: flex;
                                                flex-direction: column;
                                                justify-content: center;">
                                        <div style="width: 100%;
                                                    max-width: 768px;
                                                    height: 100%;
                                                    margin: 0 auto;">
                                            <Chat :key="selectedSession"
                                                        :workspace-path="workspacePath"
                                                        :new-session="newSession"
                                                        :session-id="selectedSession"
                                                        v-if="selectedSession.length > 0"/>
                                            <ChatEmpty 
                                                        @on-new-session="onNewSessoin"
                                                        v-if="selectedSession.length == 0"/>
                                        </div>
                                    </div>
                                </template>
                                <template #2>
                                    <div style="width: 100%; height: 100%; position: relative;"> 
                                        <Terminal v-if="selectedTool == 'terminal'" :space-client="spaceClient" /> 
                                        <FileViewer v-if="selectedTool == 'fileViewer'" :space-client="spaceClient" :filePath="selectedRFile" :file-type="selectedRFileType"/> 
                                        <!-- 拖动时覆盖，拦截下面所有鼠标事件 --> 
                                        <div v-if="isChatToolSpliteDragging" style=" position: absolute; inset: 0; z-index: 9999; background: transparent; " >
                                        </div> 
                                    </div>
                                </template>
                        </n-split>
                        <div style="width: 50px;
                                    display: flex;
                                    flex-shrink: 0;
                                    border-left: 2px solid #2d2d30;
                                    flex-direction: column;
                                    align-items: center;
                                    ">
                            <div :class="selectedTool == 'terminal' ? 'last_right_icon selected' : 'last_right_icon'"
                                    @click="onToolClick('terminal')">
                                <n-icon>
                                    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512"><path d="M432 32H80a64.07 64.07 0 0 0-64 64v320a64.07 64.07 0 0 0 64 64h352a64.07 64.07 0 0 0 64-64V96a64.07 64.07 0 0 0-64-64zM96 256a16 16 0 0 1-10-28.49L150.39 176L86 124.49a16 16 0 1 1 20-25l80 64a16 16 0 0 1 0 25l-80 64A16 16 0 0 1 96 256zm160 0h-64a16 16 0 0 1 0-32h64a16 16 0 0 1 0 32z" fill="currentColor"></path></svg>
                                </n-icon>
                                <span style="font-size: 10px;margin-top: 2px;">终端</span>
                            </div>

                            <div :class="selectedTool == 'fileViewer' ? 'last_right_icon selected' : 'last_right_icon'"
                                    @click="onToolClick('fileViewer')">
                                <n-icon>
                                    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024"><defs></defs><path d="M956 686.5l-.1-.1l-.1-.1C911.7 593 843.4 545 752.5 545s-159.2 48.1-203.4 141.3v.1c-5.4 11.5-5.4 24.9 0 36.4C593.3 816 661.6 864 752.5 864s159.2-48.1 203.4-141.3c5.4-11.5 5.4-24.8.1-36.2zM752.5 800c-62.1 0-107.4-30-141.1-95.5C645 639 690.4 609 752.5 609c62.1 0 107.4 30 141.1 95.5C860 770 814.6 800 752.5 800z" fill="currentColor"></path><path d="M697 705a56 56 0 1 0 112 0a56 56 0 1 0-112 0z" fill="currentColor"></path><path d="M136 232h704v253h72V192c0-17.7-14.3-32-32-32H96c-17.7 0-32 14.3-32 32v520c0 17.7 14.3 32 32 32h352v-72H136V232z" fill="currentColor"></path><path d="M724.9 338.1l-36.8-36.8c-3.1-3.1-8.2-3.1-11.3 0L493 485.3l-86.1-86.2c-3.1-3.1-8.2-3.1-11.3 0L251.3 543.4c-3.1 3.1-3.1 8.2 0 11.3l36.8 36.8c3.1 3.1 8.2 3.1 11.3 0l101.8-101.8l86.1 86.2c3.1 3.1 8.2 3.1 11.3 0l226.3-226.5c3.2-3.1 3.2-8.2 0-11.3z" fill="currentColor"></path></svg>    
                                </n-icon>
                                <span style="font-size: 10px;margin-top: 2px;">预览</span>
                            </div>
                        </div>
                    </div>
                </template>
            </n-split>
        </div>
    </div>
   
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref,defineAsyncComponent } from 'vue';
import SocketClient from '@/utils/socket-client.ts';
import SessionList from './sessoin-list.vue'
import FileList from './file-list.vue';
import Chat from './chat.vue';

const Terminal = defineAsyncComponent(() => import('./terminal.vue'));
const FileViewer = defineAsyncComponent(() => import('./viewer/file-viewer.vue'));

import ChatEmpty from './chat-empty.vue';
import { eventBus } from './event/event-bus.ts';
import { setSpaceClient } from '@/utils/space-client.ts';
import { useMessage } from 'naive-ui'
import { agentHttpBaseUrl } from '@/utils/pro-config.ts';

const message = useMessage()

const emit = defineEmits<{
    onUpgrade: []
}>()


interface UpgradeCheckSuccess {
    available: true
    downloaded: true
    alreadyDownloaded: boolean
    currentVersion: string
    latestVersion: string
    releaseNotes: string
    platform: string
    installerPath: string
}

interface UpgradeCheckFailure {
    available: false
    reason: string
    currentVersion?: string
    latestVersion?: string
    platform?: string
}

type UpgradeCheckResult =
    | UpgradeCheckSuccess
    | UpgradeCheckFailure

const props = defineProps<{
    workspacePath: string,
}>()

defineExpose({
    installUpgrade
})



const selectedTool = ref<string>("")    
const chatToolSpliteSize = ref<number|string>(1)

function onToolClick(tool:string){
    if(selectedTool.value === tool){
        selectedTool.value = ""
        // 关闭
        chatToolSpliteSize.value = 1
    }else{
        selectedTool.value = tool
        // 打开
        chatToolSpliteSize.value = 0.4;
    }
} 

function onFileSelected(rPath:string,fileType:"file"|"url" = "file"){
    selectedRFile.value = rPath
    selectedRFileType.value = fileType
    selectedTool.value = "fileViewer"
    //  已打开
    if(chatToolSpliteSize.value != 1){
        return;
    }
    // 打开
    chatToolSpliteSize.value = 0.4;
}

function handlePreviewClick(event: MouseEvent) {

    const target = event.target
    if (!(target instanceof Element)) return

    const link = target.closest<HTMLAnchorElement>('a');
    if (!link) return;

    const previewType = link.dataset.preview?.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '');
    if (previewType !== 'file' && previewType !== 'url') return;

    let href = link.getAttribute('href')
    if (!href) return

    event.preventDefault()

    href = href.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '');

    if (previewType === 'file') {
        // 取文件名判断是否有后缀
        const fileName = href.split(/[\\/]/).pop() || ''
        if (!/\.[^./\\]+$/.test(fileName)) {
            console.log('不预览文件夹或无后缀名的路径:', href)
            message.error('不支持预览文件夹或无后缀名的路径')
            return
        }
        console.log('预览文件:', href)
        onFileSelected(href)
        // 调用文件预览逻辑
    } else if (previewType === 'url') {
        console.log('预览 URL:', href)
        if(!/^https?:\/\//i.test(href)) {
            // 取文件名判断是否有后缀
            const fileName = href.split(/[\\/]/).pop() || ''
            if (!/\.[^./\\]+$/.test(fileName)) {
                console.log('不预览文件夹或无后缀名的路径:', href)
                message.error('不支持预览文件夹或无后缀名的路径')
                return
            }
            console.log('预览文件:', href)
            // 调用 file 预览逻辑
            onFileSelected(href,"file")
        }else{
            // 调用 URL 预览逻辑
            console.log('预览url:', href)
            onFileSelected(href,"url")
        }
    }
}

function onUpdateChatToolSpliteSize(size:number){
    if(selectedTool.value == ""){
        return;
    }
    chatToolSpliteSize.value = size
}


const spaceClient = new SocketClient()

setSpaceClient(spaceClient)

const selectedSession = ref<string>("")
const selectedRFile = ref<string>("")
const selectedRFileType = ref<"file"|"url">("file")

const isChatToolSpliteDragging = ref(false)

const newSession = ref<{sessionId:string,message:{
                                            uuid:string,
                                            content:string,
                                            from:string,
                                            model:string,
                                            agentMode:string,
                                            complete:boolean,
                                            attachments?:{name:string,path:string,type:string}[]
                                        }
                        }|null>(null)

selectedSession.value = localStorage.getItem(props.workspacePath + "_selectedSession") || ""

function onSessionSelected(sessionId:string){
    console.log("onSessionSelected",sessionId)
    selectedSession.value = sessionId
    localStorage.setItem(props.workspacePath + "_selectedSession",sessionId)
}   

function onNewSessoin(sessionId:string,message:{
                                            uuid:string,
                                            content:string,
                                            from:string,
                                            model:string,
                                            agentMode:string,
                                            complete:boolean,
                                            attachments?:{name:string,path:string,type:string}[]
                                        }){
    newSession.value = {sessionId,message}
    console.log("agent index onNewSessoin",newSession.value)
    onSessionSelected(sessionId)
}

async function handleChatPastRequest(image:string){
    const res = await spaceClient.fetch({method:"file_image_past",params:{image}})
    if(res.success){
        const file = {path:res.path,name:res.name,type:res.type}
        eventBus.emit('chat:paste-image-response',file)
    }
}

let installerPath:string|null = null;

function installUpgrade() {
    if(!installerPath){
        return
    }
    spaceClient.emit("upgrade",{
        method:"install",
        params:{installerPath}
    })
}

function handleupgradeRes(res:any){
    console.log("upgradeRes：",JSON.stringify(res))
    if(res.method == "check_res"){
        const result:UpgradeCheckResult = res.data
        if(result.available){
            installerPath = result.installerPath
            emit('onUpgrade')
        }
    }
}

async function installLevel2Dependency(){
    const dependencyItems = [
        {
            name:"ffmpeg",
            version:"9.0.2",
            url:"https://oss.sjclass.com/20261013/d2ef1d2e-05d2-4860-bdb2-2f83f6a63573.zip",
        },{
            name:"pandoc",
            version:"3.12",
            url:"https://oss.sjclass.com/20261013/e6775507-a831-4fde-b1e3-1908f12b0749.zip",
        },{
            name:"magick",
            version:"7.1.2-33",
            url:"https://oss.sjclass.com/20261013/fdcd1c73-6ff6-4ba1-a7df-fa01acede975.zip",
        },{
            name:"LibreOffice",
            version:"26.2.4.2_1",
            url:"https://oss.sjclass.com/20261104/4deccb5f-5eeb-49f1-8062-9320f19435c3.zip",
        },
    ]

    const denpendencyCheckRes =  await fetch(`${agentHttpBaseUrl}/installDependency`,
                                                        {
                                                            method:"POST",
                                                            headers:{'Content-Type': 'application/json'},              
                                                            body:JSON.stringify(dependencyItems)
                                                        }
    )
    const res = await denpendencyCheckRes.json()
    if(res && res.success){
        if(res.success){
            //TODO
        }
    }
}

let checkUpgradeTimer:any = null;


onMounted(async()=>{
    console.log("workspacePath--->:",props.workspacePath)
    spaceClient.connect("workspace",{
        workspacePath:props.workspacePath,
    })

    spaceClient.on("connected", (_res) => {
        console.log("连接到workspace：",props.workspacePath)

        spaceClient.on("upgrade",handleupgradeRes)

        // 首次检查升级
        spaceClient.emit("upgrade",{
            method:"check",
        })
        if(checkUpgradeTimer){
            clearInterval(checkUpgradeTimer)
            checkUpgradeTimer = null
        }
        // 5分钟检查一次升级
        checkUpgradeTimer = setInterval(()=>{
            spaceClient.emit("upgrade",{
                method:"check",
            })
        },1000*60*5) 

    })

    spaceClient.on("disconnect", (_res) => {
        console.log("从workspace断开连接：",props.workspacePath)
        spaceClient.off("upgrade",handleupgradeRes)
        if(checkUpgradeTimer){
          console.log("清理 checkUpgrade timer ...")
          clearInterval(checkUpgradeTimer)
          checkUpgradeTimer = null
        }
    })

    eventBus.on('chat:paste-image-request', handleChatPastRequest)

    eventBus.on('file:file-preview',onFileSelected);

    window.addEventListener('click', handlePreviewClick)


    await installLevel2Dependency()
})

onBeforeUnmount(()=>{
    console.log("agent index unmounted--->:",props.workspacePath,"\ndisconnect spaceClient")
    spaceClient.disconnect()

    eventBus.off('chat:paste-image-request', handleChatPastRequest)

    eventBus.off('file:file-preview',onFileSelected);

    window.removeEventListener('click', handlePreviewClick)

    if(checkUpgradeTimer){
       console.log("清理 checkUpgrade timer ...")
       clearInterval(checkUpgradeTimer)
       checkUpgradeTimer = null
    }
})



</script>

<style scoped>

.brand-logo {
    background: linear-gradient(135deg, #8b5cf6, #6366f1) !important;
    color: #fff;
    border-radius: 7px;
    justify-content: center;
    align-items: center;
    width: 26px;
    height: 26px;
    font-size: 16px;
    font-weight: 700;
    display: inline-flex;
}

.brand {
    align-items: center;
    gap: 6px;
    min-width: 0;
    display: inline-flex;
}

.last_right_icon{
    user-select: none;
    margin-top: 10px;
    display: flex;
    justify-content: center;
    align-items: center;
    flex-direction: column;
    font-size: 22px;
    cursor: pointer;
    padding: 3px 10px;
    padding-bottom: 2px;
}

.last_right_icon:hover{
   background-color: #303030; 
   border-radius: 6px;
}

.last_right_icon.selected{
   background-color: #4a4a4a; 
   border-radius: 6px;
}

</style>