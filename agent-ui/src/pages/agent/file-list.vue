<template>
    <div style="height: 100%;display: flex; flex-direction: column;min-height: 0;">
      <div style="padding: 5px 15px;border-bottom: 2px solid #303030; min-height: 0;">
        <span v-for="indicator in indicators" >
             <span v-if="indicator == currentIndocator" 
                   style="color: #8b5cd2;
                          font-size: small;
                          font-weight: bold;
                          cursor: pointer;" 
                   @click="clickIndicator(indicator)">{{ indicator.name }}  </span>
             <span v-else @click="clickIndicator(indicator)" 
                   style="font-size: small;
                          cursor: pointer;
                          font-weight: bold;
                          ">
                {{ indicator.name }} > 
             </span>
        </span>
      </div>
      <div style="padding: 8px 5px;overflow: auto;flex: 1;min-height: 0;"
            @contextmenu="onFolderContextMenu"
            @dragenter.prevent="true"
            @dragover.prevent="true"
            @dragleave.prevent="true"
            @drop.prevent="handleDrop">
        <div v-for="file in files"  class="file_item"  @click="clickFile(file)" @contextmenu.stop="onContextMenu($event, file)">
            <div style="display: flex;align-items: center;">
                <n-icon v-if="file.type == 'directory'">
                    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><path d="M20 6h-8l-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 12H4V6h5.17l1.41 1.41l.59.59H20v10z" fill="currentColor"></path><path d="M8 14h4v3l4-4l-4-4v3H8z" fill="currentColor"></path><path opacity=".3" d="M10.59 7.41L9.17 6H4v12h16V8h-8.83l-.58-.59zM12 9l4 4l-4 4v-3H8v-2h4V9z" fill="currentColor"></path></svg>
                </n-icon>
                <n-icon v-if="file.type == 'file'">
                    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v4a1 1 0 0 0 1 1h4"></path><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"></path></g></svg>
                </n-icon>
                <span style="margin-left: 5px;
                             white-space: nowrap;
                             overflow: hidden;
                             font-size: small;
                             user-select: none;
                             text-overflow: ellipsis;
                                            ">
                    {{ file.name }}
                </span>
            </div>
        </div>
      </div> 
      <div v-if="scope == 'workspace'">
        <div style="text-align: center;
                    font-size: 10px;
                    color: #888;
                    ">
            <span style="margin-right: 8px;">「 可拖动文件/文件夹，实现上传 」</span>
        </div>     
        <n-progress type="line" 
                            :percentage="uploadPercent" 
                            :show-indicator="false" 
                            :height="3" 
                            v-if="uploadPercent > 0"/>                
      </div>
        
    </div>

    <n-modal
        v-model:show="showCreateDialog"
        @after-leave="createFileName=''"
    >
        <div style="background-color: #242424;border-radius: 6px;padding: 8px 10px;">
            <div style="border-bottom: 1px solid #585858;padding-bottom: 8px;margin-bottom: 8px;">
                <span>{{ createFileType === 'file'?'创建文件':(createFileType === 'folder'?'创建文件夹':'重命名')}}</span>
            </div>
            <n-input style="width: 250px;" placeholder="请输入名称" v-model:value="createFileName"></n-input>
            <div style="margin-top: 20px;display: flex;justify-content: flex-end;padding-bottom:5px">
                <n-button size="small" ghost type="primary" @click="createOrUpdateFile()">确定</n-button>
                <n-button size="small" @click="createFileType = ''" style="margin-left: 10px;">取消</n-button>
            </div>
        </div>
        
    </n-modal>
</template>

<script setup lang="ts">
import type SocketClient from '@/utils/socket-client';
import { onMounted, ref,computed, onBeforeUnmount } from 'vue';
import ContextMenu from '@imengyu/vue3-context-menu'
import '@imengyu/vue3-context-menu/lib/vue3-context-menu.css'
import { h } from 'vue';
import SvgIcon from './svg-icon.vue'
import { useMessage,useModal,NButton  } from 'naive-ui'
import { eventBus } from '@/pages/agent/event/event-bus';
import { agentHttpBaseUrl } from '@/utils/pro-config.ts';
const message = useMessage()
const modal = useModal()

