<template>
    <div style="display: flex;flex-direction: column;justify-content: space-between;height: 100%;"
         class="markdown_container">
        <div style="flex: 1;padding: 0rem 0.8rem;overflow: auto;margin-top: 0.1rem;padding-top: 0.5rem;"
             ref="logContainerViewRef">
             <div v-for="log in mapLogs" style="margin-bottom: 2rem;" class="log-item">
                <a-spin v-if="!log.complete" style="margin-bottom: 4px;" size="small"/>
                <VueMarkdown :source="log.content" v-if="log.from == 'server'" :options="mdOptions" :plugins="mdPlugins"/>
                <div v-if="log.from == 'client'" style="display: flex;justify-content: flex-end;">
                   <div style="max-width: 60%;
                               word-break: break-word;
                               background: var(--user-msg-bg);
                               border-radius: 1.5rem;
                               border-top-right-radius: 0.2rem;
                               padding:0.7rem 1.2rem;">{{ log.content }}</div> 
                </div>
             </div>
            <div ref="paddingDivRef" style="width: 100%;"></div>
            
        </div>
        <div style="height: 100%;
                    display: flex;
                    flex-direction: column;
                    justify-content: safe center;
                    padding: 0px 10px;
                    overflow: auto;">
            <VueMarkdown :source="emptyInfo" :options="mdOptions" :plugins="mdPlugins"/>
        </div>
        <div style="padding: 0px 5px;margin-block: auto;">
            <AssitantInput placeHolder="问问 ForgeAgent"
                    :canSend="logs.filter(item=>!item.complete).length==0"
                    :darkTheme="darkTheme"
                    style=""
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
import { ref ,onMounted, computed,onUpdated, onUnmounted, watch} from 'vue'
import VueMarkdown from 'vue-markdown-render';
import hljs from 'highlight.js';
import 'highlight.js/styles/monokai.css'; // 导入高亮主题
import markdownItKatex from '@traptitech/markdown-it-katex'
import 'katex/dist/katex.min.css'
import AssitantInput from '@/components/AssitantInput.vue';
import utils from '@/utils/utils';
import useAgentSession from '@/hooks/useAgentSession';
import type { PluginSimple } from 'markdown-it';

const emit = defineEmits<
{
    "onNewSession":[sessionId:string,message:{
                                            uuid:string,
                                            content:string,
                                            from:string,
                                            model:string,
                                            agentMode:string,
                                            complete:boolean,
                                            attachments?:{name:string,path:string,type:string}[]
                                        }
                  ]
}
>()



const emptyInfo = ref(`
**ForgeAgent 是一个面向工作区的智能开发助手，集文件处理、内容创作、代码开发与智能协作于一体。**

**常用技能：**

* 📁 **文件管理**：读取、创建、编辑、移动和管理工作区文件，支持代码及常见文档格式。
* 👀 **文件预览**：支持代码、Markdown、Word、Excel、PowerPoint、PDF、图片、音视频及 HTML 等内容预览。
* 📄 **Office 文档创作**：生成和编辑 Word、Excel、PowerPoint 文档。
* 🖼️ **图片理解与生成**：理解图片中的场景、对象及视觉信息，支持根据文字描述生成图片。
* 🎬 **视频创作**：根据文字描述生成动画短视频。
* 💻 **终端与代码开发**：执行命令、运行程序、安装依赖，创建、修改和调试项目代码。
* 🤖 **多 Agent 协作**：创建多个子 Agent，分配任务并行处理复杂工作。
* ⏰ **定时任务**：通过自然语言创建和管理自动执行任务。
* 🔧 **能力扩展**：支持 MCP、Skills 等扩展机制，灵活接入外部工具和专业能力。

你可以直接告诉我你想完成什么，我会根据当前工作区选择合适的工具完成任务。

<br>
<br>
<br>
<br>

`)

const {logs} = useAgentSession()
const logContainerViewRef = ref(null);
const paddingDivRef = ref(null)

