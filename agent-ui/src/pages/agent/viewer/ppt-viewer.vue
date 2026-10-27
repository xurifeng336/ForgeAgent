<template>
    <div style="height: 100%;padding: 0px 10px;">
        <div style="height: 100%;width: 100%;" ref="containerRef">

        </div>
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
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { PptxViewer, RECOMMENDED_ZIP_LIMITS } from '@aiden0z/pptx-renderer';

const containerRef = ref<HTMLElement | null>(null)

const loading = ref(true)

let viewer: PptxViewer|null = null;

onMounted(async()=>{
    setTimeout(async() => {
        const pptData = await fetch(props.previewUrl);
        viewer = await PptxViewer.open(await pptData.arrayBuffer(), (containerRef.value as HTMLElement), {
            zipLimits: RECOMMENDED_ZIP_LIMITS,
            listOptions: { windowed: true },
            onRenderComplete: () => {
                loading.value = false
            }
        });
    },500)
})

onBeforeUnmount(()=>{
    if(viewer) {
        viewer.destroy();
    }
})

const props= defineProps(['previewUrl'])

</script>

<style >
.pptx-preview-wrapper{
    background: #242424 !important;
}
</style>