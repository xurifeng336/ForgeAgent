import { createApp } from 'vue'
import './style.css'
import App from '@/App.vue'
import router from '@/router'
import { createPinia } from 'pinia'

const app = createApp(App)

app.directive("fadein",{
    mounted:(el,binding)=>{
        const duration = binding.value || 1 // 可选：支持传入时间
        el.style.opacity = '0'
        el.style.transition = `opacity ${duration}s ease`
        requestAnimationFrame(() => {
            el.style.opacity = '1'
        })
    }
})

app.use(router)
app.use(createPinia())

app.mount('#app')
