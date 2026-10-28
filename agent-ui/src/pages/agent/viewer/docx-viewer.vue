<template>
    <div style="height: 100%;padding: 0px 10px;display: flex; justify-content: center;">
        <div style="max-width: 700px;flex: 1;">
            <vue-office-docx
                        :src="previewUrl"
                        @rendered="loading = false"
                        style="height: 100%;width: 100%;"
                    />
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
import { ref } from 'vue';
//引入VueOfficeDocx组件
import VueOfficeDocx from '@vue-office/docx'
console.log(VueOfficeDocx)
//引入相关样式
import '@vue-office/docx/lib/index.css'

const loading = ref(true)

defineProps(['previewUrl'])

</script>

<style >
.docx-wrapper{
    padding: 0px !important;
    background: #242424 !important;
}

.docx-wrapper .docx{
    width:100% !important;
    padding: 30px 40px !important;
}
</style>