<template>
    <div style="display: flex;flex-direction: column;height: 100%;min-height: 0;">
        <div style="padding: 5px 15px;border-bottom: 2px solid #303030;
                    min-height: 0;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;">
            <span  style="color: #8b5cd2;
                          font-size: small;
                          font-weight: bold;
                          cursor: pointer;">
              历史会话
            </span>
            <n-button size="tiny" round color="#8b5cd2" ghost
                          @click="prepareNewSession">
                    <span style="font-size: 10px;">+ 新建</span>
            </n-button>
        </div>
        <div style="padding: 8px 5px;overflow: auto;flex: 1;min-height: 0;height: 100%;padding-bottom: 0px;">
            <div v-for="session in sessions" 
                 :class="session.selected ? 'session_item selected' : 'session_item' "
                 @contextmenu="onContextMenu($event,session)"
                 :style="{
                            display: 'flex',
                            justifyContent: 'space-between',
                            paddingLeft: (session as any).child ? '22px' : 'none',
                            alignItems: 'center'
                         }"
                 :key="session.sessionId"
                 @click="onSessionClick(session.sessionId)">
                <span v-if="!session.editing"
                      style="white-space: nowrap;
                             overflow: hidden;
                             font-size: 14px;
                             width: 100%;
                             user-select: none;
                             text-overflow: ellipsis;
                                            ">
                      {{session.sessionTitle}}

                      <div style="font-size: 10px;color: #ababab;" v-if="(session as any).task">
                        定时任务 | 触发 : {{ (session as any).task.cron }} | {{ (session as any).task.status === "open" ? "运行中" : "已暂停" }}
                      </div>
                </span>
                <a-input v-else v-model:value="session.sessionTitle"
                                :ref="el => setTitleInputRef(el, session.sessionId)"
                                size="small"
                                @blur="updateSessionTitle(session.sessionId,session.sessionTitle)"
                                @keyup.enter="updateSessionTitle(session.sessionId,session.sessionTitle)"
                                />
                <a-spin :indicator="indicator" 
                        v-if="session.agentStatus === 'running'"
                        size="small" 
                        style="margin-left: 5px;display: inline-flex;"/>
            </div>
        </div>
        <div style="height: 12px;">

        </div>
    </div>
</template>

<script setup lang="ts">
import type SocketClient from '@/utils/socket-client';
import { onMounted,onBeforeUnmount, ref, nextTick, watch } from 'vue';
import ContextMenu from '@imengyu/vue3-context-menu'
import '@imengyu/vue3-context-menu/lib/vue3-context-menu.css'
import { h } from 'vue';
import SvgIcon from './svg-icon.vue'
import { useModal,NButton,useMessage  } from 'naive-ui'
import { Loading3QuartersOutlined } from '@ant-design/icons-vue';
const indicator = h('span', {
    style: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '12px',
        height: '12px',
    }
}, [
    h(Loading3QuartersOutlined, {
        spin: true,
        style: {
            color: '#c8bac7',
            animationDuration: '2s',
            fontSize: '10px',
        }
    })
]);
const modal = useModal()

const message = useMessage()

type Session = {
    sessionId:string,
    sessionTitle:string,
    editing:boolean,
    selected:boolean,
    agentStatus?:"idle" | "running" | "done"
 }

function onContextMenu(e: MouseEvent, session: Session) {
    e.preventDefault()
    ContextMenu.showContextMenu({
        x: e.x,
        y: e.y,
        theme: 'default dark',
        items: [
            
            {
                label: '重命名',
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 32 32"><path d="M2 26h28v2H2z" fill="currentColor"></path><path d="M25.4 9c.8-.8.8-2 0-2.8l-3.6-3.6c-.8-.8-2-.8-2.8 0l-15 15V24h6.4l15-15zm-5-5L24 7.6l-3 3L17.4 7l3-3zM6 22v-3.6l10-10l3.6 3.6l-10 10H6z" fill="currentColor"></path></svg>`
                }) ,
                onClick: async() => {
                    session.editing = true;
                     await nextTick()
                     titleInputRefs.get(session.sessionId)?.focus()
                },
                divided:true,
            },
            {
                label: '删除',
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 28 28"><g fill="none"><path d="M14 2.25a3.75 3.75 0 0 1 3.745 3.55l.005.2h5.5a.75.75 0 0 1 .102 1.493l-.102.007h-1.059l-1.22 15.053A3.75 3.75 0 0 1 17.233 26h-6.466a3.75 3.75 0 0 1-3.738-3.447L5.808 7.5H4.75a.75.75 0 0 1-.743-.648L4 6.75a.75.75 0 0 1 .648-.743L4.75 6h5.5A3.75 3.75 0 0 1 14 2.25zm6.687 5.25H7.313l1.211 14.932a2.25 2.25 0 0 0 2.243 2.068h6.466a2.25 2.25 0 0 0 2.243-2.068L20.686 7.5zm-8.937 3.75a.75.75 0 0 1 .743.648L12.5 12v8a.75.75 0 0 1-1.493.102L11 20v-8a.75.75 0 0 1 .75-.75zm4.5 0a.75.75 0 0 1 .743.648L17 12v8a.75.75 0 0 1-1.493.102L15.5 20v-8a.75.75 0 0 1 .75-.75zM14 3.75a2.25 2.25 0 0 0-2.245 2.096L11.75 6h4.5l-.005-.154A2.25 2.25 0 0 0 14 3.75z" fill="currentColor"></path></g></svg>`
                }) ,
                onClick: () => {
                    if((session as any).child){
                        message.info("子 Agent 由主 Agent 管理，暂不支持单独删除。")
                        return;
                    }
                    targetSession.value = session
                    const m = modal.create({
                        preset: 'card',
                        title: '确定要删除吗 ?',
                        style: {
                            width: '270px',
                            background: '#242424',
                            borderRadius: '10px',
                            boxShadow: 'none',
                        },
                        footer: () =>
                            h(NButton, { type: 'primary',
                                         size: 'small', 
                                         color:"#4c2f2e",
                                         round:true, 
                                         focusable:false,
                                         style:{
                                            color:"#f76562"
                                         },
                                         onClick: async() => {
                                            m.destroy()
                                            await deleteSession(session)
                                         } 
                                       }, 
                              () => '确认删除'
                            )
                        }
                    )
                },
            },
        ]
    })
}



