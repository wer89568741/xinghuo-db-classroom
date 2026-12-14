<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { PhoneCall } from '@lucide/vue'
import { BG_URL, SEAT_LAYERS, SPRITES } from '../../work/antigravity/living-office/src/scene/assets'
import { DOOR_RECT, SCREENS, type Who } from '../../work/antigravity/living-office/src/scene/layout'
import Portrait from '../components/Portrait.vue'
import type { Actor, Hero } from '../lesson/course.ts'
import { cast } from './outline.ts'
import { officeWalk } from './officeActivity.ts'

const props = defineProps<{ hero: Hero; active?: Actor; returning: boolean; paused?:boolean; reduced?:boolean }>()
defineEmits<{ enter: []; talk: [actor: Actor] }>()
defineSlots<{ monitor?(): unknown }>()
const people: Who[] = ['lu', 'su', 'xu', 'chen', 'tang']
const seats = (['chen', 'tang'] as const)
const heads = { chen:[448,437], tang:[864,451], lu:[581,296], su:[766,302], xu:[1124,359] }
const screen = computed(() => SCREENS[props.hero])
const peer = computed<Hero>(()=>props.hero==='chen'?'tang':'chen')
const room = ref<HTMLDivElement>()
const elapsed = ref(0)
const mounted = ref(false)
const hidden = ref(document.hidden)
const prefersStill = window.matchMedia('(prefers-reduced-motion: reduce)')
const still = ref(prefersStill.matches)
const reduced = computed(()=>!!props.reduced || still.value)
const paused = computed(()=>!!props.paused || !!props.active || !mounted.value || hidden.value || reduced.value)
const aisleVisible = ref(false)
const framesReady = ref(false)
const walk = computed(()=>aisleVisible.value && framesReady.value ? officeWalk(peer.value,elapsed.value) : undefined)
const doorBounds={...DOOR_RECT,h:380}
const doorImage={
  ...rect(doorBounds),backgroundImage:'url('+BG_URL+')',
  backgroundPosition:(doorBounds.x/(1344-doorBounds.w)*100)+'% '+(doorBounds.y/(756-doorBounds.h)*100)+'%',
  backgroundSize:(1344/doorBounds.w*100)+'% '+(756/doorBounds.h*100)+'%',
}
// 使用已有的工作和休息两套坐姿。单次只安排一人停手，其他人继续工作。
function pose(who:Who):'work'|'slack' {
  const t=elapsed.value
  if(!framesReady.value || who===props.hero) return 'work'
  if(who==='lu' && ((t>=1.6 && t<3.7)||(t>=48 && t<50))) return 'slack'
  if(who==='xu' && ((t>=5.1 && t<7.2)||(t>=90 && t<92.4))) return 'slack'
  if(who===peer.value && ((t>=32 && t<34.6)||(t>=56 && t<58))) return 'slack'
  return 'work'
}
const seated=computed(()=>people.map(id=>{
  const action=pose(id)
  return {id,action,layer:SEAT_LAYERS[id][action]}
}))

