<template>
    <div style="display: flex;flex-direction: column;justify-content: space-between;height: 100%;"
         class="markdown_container">
        <div style="flex: 1;padding: 0rem 0.8rem;overflow: auto;margin-top: 0.1rem;padding-top: 0.5rem;padding-bottom: 30px;"
             ref="logContainerViewRef"
             @scroll="handleLogsScroll">
             <div v-for="log in computedLogs" style="margin-bottom: 0;" class="log-item">
                <div style="height: 23px;margin-bottom: 8px;margin-top: 8px;" 
                     v-if="log.from == 'server'"
                >
                    <div style="display: flex;
                                justify-content: flex-start;
                                height: 23px;
                                align-items: center;
                                "  
                          v-if="!log.complete" >
                        <a-spin size="small"/>
                        <ThinkingIndicator :visible="isThinkingStarted" style="margin-left: 15px;"></ThinkingIndicator>
                    </div>
                </div>
                
                <VueMarkdown :source="log.content" v-if="log.from == 'server'" :options="mdOptions" :plugins="mdPlugins" />
                <div v-if="log.from == 'client'" style="display: flex;justify-content: flex-end;margin-top: 35px;">
                   <div style="max-width: 60%;
                               word-break: break-word;
                               background: var(--user-msg-bg);
                               border-radius: 1rem;
                               border-top-right-radius: 0.2rem;
                               padding:0.7rem 1.2rem;">
                        <div :class="{ ellipsis: log.ellipsis }"
                             style="cursor: pointer;" 
                             @click="toggleEllipsis(log.uuid)">
                             <span v-for="attachment in log?.attachments" style="margin-right: 5px;font-size: small">
                                @{{ attachment.name }}
                            </span>
                            <span style="white-space: pre-line;">
                                {{ log.content }}
                            </span>
                        </div>
                        
                    </div> 
                </div>
             </div>
             
             <div ref="paddingDivRef" style="width: 100%;"></div>
            
        </div>

        <div style="padding: 0px 5px;">
            <AssitantInput placeHolder="我是一个工作智能体，可以帮你写代码，做文档，回答问题。"
                    :canSend="logs.filter(item=>!item.complete).length==0"
                    :darkTheme="darkTheme"
                    :chat-client="chatClient"
                    @sendSocket="sendSocket"/>
        </div>
      

    </div>
    <n-drawer v-model:show="showSourceMd" :placement="utils.isMobile()?'bottom':'right'"  :style="sourceMdDrawerStyle">
        <n-drawer-content closable :title="sourceMdTitle" body-content-style="padding:0.5rem 0.8rem 0rem" header-style="padding:0.8rem 0.8rem;font-size:1rem">
            <n-spin show v-if="sourceMdContent == ''">
                <div style="text-align: center;">
                    ...
                </div>
            </n-spin>
            <VueMarkdown :source="sourceMdContent" :options="mdOptions"/>
        </n-drawer-content>
    </n-drawer>
</template>

<script setup lang="ts">
import { ref ,onMounted,onUpdated, onUnmounted, watch} from 'vue'
import VueMarkdown from 'vue-markdown-render';
import hljs from 'highlight.js';
import 'highlight.js/styles/monokai.css'; // 导入高亮主题
import markdownItKatex from '@traptitech/markdown-it-katex'
import 'katex/dist/katex.min.css'
import AssitantInput from '@/components/AssitantInput.vue';
import utils from '@/utils/utils';
import useAgentSession from '@/hooks/useAgentSession';
import type { PluginSimple } from 'markdown-it';

const props = defineProps<{
    sessionId:string,
    workspacePath:string,
    newSession:{sessionId:string,message:{
                                            uuid:string,
                                            content:string,
                                            from:string,
                                            model:string,
                                            agentMode:string,
                                            complete:boolean,
                                            attachments?:{name:string,path:string,type:string}[]
                                        }
              }|null
}>()




const {logs,computedLogs,chatClient,loadPreLogs,connectToSocketIO,disconnectSocketIO,sendToSocketIO} = useAgentSession()
const logContainerViewRef = ref(null);
const paddingDivRef = ref(null)

