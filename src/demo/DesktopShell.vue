<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { Database, DoorOpen, FolderOpen, Mail, MessageSquare, Minus, Square, Store, X, Copy, Wifi, Volume2 } from '@lucide/vue'
import type { Hero } from '../lesson/course.ts'
import { cast } from './outline.ts'
type AppId = 'mail'|'shop'|'im'|'ssms'|'files'
const apps = [
  { id:'mail', label:'星火邮箱', icon:Mail, color:'#087dc6' },
  { id:'im', label:'星火 IM', icon:MessageSquare, color:'#465fe2' },
  { id:'ssms', label:'SSMS', icon:Database, color:'#c59720' },
  { id:'shop', label:'湘农鲜达后台', icon:Store, color:'#ef791d' },
  { id:'files', label:'项目资料', icon:FolderOpen, color:'#d89d27' },
] as const
const props=defineProps<{ hero:Hero; unread:boolean; subject:string; inside:boolean }>()
const emit=defineEmits<{ leave:[]; focus:[app:AppId] }>()
const stack=ref<AppId[]>([])
const current=computed(()=>stack.value.at(-1))
const opened=reactive(new Set<AppId>())
const maximized=reactive(new Set<AppId>())
const hidden=ref<AppId[]>([])
const trayTime=ref('')
function tick(){ trayTime.value=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}) }
let timer:number
onMounted(()=>{tick();timer=window.setInterval(tick,10000)})
onBeforeUnmount(()=>window.clearInterval(timer))
const area=ref<HTMLElement>()
const position=reactive<Partial<Record<AppId,{left:string;top:string}>>>({})
let drag:{x:number;y:number;id:AppId;w:number;h:number}|undefined
function start(event:PointerEvent,id:AppId){
  if(maximized.has(id)||event.button!==0||(event.target as Element).closest('button')||!area.value) return
  const handle=event.currentTarget as HTMLElement
  const frame=handle.parentElement!
  if(frame.offsetWidth>=area.value.clientWidth) return
  drag={id,x:event.clientX-frame.offsetLeft,y:event.clientY-frame.offsetTop,w:frame.offsetWidth,h:frame.offsetHeight}
  handle.setPointerCapture(event.pointerId)
}
function move(e:PointerEvent){
  if(!drag||!area.value) return
  const w=area.value.clientWidth,h=area.value.clientHeight
  position[drag.id]={
    left:Math.max(0,Math.min(w-drag.w,e.clientX-drag.x))/w*100+'%',
    top:Math.max(0,Math.min(h-drag.h,e.clientY-drag.y))/h*100+'%',
  }
}
function zoom(id:AppId) { if(maximized.has(id)) maximized.delete(id);else maximized.add(id) }
function open(id:AppId){
  opened.add(id)
  hidden.value=[]
  if(current.value!==id) stack.value=[...stack.value.filter(x=>x!==id),id]
  emit('focus',id)
}
function minimize(id:AppId){
  stack.value=stack.value.filter(x=>x!==id)
  if(current.value) emit('focus',current.value)
}
function close(id:AppId){ minimize(id);opened.delete(id) }
function desktop(){
  if(stack.value.length){hidden.value=stack.value;stack.value=[]}
  else if(hidden.value.length){stack.value=hidden.value;hidden.value=[];emit('focus',current.value!)}
}
function title(id:AppId,label:string){
  if(id==='ssms') return 'Microsoft SQL Server Management Studio'
  if(id==='files') return '湘农鲜达　/　项目资料'
  return label
}
defineExpose({open,current})
</script>

