<template>
    <div style="display: flex;flex-direction: column;height: 100vh;">
        <div style="height: 50px; 
                    border-bottom: 2px solid #2d2d30;
                    display: flex; 
                    padding-left: 20px;
                    padding-right: 14px;
                    justify-content: space-between; 
                    align-items: center;">
                    
            <div style="display: flex;align-items: center;">
                <span class="brand"><span class="brand-logo">F</span><span class="brand-name">ForgeAgent</span></span>
                <div style="display: flex;
                            align-items: center;
                            margin-left: 20px;
                            margin-top: 2px;"
                     v-if="hasUpgrade">
                    <n-button size="tiny" 
                              ghost  
                              text
                              @click="agentIndexRef?.installUpgrade()"
                              color="#7c60f4">「 有新的安装包，点击更新！」</n-button>
                </div>
            </div>
            
            <div style="display: flex;justify-content: center;align-items: center;">
                <div class="workspace_info"  
                     style="margin-right: 20px;" 
                    @click="()=>showHisWorkspaceModal = true">
                        <span >工作目录：{{ currentWorkspace?currentWorkspace.name:'暂无' }}</span>
                        <span style="margin-left: 15px;text-align: center;
                                    display: flex;
                                    transform: scale(1.4);
                                    padding-bottom: 1px;">
                            <n-icon>
                                <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 16 16"><g fill="none"><path d="M5.146 8.854l2.5 2.5a.5.5 0 0 0 .708 0l2.5-2.5a.5.5 0 0 0-.708-.708L8.5 9.793V5a.5.5 0 0 0-1 0v4.793L5.854 8.146a.5.5 0 1 0-.708.708zM8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zM2 8a6 6 0 1 0 12 0A6 6 0 0 0 2 8z" fill="currentColor"></path></g></svg>
                            </n-icon>
                        </span>
                </div>
                <button style="display: flex;justify-content: center;align-items: center;padding: 1px 2px;cursor: pointer;"
                        @click="()=>showSettings = true">
                    <n-icon size="16px">
                        <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><g fill="none"><path d="M12.013 2.25c.734.008 1.465.093 2.181.253a.75.75 0 0 1 .582.649l.17 1.527a1.384 1.384 0 0 0 1.928 1.116l1.4-.615a.75.75 0 0 1 .85.174a9.793 9.793 0 0 1 2.204 3.792a.75.75 0 0 1-.271.825l-1.242.916a1.38 1.38 0 0 0 .001 2.226l1.243.915a.75.75 0 0 1 .271.826a9.798 9.798 0 0 1-2.203 3.792a.75.75 0 0 1-.849.175l-1.406-.617a1.38 1.38 0 0 0-1.927 1.114l-.169 1.526a.75.75 0 0 1-.572.647a9.518 9.518 0 0 1-4.405 0a.75.75 0 0 1-.572-.647l-.17-1.524a1.382 1.382 0 0 0-1.924-1.11l-1.407.616a.75.75 0 0 1-.849-.175a9.798 9.798 0 0 1-2.203-3.796a.75.75 0 0 1 .271-.826l1.244-.916a1.38 1.38 0 0 0 0-2.226l-1.243-.914a.75.75 0 0 1-.272-.826a9.793 9.793 0 0 1 2.205-3.792a.75.75 0 0 1 .849-.174l1.4.615a1.387 1.387 0 0 0 1.93-1.118l.17-1.526a.75.75 0 0 1 .583-.65c.718-.159 1.45-.243 2.202-.252zm0 1.5a9.135 9.135 0 0 0-1.355.117l-.109.977A2.886 2.886 0 0 1 6.525 7.17l-.898-.394a8.293 8.293 0 0 0-1.348 2.317l.798.587a2.881 2.881 0 0 1 0 4.643l-.798.588c.32.842.775 1.626 1.347 2.322l.906-.397a2.882 2.882 0 0 1 4.017 2.318l.108.984c.89.15 1.799.15 2.689 0l.108-.984a2.88 2.88 0 0 1 4.02-2.322l.904.396a8.299 8.299 0 0 0 1.347-2.318l-.798-.588a2.88 2.88 0 0 1 0-4.643l.796-.587a8.293 8.293 0 0 0-1.348-2.317l-.896.393a2.884 2.884 0 0 1-4.023-2.324l-.11-.976a8.99 8.99 0 0 0-1.333-.117zM12 8.25a3.75 3.75 0 1 1 0 7.5a3.75 3.75 0 0 1 0-7.5zm0 1.5a2.25 2.25 0 1 0 0 4.5a2.25 2.25 0 0 0 0-4.5z" fill="currentColor"></path></g></svg>
                    </n-icon>    
                </button>
            </div>
        </div>

        <div style="width: 100%; flex: 1; min-height: 0;">
           <AgentIndex v-if="dependencyInstalled && currentWorkspace" 
                       :workspace-path="currentWorkspace.path"
                       @on-upgrade="hasUpgrade=true"
                       ref="agentIndexRef"
                       :key="currentWorkspace.path"></AgentIndex>
           <div v-if="!currentWorkspace" style="display: flex;justify-content: center;align-items: center;height: 100%;">
              <span style="font-style: italic;
                           color: #989898;
                           font-size: large;
                           font-weight: bold;">请先选择工作目录 ~~~</span>
           </div>
        </div>
    </div>

    <n-modal
        v-model:show="showSettings"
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
            <SettingsIndex></SettingsIndex>      
      </div>
    </n-modal>

    <n-modal
        v-model:show="showHisWorkspaceModal"
        style="box-shadow: none !important;"
    >
      <div style="width: 600px;
                  height: 400px;
                  display: flex;
                  border-radius: 10px;
                  padding: 0px 0px;
                  padding-top: 0px;
                  background-color: var(--background-color);
                  flex-direction: column;">
        <div style="border-bottom: 2px solid #2d2d30;font-size: small;padding:8px 20px;padding-top:11px;">
           <span>历史工作目录</span>
        </div>
        <div style="overflow: auto;
                    padding: 10px 0px;
                    padding-top: 0px;
                    flex: 1;"
                    >
           <div v-for="space in hisWorkspaceList" class="his_workspace_item">
               <div style="display: flex;
                           flex: 1;
                           flex-direction: column;" 
                    @click="useWorkspace(space.path)">
                  <span style="font-size:15px">{{ space.name }} <span style="margin-left:15px;color:#9e76c6">{{ space.selected?'√':'' }}</span></span>
                  <span style="font-size: small">{{ space.path }}</span>
               </div>
               <div style="margin-left: 20px;">
                  <span style="display: flex;width: 30px;height: 30px;justify-content: center;align-items: center;"
                        @click="deleteHisworkspace(space.path)">
                    <n-icon>
                        <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><path d="M7 11v2h10v-2H7zm5-9C6.48 2 2 6.48 2 12s4.48 10 10 10s10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8s8 3.59 8 8s-3.59 8-8 8z" fill="currentColor"></path></svg>
                    </n-icon>
                  </span>
               </div>
           </div>
           <div style="display: flex;justify-content: center;align-items: center;height: 100%;width: 100%;"
                v-if="hisWorkspaceList.length == 0">
             <span style="font-size: small;color: #707072;font-weight: bold;font-style: italic;">暂无历史工作目录 ~~</span>
           </div>
        </div>
        <div style="border-top: 2px solid #2d2d30;padding: 10px 20px;">
            <n-button size="tiny" ghost color="#8b5cd2" @click="()=>{showHisWorkspaceModal=false;showFoderPickerModal=true}">打开新目录</n-button>
        </div>
      </div>
    </n-modal>

    <n-modal
        v-model:show="showFoderPickerModal"
        style="box-shadow: none !important;"
    >
      <div style="width: 600px;
                  height: 400px;
                  display: flex;
                  border-radius: 10px;
                  padding: 0px 0px;
                  padding-top: 0px;
                  background-color: var(--background-color);
                  flex-direction: column;">
         <DirectoryPicker @select="useWorkspace" initial-path="@default"/>
      </div>
    </n-modal>

    <n-modal
        :show="showInstalling"
        style="box-shadow: none !important;"
    >
        <n-progress type="circle" :percentage="installPercent">
            <span style="text-align: center">安装依赖中...</span>
        </n-progress>
    </n-modal>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue';
