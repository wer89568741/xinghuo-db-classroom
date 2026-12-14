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

const params = new URLSearchParams(location.search)
const demo = params.get('demo')
if (params.has('semester')) {
  const { default: Semester } = await import('./demo/SemesterView.vue')
  createApp(Semester).mount('#app')
} else if (demo === '1' || demo === '10') {
  const { default: Projection } = await import('./demo/Projection.vue')
  createApp(Projection, { initial: Number(demo) as 1 | 10 }).use(createPinia()).mount('#app')
} else {
  createApp(App).use(createPinia()).mount('#app')
}
