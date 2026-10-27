<template>
    <div style="width: 100%;height: 100%;box-sizing: border-box;display: flex;justify-content: center;align-items: center;"
         class="audio_container">
        <audio  :src="rPath" 
                style="border: none;" 
                autoplay
                controls>
        </audio>
    </div>
</template>

<script setup lang="ts">

defineProps(['rPath'])

</script>

<style scoped>

.audio_container {
    background-color: #1e1e1e;
    /* padding: 50px; */
}

</style>