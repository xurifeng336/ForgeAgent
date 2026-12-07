import {computed, ref} from 'vue'
import SocketClient from '@/utils/socket-client';
import {eventBus} from '@/pages/agent/event/event-bus';
import { useMessage } from 'naive-ui';


export default function(){

    const message = useMessage();

    let logs = ref<{id:number,
                    uuid:string,
                    content:string,
                    from:string,
                    complete:boolean,
                    ellipsis?:boolean
                    attachments?:{path:string,name:string,type:string}[]
                   }[]>([])

    let computedLogs = computed(() => logs.value.map(log=>({...log,
                                                            content:log.content.replace(/<content_released>(.*?)<\/content_released>/g,
                                                                                        "<>内容已释放，正在获取完整历史内容</>"),
                                                            ellipsis:log.ellipsis ?? true
                                                           })))
    
    let socket:SocketClient = new SocketClient();
    let hisLoaded = false;

    async function loadPreLogs(){
       if(hisLoaded)  return
       const res = await socket.fetch({method:"his_messages",params:{}});
       const uuids = logs.value.map(log=>log.uuid);
       logs.value = [...res?.filter((dt:any)=>!uuids.includes(dt.uuid)), ...logs.value];
    }

    async function connectToSocketIO(workspacePath:string, sessionId:string,onConnect?:Function){
        socket.connect("chat",{
           workspacePath,
           sessionId
        })
        socket.on('connected', ()=>{
          console.log('连接到session会话');
          const usageInfo = localStorage.getItem("chat-usage:"+sessionId);
          if(usageInfo){
            eventBus.emit("chat:usage",usageInfo);
          }
          onConnect?.();
        });

        //收到指令消息
        socket.on('message', (res: any) => {
          const message = logs.value.find(item=>item.uuid == res.uuid);
          if(message){
            message.content += res.content
            message.complete = res.complete
          }else{
            logs.value = [...logs.value,res];
          }
        });

        socket.on("chat:usage",(res:{total_tokens:number,contextWindow:number})=>{
           const usageInfo = "上下文：" + (res.total_tokens/ 1000).toFixed(1) +"k / " + res.contextWindow + "k";
           localStorage.setItem("chat-usage:"+sessionId,usageInfo);
           eventBus.emit("chat:usage",usageInfo);
        });

        socket.on('runtime:notice', (res: {message:string}) => {
           message.info(res.message)
        });

        socket.on('disconnect', function() {
          console.log('从session会话断开');
        });
        
    }

    async function sendToSocketIO(msg:{uuid:string,content:string,from:string,complete:boolean}){
      socket?.emit("message",msg)
    }

    async function disconnectSocketIO(){
      socket?.disconnect();
    }

    return {logs,computedLogs,chatClient:socket,loadPreLogs,connectToSocketIO,disconnectSocketIO,sendToSocketIO}
}