let showSourceMd = ref(false)
let sourceMdTitle = ref("")
let msgCtnPreScrollHeightRef = 0
let sourceMdContent = ref("")

let sourceMdDrawerStyle = ref({
    width:utils.isMobile()?'100vw':'40vw',
    height:utils.isMobile()?"85vh":'100vh'
})


let darkTheme = ref(document.body.classList.contains("dark-mode"));

const mapLogs = computed(()=>{
    console.log("---------------")
    return logs.value.map(log=>({ ...log,
                           content:log.content.replaceAll("**Action:**  \n```json\n[]\n```","")
                                            //.replaceAll("**Thought:**","\n\n**思考:**  ")
                                              .replaceAll("**Thought:**","\n\n\n\n")
                                              .replaceAll("Thought:","\n\n\n\n")

                                              .replaceAll("<Action_Call>","\n```json\n")
                                              .replaceAll("</Action_Call>","\n```\n")

                                              .replaceAll("<Tool_Result>","\n```json_tool_result\n")
                                              .replaceAll("</Tool_Result>","\n```\n")

                                              .replaceAll("```text","```log")
                                              
                                              .replaceAll("```\n\n\n\n---","```\n\n")

                                              .replaceAll("**Action:**","\n\n\n\n")
                                              .replaceAll("Action:\n","\n\n\n\n")
                                              .replaceAll("]\n```","]\n```\n\n")
                                              .replaceAll("}\n```","}\n```\n\n")
                                              
                                              .replaceAll("**Response:**","\n\n**结果:**  ")
                                              .replaceAll("Response:","\n\n**结果:**  ")
                                              .replace(/\*\*Observation:\*\*\n\[.*?\]/,"") //**Observation:**\n[无工具调用，因此无Observation]
                                              .replaceAll("**Observation:**","")  
                                              .replaceAll("Observation:", "")                                
                                              .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                         }));
})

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
    
onMounted(async()=>{
//    if(!props.sessionId || props.sessionId.trim() == ''){
//        return;
//    }
//    connectToSocketIO(props.sessionId);
//    msgCtnInitHeightRef = ((logContainerViewRef.value as any)?.offsetHeight as number);
//    setTimeout(async()=>{
//        await loadPreLogs(props.sessionId);
//        (logContainerViewRef.value as any)?.scrollTo({
//             top: (logContainerViewRef.value as any)?.scrollHeight
//        })
//    },200)
})

onUnmounted(()=>{
    // disconnectSocketIO();
})

function sendSocket(userEnter:string,useTk:boolean,model:string,referedFiles:{ path: string,name:string,type:string }[]){
    console.log({userEnter,useTk,model})
    if(userEnter == '' ){
        return
    }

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

    emit('onNewSession',utils.getUUID(),msg)
    // setTimeout(()=>{
    //     const msgContainer = logContainerViewRef?.value as unknown as HTMLElement;
    //     const paddingDiv = paddingDivRef?.value as unknown as HTMLElement;
    //     const itemAll = msgContainer.querySelectorAll(".log-item");
    //     const lastItem = itemAll[itemAll.length - 1] as HTMLElement;
    //     paddingDiv.style.height = (msgCtnInitHeightRef-lastItem.offsetHeight-parseFloat(lastItem.style.marginBottom)-40)+'px';
    //     lastItem?.scrollIntoView({
    //           behavior: 'smooth',
    //           block: 'start' // 这会确保元素被滚动到容器的顶部
    //     });
    //     msgCtnPreScrollHeightRef = (msgContainer?.scrollHeight as number);    
    //  },0)

    // const msg = {
    //     uuid:utils.getUUID(),
    //     from:"client",
    //     content:userEnter,
    //     complete:true,
    //     id:0,
    //     useTk,
    //     model,
    //     agentMode:"NORMAL",
    // }
    // logs.value = [...logs.value,msg]
    // userEnter = ""
    // sendToSocketIO(msg)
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
