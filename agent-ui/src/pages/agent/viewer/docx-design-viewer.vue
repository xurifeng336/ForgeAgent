<template>
    <div style="height: 100%;padding: 0px 10px;display: flex; justify-content: center;">
       <iframe :src="viewUrl"
                @load="loading=false"
                style="width: 100%;
                       height: 100%;
                       border: none;"></iframe>
    </div>
    <div style="height: 100%;width: 100%;
                 position: absolute;z-index: 10000;
                 top:0;right: 0;bottom: 0;left: 0;
                 display: flex;justify-content: center;align-items: center;"
          v-if="loading">
        <a-spin />
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';

const loading = ref(true)

const props = defineProps(['previewUrl'])

const viewUrl = computed(()=>`/docx-preview-viewer/viewer.html?file=${encodeURIComponent(props.previewUrl)}&thumbs=0`)

</script>

<style >
</style>