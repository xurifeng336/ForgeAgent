<template>
    <div style="height: 100%;padding: 10px 0px;min-height: 0px;">
        <n-tabs default-value="mcp" type="line" placement="left" style="height: 100%;">
            <n-tab-pane name="mcp" tab="MCP" style="overflow: auto;min-width: 0px;">
                <mcp></mcp>
            </n-tab-pane>
            <n-tab-pane name="skills" tab="Skills" style="min-width: 0px;">
                <skills></skills>
            </n-tab-pane>
        </n-tabs>
   </div>
</template>

<script setup lang="ts">
import Mcp from './mcp.vue';
import Skills from './skills.vue';

</script>

<style scoped>

</style>