<template>
  <div class="work-desktop" :class="{mini:!inside}" :inert="!inside" :data-active="current">
    <div ref="area" class="desktop-area">
      <div class="wall-art"><div class="fruit"></div><span>{{cast[props.hero][0]}} 的工位　·　星火数科研发一组</span></div>
      <div class="shortcuts">
        <button v-for="a in apps" :key="a.id" :data-app="a.id" @click="open(a.id)">
          <span class="app-icon" :style="{'--icon':a.color}"><component :is="a.icon"/></span>{{a.label}}
        </button>
      </div>
      <section v-for="a in apps" v-show="stack.includes(a.id)" :key="a.id" class="app-window" :data-window="a.id"
        :aria-label="a.label" :class="{maximized:maximized.has(a.id),focused:current===a.id}"
        :style="{...position[a.id],zIndex:stack.indexOf(a.id)+2}" @pointerdown.capture="current!==a.id && open(a.id)"
        @focusin="current!==a.id && inside && open(a.id)">
        <header class="titlebar" @pointerdown="start($event,a.id)" @pointermove="move"
          @lostpointercapture="drag=undefined" @dblclick="!($event.target as Element).closest('button') && zoom(a.id)">
          <component :is="a.icon" :color="a.color"/><span>{{title(a.id,a.label)}}</span>
          <button :aria-label="'最小化'+a.label" @click="minimize(a.id)"><Minus/></button>
          <button :aria-label="(maximized.has(a.id)?'还原':'最大化')+a.label" @click="zoom(a.id)"><Copy v-if="maximized.has(a.id)"/><Square v-else/></button>
          <button :aria-label="'关闭'+a.label" class="close-app" @click="close(a.id)"><X/></button>
        </header>
        <div class="app-body"><slot :name="a.id" /></div>
      </section>
      <button v-if="unread && !current" class="mail-toast" @click="open('mail')">
        <span><Mail/>星火邮箱　·　新邮件</span><b>研发主管　岚姐</b>{{subject}}
      </button>
    </div>
    <footer class="workbar">
      <button aria-label="回办公室" title="回办公室 (Esc)" @click="emit('leave')"><DoorOpen/><span>办公室</span></button>
      <div class="pinned">
        <button title="显示桌面" aria-label="显示桌面" @click="desktop"><img src="/spark.svg" alt=""></button>
        <button v-for="a in apps" :key="a.id" :title="a.label" :aria-label="a.label" :data-pin="a.id"
          :class="{opened:opened.has(a.id),selected:current===a.id,badge:a.id==='mail' && unread}"
          @click="current===a.id?minimize(a.id):open(a.id)">
          <span class="app-icon" :style="{'--icon':a.color}"><component :is="a.icon"/></span>
        </button>
      </div>
      <div class="work-tray"><span>教学模拟</span><Wifi/><Volume2/>{{trayTime}}</div>
    </footer>
  </div>
</template>

