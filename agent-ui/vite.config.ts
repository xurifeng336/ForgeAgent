import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import Components from 'unplugin-vue-components/vite'
import { AntDesignVueResolver,NaiveUiResolver } from 'unplugin-vue-components/resolvers'

// https://vite.dev/config/
export default defineConfig({
  server: {
    port: 8875
  },
  plugins: [
    vue(),
    Components({
       resolvers: [
        AntDesignVueResolver({
          // 确保这里配置了导入样式
          importStyle: 'less' // 或者 'css'，取决于你的项目配置
        }),
        NaiveUiResolver()
      ],
      dts: 'src/components.d.ts'
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
})
