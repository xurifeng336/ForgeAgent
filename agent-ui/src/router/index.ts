
import { createRouter,createWebHistory} from 'vue-router'
// import NotFound from '@/pages/empty.vue';
// import Thinking from '@/pages/thinking.vue';
// import Dashboard from '@/pages/dashboard.vue';
// import Login from '@/pages/login.vue';
// import Logmonitor from '@/pages/logmonitor.vue';
// import Tradingconfig from '@/pages/tradingconfig.vue';
// import Alerts from '@/pages/alerts.vue';
// import Article from '@/pages/article.vue';
// import Exam from '@/pages/exam.vue';
// import Notifications from '@/pages/notifications.vue';
// import ThinkingBody from '@/pages/thinking-body.vue';
import AgentIndex from '@/pages/agent/index.vue';

const router = createRouter({
    history:createWebHistory(),
    routes:[
        {
            path:"/agent",
            component:AgentIndex
        },
    ]
})

export default router;
