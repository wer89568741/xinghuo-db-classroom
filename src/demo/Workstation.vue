<script setup lang="ts">
import { computed, nextTick, onActivated, onDeactivated, ref } from 'vue'
import { BookOpen, Database, FileText, FolderOpen, Mail, Store, Sunset } from '@lucide/vue'
import initSqlJs, { type SqlJsStatic } from 'sql.js'
import wasm from 'sql.js/dist/sql-wasm-browser.wasm?url'
import type { Actor, Hero } from '../lesson/course.ts'
import type { E01JudgmentId } from '../lesson/e01.ts'
import OfficeScene from './OfficeScene.vue'
import DeskTransition from './DeskTransition.vue'
import Conversation from './Conversation.vue'
import DesktopShell from './DesktopShell.vue'
import DeskReference from './DeskReference.vue'
import Messenger from './Messenger.vue'
import Mailbox from './Mailbox.vue'
import Studio from './Studio.vue'
import IntroTask from './IntroTask.vue'
import Experiment from './Experiment.vue'
import { cast, objectives, type Step, type Lesson, type Trials } from './outline.ts'
import { runTrial, type Trial } from './lab.ts'
import type { QueryReply, ReplayResult } from './workbench.ts'

const props=defineProps<{lesson:Lesson;hero:Hero;frozen:boolean;muted:boolean;reduced:boolean}>()
const first=computed(()=>props.lesson===1)
const page=ref<Step>('office')
const file=ref<Step>(first.value?'slips':'brief')
const queryPage=ref<Step>('connect')
const monitor=ref<HTMLElement>()
const fullScreen=ref<HTMLElement>()
const shotScreen=ref<HTMLElement>()
const travelling=ref(false)
const cut=ref<InstanceType<typeof DeskTransition>>()
const desk=ref<InstanceType<typeof DesktopShell>>()
const studio=ref<InstanceType<typeof Studio>>()
const actor=ref<Actor>()
const inside=ref(false)
const enabled=ref(true)
const read=ref(false)
const attachment=ref(false)
const lookingUp=ref(false)
const edited=ref(false)
const reply=ref(false)
const receipt=ref('')
const finished=ref(false)
const dismissed=ref(false)
const state=ref<QueryReply>()
const proof=ref<ReplayResult>()
const script=ref('')
const subject=computed(()=>first.value?'桥头合作社的橙子，要不要补发？':'请把试运行库交给下一位同事')
function newSession(){
  return {
    draft:{ choice:null as E01JudgmentId|null, marked:[] as string[], questions:[] as string[], version:0, checked:false, summary:false },
    prediction:null as 'pass'|'stop'|null, trials:{} as Trials, zero:false,
  }
}
const session = ref(newSession())
const runKey = computed<Trial>(()=>page.value==='negative' && session.value.zero?'zero':page.value as Trial)
const sceneContext = computed(()=>{
  if (first.value) return ['slips','questions','review'].includes(page.value)?session.value.draft.choice??'none':'none'
  const reading = session.value.trials[runKey.value]
  if (reading) return runKey.value + (reading.guarded?'-yes':'-no')
  if (page.value==='build' && session.value.prediction) return 'predict-'+session.value.prediction
  return 'none'
})
let sql:SqlJsStatic | undefined
let ticket=0
const running=ref(false)
const error=ref('')
function interrupt() {
  ticket++
  running.value=false
  actor.value=undefined
}
async function run(guarded:boolean) {
  if (running.value || props.frozen || !inside.value) return
  const trial=runKey.value
  const id=++ticket
  error.value=''
  running.value=true
  try {
    if (!sql) {
      const res=await fetch(wasm)
      if(!res.ok) throw new Error()
      sql=await initSqlJs({ wasmBinary: await res.arrayBuffer() })
    }
    if (ticket!==id) return
    session.value.trials[trial]={guarded, result:runTrial(sql,trial,guarded)}
  } catch {
    if(ticket===id) error.value='沙盒未能执行，请重试或改用 SSMS 独立核对。'
  } finally {
    if(ticket===id) running.value=false
  }
}
function predict(value:'pass'|'stop'|null) {
  session.value.prediction=value
  delete session.value.trials.build
}