const uploadPercent = ref(0)

type DirectoryDataTransferItem = DataTransferItem
/**
 * Chromium 的目录拖拽 API 类型。
 */
interface FileSystemEntry {
  readonly name: string
  readonly fullPath: string
  readonly isFile: boolean
  readonly isDirectory: boolean

  file?: (
    success: (file: File) => void,
    error?: (error: DOMException) => void
  ) => void

  createReader?: () => {
    readEntries: (
      success: (entries: FileSystemEntry[]) => void,
      error?: (error: DOMException) => void
    ) => void
  }
}

interface UploadFileItem {
  /** 原始文件对象 */
  file: File

  /** 相对于导入根目录的路径，统一使用 / */
  relativePath: string
}


/**
 * 统一路径分隔符。
 */
function normalizePath(path: string) {
  return path
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
}

function readDirectoryBatch(
  reader: NonNullable<FileSystemEntry['createReader']> extends
    () => infer R ? R : never
): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    reader.readEntries(resolve, reject)
  })
}

/**
 * 递归读取文件或目录。
 */
async function readEntry(
  entry: FileSystemEntry
): Promise<UploadFileItem[]> {
  if (entry.isFile) {
    const file = await readEntryFile(entry)

    return [{
      file,
      relativePath: normalizePath(entry.fullPath)
    }]
  }

  if (entry.isDirectory) {
    if (!entry.createReader) return []

    const reader = entry.createReader()
    const children: FileSystemEntry[] = []

    // readEntries 可能分批返回，必须读取到空数组。
    while (true) {
      const batch = await readDirectoryBatch(reader)

      if (batch.length === 0) break

      children.push(...batch)
    }

    const results = await Promise.all(
      children.map(child => readEntry(child))
    )

    return results.flat()
  }

  return []
}

function readEntryFile(entry: FileSystemEntry): Promise<File> {
  return new Promise((resolve, reject) => {
    if (!entry.file) {
      reject(new Error(`无法读取文件：${entry.name}`))
      return
    }

    entry.file(resolve, reject)
  })
}

/**
 * 读取拖拽项。
 * 优先使用 Entry API，以支持目录递归。
 */
async function readDataTransferItem(
  item: DataTransferItem
): Promise<UploadFileItem[]> {
  const directoryItem = item as DirectoryDataTransferItem
  const entry = directoryItem.webkitGetAsEntry?.()

  if (entry) {
    return readEntry(entry)
  }

  // 不支持 Entry API 时，至少支持普通文件。
  const file = item.getAsFile()

  if (!file) return []

  return [{
    file,
    relativePath: file.name
  }]
}

/**
 * 拖拽释放。
 */
async function handleDrop(event: DragEvent) {
  if(props.scope != 'workspace'){
    return
  }

  const transfer = event.dataTransfer

  
  if (!transfer) return

  try {
    const items = Array.from(transfer.items)
    const results = await Promise.all(
      items.map(item => readDataTransferItem(item))
    )

    const uoloadFiles = results.flat()

    const spaceInfo = await props.spaceClient?.fetch(({
        method: 'getSpaceInfo',
        params: {}
    }))

   

    if (spaceInfo) {
         console.log('spaceInfo123:', spaceInfo)
        const spaceId = spaceInfo?.spaceId
        handleUploadFiles(spaceId, uoloadFiles)
        return
    }

    console.log('拖入文件：', results.flat())
  } catch (error) {
    console.error('读取拖入文件失败：', error)
  }
}

