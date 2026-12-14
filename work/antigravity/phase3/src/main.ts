import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './styles/phase3.css'
import PreviewHost from './preview/PreviewHost.vue'

const app = createApp(PreviewHost)
app.use(createPinia())
app.mount('#app')
