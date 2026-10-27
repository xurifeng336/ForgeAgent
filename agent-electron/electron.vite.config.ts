import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        output: {
          format: 'es'
        },
        external: ['@resvg/resvg-js']
      }
    }
  },
  preload: {},
  renderer: {
    server: {
      port: 5100,
      strictPort: true
    }
  }
})