async function handleUploadFiles(spaceId: string, files: UploadFileItem[]) {
    console.log(files)
    const formData = new FormData()

    formData.append(
        'paths',
        JSON.stringify(files.map(item => item.relativePath))
    )
    formData.append(
        'spaceId',spaceId
    )
    formData.append(
        'rPath',currentIndocator.value.path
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
            const streamRes = await fetch(agentHttpBaseUrl + '/uploadFolder', {
                method: 'POST',
                body: formData,
            })
            const res = await streamRes.json()
            if(!res.success){
                message.error('上传失败：' + res.error)
            }
            console.log(res)
        }catch(e){
            console.log(e)
            message.error('上传失败：' + e)
        }
           
        uploadPercent.value = 100
        setTimeout(async()=>{
            uploadPercent.value = 0
            clearInterval(timer)
            listFiles()
        },500)
    },500)

}


function referenceFile(file:FileItem) {
    eventBus.emit('chat:reference-file', file)
}

function onContextMenu(e: MouseEvent, file: FileItem) {
    e.preventDefault()
    ContextMenu.showContextMenu({
        x: e.x,
        y: e.y,
        theme: 'default dark',
        items: [
            {
                label: '在聊天中引用',
                onClick: () => {
                    referenceFile(file)
                },
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024"><path d="M574 665.4a8.03 8.03 0 0 0-11.3 0L446.5 781.6c-53.8 53.8-144.6 59.5-204 0c-59.5-59.5-53.8-150.2 0-204l116.2-116.2c3.1-3.1 3.1-8.2 0-11.3l-39.8-39.8a8.03 8.03 0 0 0-11.3 0L191.4 526.5c-84.6 84.6-84.6 221.5 0 306s221.5 84.6 306 0l116.2-116.2c3.1-3.1 3.1-8.2 0-11.3L574 665.4zm258.6-474c-84.6-84.6-221.5-84.6-306 0L410.3 307.6a8.03 8.03 0 0 0 0 11.3l39.7 39.7c3.1 3.1 8.2 3.1 11.3 0l116.2-116.2c53.8-53.8 144.6-59.5 204 0c59.5 59.5 53.8 150.2 0 204L665.3 562.6a8.03 8.03 0 0 0 0 11.3l39.8 39.8c3.1 3.1 8.2 3.1 11.3 0l116.2-116.2c84.5-84.6 84.5-221.5 0-306.1zM610.1 372.3a8.03 8.03 0 0 0-11.3 0L372.3 598.7a8.03 8.03 0 0 0 0 11.3l39.6 39.6c3.1 3.1 8.2 3.1 11.3 0l226.4-226.4c3.1-3.1 3.1-8.2 0-11.3l-39.5-39.6z" fill="currentColor"></path></svg>`
                }) ,
                divided: true
            },
           
            // {
            //     label: '刷新',
            //     icon: h(SvgIcon, {
            //         svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512"><path d="M400 148l-21.12-24.57A191.43 191.43 0 0 0 240 64C134 64 48 150 48 256s86 192 192 192a192.09 192.09 0 0 0 181.07-128" fill="none" stroke="currentColor" stroke-linecap="round" stroke-miterlimit="10" stroke-width="32"></path><path d="M464 97.42V208a16 16 0 0 1-16 16H337.42c-14.26 0-21.4-17.23-11.32-27.31L436.69 86.1C446.77 76 464 83.16 464 97.42z" fill="currentColor"></path></svg>`
            //     }) ,
            //     onClick: async() => {
            //         await listFiles()
            //     },
            //     divided: true
            // },

            {
                label: '新建文件夹',
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 28 28"><g fill="none"><path d="M21.5 15a5.5 5.5 0 1 1 0 11a5.5 5.5 0 0 1 0-11zm0 2l-.09.007a.5.5 0 0 0-.402.402L21 17.5V20L18.498 20l-.09.008a.5.5 0 0 0-.402.402l-.008.09l.008.09a.5.5 0 0 0 .402.402l.09.008H21v2.503l.008.09a.5.5 0 0 0 .402.402l.09.008l.09-.008a.5.5 0 0 0 .402-.402l.008-.09V21l2.504.001l.09-.008a.5.5 0 0 0 .402-.402l.008-.09l-.008-.09a.5.5 0 0 0-.403-.402l-.09-.008H22v-2.5l-.008-.09a.5.5 0 0 0-.402-.403L21.5 17zM10.207 4c.46 0 .908.141 1.284.402l.156.12L14.022 6.5h9.728a2.25 2.25 0 0 1 2.229 1.938l.016.158l.005.154v7.06a6.517 6.517 0 0 0-1.499-1.077L24.5 8.75a.75.75 0 0 0-.648-.743L23.75 8h-9.729l-2.374 1.979a2.25 2.25 0 0 1-1.244.512l-.196.009l-6.707-.001V21.75c0 .38.282.694.648.743l.102.007h11.064c.172.534.412 1.038.709 1.501L4.25 24a2.25 2.25 0 0 1-2.245-2.096L2 21.75V6.25a2.25 2.25 0 0 1 2.096-2.245L4.25 4h5.957zm0 1.5H4.25a.75.75 0 0 0-.743.648L3.5 6.25v2.749L10.207 9a.75.75 0 0 0 .395-.113l.085-.06l1.891-1.578l-1.89-1.575a.75.75 0 0 0-.377-.167l-.104-.007z" fill="currentColor"></path></g></svg>`
                }) ,
                onClick: () => {
                    createFileType.value = "folder"
                }
            },
            {
                label: '新建文件',
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v4a1 1 0 0 0 1 1h4"></path><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"></path><path d="M12 10v4"></path><path d="M10 12h4"></path><path d="M10 17h4"></path></g></svg>`
                }) ,
                onClick: () => {
                    createFileType.value = "file"
                },
                divided: true
            },
            {
                label: '在文件管理器显示',
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><path d="M12 10.9c-.61 0-1.1.49-1.1 1.1s.49 1.1 1.1 1.1c.61 0 1.1-.49 1.1-1.1s-.49-1.1-1.1-1.1zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10s10-4.48 10-10S17.52 2 12 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19z" fill="currentColor"></path></svg>`
                }) ,
                onClick: () => {
                    explore(file)
                }
            },
            {
                label: '重命名',
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 32 32"><path d="M2 26h28v2H2z" fill="currentColor"></path><path d="M25.4 9c.8-.8.8-2 0-2.8l-3.6-3.6c-.8-.8-2-.8-2.8 0l-15 15V24h6.4l15-15zm-5-5L24 7.6l-3 3L17.4 7l3-3zM6 22v-3.6l10-10l3.6 3.6l-10 10H6z" fill="currentColor"></path></svg>`
                }) ,
                onClick: () => {
                    targetFile.value = file
                    createFileType.value = "rename"
                },
            },
            {
                label: '删除',
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 28 28"><g fill="none"><path d="M14 2.25a3.75 3.75 0 0 1 3.745 3.55l.005.2h5.5a.75.75 0 0 1 .102 1.493l-.102.007h-1.059l-1.22 15.053A3.75 3.75 0 0 1 17.233 26h-6.466a3.75 3.75 0 0 1-3.738-3.447L5.808 7.5H4.75a.75.75 0 0 1-.743-.648L4 6.75a.75.75 0 0 1 .648-.743L4.75 6h5.5A3.75 3.75 0 0 1 14 2.25zm6.687 5.25H7.313l1.211 14.932a2.25 2.25 0 0 0 2.243 2.068h6.466a2.25 2.25 0 0 0 2.243-2.068L20.686 7.5zm-8.937 3.75a.75.75 0 0 1 .743.648L12.5 12v8a.75.75 0 0 1-1.493.102L11 20v-8a.75.75 0 0 1 .75-.75zm4.5 0a.75.75 0 0 1 .743.648L17 12v8a.75.75 0 0 1-1.493.102L15.5 20v-8a.75.75 0 0 1 .75-.75zM14 3.75a2.25 2.25 0 0 0-2.245 2.096L11.75 6h4.5l-.005-.154A2.25 2.25 0 0 0 14 3.75z" fill="currentColor"></path></g></svg>`
                }) ,
                onClick: () => {
                    targetFile.value = file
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
                                         onClick: () => {
                                            m.destroy()
                                            deleteFile()
                                         } 
                                       }, 
                              () => '确认'
                            )
                        }
                    )
                },
                divided:true
            },

            // {
            //     label: '复制到',
            //     icon: h(SvgIcon, {
            //         svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z" fill="currentColor"></path></svg>`
            //     }) ,
            //     onClick: () => {
                   
            //     },
            // },
            // {
            //     label: '移动到',
            //     icon: h(SvgIcon, {
            //         svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><path d="M20 6h-8l-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6 12v-3h-4v-4h4V8l5 5l-5 5z" fill="currentColor"></path></svg>`
            //     }) ,
            //     onClick: () => {
                   
            //     },
            //     divided:true
            // },

            {
                label: '在聊天中引用所在文件夹',
                onClick: () => {
                    referenceFile({...currentIndocator.value,type:"directory"})
                },
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024"><path d="M574 665.4a8.03 8.03 0 0 0-11.3 0L446.5 781.6c-53.8 53.8-144.6 59.5-204 0c-59.5-59.5-53.8-150.2 0-204l116.2-116.2c3.1-3.1 3.1-8.2 0-11.3l-39.8-39.8a8.03 8.03 0 0 0-11.3 0L191.4 526.5c-84.6 84.6-84.6 221.5 0 306s221.5 84.6 306 0l116.2-116.2c3.1-3.1 3.1-8.2 0-11.3L574 665.4zm258.6-474c-84.6-84.6-221.5-84.6-306 0L410.3 307.6a8.03 8.03 0 0 0 0 11.3l39.7 39.7c3.1 3.1 8.2 3.1 11.3 0l116.2-116.2c53.8-53.8 144.6-59.5 204 0c59.5 59.5 53.8 150.2 0 204L665.3 562.6a8.03 8.03 0 0 0 0 11.3l39.8 39.8c3.1 3.1 8.2 3.1 11.3 0l116.2-116.2c84.5-84.6 84.5-221.5 0-306.1zM610.1 372.3a8.03 8.03 0 0 0-11.3 0L372.3 598.7a8.03 8.03 0 0 0 0 11.3l39.6 39.6c3.1 3.1 8.2 3.1 11.3 0l226.4-226.4c3.1-3.1 3.1-8.2 0-11.3l-39.5-39.6z" fill="currentColor"></path></svg>`
                }) ,
            },
        ]
    })
}

