<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getAvailableSpriteSets, loadAllAssets, type LoadedAssets } from './assets/assetLoader'
import { LivingOfficeEngine } from './behavior/officeEngine'
import ExperienceView from './components/ExperienceView.vue'
import DirectorView from './components/DirectorView.vue'

declare global {
  interface Window {
    __AG07_MODE__?: 'experience' | 'director'
    __AG07_ENGINE__?: LivingOfficeEngine
  }
}

const isDirector =
  window.__AG07_MODE__ === 'director' ||
  new URLSearchParams(window.location.search).get('mode') === 'director'

const engine = new LivingOfficeEngine(getAvailableSpriteSets())
window.__AG07_ENGINE__ = engine

const assets = ref<LoadedAssets | null>(null)
const loadError = ref<string>('')

onMounted(async () => {
  try {
    assets.value = await loadAllAssets()
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err)
  }
})
</script>

<template>
  <div v-if="loadError" class="loading-box err">素材加载失败：{{ loadError }}</div>
  <div v-else-if="!assets" class="loading-box">正在加载星火数科动态办公室高清素材…</div>
  <DirectorView v-else-if="isDirector" :engine="engine" :assets="assets" />
  <ExperienceView v-else :engine="engine" :assets="assets" />
</template>

<style>
*,
*::before,
*::after {
  box-sizing: border-box;
}
html,
body,
#app {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #e4e8e3;
}
.loading-box {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  font: 600 15px/1.5 'Microsoft YaHei UI', sans-serif;
  color: #364b60;
}
.loading-box.err {
  color: #b83227;
}
</style>
