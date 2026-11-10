<template>
    <div style="width: 100%;height: 100%;display: flex">
        <div style="height: 100%;width: 300px;display: flex;flex-direction: column;border-right: 1px solid #2d2d30;">
            <div style="padding-right: 7px;display: flex;flex-direction: column;flex: 1;overflow: hidden">
                <FolderUpload @onFiles="handleFiles" title="「 拖拽 Skill 文件夹到此处，添加新 Skill 」" description=""/>
                <n-progress type="line" 
                            :percentage="uploadPercent" 
                            :show-indicator="false" 
                            :height="3" 
                            v-if="uploadPercent > 0"
                            style="margin-top: 9px;"/>
                <div style="overflow: auto;flex: 1;display: flex;flex-direction: column;">
                    <div v-for="skill in skills"
                        :key="skill.id"
                        style="
                                background-color: #161616;
                                border-radius: 10px;
                                padding: 13px;
                                margin-top: 10px;
                                ">
                        <div style="font-size: small;display: flex;justify-content: space-between;align-items: center;" >
                            <div>
                               {{ skill.name }}
                            </div>
                            <div>
                                <n-switch size="small"  
                                          @update:value="()=>{
                                            skill.disabled = !skill.disabled;
                                            disableSkill(skill.id,skill.disabled)
                                        }" 
                                          checked-value="启用" 
                                          unchecked-value="禁用" 
                                          :value="skill.disabled ? '禁用' : '启用'"/>
                            </div>
                        </div> 
                        <div style="height: 1px;background-color: #2d2d30;margin:8px 0px"></div>
                        <div style="font-size: small; display: -webkit-box; -webkit-box-orient: vertical;-webkit-line-clamp: 3;overflow: hidden;padding-top:5px">
                            {{ skill.description }}
                        </div>  
                       <div style="margin-top: 15px;border-top: 1px solid #2d2d30;">
                            <div style="display: flex;justify-content: space-between;align-items: center;margin-top: 15px;margin-bottom: 8px;">
                                <span style="font-size: small;color:#556161;">环境变量:</span>
                                <div style="display: flex;justify-content: space-between;font-size: 17px;align-items: center;color:#556161;">
                                    <n-icon style="cursor: pointer;" v-if="!skill.envEditing" @click="skill.envEditing=true">
                                      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 32 32"><path d="M2 26h28v2H2z" fill="currentColor"></path><path d="M25.4 9c.8-.8.8-2 0-2.8l-3.6-3.6c-.8-.8-2-.8-2.8 0l-15 15V24h6.4l15-15zm-5-5L24 7.6l-3 3L17.4 7l3-3zM6 22v-3.6l10-10l3.6 3.6l-10 10H6z" fill="currentColor"></path></svg>
                                    </n-icon>
                                    <n-icon style="cursor: pointer;" v-if="skill.envEditing" @click="skill.envEditing=false;listSkills()">
                                      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><path d="M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10s10-4.47 10-10S17.53 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8s8 3.59 8 8s-3.59 8-8 8zm3.59-13L12 10.59L8.41 7L7 8.41L10.59 12L7 15.59L8.41 17L12 13.41L15.59 17L17 15.59L13.41 12L17 8.41z" fill="currentColor"></path></svg>    
                                    </n-icon>
                                    <n-icon style="cursor: pointer;margin-left: 10px;" v-if="skill.envEditing" @click="updateSkillEnv(skill)">
                                      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><path d="M20.13 5.41L18.72 4l-9.19 9.19l-4.25-4.24l-1.41 1.41l5.66 5.66zM5 18h14v2H5z" fill="currentColor"></path></svg>   
                                    </n-icon>
                                </div>
                            </div>
                            <n-dynamic-input
                                preset="pair"
                                v-model:value="skill.envModel"
                                :disabled="!skill.envEditing"
                                key-placeholder="key"
                                value-placeholder="value"
                            >
                                <template #create-button-default>
                                    添加
                                </template>
                            </n-dynamic-input> 
                        </div>  
                        <div style="display: flex;justify-content: space-between;align-items: center;margin-top: 15px">
                            <n-button text size="tiny" @click="deleteSkill(skill.id)">删除</n-button>
                            <n-button text size="tiny" @click="loadSkillFiles(skill)">查看</n-button>
                        </div>
                    </div>
                    <div v-if="skills.length == 0" style="width: 100%;height: 100%;display: flex;
                                                            justify-content: center;
                                                            font-size: small;
                                                            flex:1;
                                                            align-items: center;">
                        暂无 skill 内容
                    </div>
                </div>
            </div>
        </div>
        <div style="flex: 1;height: 100%;overflow: auto;display: flex;flex-direction: column">
            <div style="width: 100%;
                        height: 100%;
                        display: flex;
                        justify-content: center;
                        font-size: small;
                        align-items: center;"
                 v-if="skillToFils == null">
                <span style="font-size: small">skill 内容不会写入系统提示词，当聊天内容和 skill 相关时才会动态加载 skill 内容 。</span>
            </div>

            <div v-if="skillToFils != null && spaceClient != null" style="height: 100%;width: 100%;" :key="skillToFils?.id">
                <n-split direction="horizontal" style="height: 100%;width: 100%;" default-size="210px" max="210px" min="0px">
                    <template #1>
                        <FileList v-if="skillToFils != null " 
                                  :spaceClient="getSpaceClient()" 
                                  scope="skills"
                                  @on-selected="onFileSelected" 
                                  :root="{name:skillToFils?.id,path:skillToFils?.id}"></FileList>
                    </template>

                    <template #2>
                        <div style="width: 100%;height: 100%;">
                            <FileViewer :space-client="getSpaceClient()"
                                        :filePath="selectedRFile" 
                                        scope="skills"/> 
                        </div>
                    </template>
                </n-split>
               
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import FolderUpload, { type UploadFileItem } from '@/components/FolderUpload.vue';
import { agentHttpBaseUrl } from '@/utils/pro-config';
import { defineAsyncComponent, h, onMounted, ref } from 'vue';
import FileList from '../file-list.vue';
import { getSpaceClient } from '@/utils/space-client';
const FileViewer = defineAsyncComponent(() => import('../viewer/file-viewer.vue'));
import { useModal,NButton,useMessage  } from 'naive-ui'
const modal = useModal()
const message = useMessage()