const documents=computed<[Step,string][]>(()=>first.value?[
  ['slips','接单与发货单'],['excel','桥头合作社.xlsx'],['questions','回复岚姐'],
  ['dbms','数据管理手册'],['connect','首次连接.sql'],['map','培训日程'],['criteria','验收标准'],['homework','课后任务'],['review','自查清单'],
]:[
  ['brief','三关任务书'],['connect','新建练习库.sql'],['schema','三表字段说明'],['build','客户与订单'],
  ['alter','商品产地'],['negative','库存边界'],['owner','订单归属'],['peer','交换复跑'],['delivery','交付要求'],['review','自查清单'],
])
function stopCamera() {
  travelling.value=false
  shotScreen.value=undefined
}
function arrive(){
  stopCamera()
  inside.value=true
  if(page.value==='office') page.value='mail'
}
function enter(){
  if(props.frozen || travelling.value || !enabled.value) return
  if(props.reduced) arrive()
  else travelling.value=true
}
function leave(){
  if(travelling.value){cut.value?.skip();return}
  if(actor.value){actor.value=undefined;return}
  interrupt()
  inside.value=false
}
function resetView(){
  stopCamera()
  interrupt()
  inside.value=false
  finished.value=false
  dismissed.value=false
}
onDeactivated(()=>{enabled.value=false;resetView()})
onActivated(()=>{enabled.value=true})
function focus(app:string){
  if(app==='mail'){
    read.value=true
    if(reply.value) page.value=first.value?'questions':'delivery'
    else if(!attachment.value) page.value='mail'
  }
  if(app==='files' && attachment.value) page.value=file.value
  if(app==='ssms'){
    edited.value=true
    page.value=queryPage.value
  }
}
function compose(value=true){
  reply.value=value && (read.value||attachment.value)
  desk.value?.open('mail')
}
function select(key:Step){
  interrupt()
  error.value=''
  if(key==='questions'){compose();return}
  lookingUp.value=false
  attachment.value=true
  file.value=page.value=key
  desk.value?.open('files')
}
async function code(example=false){
  desk.value?.open('ssms')
  if(example){await nextTick();studio.value?.example()}
}
function finish(){
  interrupt()
  inside.value=false
  finished.value=true
  dismissed.value=false
  page.value='review'
}
defineExpose({interrupt,leave,inside,page,resetView,travelling})
</script>

