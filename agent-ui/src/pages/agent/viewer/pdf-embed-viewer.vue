
<template>
  <div style="width: 100%;padding: 10px 15px;background: #232323;box-sizing: border-box;">
    <div class="pdf-preview" ref="containerRef">
      <VuePdfEmbed
        annotation-layer
        text-layer
         v-if="pdfWidth > 0"
        style="overflow-x: hidden;"
        :source="previewUrl"
        :width="pdfWidth"
        @loaded="loading = false"
        @loading-failed="loading = false"
        @rendering-failed="loading = false"
      />
    </div>
  </div>

  <div v-if="loading" class="pdf-loading">
    <a-spin />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import VuePdfEmbed from 'vue-pdf-embed'
import 'vue-pdf-embed/dist/styles/annotationLayer.css'
import 'vue-pdf-embed/dist/styles/textLayer.css'

defineProps<{
  previewUrl: string
}>()

let pdfContainerWith = 0;
const loading = ref(true)
const pdfWidth = ref(0)
const containerRef = ref<HTMLElement | null>(null)

let resizeObserver: ResizeObserver | null = null
let resizeTimer: ReturnType<typeof setTimeout> | null = null

function getPdfWidth() {
  const container = containerRef.value
  if (!container) return 0

  const style = getComputedStyle(container)
  const paddingLeft = parseFloat(style.paddingLeft) || 0
  const paddingRight = parseFloat(style.paddingRight) || 0

  return Math.floor(
    container.clientWidth - paddingLeft - paddingRight
  )
}

function onContainerResize() {
  if (resizeTimer) {
    clearTimeout(resizeTimer)
  }
  resizeTimer = setTimeout(() => {
    if(pdfContainerWith != 0 && containerRef.value?.clientWidth != pdfContainerWith){
      const width = getPdfWidth()
      if (width > 0 && width !== pdfWidth.value) {
        pdfWidth.value = width
      }
    }
    pdfContainerWith = containerRef.value?.clientWidth as number
  }, 200)
}

onMounted(() => {
  const container = containerRef.value
  if (!container) return
  pdfWidth.value = getPdfWidth()
  resizeObserver = new ResizeObserver(onContainerResize)
  resizeObserver.observe(container)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  if (resizeTimer) {
    clearTimeout(resizeTimer)
    resizeTimer = null
  }
})
</script>

<style>

.vue-pdf-embed__page{
  margin-bottom: 8px !important;
}

</style>

<style scoped>
.pdf-preview {
  box-sizing: border-box;
  height: 100%;
  width: 100%;
  overflow: auto;
  user-select: none;
  -webkit-user-select: none;
}

.pdf-loading {
  position: absolute;
  z-index: 10000;
  inset: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  pointer-events: none;
}
</style>