import DirectoryPicker from './viewer/directory-picker.vue';
const AgentIndex = defineAsyncComponent(() => import('./agent-index.vue'));
const SettingsIndex = defineAsyncComponent(() => import('./settings/settings-index.vue'));
import {agentHttpBaseUrl, serverMode} from "@/utils/pro-config";
import { useMessage} from 'naive-ui'


const showInstalling = ref(false)
const installPercent = ref(0)

const hasUpgrade = ref(false)

const message = useMessage()

const hisWorkspaceList = ref<{
    name:string,
    path:string,
    selected:boolean
}[]>([])

const agentIndexRef = ref<InstanceType<typeof AgentIndex>>()

const showSettings = ref(false)


hisWorkspaceList.value = JSON.parse(localStorage.getItem("::hisWorkspaceList") || "[]")

const currentWorkspace =  computed(()=>{

    const current =  hisWorkspaceList.value.find(w=>w.selected)
    if(current) return current;

    if(serverMode === "try"){
        console.log("体验端，默认返回<ForgeAgent测试>目录")
        return {
            name:"ForgeAgent测试",
            path:"/workspaces/ForgeAgent测试",
            selected:true
        }
    }
    return undefined;

})

console.log("currentWorkspace:",JSON.stringify(currentWorkspace.value))