function onFolderContextMenu(e: MouseEvent) {
    e.preventDefault()
    ContextMenu.showContextMenu({
        x: e.x,
        y: e.y,
        theme: 'default dark',
        items: [

            // {
            //     label: '刷新',
            //     icon: h(SvgIcon, {
            //         svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512"><path d="M400 148l-21.12-24.57A191.43 191.43 0 0 0 240 64C134 64 48 150 48 256s86 192 192 192a192.09 192.09 0 0 0 181.07-128" fill="none" stroke="currentColor" stroke-linecap="round" stroke-miterlimit="10" stroke-width="32"></path><path d="M464 97.42V208a16 16 0 0 1-16 16H337.42c-14.26 0-21.4-17.23-11.32-27.31L436.69 86.1C446.77 76 464 83.16 464 97.42z" fill="currentColor"></path></svg>`
            //     }) ,
            //     onClick: async() => {
            //         await listFiles()
            //     },
            //     divided: true
            // },

            {
                label: '新建文件夹',
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 28 28"><g fill="none"><path d="M21.5 15a5.5 5.5 0 1 1 0 11a5.5 5.5 0 0 1 0-11zm0 2l-.09.007a.5.5 0 0 0-.402.402L21 17.5V20L18.498 20l-.09.008a.5.5 0 0 0-.402.402l-.008.09l.008.09a.5.5 0 0 0 .402.402l.09.008H21v2.503l.008.09a.5.5 0 0 0 .402.402l.09.008l.09-.008a.5.5 0 0 0 .402-.402l.008-.09V21l2.504.001l.09-.008a.5.5 0 0 0 .402-.402l.008-.09l-.008-.09a.5.5 0 0 0-.403-.402l-.09-.008H22v-2.5l-.008-.09a.5.5 0 0 0-.402-.403L21.5 17zM10.207 4c.46 0 .908.141 1.284.402l.156.12L14.022 6.5h9.728a2.25 2.25 0 0 1 2.229 1.938l.016.158l.005.154v7.06a6.517 6.517 0 0 0-1.499-1.077L24.5 8.75a.75.75 0 0 0-.648-.743L23.75 8h-9.729l-2.374 1.979a2.25 2.25 0 0 1-1.244.512l-.196.009l-6.707-.001V21.75c0 .38.282.694.648.743l.102.007h11.064c.172.534.412 1.038.709 1.501L4.25 24a2.25 2.25 0 0 1-2.245-2.096L2 21.75V6.25a2.25 2.25 0 0 1 2.096-2.245L4.25 4h5.957zm0 1.5H4.25a.75.75 0 0 0-.743.648L3.5 6.25v2.749L10.207 9a.75.75 0 0 0 .395-.113l.085-.06l1.891-1.578l-1.89-1.575a.75.75 0 0 0-.377-.167l-.104-.007z" fill="currentColor"></path></g></svg>`
                }) ,
                onClick: () => {
                    createFileType.value = "folder"
                }
            },
            {
                label: '新建文件',
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v4a1 1 0 0 0 1 1h4"></path><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"></path><path d="M12 10v4"></path><path d="M10 12h4"></path><path d="M10 17h4"></path></g></svg>`
                }) ,
                onClick: () => {
                    createFileType.value = "file"
                },
                divided:true
            },
            {
                label: '在聊天中引用所在文件夹',
                onClick: () => {
                    referenceFile({...currentIndocator.value,type:"directory"})
                },
                icon: h(SvgIcon, {
                    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024"><path d="M574 665.4a8.03 8.03 0 0 0-11.3 0L446.5 781.6c-53.8 53.8-144.6 59.5-204 0c-59.5-59.5-53.8-150.2 0-204l116.2-116.2c3.1-3.1 3.1-8.2 0-11.3l-39.8-39.8a8.03 8.03 0 0 0-11.3 0L191.4 526.5c-84.6 84.6-84.6 221.5 0 306s221.5 84.6 306 0l116.2-116.2c3.1-3.1 3.1-8.2 0-11.3L574 665.4zm258.6-474c-84.6-84.6-221.5-84.6-306 0L410.3 307.6a8.03 8.03 0 0 0 0 11.3l39.7 39.7c3.1 3.1 8.2 3.1 11.3 0l116.2-116.2c53.8-53.8 144.6-59.5 204 0c59.5 59.5 53.8 150.2 0 204L665.3 562.6a8.03 8.03 0 0 0 0 11.3l39.8 39.8c3.1 3.1 8.2 3.1 11.3 0l116.2-116.2c84.5-84.6 84.5-221.5 0-306.1zM610.1 372.3a8.03 8.03 0 0 0-11.3 0L372.3 598.7a8.03 8.03 0 0 0 0 11.3l39.6 39.6c3.1 3.1 8.2 3.1 11.3 0l226.4-226.4c3.1-3.1 3.1-8.2 0-11.3l-39.5-39.6z" fill="currentColor"></path></svg>`
                }) ,
            },
        ]
    })
}