<template>
  <OfficeScene v-show="!inside" :hero="hero" :active="actor" :returning="page!=='office'" :inert="finished||travelling"
    :paused="frozen || inside || finished || travelling || !enabled" :reduced="reduced"
    @enter="enter" @talk="actor=$event">
    <template #monitor><div ref="monitor" class="live-monitor"></div></template>
  </OfficeScene>
  <DeskTransition v-if="travelling" ref="cut" :paused="frozen" :reduced="reduced" :muted="muted"
    :hero="hero" :origin="monitor" :returning="page!=='office'" :comic="!first && page==='office'"
    @screen="shotScreen=$event" @finish="arrive"/>
  <!-- 同一台工位电脑始终有明确的挂载位置，转场结束后不保留已卸载的镜头节点。 -->
  <div ref="fullScreen" v-show="inside" class="live-monitor"></div>
  <Teleport v-if="fullScreen" :to="inside ? fullScreen : (shotScreen || monitor || fullScreen)">
    <DesktopShell ref="desk" :hero="hero" :inside="inside" :unread="!read && page!=='office'" :subject="subject" @leave="leave" @focus="focus">
      <template #mail>
        <Mailbox v-if="read" :lesson="lesson" :subject="subject" :draft="session.draft" :script="script" :proof="proof" :state="state"
          v-model:reply="reply" v-model:receipt="receipt" @compose="compose" @finish="finish"
          @attachment="select(first?'slips':'brief')" @code="code()" @materials="select(attachment?'delivery':'brief')"/>
      </template>
      <template #im>
        <Messenger :lesson="lesson" :hero="hero" :page="page" :context="sceneContext" :sent="!!receipt"
          :active="inside && enabled && !frozen && desk?.current==='im'"/>
      </template>
      <template #ssms>
        <Studio v-if="edited" ref="studio" :lesson="lesson" :active="inside && enabled && !frozen && desk?.current==='ssms'"
          v-model:state="state" v-model:script="script" v-model:proof="proof" @task="queryPage=page=$event"
          @open="desk?.open($event)" @submit="compose()"/>
      </template>
      <template #shop>
        <div class="merchant">
          <h2><Store/>湘农鲜达 · 商家后台</h2>
          <div v-if="first" class="order-info">
            <strong>桥头合作社　·　待核对</strong>
            <p>9 月 8 日　黔阳冰糖橙</p>
            <template v-if="attachment">
              <p>接单 5 箱　发货登记 3 箱</p>
              <p>{{session.draft.checked?'缺共同订单号，等待核实。':'未确认两份记录是否属于同一订单。'}}</p>
              <button @click="select('slips')">查看原始单据</button>
              <button @click="select('excel')">查看台账</button>
            </template>
            <button v-else @click="compose(false)">从岚姐的来信获取单据</button>
          </div>
          <template v-else>
            <p>库存　·　{{state?.database??'master'}}　/　Product</p>
            <article v-for="item in state?.storefront" :key="item.id">
              <i></i><div><b>{{item.name}}</b><small>{{item.id}}　{{item.origin||'产地未填'}}</small></div>
              <strong>{{item.stock??'—'}} <small>箱</small></strong>
            </article>
            <div v-if="!state?.storefront?.length" class="order-info">
              <p>{{state?.storefront?'商品表暂无记录。':'当前库还没有可读取的商品表。'}}</p>
              <button @click="code()">打开 SSMS</button>
            </div>
            <p v-else>与当前练习库同步 · 最多显示 20 条</p>
          </template>
        </div>
      </template>
      <template #files>
        <div class="project-browser">
          <nav class="file-list">
            <button :aria-current="lookingUp || !attachment?'page':undefined" @click="lookingUp=true"><BookOpen/>查资料</button>
            <button v-if="!attachment" @click="compose(false)"><Mail/>查看来信</button>
            <template v-for="([key,label],i) in attachment?documents:[]" :key="key">
              <strong v-if="i===0">湘农鲜达</strong>
              <strong v-if="i===3">{{first?'入职资料':'独立验证案例'}}</strong>
              <strong v-if="!first && key==='delivery'">交付</strong>
              <button :data-file="key" :aria-current="!lookingUp && file===key?'page':undefined" @click="select(key)">
                <Mail v-if="key==='questions'"/><Database v-else-if="key==='connect'"/><FileText v-else/>{{label}}
              </button>
            </template>
          </nav>
          <div class="file-reader">
            <header><span>{{lookingUp||!attachment?'研发一组 · 资料库':documents.find(d=>d[0]===file)?.[1]}}</span>
              <button @click="code(!first && file==='schema' && !lookingUp)"><Database/>{{!first && file==='schema' && !lookingUp?'在 SSMS 打开示例':'打开 SSMS'}}</button>
              <button v-if="attachment" @click="compose()"><Mail/>回复主管</button>
              <button v-else @click="compose(false)"><FolderOpen/>从邮件获取附件</button>
            </header>
            <DeskReference v-show="lookingUp||!attachment" :lesson="lesson"/>
            <article v-if="attachment" v-show="!lookingUp" :key="file" class="document">
              <section v-if="file==='review'" class="file-content">
                <h1>交付前自查</h1>
                <div v-for="[label,,q] in objectives[lesson]" :key="label" class="objective">
                  <BookOpen/><div><h2>{{label}}</h2><p>{{q}}</p></div>
                </div>
              </section>
              <section v-else-if="first && file==='connect'" class="file-content">
                <h1>第一次连接数据库</h1>
                <p>SQL Server 2019 管理数据。打开 SSMS，确认实例和身份验证方式，连接后新建查询。</p>
                <pre class="code">SELECT @@VERSION;
SELECT DB_NAME();</pre>
                <p>版本号和当前库名要分开看。个人连接待机房核对。</p>
                <div><button class="key-action" @click="code()">在 SSMS 试一试</button></div>
              </section>
              <IntroTask v-else-if="first" v-model="session.draft" :page="file"/>
              <Experiment v-else :page="file" :trial="file==='negative'&&session.zero?'zero':file as Trial" :trials="session.trials" :prediction="session.prediction"
                :pending="running" :error="error" @run="run" @update:prediction="predict" @switch-stock="session.zero=!session.zero;error=''" />
            </article>
          </div>
        </div>
      </template>
    </DesktopShell>
  </Teleport>
  <Conversation v-if="actor" :role="actor" :page="page" :lesson="lesson" :context="sceneContext" :sent="!!receipt" :reduced="reduced" @talk="actor=$event" @close="actor=undefined" />
  <div v-if="finished" class="wrap-up">
    <div>
      <span><Sunset/>{{cast[hero][0]}} 已下班　·　{{dismissed?'课堂已结束':'回到课堂'}}</span>
      <h1>{{dismissed?'下课，辛苦了！':'今天给岚姐交了什么？'}}</h1>
      <p>{{receipt}}</p>
      <template v-if="!dismissed">
        <p v-for="[label,,q] in objectives[lesson]" :key="label"><strong>{{label}}</strong>　{{q}}</p>
        <button class="key-action" @click="dismissed=true">下课</button>
      </template>
      <button @click="finished=false;enter()">回工位查看</button>
    </div>
  </div>
