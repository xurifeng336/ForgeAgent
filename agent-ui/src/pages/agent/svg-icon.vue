<script setup lang="ts">
import { NIcon } from 'naive-ui'

defineProps<{
  svg: string
  size?: number | string
  color?: string
}>()
</script>

<template>
  <NIcon
    :size="size"
    :color="color"
  >
    <span class="svg-icon" v-html="svg" ></span>
  </NIcon>
</template>

<style scoped>
.svg-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.svg-icon :deep(svg) {
  width: 1em;
  height: 1em;
  display: block;
}
</style>