let spaceClient = null;

try {
    spaceClient = getSpaceClient()
} catch (error) {
    console.log(error)  
}

const uploadPercent = ref(0)

type SkillInfo = {
    // 文件夹名字
    id:string,
    // SKILL.md 里面的name
    name: string
    // SKILL.md 里面的description
    description: string,
    disabled:boolean,
    envModel?: { key: string; value: string }[],
    env?: Record<string,string>,
    envEditing?:boolean
}

const skills = ref<SkillInfo[]>([])

const skillToFils = ref<SkillInfo|null>(null)

const selectedRFile = ref('')

function onFileSelected(rPath:string){
    selectedRFile.value = rPath
}

function loadSkillFiles(skill:SkillInfo){
    skillToFils.value = skill
    selectedRFile.value = ''
}

async function disableSkill(skillId:string,disabled:boolean){
    
    const streamRes = await fetch(agentHttpBaseUrl + '/disableSkill', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({id:skillId,disabled})
    })
    const res = await streamRes.json()
    if(res.success){
        listSkills()
    }
}

async function deleteSkill(skillId:string){
    const m = modal.create({
        preset: 'card',
        title: '确定删除？',
        style: {
            width: '250px',
            background: '#242424',
            borderRadius: '8px',
        },
        footer: () =>
            h(NButton, { type: 'primary', size: 'small', ghost: true , 
                            onClick: async() => {
                                m.destroy()
                                const streamRes = await fetch(agentHttpBaseUrl + '/deletSkill', {
                                    method: 'POST',
                                    headers: {
                                        'Content-Type': 'application/json'
                                    },
                                    body: JSON.stringify({id:skillId})
                                })
                                const res = await streamRes.json()
                                if(res.success){
                                    if(skillToFils.value?.id == skillId){
                                        skillToFils.value = null
                                    }
                                    listSkills()
                                }
                            } 
                        }, 
                () => '确认'
            )
        }
    )
    
}


async function updateSkillEnv(item:SkillInfo){

    if(item.envModel && item.envModel.length > 0){
        const env:Record<string,string> = {}
        for(const envItem of item.envModel){
            if(envItem.key.trim() == "" || envItem.value.trim() == ""){
                message.info("环境变量key和value都不能为空")
                return;
            }
            env[envItem.key] = envItem.value
        }
        item.env = env
    }else{
        item.env = {};
    }

    const streamRes = await fetch(agentHttpBaseUrl+"/updateSkillEnv",{
        method:"POST",
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
             id:item.id, env:item.env
        })
    })
    const res = await streamRes.json();
    item.envEditing = false
    if(res.success){
        await listSkills();
    }
}


async function listSkills(){
    const streamRes = await fetch(agentHttpBaseUrl + '/listSkills', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
    })
    const res = await streamRes.json()
    if(res.success){
        const items:SkillInfo[] = res.result    
        for(const item of items){
            // 将env对象转换为envModel数组
            if(item.env){
                const envModel:{key:string,value:string}[] = []
                for(const key in item.env){
                    envModel.push({key,value:item.env[key]})
                }
                item.envModel = envModel
            }else{
                item.envModel = []
            }
        }
        skills.value = items;
    }
}


async function handleFiles(files: UploadFileItem[]) {
    console.log(files)
    const formData = new FormData()

    formData.append(
        'paths',
        JSON.stringify(files.map(item => item.relativePath))
    )

    for (const item of files) {
        formData.append('files', item.file, item.file.name)
    }

    const timer = setInterval(()=>{
        if(uploadPercent.value >= 90){
            uploadPercent.value += 0
        }else{
            uploadPercent.value += 10
        }
        console.log("uploadPercent:",uploadPercent.value,Date.now())
    },10);

    setTimeout(async()=>{
        try{
            const streamRes = await fetch(agentHttpBaseUrl + '/uploadSkill', {
                method: 'POST',
                body: formData,
            })
            const res = await streamRes.json()
            console.log(res)
        }catch(e){
            console.log(e)
        }
           
        uploadPercent.value = 100
        setTimeout(async()=>{
            uploadPercent.value = 0
            clearInterval(timer)
            listSkills()
        },500)
    },500)

}

onMounted(() => {
    listSkills()
})


</script>

<style scoped>

</style>