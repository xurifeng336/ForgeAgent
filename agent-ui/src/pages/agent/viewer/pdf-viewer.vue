<template>
    <div style="height: 100%;padding: 0px">
        <iframe
            :src="viewerUrl"
            @load="loading=false"
            class="pdf-viewer"
        ></iframe>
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

const viewerUrl = computed(() =>
  `/pdfjs/web/viewer.html?v=2&file=${
    encodeURIComponent(props.previewUrl)
  }`
)

console.log(viewerUrl.value)

</script>

<style scoped>
.pdf-viewer {
  width: 100%;
  height: 100%;
  border: none;
  overflow: hidden;
  padding: 0px !important;
  margin: 0px !important;
}
</style>