import { io, type Socket } from "socket.io-client";
import { agentSocketUrl } from "./pro-config";
import utils from "./utils";


type EventName = "connected" | "disconnect" | "error" | "message" | "terminal" | "chat:usage" | "upgrade" | "thinking" | "runtime:notice" | "session:list:updated"
    

export default class SocketClient{
    private socket:Socket|null = null;
    private ws_fetch_promises:Map<string,{resolve:Function,reject:Function,timer:any}> = new Map();

    public connect(namespace:string,query?:object){
        this.socket = io(`${agentSocketUrl}/${namespace}`,
                                { 
                                    transports: ['websocket'],
                                    forceNew:true,
                                    query:query?query:{}
                                }
                        );

        this.socket.on('fetchResponse', (res:{requestId:string,data:any})=> {
            this.ws_fetch_promises.get(res.requestId)?.resolve(res.data);
            this.ws_fetch_promises.delete(res.requestId);
        });
    }

    public async fetch(request:{method:string,params:any}):Promise<any>{
        const uuid = utils.getUUID();
        return new Promise((resolve,reject)=>{
            const timer = setTimeout(()=>{
                this.ws_fetch_promises.delete(uuid);
                reject("timeout");
            },1000*60*2);
            this.ws_fetch_promises.set(uuid,{resolve,reject,timer});
            this.socket?.emit("fetchRequest",{requestId:uuid,method:request.method,params:request.params});
        });
    }

        

    public disconnect(){
        this.socket?.disconnect();
    }


    public on(eventName: EventName, callback: (...args: any[]) => void) {
        this.socket?.on(eventName, callback);
    }

    public off(eventName: EventName, callback: (...args: any[]) => void) {
        this.socket?.off(eventName, callback);
    }

    public emit(eventName: EventName, ...args: any[]) {
        this.socket?.emit(eventName, ...args);
    }

}   