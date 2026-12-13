<script setup lang="ts">
import { computed, ref } from 'vue'
import { Minus, Square, X } from '@lucide/vue'
import { closeWin, focusWin, minimizeWin, type DeskWindow } from './store'

const props = defineProps<{ win: DeskWindow; mini: boolean; scale: number; focused: boolean; desktopH: number }>()

const style = computed(() => ({
  left: `${props.win.x}px`,
  top: `${props.win.y}px`,
  width: `${props.win.w}px`,
  height: `${props.win.h}px`,
  zIndex: props.win.z,
}))

const dragging = ref(false)
let start = { mx: 0, my: 0, x: 0, y: 0 }

function onDown(e: PointerEvent): void {
  if (props.mini) return
  focusWin(props.win.id)
  if ((e.target as HTMLElement).closest('button')) return
  dragging.value = true
  start = { mx: e.clientX, my: e.clientY, x: props.win.x, y: props.win.y }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function onMove(e: PointerEvent): void {
  if (!dragging.value) return
  const nx = start.x + (e.clientX - start.mx) / props.scale
  const ny = start.y + (e.clientY - start.my) / props.scale
  props.win.x = Math.round(Math.max(-props.win.w + 120, Math.min(1600 - 120, nx)))
  props.win.y = Math.round(Math.max(0, Math.min(props.desktopH - 90, ny)))
}
function onUp(): void {
  dragging.value = false
}
</script>

<template>
  <section class="win" :class="{ focused, mini }" :style="style" @pointerdown="!mini && focusWin(win.id)">
    <header class="titlebar" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp">
      <slot name="icon" />
      <span class="title">{{ win.title }}</span>
      <div class="ctrls">
        <button tabindex="-1" aria-label="最小化" @click="minimizeWin(win.id)"><Minus :size="15" /></button>
        <button tabindex="-1" aria-label="最大化"><Square :size="12" /></button>
        <button tabindex="-1" class="close" aria-label="关闭" @click="closeWin(win.id)"><X :size="16" /></button>
      </div>
    </header>
    <div class="body"><slot /></div>
  </section>
</template>

<style scoped>
.win {
  position: absolute;
  display: flex;
  flex-direction: column;
  background: #f3f3f3;
  border: 1px solid #b9c0c8;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 10px 30px rgba(15, 30, 50, 0.22), 0 2px 6px rgba(15, 30, 50, 0.12);
}
.win.focused {
  border-color: #7d97b4;
  box-shadow: 0 18px 44px rgba(15, 30, 50, 0.3), 0 2px 8px rgba(15, 30, 50, 0.16);
}
.titlebar {
  height: 34px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 12px;
  background: #eef1f5;
  color: #1f2a37;
  font-size: 13px;
  user-select: none;
  cursor: default;
}
.focused .titlebar {
  background: #dfe8f3;
}
.title {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ctrls {
  display: flex;
  height: 100%;
}
.ctrls button {
  width: 44px;
  height: 100%;
  display: grid;
  place-items: center;
  border: 0;
  background: transparent;
  color: #334;
}
.ctrls button:hover {
  background: rgba(0, 0, 0, 0.08);
}
.ctrls .close:hover {
  background: #e81123;
  color: #fff;
}
.body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
</style>
