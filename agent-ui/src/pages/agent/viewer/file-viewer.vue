<template>
    <div style="width: 100%;height: 100%;display: flex;flex-direction: column;" >
        <div style="display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 8px 20px;
                    border-bottom: 2px solid #1e1e1e;
                    font-size: small;">
            <div style="display: flex;align-items: center;width: 100%;">
                <span style="padding: 5px 0px;white-space: nowrap;text-overflow: ellipsis;overflow: hidden;flex: 1;">
                    {{ filePath?.split(/[\\/]/).pop() || '' }}
                </span>
                <span style="width: 10px; 
                             height: 10px;
                             border-radius: 50%;
                             margin-left: 10px;
                             margin-top: 1px;
                             display: inline-block;
                             background-color: #8b5cd2;
                             "
                       v-if="isFileDirty"></span>
            </div>
            <div style="display: flex;align-items: center;">

                <div :class="currentMode === 'edit' ? 'action_item selected' : 'action_item'" 
                     v-if="isShowEditIcon()" @click="onModeChange">
                    <span>编辑</span>
                </div>

                <div @click="regionSelect()"  
                      size="tiny"
                      class="action_item"
                      v-if="isRegionSelectIcon()"
                      style="margin-left: 10px;"
                    >
                    框选提问
                </div>

            </div>
        </div>

        <div style="flex: 1;overflow: hidden;position: relative" ref="viewerContainer">
            <div style="width: 100%;height: 100%;overflow-y: auto;overflow-x: hidden;" >
                <CodeViewer
                    v-if="fileResult?.type === 'text' || currentMode === 'edit'"
                    :key="filePath"
                    :content="fileResult?.content||''"
                    @on-save="(newContent)=>onFileSave(newContent)"
                    @on-dirty-change="(isDirty)=>isFileDirty=isDirty"
                    :language="fileResult?.language"
                />

                <MarkdownViewer
                    v-if="fileResult?.type === 'markdown' && currentMode === 'view'"
                    :key="filePath"
                    :content="fileResult?.content||''"
                    ></MarkdownViewer>

                <HtmlViewer
                    v-if="fileResult?.language === 'html' && currentMode === 'view'"
                    :key="filePath"
                    :rPath="(fileResult as any)?.previewUrl"
                    ></HtmlViewer>

                <HtmlAudioViewer
                    v-if="fileResult?.language === 'html-audio' && currentMode === 'view'"
                    :key="filePath"
                    :rPath="(fileResult as any)?.previewUrl"
                    ></HtmlAudioViewer>

                <HtmlVideoViewer
                    v-if="fileResult?.language === 'html-video' && currentMode === 'view'"
                    :key="filePath"
                    :rPath="(fileResult as any)?.previewUrl"
                    ></HtmlVideoViewer>

                <ImageViewer
                    v-if="fileResult?.type === 'image' && currentMode === 'view'"
                    :key="filePath"
                    :url="`data:${fileResult.mimeType};base64,${fileResult.content}`"
                    ></ImageViewer>
                <!-- <DocxViewer
                    v-if="fileResult?.type === 'document' && currentMode === 'view'"
                    :key="filePath"
                    :preview-url="(fileResult as any)?.previewUrl"
                    ></DocxViewer> -->
                <DocxDesignViewer 
                    v-if="fileResult?.type === 'document' && currentMode === 'view'"
                    :key="filePath"
                    :preview-url="(fileResult as any)?.previewUrl">

                </DocxDesignViewer>    
                <ExcelViewer
                    v-if="fileResult?.type === 'spreadsheet' && currentMode === 'view'"
                    :key="filePath"
                    :preview-url="(fileResult as any)?.previewUrl"
                    ></ExcelViewer>

                <!-- <pdfViewer
                    v-if="fileResult?.type === 'pdf' && currentMode === 'view'"
                    :key="filePath"
                    :preview-url="(fileResult as any)?.previewUrl"
                    ></pdfViewer> -->
                <PdfEmbedViewer
                    v-if="fileResult?.type === 'pdf' && currentMode === 'view'"
                    :key="filePath"
                    :preview-url="(fileResult as any)?.previewUrl"
                    ></PdfEmbedViewer>

                <pptViewer
                    v-if="fileResult?.type === 'presentation' && currentMode === 'view'"
                    :key="filePath"
                    :preview-url="(fileResult as any)?.previewUrl"
                    ></pptViewer>

                <loadingViewer v-if="filePath != '' && fileResult == null"></loadingViewer>    

                <unknownViewer
                    v-if="fileResult?.success === false && currentMode === 'view'"
                    :key="filePath"
                    :rPath="fileResult?.error||''"
                    ></unknownViewer>

                <div v-if="filePath === ''"
                    style="display: flex;justify-content: center;align-items: center;height: 100%;width: 100%;">
                <span style="font-size: small;font-style: italic;">[x] 暂无打开文件</span>
                </div>    

                
            </div>
            <RegionSelector v-if="showRegionSelect"
                                @confirm="onConfirmRegion"
                                @cancel="showRegionSelect = false"></RegionSelector>
        </div>
        
      
    </div>

    <!-- <n-modal
        v-model:show="showCapture"
        style="box-shadow: none !important;"
    >
      <div style="width: 75vw;
                  height: 85vh;
                  display: flex;
                  border-radius: 10px;
                  padding: 0px 0px;
                  padding-top: 0px;
                  background-color: var(--background-color);
                  flex-direction: column;">
            <img :src="captureUrl" style="object-fit: contain;max-width: 100%;max-height: 100%;"/>      
      </div>
    </n-modal> -->
</template>

