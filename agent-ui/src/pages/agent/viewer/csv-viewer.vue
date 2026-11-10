<template>
    <div style="height: 100%;padding: 0px 10px;">
        <vue-office-excel
            :src="excelBuffer"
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

import { ref,onMounted } from 'vue';
//引入VueOfficeExcel组件
import VueOfficeExcel from '@vue-office/excel'
//引入相关样式
import '@vue-office/excel/lib/index.css'

import ExcelJS from 'exceljs'

const excelBuffer = ref<ArrayBuffer>()

interface SpreadsheetData {
  sheets: {
    name: string
    range: string
    rows: (string | number | boolean | null)[][]
  }[]
}

async function loadExcel(data: string) {
  const parsedData: SpreadsheetData = JSON.parse(data)
  excelBuffer.value = await createExcelBuffer(parsedData)
}

async function createExcelBuffer(data: SpreadsheetData) {
  const workbook = new ExcelJS.Workbook()
  for (const item of data.sheets) {
    const worksheet = workbook.addWorksheet(item.name)

    item.rows.forEach(row => {
      worksheet.addRow(row)
    })
  }
  const buffer:any = await workbook.xlsx.writeBuffer()
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  ) as ArrayBuffer
}

const loading = ref(true)

const props = defineProps(['data'])

onMounted(() => {
  loadExcel(props.data)
})

</script>

<style scoped>

</style>