let showSourceMd = ref(false)
let sourceMdTitle = ref("")
// let msgCtnInitHeightRef = 0;
let msgCtnPreScrollHeightRef = 0
let sourceMdContent = ref("")

let sourceMdDrawerStyle = ref({
    width:utils.isMobile()?'100vw':'40vw',
    height:utils.isMobile()?"85vh":'100vh'
})

 


let darkTheme = ref(document.body.classList.contains("dark-mode"));

const mdOptions = {
    html:true,
    highlight: function (str:string, lang:string) {
        if(lang == "log"){
            lang = "json"
        }
        if (lang && hljs.getLanguage(lang)) {
            try {
                return hljs.highlight(str, { language: lang }).value;
            } catch (e) {}
        }
        return ''; // 无高亮返回空
    }
}

const mdPlugins: PluginSimple[] = [
    markdownItKatex as unknown as PluginSimple
]

function toggleEllipsis(uuid: string) {
  const selection = window.getSelection()
  // 用户选中了文字，就不切换
  if (selection && !selection.isCollapsed) {
    return
  }
  const log = logs.value.find(item => item.uuid === uuid)
  const computedLog = computedLogs.value.find(item => item.uuid === uuid)
  if (log && computedLog) {
    log.ellipsis = !computedLog.ellipsis
  }
}



async function handleLogsScroll(event:Event){
    // 滚动条位置
    const scrollTop = (event.target as HTMLElement)?.scrollTop;
    // 元素的总内容高度
    const scrollHeight = (event.target as HTMLElement)?.scrollHeight;
    if(scrollTop == 0){
        const lastScrollHeight = scrollHeight;
        await loadPreLogs();
        requestAnimationFrame(()=>{
            (event.target as HTMLElement)?.scrollTo({
                top: (event.target as HTMLElement)?.scrollHeight-lastScrollHeight,
            })
        })
    }
}    

onUpdated(()=>{
    const paddingDiv = paddingDivRef.value as unknown as HTMLDivElement;
    if(paddingDiv?.offsetHeight > 0){
        let addedHeight = (((logContainerViewRef.value as unknown as HTMLDivElement)?.scrollHeight as number) - msgCtnPreScrollHeightRef);
        if(paddingDiv?.offsetHeight - addedHeight <=0 ){
             paddingDiv.style.height = '0px';
        }else{
             paddingDiv.style.height = (paddingDiv.offsetHeight - addedHeight) + 'px';
        }
        msgCtnPreScrollHeightRef = ((logContainerViewRef.value as unknown as HTMLDivElement)?.scrollHeight as number);
    }
})


const isThinkingStarted = ref(false)


function handleThinkingIndicator(thinking:boolean){
    isThinkingStarted.value = thinking;
}
    
onMounted(async()=>{
   if(!props.sessionId || props.sessionId.trim() == ''){
       return;
   }
   let mountLoaded = false
   connectToSocketIO(props.workspacePath,props.sessionId,async()=>{
        if(mountLoaded){
            return
        }
        mountLoaded = true
        const newSessionTitle = props.newSession?.message.content
        if(newSessionTitle && newSessionTitle.trim() != ''){
            setTimeout(()=>{
                const usedModel = localStorage.getItem("usedModel") || "deepseek-flash"
                sendSocket(newSessionTitle,true,usedModel,props.newSession?.message.attachments || []); 
            },400)
            props.newSession.message.content = "";
        }
        // msgCtnInitHeightRef = ((logContainerViewRef.value as any)?.offsetHeight as number);
        await loadPreLogs();
        (logContainerViewRef.value as any)?.scrollTo({
            top: (logContainerViewRef.value as any)?.scrollHeight
        })
   });
   
   chatClient.on("thinking",handleThinkingIndicator)
})

onUnmounted(()=>{
    disconnectSocketIO();
    chatClient.off("thinking",handleThinkingIndicator)
})