const emit = defineEmits<
    {
        "selected": [sessionId:string]
    }
>()

function onSessionClick(sessionId:string){
    sessions.value.forEach(session=>{
        session.selected = session.sessionId == sessionId
    })
    emit("selected",sessionId)
}



function prepareNewSession(){
     sessions.value.forEach(session=>session.selected = false)
     emit("selected","")
}

const titleInputRefs = new Map<string, any>()

function setTitleInputRef(el: any, sessionId: string) {
  if (el) {
    titleInputRefs.set(sessionId, el)
  } else {
    titleInputRefs.delete(sessionId)
  }
}


async function deleteSession(session:Session){
    console.log("delete sessionId:",session.sessionId," seleceted:",session.selected)
    if(session.selected){
        prepareNewSession();
    }else if((session as any).childAgentSessionIds && (session as any).childAgentSessionIds.length > 0){
        // 删除父 agent ，如果子 agent 当前选中，则清理选中状态
        const currentSelected = sessions.value.filter(session=>session.selected)[0]
        if(currentSelected && (session as any).childAgentSessionIds.includes(currentSelected.sessionId)){
            prepareNewSession();
        }
    }
    await props.spaceClient.fetch({
                            method:"session_delete",
                            params:{sessionId:session.sessionId}
                        })
    await listSessions()

}


const updateSessionTitle = async(sessionId:string,title:string)=>{
    sessions.value.filter(session=>session.sessionId == sessionId)[0].editing = false
    await props.spaceClient.fetch({
        method:"set_session_title",
        params:{sessionId,newTitle:title}
    })
}

const props = defineProps<{
    spaceClient:SocketClient,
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

const sessions = ref<Session[]>([])

const targetSession = ref<Session|null>(null)

async function listSessions(){
     const sList = await props.spaceClient.fetch({
        method:"his_sessions",
        params:{}
    })
    const sSessionId = localStorage.getItem(props.workspacePath + "_selectedSession") || ""
    sessions.value = sList.flatMap((s:any)=>{
                        return (s.childAgents && s.childAgents.length > 0)
                                ? [
                                    {...s,sessionTitle:"↳ "+s.sessionTitle,
                                          childAgentSessionIds:s.childAgents.map((c:any)=>c.sessionId),
                                    },
                                    ...s.childAgents.map((child:any) => ({
                                        ...child,
                                        child: true,
                                        parentSessionId: s.sessionId,
                                        sessionTitle:"• "+child.sessionTitle
                                    }))
                                ]
                                : [s]
                        })
    sessions.value
            .forEach(session=>session.selected = session.sessionId == sSessionId)
}

let sessionListTimer:any = null;

onMounted(async()=>{
    setTimeout(async()=>{
        await listSessions()
        // 每隔30秒，拉取一次 sessionList
        sessionListTimer = setInterval(async() => {
            await listSessions()
        }, 1000*30);

        // 服务器主动通知客户端更新 session list
        props.spaceClient.on("session:list:updated",async()=>{
            // console.log("session:list:updated.............................."+Date.now())
            await listSessions()
        })
    },100)  
})

onBeforeUnmount(()=>{
    if(sessionListTimer){
        console.log("清理 sessionList timer ...")
        clearInterval(sessionListTimer);
        sessionListTimer = null;
    }
})

watch(
    () => props.newSession,
    (newSession) => {
        if(newSession){
            sessions.value = [{
                sessionId:newSession.sessionId,
                sessionTitle:newSession.message.content,
                editing:false,
                selected:true
            },...sessions.value]
        }
    }
)
</script>

<style scoped>

.session_item{
    padding: 5px 10px;
    cursor: pointer;
    margin-bottom: 1px;
}
.session_item:hover{
   background-color: #303030; 
   border-radius: 6px;
   
}
.session_item.selected{
   background-color: #303030; 
   border-radius: 6px;
}

</style>