<script setup lang="ts">
import type SocketClient from '@/utils/socket-client';
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import CodeViewer from './code-viewer.vue'
import MarkdownViewer from './markdown-viewer.vue';
import HtmlViewer from './html-viewer.vue';
import unknownViewer from './unknown-viewer.vue';
import ImageViewer from './image-viewer.vue';
// import DocxViewer from './docx-viewer.vue';
import ExcelViewer from './excel-viewer.vue';
import pptViewer from './ppt-viewer.vue';
import type { FileScope } from '../file-list.vue';
import HtmlVideoViewer from './html-video-viewer.vue';
import HtmlAudioViewer from './html-audio-viewer.vue';
import loadingViewer from './loading-viewer.vue';
import RegionSelector from './RegionSelector.vue';
import { eventBus } from '../event/event-bus.ts';
import PdfEmbedViewer from './pdf-embed-viewer.vue';
import DocxDesignViewer from './docx-design-viewer.vue';
import { useMessage } from 'naive-ui';

const message = useMessage()


const viewerContainer = ref<HTMLElement|null>(null)
const showCapture = ref(false)
const captureUrl = ref(null)

const showRegionSelect = ref(false)

function regionSelect(){
    const isElectron = !!(window as any).electron
    if(!isElectron){
        message.info("此功能需要在桌面端使用")
        return
    }
    showRegionSelect.value = true
}

async function onConfirmRegion(region: {
  x: number
  y: number
  width: number
  height: number
}) {

    showRegionSelect.value = false
    await nextTick();
    // 等待 Chromium 完成界面更新与绘制
    await new Promise<void>(resolve => {
        requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve())
        })
    })

    const rect = viewerContainer.value?.getBoundingClientRect()
    if (!rect) {
        console.error('预览区域不存在')
        return
    }

    const imageData = await (window as any).electronAPI.capturePage(
        {
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height
        },
        region
    )

    captureUrl.value = imageData;
    showCapture.value = true;

    if(fileResult.value){
        eventBus.emit('chat:paste-image-request',imageData)
        const fullPath = fileResult.value?.fullPath || "";
        const fileName = fullPath.split(/[\\/]/).pop()
        eventBus.emit('chat:reference-file', {
            name:fileName || "",
            type:"file",
            path:fullPath
        })
    }
}



type FileContentType =
    | 'text'
    | 'html'
    | 'markdown'
    | 'image'
    | 'audio'
    | 'document'      // Word  专用结构化内容
    | 'pdf'           // pdf   专用结构化内容  
    | 'spreadsheet'   // Excel 专用结构化内容 (docx的已经通过pandoc转为markdown了)
    | 'presentation'  // PPT   专用结构化内容
interface FileResult {
    success: boolean
    type?: FileContentType
    content?: string
    language?: string
    mimeType?: string
    transformed?: boolean
    error?: string
    previewUrl?: string,
    fullPath?:string
}

const props = withDefaults( defineProps<{
    filePath:string,
    spaceClient:SocketClient,
    scope?:FileScope,
    fileType?:"file"|"url"
}>(),{
    scope:"workspace",
    fileType:"file"
})

const fileResult = ref<FileResult|null>(null)

const isFileDirty = ref(false)


const currentMode = ref<"view"|"edit">("view")

function onModeChange(){
    fileResult.value = null
    if(currentMode.value === "view"){
        currentMode.value = "edit"
    }else{
        currentMode.value = "view"
    }
}

onBeforeUnmount(()=>{
    console.log("file viewer unmounted ............")
})


async function onFileSave(newContent:string){
    await props.spaceClient.fetch({
        method:"file_save",
        params:{rPath:props.filePath,newContent,scope:props.scope}
    })
}

async function loadFile(rPath:string){
    console.log("load file:",rPath)
    if(rPath == ''){
        return;
    }
    if(props.fileType === "url"){
        fileResult.value = {
            success:true,
            type:"html",
            language:"html",
            content:"",
            previewUrl:rPath
        }
        console.log(fileResult.value)
        return;
    }
    const res = await props.spaceClient.fetch({
        method:"file_read",
        params:{rPath,scope:props.scope}
    })  
    console.log(res)
    if(res.language === "html"){
        res.type = "html"
    }else{
        const videoExts = ["mp4","mkv","mov","avi","wmv","flv"]
        const audioExts = ["mp3","wav","ogg","flac","m4a"]
        const ext = rPath.toLowerCase().split(".")?.pop() || ""
        if(videoExts.includes(ext) ){
            res.language = "html-video"
            res.success = true
        }else if(audioExts.includes(ext)){
            res.language = "html-audio"
            res.success = true
        }
    }
    fileResult.value = res
}

function isShowEditIcon(){
    if(!fileResult.value){
        return false;
    }
    return (fileResult.value.type === 'markdown' && !fileResult.value.transformed) || (fileResult.value.language === 'html' && props.fileType === 'file')
}

function isRegionSelectIcon(){
    if(!fileResult.value){
        return false;
    }
    return props.fileType == 'file'
}

onMounted(async()=>{
    watch(
        () => props.filePath,
        async (newPath) => {
            fileResult.value = null
            await loadFile(newPath)
        },{
            immediate: true
        }
    )   

    watch(currentMode,async(_newMode)=>{
        await loadFile(props.filePath)
    })
})

</script>

<style scoped>

.action_item{
    border-radius: 6px;
    background-color: #303030;
    cursor: pointer;
    padding: 6px 10px;
    font-size: 10px;
    white-space: nowrap;
}

.action_item.selected{
    background-color: #8b5cd2;
    color: #e3e3e3;
}
.action_item:hover{
    background-color: #8b5cd2;
    color: #e3e3e3;
}

</style>