function sendSocket(userEnter:string,useTk:boolean,model:string,referedFiles:{ path: string,name:string,type:string }[]){
    console.log({userEnter,useTk,model})
    if(userEnter == '' ){
        return
    }
    setTimeout(()=>{
        const msgContainer = logContainerViewRef?.value as unknown as HTMLElement;
        const paddingDiv = paddingDivRef?.value as unknown as HTMLElement;
        const itemAll = msgContainer.querySelectorAll(".log-item");
        const lastItem = itemAll[itemAll.length - 1] as HTMLElement;
        // paddingDiv.style.height = (msgCtnInitHeightRef-lastItem.offsetHeight-parseFloat(lastItem.style.marginBottom)-55)+'px';
        paddingDiv.style.height = (((logContainerViewRef.value as any)?.offsetHeight as number)-lastItem.offsetHeight-parseFloat(lastItem.style.marginBottom)-45)+'px';
        lastItem?.scrollIntoView({
              behavior: 'smooth',
              block: 'start' // 这会确保元素被滚动到容器的顶部
        });
        msgCtnPreScrollHeightRef = (msgContainer?.scrollHeight as number);    
     },0)

    const msg = {
        uuid:utils.getUUID(),
        from:"client",
        content:userEnter,
        complete:true,
        id:0,
        useTk,
        model,
        agentMode:"NORMAL",
        attachments:referedFiles
    }
    logs.value = [...logs.value,msg]
    userEnter = ""
    sendToSocketIO(msg)
}

watch(darkTheme,(value)=>{
    darkTheme.value = value
    if(value){
        document.body.classList.remove("light-mode")
        document.body.classList.add("dark-mode")
    }else{
        document.body.classList.remove("dark-mode")
        document.body.classList.add("light-mode")
    }
})

</script>



<style>
    .changeThemeCtn .ant-switch-checked{
        background: var(--user-msg-bg);
    }
    .markdown_container {

        .katex {
            white-space: normal;
        }

        a {
            color: #9494ed;
        }

        pre {
            overflow: auto;
            padding-bottom: 0.7rem;
            scrollbar-width: none;
        }

        pre::-webkit-scrollbar {
           display: none; 
        }

        pre:has(code.language-json) {
            padding: 0px;
            margin: 0px;
            line-height: initial;
            background:#3c3c3c;
            border-radius: 6px;
            padding-top:5px;
            padding-bottom: 5px;
            padding-left: 10px;
            padding-right: 10px;
            margin-bottom: 5px;
        }

        pre:has(code.language-log) {
            padding: 10px;
            background: var(--user-msg-bg);
            border-radius: 15px;
            white-space: normal;
            font-size: small;
        }

        pre:has(code.language-thinking) {
            padding: 10px;
            background: var(--user-msg-bg);
            border-radius: 15px;
            white-space: nowrap;
            font-size: small;
        }

        p code {
            /* color: #7ea82b; */
            text-decoration: underline;
        }

        code {
            word-break: break-word;
        }

        code.language-json_tool_result{
            display: none;
        }

        table {
            background: var(--user-msg-bg);
            border-radius: 0.7rem;
            padding: 0.5rem;
            /* 合并单元格边框 */
            border-collapse: collapse;
        }

        table th,td {
            text-align: left;
            padding: 0.7rem;
            word-break: break-all; 
        }

        table thead,tr {
            vertical-align: top;
        }

        li table {
            margin-top: 0.8rem;
            margin-bottom: 0.8rem;
        }

        ul,ol {
            padding-left: 1.15rem;
        }

        p {
            white-space: normal;
            overflow: hidden; /* 隐藏可能溢出的部分 */
        }

        .model-type{
            background: var(--user-msg-bg);
            font-size: 0.5rem;
            padding: 0.1rem 0.4rem;
            padding-bottom: 0.2rem;
            border-radius: 10px;
        }

        .source_link_div{
            font-size: 0.8rem;
            display: inline;
        }

        .source_link{
            cursor: pointer;
            text-decoration: underline;
            margin-right: 0.4rem;
        }

        .language-json {
            white-space: nowrap;
            font-size: small;
        }

        blockquote {
            position: relative;
            margin: 0;
            margin-left: 5px;
            padding-left: 10px;
        }

        blockquote::before {
            content: "";
            position: absolute;
            left: 0;
            top: 6px;
            bottom: 5px;
            width: 3px;
            border-radius: 3px;
            background: #718096;
        }
    }

    .ellipsis{
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 8;
        overflow: hidden;
    }
</style>