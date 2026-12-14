import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './base.css'
import './office.css'
import './lab.css'
import './papers.css'
import './panels.css'
import './workshop.css'
import './e01.css'
import './e02.css'

createApp(App).use(createPinia()).mount('#app')