<style scoped>
.work-desktop {
  --ui:clamp(14px,min(1.15vw,2.1dvh),28px);
  position:absolute; top:0; left:0; width:100vw; height:100dvh; display:grid;
  grid-template-rows: minmax(0,1fr) 3.35em; font-size:var(--ui); overflow:hidden;
  color:#233143; font-family:"Segoe UI","Microsoft YaHei UI",sans-serif;
  background:radial-gradient(ellipse at 51% 42%,#e3f9df,#c5efce 61%,#acdfbd);
}
.work-desktop.mini { pointer-events:none; transform-origin:0 0; transform:scale(calc(100cqw / 100vw),calc(100cqh / 100dvh)) }
.desktop-area { position:relative; overflow:hidden }
.wall-art { position:absolute; inset:0; display:grid; justify-items:center; align-content:center; gap:5dvh; margin-bottom:1vh; pointer-events:none }
.wall-art span { font-size:1.17em; color:#396e56; letter-spacing:.06em; font-weight:500 }
.fruit { position:relative; width:min(28vw,34dvh); aspect-ratio:1; border-radius:50%; background:radial-gradient(circle at 32% 29%,#ffd984,#ff9c31 48%,#f27b17 76%); box-shadow:inset -.6em -1.2em 2em #ed671733,0 2em 3.3em -1em #56763166 }
.fruit:after { content:""; position:absolute; width:47%; height:25%; top:-18%; left:51%; border-radius:100% 0 90% 0; background:linear-gradient(140deg,#78ca62,#197b44); transform:rotate(-9deg) }
.shortcuts { position:absolute; inset:1.6em auto 1em .7em; display:flex; flex-flow:column wrap; gap:.9em; user-select:none }
.shortcuts button { width:7.1em; padding:.45em .1em; flex-direction:column; font-weight:500; gap:.45em; text-shadow:0 1px 2px #fffc }
.shortcuts button:hover,.workbar button:hover { background:#ffffff75!important }
.app-icon { display:grid; place-items:center; background:linear-gradient(140deg,#fff2,transparent 70%),var(--icon); width:3.25em; height:3.25em; color:white; border-radius:24%; box-shadow:0 .18em .48em #18484836,inset 0 1px 2px #fff6 }
.app-icon svg { width:62%; height:62%; stroke-width:1.75 }
.workbar { z-index:9; padding:0 .8em; display:grid; grid-template-columns:1fr auto 1fr; align-items:center; background:#f4faffdf; border-top:1px solid #fff; user-select:none }
.workbar button { font-weight:500; padding:.45em .72em; justify-self:start }
.pinned,.work-tray { display:flex; align-items:center; gap:.35em }
.pinned button { position:relative; width:3.05em; height:2.9em; padding:0 }
.pinned img { width:1.85em }
.pinned .app-icon { width:1.84em; height:1.84em; box-shadow:0 .1em .24em #213c5324 }
.pinned .opened:after { content:""; position:absolute; bottom:0; width:.52em; height:.18em; border-radius:4px; background:#9aa8b2 }
.pinned .selected { background:white }
.pinned .selected:after { width:1.22em; background:#2775bc }
.pinned .badge:before { content:""; position:absolute; top:.26em; right:.27em; width:.65em; height:.65em; border-radius:50%; background:#ee4c31; border:2px solid white }
.work-tray { justify-self:end; gap:.72em; font-variant-numeric:tabular-nums; font-size:.91em }
.work-tray span { color:#53646c }
.mail-toast { position:absolute; right:1.2em; bottom:1.2em; display:flex; flex-direction:column; text-align:left; white-space:normal; align-items:flex-start; gap:.35em; font-size:1.1em; padding:1em 1.32em 1.25em; width:min(22em,88%); box-shadow:0 .4em 2em #173a4830; background:#fbfdfffa; border:1px solid white; border-radius:.85em; font-weight:400; animation:notify .26s ease-out }
.mail-toast span { display:flex; align-items:center; gap:.5em; color:#26709c; font-size:.88em; margin-bottom:.38em }
.mail-toast b { font-size:1.08em }
@keyframes notify { from {opacity:.2; transform:translateY(1em)} }
.app-window { position:absolute; display:grid; grid-template-rows:2.48em minmax(0,1fr); background:white; border:1px solid #2a435633; border-radius:.65em; box-shadow:0 .45em 1.3em #152c4328; overflow:hidden; left:11%; top:6%; width:82%; height:88% }
.app-window.focused { box-shadow:0 .85em 2.6em #122e4645,0 .15em .65em #132f411a }
.titlebar { display:flex; align-items:center; background:#f0f3f6; gap:.6em; padding-left:1em; user-select:none; touch-action:none; border-bottom:1px solid #d8dee4 }
.focused .titlebar { background:#e2ebf5 }
.titlebar span { flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:.95em }
.titlebar button { border-radius:0; padding:0; height:100%; width:2.6em; flex:none }
.titlebar button svg { width:1em; height:1em }
.titlebar button:hover { background:#cbd9e5!important; color:inherit!important }
.titlebar .close-app:hover { background:#bd3434!important; color:white!important }
.app-body { position:relative; min-height:0; overflow:auto; min-width:0 }
.app-window[data-window=files] { left:9%; width:87%; height:93%; top:3% }
.app-window[data-window=ssms] { left:2%; width:74%; height:96%; top:2% }
.app-window[data-window=shop] { left:76.5%; width:23%; height:48%; top:2% }
.app-window[data-window=im] { left:58%; width:41%; height:78%; top:18% }
.app-window.maximized { border-radius:0 }
@media(max-width:980px) {
  .app-window[data-window] { inset:0!important; width:100%; height:100%; border:0; border-radius:0 }
  .work-tray span,.work-tray svg { display:none }
}
.app-window.maximized { inset:0!important; width:100%; height:100% }
@media(max-width:600px){ .workbar { padding:0 .2em } .workbar button span:not(.app-icon),.work-tray {display:none} .pinned {gap:0} .pinned button {width:2.62em} }
</style>