const emit = defineEmits<
{
    "onSelected":[rPath:string]
}
>()



type FileItem = {
    name:string,
    type:"file"|"directory",
    path:string
}

export type FileScope = "workspace" | "skills" | null | undefined


type Indicator = {
    name:string,
    path:string
}

const props = withDefaults(defineProps<{
    spaceClient: SocketClient
    scope?: FileScope,
    root?:Indicator
}>(), {
    scope: 'workspace',
    root: () => ({
        name: '所有文件',
        path: '.'
    })
})

const indicators = ref<Indicator[]>([props.root])

const currentIndocator = ref<Indicator>(indicators.value[0])
const files = ref<FileItem[]>([])

function explore(file:FileItem){
    const isElectron = !!(window as any).electron
    if(!isElectron){
        message.info("此功能需要在桌面端使用")
        return
    }
    props.spaceClient.fetch({
        method:"file_explore",
        params:{
            rPath:file.path
        }
    })
}

const clickFile = async(file:FileItem) =>{
    if(file.type == 'directory'){
        indicators.value.push({
            name:file.name,
            path:currentIndocator.value.path+"/"+file.name
        })
        currentIndocator.value = indicators.value[indicators.value.length-1]
        await listFiles()
    }else{
        emit("onSelected",currentIndocator.value.path+"/"+file.name)
    }
}

