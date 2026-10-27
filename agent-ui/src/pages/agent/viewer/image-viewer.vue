<template>
    <div style="width: 100%; height: 100%;display: flex;">
        <img  :src="url" style="width: 100%;height: 100%;object-fit: contain;"/>
    </div>
</template>

<script setup lang="ts">

defineProps(['url'])

</script>

<style scoped>

</style>