</template>

<style scoped>
.live-monitor { position:absolute; inset:0 }
.project-browser { height:100%; display:grid; grid-template-columns:18% minmax(0,1fr) }
.file-list { padding:1em .6em; display:flex; flex-direction:column; gap:.15em; background:#f1f5f9; overflow:auto; border-right:1px solid #d9e1eb }
.file-list strong { padding:.58em .8em .4em; color:#576f84; font-size:.95em }
.file-list button { justify-content:flex-start; width:100%; padding:.48em .61em; font-weight:500; font-size:1.03em; gap:.58em; border-radius:.35em }
.file-list svg { color:#4886b5; width:1.12em }
.file-list [aria-current] { background:#dbe8f4; color:#133f68 }
.file-reader { display:grid; grid-template-rows:auto minmax(0,1fr); min-width:0 }
.file-reader header { display:flex; align-items:center; border-bottom:1px solid #e2e9ee; padding:.5em 1.1em .5em 1.7em; gap:.5em }
.file-reader header span { margin-right:auto; color:#556679 }
.file-reader header button { color:#1d5c8a; background:#edf5fb; font-size:1em; font-weight:500 }
.document { overflow:auto; padding:1.25em 1.5em; color:#172f42; font-size:1.25em }
.document :deep(.file-content) { display:flex; flex-direction:column; gap:.88em; max-width:54em; margin:auto; padding:0 }
.document :deep(.file-content h1) { font-size:1.52em; line-height:1.3 }
.document :deep(.actions) { flex-wrap:wrap }
.document :deep(.lab-label) { font-size:.95em }
.document :deep(.code) { font-size:1em }
.document :deep(.receipt-pair article) { background:#fffdf7; border-inline:1px solid #e8ece8; box-shadow:0 2px 7px #34475415 }
.document :deep(.slips) { gap:.75em }
.document :deep(.lab-slide) { gap:.6em }
.merchant { min-height:100%; background:#fffaf2; padding-bottom:1em; color:#543819 }
.merchant h2 { display:flex; gap:.5em; align-items:center; padding:.77em 1em; font-size:1.2em; background:linear-gradient(113deg,#e66b22,#ffad45); color:white }
.merchant article { display:flex; align-items:center; gap:.65em; padding:1em .75em; margin:.6em; background:white; border:1px solid #f1e5d9; border-radius:.5em }
.merchant article i { width:3em; height:3em; background:radial-gradient(circle at 32% 29%,#ffd984,#ff8c21 70%); border-radius:50%; flex:none; position:relative }
.merchant article i:before { content:""; position:absolute; width:49%; height:25%; left:48%; top:-16%; border-radius:100% 0; background:#4d9c48 }
.merchant article div { overflow-wrap:anywhere }
.merchant article small { display:block }
.merchant strong { margin-left:auto; white-space:nowrap }
.merchant article strong { font-size:1.65em }
.merchant article strong small { display:inline; font-size:.55em }
.merchant p { padding:.9em 1em; color:#725d45 }
.order-info { padding:1em }
.order-info p { padding:.65em 0 }
.order-info button { border:1px solid #e9d3bb; background:white; margin:.25em .4em .25em 0 }
.wrap-up { position:absolute; inset:0; z-index:6; display:grid; place-items:center; overflow:auto; padding:1em; background:#122c3d94; backdrop-filter:blur(6px) }
.wrap-up>div { max-width:39em; background:#fffef8; color:#1a3645; padding:1.6em 2em; border-radius:.8em; font-size:.92em; box-shadow:0 1em 3em #17344325 }
.wrap-up span { display:flex; align-items:center; gap:.6em; color:#006857; font-weight:600 }
.wrap-up h1 { font-size:1.6em; margin:.45em 0 }
.wrap-up p { margin:.75em 0 }
.wrap-up p:first-of-type { border-bottom:1px solid #cad9d5; color:#496470; padding-bottom:1em }
.wrap-up button { margin-top:.55em }
@media(max-width:1000px) {
  .project-browser { grid-template-columns:12em minmax(0,1fr) }
  .document { font-size:1.12em; padding:1em }
}
@media(max-width:700px){
  .project-browser { display:flex; flex-direction:column }
  .file-list { flex-direction:row; flex:none; padding:.42em }
  .file-list strong,.file-reader header span { display:none }
  .file-reader { min-height:0; flex:1 }
  .file-reader header { padding:.45em }
  .document :deep(.receipt-pair) { grid-template-columns:1fr }
}
</style>
