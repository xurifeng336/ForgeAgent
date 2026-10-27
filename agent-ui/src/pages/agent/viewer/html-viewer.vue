<template>
    <div style="width: 100%;height: 100%;padding: 0px 12px;box-sizing: border-box;display: flex;justify-content: center;align-items: center;">
        <iframe
            allow="fullscreen"
            :src="rPath"
            style="width: 100%;height: 100%;border: none;"
        ></iframe>
    </div>
</template>

<script setup lang="ts">


defineProps(['rPath'])


</script>

<style scoped>


</style>