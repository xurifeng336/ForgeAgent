<template>
    <div style="display: flex;flex-direction: column;justify-content: space-between;height: 100%;"
         class="thinking_container">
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
        <div style="height: 100%;display: flex;justify-content: center;margin-top: 15%;">
            <VueMarkdown :source="emptyInfo" :options="mdOptions" :plugins="mdPlugins"/>
        </div>
        <div style="padding: 0px 5px;">
            <AssitantInput placeHolder="我是一个工作智能体，可以帮你写代码，做文档，回答问题。"
                    :canSend="logs.filter(item=>!item.complete).length==0"
                    :darkTheme="darkTheme"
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
import markdownItKatex from 'markdown-it-katex'
import 'katex/dist/katex.min.css'
import AssitantInput from '@/components/AssitantInput.vue';
import utils from '@/utils/utils';
import useAgentSession from '@/hooks/useAgentSession';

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
### Forge Agent 是一个面向工作区的智能开发助手，常用技能：

* 📁 **文件处理**：读取、编辑和管理工作区文件，支持代码、Markdown 及常见 Office 文档。
* 🖼️ **图片理解**：识别图片中的文字、代码、表格、图表和视觉内容。
* 💻 **终端操作**：执行命令、运行程序、安装依赖和处理开发环境。
* 📝 **代码开发**：创建、修改、分析和调试项目代码。
* 🔧 **工具扩展**：支持 MCP、Skills 等扩展能力。
* 👀 **文件预览**：支持代码、Markdown、图片、音频及 HTML 等内容预览。

你可以直接告诉我你想完成什么，我会根据当前工作区选择合适的工具完成任务。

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

const mdPlugins = [
  markdownItKatex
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

<style>
    .changeThemeCtn .ant-switch-checked{
        background: var(--user-msg-bg);
    }
    .thinking_container {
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
        }

        pre:has(code.language-log) {
            padding: 10px;
            background: var(--user-msg-bg);
            border-radius: 15px;
            white-space: normal;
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
    
   
</style>