let frame=0, last=0, resize:ResizeObserver | undefined
function tick(time:number){
  if(paused.value) return
  // 一个时钟控制人物、手和门。隐藏页不补播，暂停后从同一帧继续。
  if(time-last>=40){
    elapsed.value=(elapsed.value+Math.min(100,time-last)/1000)%103
    last=time
  }
  frame=requestAnimationFrame(tick)
}
function sync(){
  cancelAnimationFrame(frame)
  last=performance.now()
  if(!paused.value) frame=requestAnimationFrame(tick)
}
function visibility(){hidden.value=document.hidden}
function preference(){still.value=prefersStill.matches}
function reset(){elapsed.value=0}
watch(paused,sync,{flush:'sync'})
watch([()=>props.hero,reduced],reset,{flush:'sync'})
onMounted(()=>{
  resize=new ResizeObserver(([entry])=>{
    // 竖屏裁去咖啡台时，保留人在座位上，避免走出可点击范围。
    const {width,height}=entry.contentRect
    if(width && height) aisleVisible.value=width/height>=1.16
  })
  if(room.value) resize.observe(room.value)
  document.addEventListener('visibilitychange',visibility)
  prefersStill.addEventListener('change',preference)
  const urls=[...Object.values(SEAT_LAYERS).map(s=>s.slack.url),
    ...seats.flatMap(id=>Object.values(SPRITES[id]).map(f=>f.url))]
  void Promise.all(urls.map(url=>{
    const image=new Image()
    image.src=url
    return image.decode()
  })).then(()=>{ framesReady.value=true }).catch(()=>{ /* 缺帧时保留原坐姿和交谈。 */ })
  mounted.value=true
})
onActivated(()=>{mounted.value=true})
onDeactivated(()=>{mounted.value=false;reset()})
onBeforeUnmount(()=>{
  mounted.value=false
  resize?.disconnect()
  document.removeEventListener('visibilitychange',visibility)
  prefersStill.removeEventListener('change',preference)
})
function rect({x,y,w,h}: {x:number; y:number; w:number; h:number}) {
  return {left: x/13.44+'%', top: y/7.56+'%', width: w/13.44+'%', height: h/7.56+'%'}
}
// 两位实习生的头发遮住了部分显示器。交谈热区只落在屏幕外，保留整个屏幕的点击范围。
function chatArea(who: Who) {
  if(who===peer.value && walk.value && walk.value.alpha>0){
    const box=walk.value.rect
    // 过道同事从前排经过时，交谈区域彼此不重叠。
    return rect({...box,y:box.y+box.h*.08,h:box.h*.68})
  }
  const [cx,cy] = heads[who]
  const left = who === 'tang' ? SCREENS.tang.x + SCREENS.tang.w : cx - 60
  const right = who === 'chen' ? SCREENS.chen.x : cx + 60
  return rect({x:left,y:cy-64,w:right-left,h:132})
}
function holdWalker(event:PointerEvent,who:Who) {
  if(who===peer.value && walk.value && event.isPrimary)
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
</script>

<template>
  <div ref="room" class="room" :class="{ speaking: active, still:reduced }" aria-label="研发一组办公室">
    <div class="office-world">
      <img class="back" :src="BG_URL" alt="星火数科研发一组，陆工穿格子衫坐在后排左边" />
      <div v-if="walk?.door" class="door" :style="rect(doorBounds)" aria-hidden="true"></div>
      <div v-if="walk?.door" class="door-panel" :style="{...doorImage,transform:'perspective(32cqw) rotateY('+walk.door*70+'deg)'}" aria-hidden="true"></div>
      <div v-for="{id,action,layer} in seated" v-show="!walk || id!==peer" :key="id" class="seated"
        :class="[id,{front: seats.some(s=>s===id),listening:active===id}]" :data-pose="action" :data-staff="id"
        :style="{...rect(layer),'--age':-elapsed+'s'}" aria-hidden="true">
        <img :src="layer.url" alt="" />
        <template v-if="action==='work' && !reduced">
          <img class="gesture" :src="layer.url" alt=""/>
          <svg v-if="id==='lu'" class="blink" viewBox="0 0 238 449">
            <path fill="#ffddc4" d="M28 168Q48 159 66 167L65 193Q50 200 29 191Z M108 168Q130 160 151 168L150 191Q128 199 109 192Z"/>
            <path d="M35 177Q47 184 61 177 M113 177Q128 185 143 177"/>
          </svg>
          <svg v-else-if="id==='su'" class="blink" viewBox="0 0 335 459">
            <ellipse cx="171" cy="177" rx="26" ry="24"/><ellipse cx="259" cy="176" rx="24" ry="24"/>
            <path d="M152 175Q170 189 191 176 M242 175Q259 189 274 175"/>
          </svg>
          <svg v-else-if="id==='xu'" class="blink" viewBox="0 0 339 549">
            <ellipse cx="117" cy="185" rx="20" ry="26"/><ellipse cx="199" cy="190" rx="32" ry="27"/>
            <path d="M103 183Q114 196 129 187 M177 188Q196 205 219 190"/>
          </svg>
        </template>
      </div>
      <div v-if="walk" class="walker" :class="{listening:active===peer}" :data-staff="peer" :data-pose="walk.activity"
        :style="{...rect(walk.rect),opacity:walk.alpha}" aria-hidden="true">
        <img :src="walk.url" :style="{transform:walk.flip?'scaleX(-1)':undefined}" alt=""/>
      </div>
      <div v-for="seat in seats" :key="'screen-'+seat" class="screen" :class="{ mine:seat === hero }"
        :style="rect(SCREENS[seat])" inert aria-hidden="true">
        <div v-if="hero === seat" class="monitor-preview">
          <slot name="monitor"><img class="standby" src="/spark.svg" alt="" /></slot>
        </div>
      </div>
      <button v-if="!active" type="button" data-testid="computer" class="monitor-target" :class="hero"
        :aria-label="returning ? '回电脑继续' : '进入我的电脑'" :style="rect(screen)" @click="$emit('enter')" />
      <button v-for="who in people" :key="'chat-'+who" type="button" class="chat-target" :class="{selected:active === who}"
        :data-person="who" :aria-label="'和'+cast[who][1]+cast[who][0]+'交谈'"
        :style="chatArea(who)" @pointerdown="holdWalker($event,who)" @click="$emit('talk',who)">
        <span><small>{{ cast[who][1] }}</small>{{ cast[who][0] }}</span>
      </button>
      <button type="button" class="visitor" :class="{selected: active === 'zhou'}" aria-label="和产品经理老周交谈"
        data-person="zhou" @click="$emit('talk','zhou')">
        <Portrait who="zhou" /><span>老周</span><PhoneCall />
      </button>
    </div>
  </div>
</template>

<style scoped>
.room { position:absolute; inset:0; container-type:size; overflow:hidden; background:#dbdfda }
.office-world { position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:min(100%,238cqh); aspect-ratio:16/9; container-type:inline-size }
.back,.seated,.walker,.door,.door-panel,.screen,.chat-target,.visitor,.monitor-target { position:absolute }
.back { inset:0; width:100%; height:100% }
.seated,.walker,.door,.door-panel { pointer-events:none }
.seated>img,.seated>svg { position:absolute; inset:0; width:100%; height:100% }
.seated.listening,.walker.listening { filter:drop-shadow(0 0 .36cqw #fffde9) }
.door,.door-panel { clip-path:polygon(4% 0,94% 2%,94% 84%,4% 100%) }
.door { background:linear-gradient(100deg,#483e35,#796658) }
.door-panel { transform-origin:left center }
.walker { z-index:3 }
.walker img { position:relative; width:100%; height:100%; filter:drop-shadow(0 .1cqw .1cqw #2c271f1a) }
.walker:before {
  content:""; position:absolute; width:98%; height:10%; left:-6%; top:94%;
  background:radial-gradient(ellipse closest-side,#613f2c63,#794f2f2b 58%,transparent);
}
.front { z-index:2 }
/* 按画稿的手腕和眼睛局部定位。桌面、椅背、头发和显示器均固定。 */
.gesture {
  animation:typing 2.9s ease-in-out var(--age) infinite paused;
  transform-origin:var(--pivot);
  mask-image:radial-gradient(ellipse var(--patch),#000 64%,transparent 96%);
}
.chen { --pivot:72% 53%; --patch:14% 6.8% at 84% 50% }
.tang { --pivot:19% 55%; --patch:12% 6% at 11% 48% }
.lu { --pivot:83% 85%; --patch:17% 7% at 61% 90% }
.su { --pivot:37% 77%; --patch:10% 8% at 31% 89% }
.xu { --pivot:30% 64%; --patch:20% 6% at 8% 68% }
.tang .gesture { animation-duration:3.4s; animation-direction:reverse }
.lu .gesture { animation-duration:2.4s; animation-direction:reverse }
.xu .gesture { animation-duration:4.3s }
.su .gesture { animation-name:mouse; animation-duration:4.8s }
.blink { fill:#ffddc7; opacity:0; animation:blink 4.4s steps(1) var(--age) infinite paused }
.blink path:not([fill]) { fill:none; stroke:#442e27; stroke-width:5; stroke-linecap:round }
.su .blink { animation-duration:3.85s }
.xu .blink { animation-duration:5.65s }
@keyframes typing {
  0%,8%,16%,24%,53%,61%,75%,83%,100% { transform:none }
  4%,20%,57%,79% { transform:translateY(-.09cqw) rotate(-1.3deg) }
  12%,49%,71% { transform:translate(.08cqw,-.035cqw) rotate(1.4deg) }
}
@keyframes mouse {
  0%,20%,57%,100% { transform:none }
  29%,36% { transform:translate(-.22cqw,.05cqw) }
  66%,73% { transform:translate(.05cqw,-.16cqw) }
}
@keyframes blink {
  0%,37%,100% { opacity:0 }
  34% { opacity:1 }
}
.screen { background:linear-gradient(140deg,#203550,#142235); z-index:1; overflow:hidden; pointer-events:none }
.mine { background:#f9fbff }
.monitor-preview { position:absolute; inset:0; container-type:size; overflow:hidden }
.standby { position:absolute; width:37%; top:50%; left:50%; transform:translate(-50%,-50%) }
.office-world button.monitor-target { z-index:5; background:none; border-radius:1px; padding:0 }
.monitor-target:focus-visible { outline:2px solid #155b9e; outline-offset:3px; box-shadow:inset 0 0 0 2px #fff }
.chat-target,.visitor { z-index:4; font-size:clamp(13px,1.08cqw,20px) }
.chat-target span {
  position:absolute; left:50%; transform:translateX(-50%); bottom:109%; display:none; align-items:baseline; gap:.45em; padding:.27em .62em;
  color:#203953; background:#fffffff2; border-radius:.4em; box-shadow:0 2px 8px #21333724; pointer-events:none
}
.chat-target small { font-size:.9em; font-weight:500; color:#536578 }
.chat-target:focus-visible { outline:none }
.chat-target:focus-visible span { display:flex; outline:2px solid #155b9e }
.chat-target.selected span,.visitor.selected { display:flex; box-shadow:0 0 0 2px white,0 .12em .65em #1c363e36; background:#154b51; color:white }
.chat-target.selected small { color:#c8ebe5 }
@media (hover:hover) {
  .monitor-target:hover { box-shadow:inset 0 0 0 1px #fffc }
  .chat-target:hover:not(.selected) span { display:flex }
}
@media (pointer:coarse) {
  .monitor-target::after,.visitor::after { content:""; position:absolute; width:100%; min-width:44px; height:100%; min-height:44px }
}
.visitor { left:29.6%; top:21%; background:#f7fafc; padding:.2cqw .7cqw .2cqw .22cqw; border:1px solid #34526833; border-radius:4cqw; color:#205756; font-size:max(12px,1.15cqw) }
.visitor .portrait { width:max(22px,2.6cqw) }
@container (width < 640px) {
  .visitor { left:27%; top:15% }
  .chat-target[data-person=xu] span { left:auto; right:0; transform:none }
}
@container (aspect-ratio < 1.6) { .office-world { width:112% } }
@container (aspect-ratio < 1.15) { .office-world { width:135%; left:45% } }
</style>
