
import { createRouter,createWebHistory} from 'vue-router'
import AgentIndex from '@/pages/agent/index.vue';

const router = createRouter({
    history:createWebHistory(),
    routes:[
        {
            path:"/",
            component:AgentIndex
        },
        {
            path:"/agent",
            component:AgentIndex
        },
    ]
})

export default router;