const clickIndicator = async(indicator:Indicator) =>{
    currentIndocator.value = indicator
    indicators.value = indicators.value.slice(0,indicators.value.indexOf(indicator)+1)
    await listFiles()
}

const createFileType = ref<"file"|"folder"|'rename'|''>('')
const showCreateDialog = computed(()=>{
    return createFileType.value != ''
})

const targetFile = ref<FileItem|null>(null)

async function deleteFile(){
    const res = await props.spaceClient.fetch({
        method:"file_delete",
        params:{
            rPath:targetFile.value?.path
        }
    })
    if(res.success){
        listFiles()
    }else{
        message.info(res.error)
    }
}

async function createOrUpdateFile(){
    if(createFileName.value == ''){
        message.info("请输入名称")
        return
    }
   
    if(createFileType.value == 'rename'){
        const res:any = await props.spaceClient.fetch({
            method:"file_rename",
            params:{
                rPath:targetFile.value?.path,
                newName:createFileName.value
            }
        })
        createFileName.value = ''
        createFileType.value = ''
        if(res.success){
            listFiles()
        }else{
            message.info("重命名失败")
        }
    }else{
        const path = currentIndocator.value.path+"/"+createFileName.value
        const res:any = await props.spaceClient.fetch({
            method:createFileType.value == 'folder' ? "file_mkdir" : "file_create",
            params:{
                rPath:path,
            }
        })
        createFileName.value = ''
        createFileType.value = ''
        if(res.success){
            listFiles()
        }else{
            message.info("创建失败")
        }
    }
}

const createFileName = ref('')

const listFiles = async() =>{
    const res = await props.spaceClient.fetch({
       method:"file_list",
       params:{
        rPath:currentIndocator.value.path,
        scope:props.scope
       }
   })   
   files.value = (res.result as FileItem[]).map(file=>{return {...file,path:currentIndocator.value.path+"/"+file.name}})
}

let listFilesTimer:any = null;

onMounted(async()=>{
    setTimeout(async()=>{
      await listFiles()
    },100)
    listFilesTimer = setInterval(async()=>{
        await listFiles()
    },1000*10)
})    

onBeforeUnmount(async()=>{
    if(listFilesTimer){
        console.log("清理 list files timer ....")
        clearInterval(listFilesTimer)
    }
})

</script>

<style scoped>
.file_item{
    padding: 3px 8px;
    cursor: pointer;
}
.file_item:hover{
   background-color: #303030; 
   border-radius: 6px;
}

</style>