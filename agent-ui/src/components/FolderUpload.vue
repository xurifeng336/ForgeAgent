<template>
  <div
    class="folder-upload"
    :class="{
      'is-dragover': isDragover,
      'is-disabled': disabled
    }"
    @click="openPicker"
    @dragenter.prevent="handleDragEnter"
    @dragover.prevent="handleDragOver"
    @dragleave.prevent="handleDragLeave"
    @drop.prevent="handleDrop"
  >
    <input
      ref="inputRef"
      type="file"
      webkitdirectory
      multiple
      hidden
      :disabled="disabled"
      @change="handlePickerChange"
    />

    <slot>
      <div class="folder-upload__content">
        <div class="folder-upload__icon">
          <n-icon :size="36">
            <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><g fill="none"><path d="M8.207 4c.46 0 .908.141 1.284.402l.156.12L12.022 6.5h7.728a2.25 2.25 0 0 1 2.229 1.938l.016.158l.005.154v3.06a6.517 6.517 0 0 0-1.499-1.077L20.5 8.75a.75.75 0 0 0-.648-.743L19.75 8h-7.729L9.647 9.979a2.25 2.25 0 0 1-1.244.512l-.196.009l-4.707-.001v7.251c0 .38.282.694.648.743l.102.007h7.064c.172.534.412 1.038.709 1.501L4.25 20a2.25 2.25 0 0 1-2.245-2.096L2 17.75V6.25a2.25 2.25 0 0 1 2.096-2.245L4.25 4h3.957zm0 1.5H4.25a.75.75 0 0 0-.743.648L3.5 6.25v2.749L8.207 9a.75.75 0 0 0 .395-.113l.085-.06l1.891-1.578l-1.89-1.575a.75.75 0 0 0-.377-.167L8.207 5.5zM23 16.5a5.5 5.5 0 1 1-11 0a5.5 5.5 0 0 1 11 0zm-6-1.793V19.5a.5.5 0 0 0 1 0v-4.793l1.646 1.647a.5.5 0 0 0 .708-.708l-2.5-2.5a.5.5 0 0 0-.708 0l-2.5 2.5a.5.5 0 0 0 .708.708L17 14.707z" fill="currentColor"></path></g></svg> 
          </n-icon>
        </div>

        <div class="folder-upload__title">
          {{ title }}
        </div>

        <div class="folder-upload__description">
          {{ description }}
        </div>
      </div>
    </slot>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { NIcon } from 'naive-ui'



export interface UploadFileItem {
  /** 原始文件对象 */
  file: File

  /** 相对于导入根目录的路径，统一使用 / */
  relativePath: string
}

interface Props {
  disabled?: boolean,
  title:string,
  description?:string
}

withDefaults(defineProps<Props>(), {
  disabled: false,
  title: "拖拽文件夹进行导入",
  description: "支持拖拽文件夹进行导入"
})

const emit = defineEmits<{
  onFiles: [files: UploadFileItem[]]
}>()

const inputRef = ref<HTMLInputElement>()
const isDragover = ref(false)

let dragCounter = 0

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

// interface DirectoryDataTransferItem extends DataTransferItem {
//   webkitGetAsEntry?: () => FileSystemEntry | null
// }

type DirectoryDataTransferItem = DataTransferItem

interface DirectoryFile extends File {
  webkitRelativePath: string
}

/**
 * 打开目录选择器。
 */
function openPicker() {
  if (inputRef.value && !inputRef.value.disabled) {
    inputRef.value.click()
  }
}

/**
 * 点击选择文件夹。
 */
function handlePickerChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])

  const items: UploadFileItem[] = files.map(file => {
    const directoryFile = file as DirectoryFile

    return {
      file,
      relativePath:
        directoryFile.webkitRelativePath || file.name
    }
  })

  emitFiles(items)

  // 允许再次选择同一个文件夹。
  input.value = ''
}

/**
 * 拖拽进入区域。
 */
function handleDragEnter(_event: DragEvent) {
  if (isDisabled()) return

  dragCounter++
  isDragover.value = true
}

/**
 * 拖拽悬停。
 */
function handleDragOver(event: DragEvent) {
  if (isDisabled()) return

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy'
  }

  isDragover.value = true
}

/**
 * 拖拽离开区域。
 */
function handleDragLeave() {
  if (isDisabled()) return

  dragCounter = Math.max(0, dragCounter - 1)

  if (dragCounter === 0) {
    isDragover.value = false
  }
}

/**
 * 拖拽释放。
 */
async function handleDrop(event: DragEvent) {
  dragCounter = 0
  isDragover.value = false

  if (isDisabled()) return

  const transfer = event.dataTransfer

  if (!transfer) return

  try {
    const items = Array.from(transfer.items)
    const results = await Promise.all(
      items.map(item => readDataTransferItem(item))
    )

    emitFiles(results.flat())
  } catch (error) {
    console.error('读取拖入文件失败：', error)
  }
}

function isDisabled() {
  return inputRef.value?.disabled ?? false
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

function readDirectoryBatch(
  reader: NonNullable<FileSystemEntry['createReader']> extends
    () => infer R ? R : never
): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    reader.readEntries(resolve, reject)
  })
}

/**
 * 统一路径分隔符。
 */
function normalizePath(path: string) {
  return path
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
}

/**
 * 根据相对路径去重，然后触发事件。
 */
function emitFiles(items: UploadFileItem[]) {
  const unique = new Map<string, UploadFileItem>()

  for (const item of items) {
    const relativePath = normalizePath(item.relativePath)

    if (!relativePath || relativePath.split('/').some(
      part => part === '..' || part === '.'
    )) {
      continue
    }

    if (!unique.has(relativePath)) {
      unique.set(relativePath, {
        file: item.file,
        relativePath
      })
    }
  }

  if (unique.size > 0) {
    emit('onFiles', Array.from(unique.values()))
  }
}
</script>

<style scoped>
.folder-upload {
  border: 1px dashed var(--n-border-color, #d9d9d9);
  border-radius: 8px;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background-color 0.2s;
}

.folder-upload:hover,
.folder-upload.is-dragover {
  border-color: var(--n-color-target, #2080f0);
  background-color: rgba(32, 128, 240, 0.05);
}

.folder-upload.is-disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.folder-upload__content {
  padding: 5px 10px;
  text-align: center;
}

.folder-upload__icon {
  margin-bottom: 0px;
  color: var(--n-text-color-3, #999);
}

.folder-upload__title {
  font-size: 14px;
  font-weight: 500;
}

.folder-upload__description {
  margin-top: 8px;
  color: var(--n-text-color-3, #999);
  font-size: 12px;
}
</style>