<template>
        <div class="markdown_container" style="padding: 5px 20px;">
            <VueMarkdown style="height: 100%;overflow: auto" :source="content" :options="mdOptions" :plugins="mdPlugins"/>
        </div>
</template>

<script setup lang="ts">
import VueMarkdown from 'vue-markdown-render';
import hljs from 'highlight.js';
import 'highlight.js/styles/monokai.css'; // 导入高亮主题
import markdownItKatex from '@traptitech/markdown-it-katex'
import 'katex/dist/katex.min.css'
import type { PluginSimple } from 'markdown-it';

defineProps(['content'])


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

const mdPlugins: PluginSimple[] = [
    markdownItKatex as unknown as PluginSimple
]


</script>

<style scoped>

</style>