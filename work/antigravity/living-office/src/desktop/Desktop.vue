<script setup lang="ts">
import { computed } from 'vue'
import { Database, MessageSquare, Search, Store, Volume2, Wifi } from '@lucide/vue'
import WindowFrame from './WindowFrame.vue'
import SsmsApp from './SsmsApp.vue'
import ShopApp from './ShopApp.vue'
import ChatApp from './ChatApp.vue'
import { DESK_W, desk, focusWin, toggleTaskbar, type AppId } from './store'

const props = defineProps<{ mini: boolean; scale: number; owner: string }>()

const rootStyle = computed(() => ({
  width: `${DESK_W}px`,
  height: `${desk.height}px`,
  transform: `scale(${props.scale})`,
}))

const icons: { id: AppId; label: string; icon: unknown; color: string }[] = [
  { id: 'ssms', label: 'SSMS', icon: Database, color: '#c8a227' },
  { id: 'shop', label: '湘农鲜达后台', icon: Store, color: '#ff8534' },
  { id: 'chat', label: '星火 IM', icon: MessageSquare, color: '#3d7bd9' },
]

function iconOf(id: AppId): { icon: unknown; color: string } {
  const i = icons.find((x) => x.id === id)!
  return { icon: i.icon, color: i.color }
}
</script>

<template>
  <div class="desktop" :class="{ mini }" :style="rootStyle" :inert="mini || undefined">
    <div class="wall">
      <div class="orange"><i /></div>
      <div class="owner">{{ owner }} 的工位 · 星火数科研发一组</div>
    </div>
    <div class="icons">
      <button v-for="i in icons" :key="i.id" class="dicon" @dblclick="focusWin(i.id)">
        <span class="ibox" :style="{ background: i.color }"><component :is="i.icon" :size="26" color="#fff" /></span>
        <span>{{ i.label }}</span>
      </button>
    </div>
    <template v-for="w in desk.windows" :key="w.id">
      <WindowFrame v-if="w.open && !w.min" :win="w" :mini="mini" :scale="scale" :focused="desk.focus === w.id" :desktop-h="desk.height">
        <template #icon><component :is="iconOf(w.id).icon" :size="15" :color="iconOf(w.id).color" /></template>
        <SsmsApp v-if="w.id === 'ssms'" :mini="mini" />
        <ShopApp v-else-if="w.id === 'shop'" />
        <ChatApp v-else />
      </WindowFrame>
    </template>
    <footer class="taskbar">
      <div class="center">
        <span class="start"><span class="spark" /></span>
        <span class="tbtn"><Search :size="20" /></span>
        <button
          v-for="i in icons"
          :key="i.id"
          class="tbtn app"
          :class="{ open: desk.windows.find((w) => w.id === i.id)?.open, active: desk.focus === i.id }"
          @click="toggleTaskbar(i.id)"
        >
          <component :is="i.icon" :size="21" :color="i.color" />
        </button>
      </div>
      <div class="tray">
        <span class="sim">教学模拟</span>
        <Wifi :size="16" /><Volume2 :size="16" />
        <span class="clock">{{ desk.clock }}</span>
      </div>
    </footer>
    <div v-if="!desk.engineReady" class="boot">{{ desk.engineError || '正在连接练习库…' }}</div>
  </div>
</template>

<style scoped>
.desktop {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  overflow: hidden;
  background: #c2eeca;
  font-family: 'Microsoft YaHei UI', 'Microsoft YaHei', 'Segoe UI', sans-serif;
  user-select: none;
}
.desktop.mini {
  pointer-events: none;
}
.wall {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 50% 45%, #d4f5d9 0%, #c2eeca 60%, #b3e4bd 100%);
}
.orange {
  position: absolute;
  left: 50%;
  top: 44%;
  width: 260px;
  height: 250px;
  margin: -125px 0 0 -130px;
  border-radius: 50%;
  background: radial-gradient(circle at 36% 34%, #ffd27a 0%, #ff9a2e 45%, #f07a12 75%);
  box-shadow: 0 30px 50px rgba(80, 120, 60, 0.25);
}
.orange i {
  position: absolute;
  top: -40px;
  left: 140px;
  width: 120px;
  height: 64px;
  border-radius: 80px 0;
  background: linear-gradient(135deg, #5cbf62, #2f8a3c);
  transform: rotate(-12deg);
}
.owner {
  position: absolute;
  left: 50%;
  top: 72%;
  transform: translateX(-50%);
  color: #3f6b4a;
  font-size: 18px;
  letter-spacing: 1px;
  opacity: 0.75;
}
.icons {
  position: absolute;
  left: 14px;
  top: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.dicon {
  width: 82px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 6px 2px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #1d2f22;
  font: inherit;
  font-size: 12.5px;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.6);
}
.dicon:hover {
  background: rgba(255, 255, 255, 0.35);
  border-color: rgba(255, 255, 255, 0.6);
}
.ibox {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.18);
}
.taskbar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(240, 244, 248, 0.88);
  border-top: 1px solid rgba(255, 255, 255, 0.8);
  backdrop-filter: blur(12px);
}
.center {
  display: flex;
  gap: 4px;
  align-items: center;
}
.start,
.tbtn {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: #233;
  position: relative;
}
.tbtn:hover {
  background: rgba(0, 0, 0, 0.06);
}
.tbtn.open::after {
  content: '';
  position: absolute;
  bottom: 2px;
  left: 50%;
  width: 6px;
  height: 3px;
  margin-left: -3px;
  border-radius: 2px;
  background: #8a96a6;
}
.tbtn.active::after {
  width: 16px;
  margin-left: -8px;
  background: #1f6fd1;
}
.spark {
  width: 22px;
  height: 22px;
  background: radial-gradient(circle at 40% 40%, #ffb35c, #ff7a12 70%);
  clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
}
.tray {
  position: absolute;
  right: 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  color: #233;
  font-size: 13px;
}
.tray .sim {
  padding: 2px 8px;
  border-radius: 999px;
  background: #fff4dc;
  color: #8a5a00;
  font-size: 12px;
}
.boot {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  padding: 14px 24px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.9);
  font-size: 18px;
}
</style>