function deleteHisworkspace(path:string){
    const hisStr = localStorage.getItem("::hisWorkspaceList") || "[]"
    const his = JSON.parse(hisStr)
    const index = his.findIndex((w:any)=>w.path == path)
    if(index != -1){
        his.splice(index,1)
        localStorage.setItem("::hisWorkspaceList",JSON.stringify(his))
        hisWorkspaceList.value = his
    }
}


function useWorkspace(path:string){
    if(!dependencyInstalled.value){
        message.info(installMessage, {
            duration: 1500,
        })
        return;
    }
    console.log("useWorkspace",path)
    showFoderPickerModal.value = false
    showHisWorkspaceModal.value = false
    const hisStr = localStorage.getItem("::hisWorkspaceList") || "[]"
    let his:any[] = JSON.parse(hisStr)
    his.forEach((w:any)=>{
        w.selected = false
    })
    const index = his.findIndex((w:any)=>w.path == path)
    if(index == -1){
        his = [{
            name: path.split(/[\\/]/).pop() || "",
            path,
            selected:true
        },...his]
        localStorage.setItem("::hisWorkspaceList",JSON.stringify(his))
        hisWorkspaceList.value = his
    }else{
        his[index].selected = true
        localStorage.setItem("::hisWorkspaceList",JSON.stringify(his))
        hisWorkspaceList.value = his
    }
}




 
const showHisWorkspaceModal = ref(false)
const showFoderPickerModal = ref(false)

const dependencyInstalled = ref(false)
let installMessage = "「 依赖安装中，请稍候 ~~~ 」"

async function installLevel1Dependency(){
    const dependencyItems = [
        {
        
            name:"python",
            version:"3.14.7",
            url:"https://oss.sjclass.com/20261016/10cb91e2-7adb-4f40-a6c1-e1aee447e9b3.zip"
        },{
        
            name:"nodejs",
            version:"24.22.0",
            url:"https://oss.sjclass.com/20261017/da0efdc9-4e6c-4d1b-93e0-0010735dceaa.zip"
        },{
        
            name:"uv",
            version:"0.13.1",
            url:"https://oss.sjclass.com/20261017/2cc896b7-652e-4a2d-90ff-593deca444f5.zip"
        }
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
            dependencyInstalled.value = true
            showInstalling.value = false
        }else{
            installMessage  = JSON.stringify(res.error || {})
        }
    }
}

onMounted(async()=>{
    const timer = setInterval(()=>{
       if(dependencyInstalled.value){
         clearInterval(timer)  
         return;
       }
       showInstalling.value = true
       if(installPercent.value >= 80){
         installPercent.value = 80;
       }else{
         installPercent.value = installPercent.value + 5;
         console.log("installPercent:",installPercent.value)
       }
    },2000)
   await installLevel1Dependency()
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

.workspace_info{
    border-radius: 8px;
    border: 1px solid #8b5cd2;
    font-size: 11px;
    color: #B393DE;
    padding: 3px 8px;
    display: flex;
    text-align: center;
    align-items: center;
    cursor: pointer;
}
.workspace_info:hover{
    opacity: 0.85;
}

.his_workspace_item{
    display: flex;
    justify-content: space-between; 
    padding: 5px 20px;
    align-items: center;
    border-bottom: 2px solid #2d2d30;
    cursor: pointer;
}

.his_workspace_item:hover{
    background: #303030;
}

</style>