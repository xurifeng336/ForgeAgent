<script setup lang="ts">
  import { ref } from 'vue';
  import { RouterView } from 'vue-router';
  import { darkTheme } from 'naive-ui'

  let naiveTheme = ref(darkTheme)

</script>

<template>
   
  <n-config-provider :theme="naiveTheme">
      <n-message-provider>
        <n-modal-provider>
          <RouterView></RouterView>
        </n-modal-provider>
      </n-message-provider>
  </n-config-provider>
   
</template>

<style scoped>

</style>
