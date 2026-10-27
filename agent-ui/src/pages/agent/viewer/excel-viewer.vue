<template>
    <div style="height: 100%;padding: 0px 10px;">
        <vue-office-excel
            :src="previewUrl"
            @rendered="loading = false"
            style="height: 100%;width: 100%;"
        />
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
import { ref } from 'vue';
//引入VueOfficeExcel组件
import VueOfficeExcel from '@vue-office/excel'
//引入相关样式
import '@vue-office/excel/lib/index.css'

const loading = ref(true)

defineProps(['previewUrl'])

</script>

<style scoped>

</style>