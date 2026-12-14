<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowRight, Check, Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX } from '@lucide/vue'
import { people, type Hero } from '../lesson/course.ts'
import { CAST_ASSETS } from '../../work/antigravity/ag04/src/portraits.ts'
import outside from '../../work/antigravity/phase3/src/assets/encounter.jpg'
import door from '../../work/antigravity/phase3/src/assets/glass-door.jpg'
import { cast } from './outline.ts'

const props=defineProps<{ hero:Hero; paused:boolean; reduced:boolean }>()
const muted=defineModel<boolean>('muted',{ required:true })
const emit=defineEmits<{ enter:[]; choose:[person:Hero] }>()
const heroes:Hero[]=['chen','tang']
const film=ref<HTMLVideoElement>()
const choosing=ref(props.reduced)
const failed=ref(false)
const playing=ref(false)
const chrome=ref(true)
const current=ref(0)
const length=ref(38)
let timer:number|undefined
let resume=false
function wake(){
  chrome.value=true
  window.clearTimeout(timer)
  timer=window.setTimeout(()=>{if(playing.value) chrome.value=false},2400)
}
function skip(){
  resume=false
  film.value?.pause()
  choosing.value=true
}
function fallback(){
  failed.value=true
  skip()
}
async function play(){
  const v=film.value
  if(!v || props.paused || props.reduced || failed.value || choosing.value) return
  v.muted=muted.value
  try{await v.play()}
  catch(e){
    if(v.paused && !props.paused && !choosing.value && e instanceof DOMException && e.name==='NotAllowedError' && !v.muted){
      muted.value=true
      v.muted=true
      try{await v.play()}catch{wake()}
    }
  }
}
function toggle(){
  if(playing.value) film.value?.pause()
  else void play()
  wake()
}
function replay(){
  if(!film.value) return
  choosing.value=false
  film.value.currentTime=0
  void play()
}
function next(){
  if(choosing.value) emit('enter')
  else skip()
}
function seek(event:Event){
  if(film.value) film.value.currentTime=Number((event.target as HTMLInputElement).value)
}
watch(()=>props.paused,value=>{
  if(value){resume=!!film.value && !film.value.paused;film.value?.pause()}
  else if(resume){resume=false;void play()}
},{flush:'sync'})
watch(()=>props.reduced,reduced=>{if(reduced) skip()})
onMounted(play)
onBeforeUnmount(()=>{window.clearTimeout(timer);film.value?.pause()})
defineExpose({next,toggle,choosing})
</script>
<template>
  <section class="arrival" @pointermove="wake" @pointerdown="wake" @focusin="wake">
    <video v-if="!reduced && !failed" v-show="!choosing" ref="film" playsinline preload="auto"
      :muted="muted" :poster="outside" aria-label="差一分钟 · 入职第一幕" data-testid="arrival-film"
      src="/media/e01-act1.mp4" @play="playing=true;wake()" @pause="playing=false;wake()"
      @timeupdate="current=film?.currentTime||0" @loadedmetadata="length=film?.duration||38"
      @ended="skip" @error="fallback" @click="toggle"/>
    <div v-if="!choosing" class="film-tools" :class="{dimmed:!chrome && playing}">
      <button :aria-label="playing?'暂停漫剧':'播放漫剧'" @click="toggle"><Pause v-if="playing"/><Play v-else/></button>
      <button :aria-label="muted?'开启声音':'静音'" @click="muted=!muted"><VolumeX v-if="muted"/><Volume2 v-else/></button>
      <span>第一幕　差一分钟</span>
      <input aria-label="漫剧播放进度" type="range" min="0" :max="length" step=".1" :value="current" @input="seek"/>
      <button @click="skip">跳过漫剧<SkipForward/></button>
    </div>
    <div v-else class="pick-scene">
      <img class="lobby" :src="door" alt="星火数科门口"/>
      <div class="story-caption">
        <span>星火数科　/　研发一组</span>
        <h1>今天，你是谁？</h1>
        <p>报到第一天，两人在公司门口撞了个满怀。<br>“对不起！你也去研发一组？”</p>
        <div class="choice-actions">
          <button class="key-action" @click="emit('enter')">去工位 <ArrowRight/></button>
          <button v-if="!reduced && !failed" class="again" @click="replay"><RotateCcw/>重播漫剧</button>
        </div>
        <small v-if="failed" role="status">短片暂不可用，可以直接选人报到。</small>
      </div>
      <div class="new-hires">
        <button v-for="h in heroes" :key="h" :aria-pressed="hero===h" @click="emit('choose',h)">
          <img :src="CAST_ASSETS[h].portrait" alt="">
          <span><b>{{cast[h][0]}}</b><small>{{people[h].name}}</small><Check v-if="hero===h"/></span>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.arrival { position:relative; width:100%; height:100%; isolation:isolate; background:#131b22; overflow:hidden }
.arrival video,.pick-scene,.lobby { position:absolute; inset:0; width:100%; height:100% }
.arrival video { object-fit:contain; cursor:pointer }
.film-tools { display:flex; align-items:center; position:absolute; top:5%; right:3.5%; left:auto; padding:.24em .46em; gap:.45em; color:white; background:#142434d9; border-radius:.65em; font-size:var(--bar); transition:opacity .2s }
.film-tools.dimmed:not(:hover,:focus-within) { opacity:0; pointer-events:none }
.film-tools input { width:12vw; accent-color:#ff963e }
.film-tools button { padding:.55em }
.pick-scene { display:grid; grid-template-columns:42% 58%; align-items:center; padding:0 6%; isolation:isolate; background:#fffdf6 }
.lobby { z-index:-1; object-fit:cover; mask-image:linear-gradient(100deg,transparent 10%,#0002 42%,#0009) }
.story-caption { display:block; width:100%; font-size:.88em; color:#17334b }
.story-caption>span { color:#006658; font-weight:700 }
.story-caption h1 { font-size:2.55em; margin:.5em 0; font-family:"Source Han Serif SC","STZhongsong","Microsoft YaHei UI",sans-serif }
.story-caption p { font-size:.99em; font-weight:500; line-height:1.85 }
.choice-actions { display:flex; align-items:center; gap:1em; margin-top:2em }
.choice-actions .again { font-size:.84em }
.new-hires { display:flex; gap:1.4vw; justify-content:flex-end; height:min(64dvh,32vw) }
.new-hires button { position:relative; border-radius:.25em; padding:0; overflow:hidden; height:100%; aspect-ratio:3/4; background:#e9e1d8; outline:2px solid #fefdf6; box-shadow:0 .75em 1.8em #10293724; transition:transform .2s }
.new-hires button[aria-pressed=true] { outline:.19em solid #087362; transform:translateY(-2.2dvh) }
.new-hires button img { height:100%; width:100%; object-fit:cover }
.new-hires span { display:flex; align-items:center; position:absolute; bottom:0; width:100%; color:white; background:linear-gradient(transparent,#122638d9); gap:.52em; padding:2em .84em .85em }
.new-hires b { font-size:1.23em }
.new-hires small { font-size:.74em; font-weight:400 }
.new-hires span svg { margin-left:auto; color:#0b6657; background:white; border-radius:50%; padding:.18em }
@media(max-aspect-ratio:1/1) {
 .pick-scene { grid-template-columns:1fr; justify-items:center; align-content:center; gap:6vh }
 .new-hires { height: min(45dvh,54vw); gap:4vw }
 .story-caption { text-align:center }
 .choice-actions { justify-content:center }
 .film-tools span { display:none }
}
</style>
