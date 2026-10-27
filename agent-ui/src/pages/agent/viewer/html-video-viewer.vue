<template>
    <div style="width: 100%;height: 100%;box-sizing: border-box;display: flex;justify-content: center;align-items: center;">
        <video  :src="rPath" 
                style="width: 100%;height: 100%;border: none;" 
                autoplay
                controls>
        </video>
    </div>
</template>

<script setup lang="ts">

defineProps(['rPath'])

</script>

<style scoped>

video {
    background-color: #1e1e1e;
}

</style>