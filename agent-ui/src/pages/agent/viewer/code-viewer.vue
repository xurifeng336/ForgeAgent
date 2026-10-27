<template>
  <div ref="editorContainer" class="code-editor"></div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import * as monaco from 'monaco-editor'

const props = defineProps<{
  content: string
  language?: string
}>()

const emit = defineEmits<{
  "onDirtyChange": [isDirty: boolean],
  "onSave": [newContent: string]
}>()

const editorContainer = ref<HTMLElement | null>(null)

let editor: monaco.editor.IStandaloneCodeEditor | null = null

let savedContent:string|undefined = undefined

async function saveFile(){
    if(!isDirty()){
        return
    }
    savedContent = editor?.getModel()?.getValue()
    emit('onDirtyChange', isDirty())
    emit('onSave', savedContent ?? '')
}

function isDirty(){
  const dirty = editor?.getModel()?.getValue() !== savedContent
  return dirty
}

function initEditor(){
  if (!editorContainer.value) {
    return
  }

  editor = monaco.editor.create(editorContainer.value, {
    value: props.content,

    language: props.language ?? 'plaintext',

    theme: 'vs-dark',

    automaticLayout: true,

    fontSize: 14,

    minimap: {
      enabled: false,
    },

    wordWrap: 'on',

    scrollBeyondLastLine: false,

    renderWhitespace: 'selection',

    tabSize: 4,

    insertSpaces: true,
    
    renderValidationDecorations: 'off'
  })

  editor.onDidChangeModelContent(() => {
    if(savedContent === undefined){
        savedContent = editor?.getModel()?.getValue()
    }
    emit('onDirtyChange', isDirty())
  })

  editor.addAction({
        id: 'save-file',
        label: 'Save File',
        keybindings: [
            monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS
        ],
        run: () => {
            saveFile()
        }
   })
}

onMounted(() => {
    initEditor()
})

watch(
  () => props.content,
  (newContent) => {
    if (!editor) {
      return
    }

    const model = editor.getModel()

    if (!model) {
      return
    }

    // 避免每次父组件更新都把用户正在编辑的内容覆盖掉
    if (model.getValue() !== newContent) {
      model.setValue(newContent)
    }
  }
)

watch(
  () => props.language,
  (newLanguage) => {
    if (!editor) {
      return
    }

    const model = editor.getModel()

    if (!model) {
      return
    }

    monaco.editor.setModelLanguage(
      model,
      newLanguage ?? 'plaintext'
    )
  }
)

onBeforeUnmount(() => {
  editor?.dispose()
  editor = null
})
</script>

<style scoped>
.code-editor {
  width: 100%;
  height: 100%;
  overflow: hidden;
}
</style>
