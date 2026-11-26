<template>
  <div class="terminal-wrapper">
    <div ref="terminalEl" class="terminal"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import SocketClient from '@/utils/socket-client'

const props = defineProps<{
    spaceClient:SocketClient
}>()

const terminalEl = ref()

const terminalId = "first_terminal"

const terminal = new Terminal({
  fontFamily: '"Cascadia Code", "JetBrains Mono", monospace',
  fontSize:14,
  cursorBlink: true,
  theme:{
    background:'#242424',
    foreground:'#e4e4e4',
    cursor:'#f5e0e6',
    selectionBackground:'#45475a'
  }
})

// ctlr + c 有内容复制，没内容取消
terminal.attachCustomKeyEventHandler((event)=>{
    
    if(event.ctrlKey && event.key === 'c'){
        const selection = terminal.getSelection()
        if(selection){
            navigator.clipboard.writeText(selection)
            return false
        }
    }else if(event.ctrlKey && event.key === 'v'){
        return false
    }
    
    return true
})

const fitAddon = new FitAddon()
terminal.loadAddon(fitAddon)

const observer = new ResizeObserver(()=>{
    fitAddon.fit()
    console.log("resize", terminal.cols, terminal.rows)
    props.spaceClient.emit("terminal", {
        method:"resize",
        terminalId,
        data:{
            cols: terminal.cols,
            rows: terminal.rows
        }
    })
})

const onTerminal =  (res:any) => {
    const {method} = res;
    if(method == 'output'){
        console.log("terminal_output:"+res.data)
        terminal.write(res.data)
    }
}

onMounted(() => {
    terminal.open(terminalEl.value)
    fitAddon.fit()
    observer.observe(terminalEl.value)

    terminal.onData((data) => {
        console.log('用户输入:', JSON.stringify(data))
        props.spaceClient.emit("terminal",{
            method:"input",
            terminalId,
            data
        })
    })

    props.spaceClient.on("terminal", onTerminal)
    props.spaceClient.emit("terminal", {
            method:"init",
            terminalId,
            data:{
                cols: terminal.cols,
                rows: terminal.rows
            }
    })
    setTimeout(()=>{
        props.spaceClient.emit("terminal",{
            method:"input",
            terminalId,
            data:"\r"
        })
    },100)
    
})

onBeforeUnmount(() => {
  terminal?.dispose()
  props.spaceClient.off("terminal", onTerminal)
  observer.unobserve(terminalEl.value)

  console.log("terminal dispose and unmount")
})
</script>

<style scoped>

.terminal {
  width: 100%;
  height: 100%;
}
.terminal-wrapper {
    width: 100%;
    height: 100%;
    padding: 10px 12px;
    box-sizing: border-box;
}

</style>

