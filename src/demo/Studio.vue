<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { editor } from 'monaco-editor/editor/editor.api.js'
import { Database, FilePlus2, Folder, Play, Save, Server, Table2, Repeat2, Store, FolderOpen, Mail, FileUp } from '@lucide/vue'
import { saveText } from '../lesson/export.ts'
import type { Lesson, Step } from './outline.ts'
import type { QueryReply, ReplayResult } from './workbench.ts'

const props=defineProps<{lesson:Lesson;active:boolean}>()
const emit=defineEmits<{ open:[app:'files'|'shop']; submit:[]; task:[step:Step] }>()
const state=defineModel<QueryReply>('state')
const script=defineModel<string>('script',{required:true})
const proof=defineModel<ReplayResult>('proof')
const connect = props.lesson===1?
  '-- 先确认版本，再确认当前库\nSELECT @@VERSION;\nSELECT DB_NAME();':
  '-- 首次建库，已有练习库时只选中 USE 之后的语句\nCREATE DATABASE XN_Lab_A;\nGO\nUSE XN_Lab_A;\nGO\nSELECT DB_NAME();'
const sample = `-- 商品表样例。请补齐客户、订单，再检查三表行数。
IF OBJECT_ID(N'dbo.Product', N'U') IS NULL
CREATE TABLE dbo.Product (
  ProductID varchar(10) PRIMARY KEY,
  ProductName nvarchar(40) NOT NULL,
  Stock int NOT NULL CHECK (Stock >= 0)
);
IF NOT EXISTS (SELECT 1 FROM dbo.Product)
INSERT INTO dbo.Product (ProductID, ProductName, Stock)
VALUES ('P1', N'黔阳冰糖橙', 5);
SELECT * FROM dbo.Product;`
const tabs=ref([{name:props.lesson===1?'首次连接.sql':'建库.sql',text:connect}])
const cursor=ref(0)
const tab=computed(()=>tabs.value[cursor.value])
let session:Worker|undefined
let timer:number|undefined
let view:editor.IStandaloneCodeEditor|undefined
let observer:ResizeObserver|undefined
let switching=false
const host=ref<HTMLElement>()
const fallback=ref<HTMLTextAreaElement>()
const file=ref<HTMLInputElement>()
const unavailable=ref(false)
const resultView=ref<'rows'|'log'|'proof'>('log')
const running=ref(false)
const error=ref('')
const database=computed(()=>state.value?.database??'master')
const results=ref<HTMLElement>()
const project=computed(()=>props.lesson===10)
const checked=ref('')
watch(()=>tab.value.text,value=>{
  script.value=value
  if(checked.value!==value) {proof.value=undefined;checked.value='';if(resultView.value==='proof')resultView.value='log'}
},{immediate:true,flush:'sync'})
function choose(i:number){
  if(i===cursor.value) return
  switching=true
  cursor.value=i
  view?.setValue(tab.value.text)
  view?.setScrollTop(0)
  switching=false
  view?.focus()
}
function add(name='SQLQuery'+(tabs.value.length+1)+'.sql',text=''){
  tabs.value.push({name,text})
  choose(tabs.value.length-1)
}
function example(){
  const i=tabs.value.findIndex(t=>t.name==='湘农鲜达.sql')
  if(i<0) add('湘农鲜达.sql',sample)
  else choose(i)
  emit('task','schema')
}
async function load(){
  const item=file.value?.files?.[0]
  if(!item||!file.value) return
  file.value.value=''
  if(item.size>80000 || !/\.sql$/i.test(item.name)){ error.value='请选 80 KB 以内的合成练习 .sql。';resultView.value='log';return }
  try { add(item.name,await item.text()) } catch {error.value='读取失败，请重试。';resultView.value='log'}
}
function fail(){
  window.clearTimeout(timer)
  session?.terminate()
  session=undefined
  running.value=false
  state.value=undefined
  error.value='运行超时或沙盒中断，临时库已重置。编辑内容仍保留，请重新建库。'
  resultView.value='log'
}
function execute(sql:string,replay=false){
  if(running.value || !props.active) return
  running.value=true
  error.value=''
  if(!session){
    session=new Worker(new URL('./workbench.worker.ts',import.meta.url),{type:'module'})
    session.onerror=fail
    session.onmessage=({data}:MessageEvent<QueryReply|{replay:ReplayResult}>)=>{
      window.clearTimeout(timer)
      running.value=false
      if('replay' in data){
        if(checked.value===tab.value.text) {
          proof.value=data.replay
          resultView.value='proof'
        }
      } else {
        state.value=data
        resultView.value=!data.error && data.results.length?'rows':'log'
      }
      void nextTick(()=>{if(results.value)results.value.scrollTop=0})
    }
  }
  timer=window.setTimeout(fail,state.value?4500:10000)
  session.postMessage({sql,replay})
}
function query(){
  const range=view?.getSelection()
  const selected=range?view?.getModel()?.getValueInRange(range):fallback.value?.value.slice(fallback.value.selectionStart,fallback.value.selectionEnd)
  const sql=selected?.trim()||tab.value.text
  if(!sql.trim()) return
  if(project.value){
    const task:Step= /ALTER\s+TABLE|\bOrigin\b/i.test(sql)?'alter':/\bC999\b/i.test(sql)?'owner':/UPDATE\s+.*Product/i.test(sql)?'negative':/Orders|Customer/i.test(sql)?'build':/\bProduct\b/i.test(sql)?'schema':'connect'
    emit('task',task)
  }
  execute(sql)
}
function replay(){
  checked.value=tab.value.text
  emit('task','peer')
  execute(checked.value,true)
}
function keyboard(e:KeyboardEvent){
  if(!props.active||e.isComposing) return
  if(e.key==='F5'||e.ctrlKey && e.key==='Enter'){e.preventDefault();query()}
  if(e.ctrlKey && e.key.toLowerCase()==='s'){e.preventDefault();saveText(tab.value.name,tab.value.text)}
}
function layout(){
  if(!host.value?.clientWidth) return
  const size=Math.round(Math.min(32,Math.max(16,innerWidth*.013)))
  view?.updateOptions({fontSize:size,lineHeight:Math.round(size*1.52)})
  view?.layout()
}
onMounted(async()=>{
  document.addEventListener('keydown',keyboard,true)
  try{
    const {monaco}=await import('../components/editor.ts')
    if(!host.value) return
    view=monaco.editor.create(host.value,{
      ariaLabel:'SQL 查询编辑器',value:tab.value.text,language:'sql',theme:'vs',
      fontFamily:'Consolas, "Microsoft YaHei UI", monospace', minimap:{enabled:false},
      wordWrap:'on',scrollBeyondLastLine:false,folding:false,glyphMargin:false,
      lineNumbersMinChars:2,lineDecorationsWidth:12,padding:{top:10,bottom:10},
      guides:{indentation:false},scrollbar:{verticalScrollbarSize:9,horizontalScrollbarSize:9},
      renderLineHighlight:'line',contextmenu:false,
    })
    view.onDidChangeModelContent(()=>{if(!switching && view) tab.value.text=view.getValue()})
    observer=new ResizeObserver(layout)
    observer.observe(host.value)
    layout()
  }catch{unavailable.value=true}
})
onBeforeUnmount(()=>{
  observer?.disconnect()
  view?.dispose()
  session?.terminate()
  window.clearTimeout(timer)
  document.removeEventListener('keydown',keyboard,true)
})
defineExpose({example})
</script>

<template>
  <div class="studio">
    <div class="toolbar">
      <button @click="add()"><FilePlus2/>新建查询</button>
      <input ref="file" type="file" hidden accept=".sql" @change="load">
      <button title="打开本地练习脚本" aria-label="打开 SQL 文件" @click="file?.click()"><FileUp/></button>
      <button title="保存当前脚本" aria-label="保存 SQL 文件" @click="saveText(tab.name,tab.text)"><Save/></button>
      <select aria-label="当前数据库" :value="database" :disabled="running" @change="execute('USE ['+($event.target as HTMLSelectElement).value+'];')">
        <option v-for="db in state?.databases??['master']" :key="db">{{db}}</option>
      </select>
      <button class="run" title="执行选中部分或整份查询 (F5)" :disabled="running" @click="query"><Play fill="currentColor"/>{{running?'执行中':'执行'}}</button>
      <button v-if="project" :disabled="running||!tab.text.trim()" title="把当前脚本在独立空库连续执行两次，不含建库和 USE" @click="replay"><Repeat2/>复跑</button>
      <button title="查看任务和资料" @click="emit('open','files')"><FolderOpen/>资料</button>
      <button title="查看商家后台" @click="emit('open','shop')"><Store/>后台</button>
      <button v-if="project" @click="emit('submit')"><Mail/>回信</button>
    </div>
    <div class="studio-main">
      <aside class="explorer">
        <strong>对象资源管理器</strong>
        <div><Server/> XINGHUO-DEV</div>
        <div class="indent"><Folder/>数据库</div>
        <div v-for="db in state?.databases??['master']" :key="db" class="db-list">
          <button :disabled="running" :aria-pressed="db===database" @click="execute('USE ['+db+'];')"><Database/>{{db}}</button>
          <template v-if="db===database">
            <details v-for="table in state?.tables" :key="table.name" open>
              <summary><Table2/> dbo.{{table.name}}</summary>
              <span v-for="column in table.columns" :key="column">{{column}}</span>
            </details>
          </template>
        </div>
        <button v-if="project" class="sample" @click="example">打开商品表示例</button>
      </aside>
      <div class="query-pane">
        <nav><button v-for="(t,i) in tabs" :key="i" :aria-pressed="i===cursor" @click="choose(i)">{{t.name}}</button></nav>
        <textarea v-if="unavailable" ref="fallback" v-model="tab.text" aria-label="SQL 查询编辑器" spellcheck="false"/>
        <div v-else ref="host" class="sql-host"></div>
        <nav class="result-tabs">
          <button :aria-pressed="resultView==='rows'" @click="resultView='rows'">结果</button>
          <button :aria-pressed="resultView==='log'" @click="resultView='log'">消息</button>
          <button v-if="proof" :aria-pressed="resultView==='proof'" @click="resultView='proof'">复跑记录</button>
        </nav>
        <div ref="results" class="query-results" aria-live="polite">
          <template v-if="resultView==='rows'">
            <table v-for="(r,i) in state?.results" :key="i">
              <thead><tr><th></th><th v-for="(col,j) in r.columns" :key="j">{{col}}</th></tr></thead>
              <tbody><tr v-for="(row,j) in r.rows" :key="j"><th>{{j+1}}</th><td v-for="(v,k) in row" :key="k">{{v??'NULL'}}</td></tr></tbody>
            </table>
            <p v-if="!state?.results.length">没有结果集。请查看消息，或执行 SELECT 回查。</p>
          </template>
          <template v-else-if="resultView==='proof'&&proof">
            <p>独立的 SQLite 空库 · 原脚本连续运行两次</p>
            <div v-for="(r,k) in proof" :key="k" :class="{failure:r.error}">
              <b>{{k==='first'?'异库首跑':'同库再跑'}}　{{r.error?'执行出错':'执行完成'}}</b>　商品 / 客户 / 订单　{{r.evidence.counts.map(n=>n??'—').join(' / ')}}
              <p v-if="r.error">{{r.messages.join(' ')}}</p>
              <p v-else>{{r.evidence.sample?'样例相符':'请核对样例'}} · {{r.evidence.origin?'产地已填':'请核对产地'}} · 无主订单 {{r.evidence.orphans??'待核对'}}</p>
            </div>
          </template>
          <div v-else :class="{failure:error||state?.error}">
            <p v-if="error">{{error}}</p>
            <p v-else-if="!state">已连接课堂沙盒。F5 执行，选中语句可单独运行。<br>{{project?'请先建库，再打开商品表示例。复跑时只选用不含建库和 USE 的脚本。':'请分别查看版本与当前库名。'}}</p>
            <p v-else v-for="(msg,i) in state.messages" :key="i">{{msg}}</p>
          </div>
        </div>
      </div>
    </div>
    <footer><span>教学模拟 · SQLite 沙盒实算</span><span>{{database}}</span><span>未连接 SQL Server</span></footer>
  </div>
</template>

<style scoped>
.studio { height:100%; display:grid; grid-template-rows:auto minmax(0,1fr) auto; background:#f4f5f9; color:#232934 }
.studio button { padding:.37em .54em; border-radius:.15em; font-weight:400; gap:.32em }
.toolbar,.explorer div:not(.db-list),.studio footer,.studio nav { display:flex; align-items:center }
.toolbar { padding:.34em .5em; gap:.35em; border-bottom:1px solid #c5cad6; overflow-x:auto }
.toolbar select { max-width:11em; background:white; border:1px solid #bcc8d4; padding:.26em }
.toolbar .run { color:#12702e; font-weight:600 }
.studio-main { min-height:0; min-width:0; display:grid; grid-template-columns:min(26%,17em) minmax(0,1fr); gap:.26em; background:#cbd4de }
.explorer { overflow:auto; background:white; font-size:.94em; white-space:nowrap }
.explorer strong,.explorer .indent { display:block; padding:.45em .9em }
.explorer strong { background:#e8edf5; margin-bottom:.45em }
.explorer>div { gap:.38em; padding:.17em .8em }
.explorer .indent { padding-left:1.55em }
.db-list { margin-left:1em }
.db-list button[aria-pressed=true] { background:#deedff }
.db-list svg,.indent svg { color:#ae8210 }
.db-list details { margin:.18em 0 .35em 1.1em; line-height:1.66 }
.db-list summary { cursor:pointer }
.db-list summary svg { display:inline; width:1em; vertical-align:middle; color:#4874a2 }
.db-list details span { display:block; padding-left:1.5em; color:#364c64; font-family:var(--mono) }
.explorer .sample { margin:.9em .6em; background:#edf5ff; color:#1d5482 }
.query-pane { min-height:0; display:grid; grid-template-rows:auto minmax(0,1.52fr) auto minmax(0,1fr); background:white }
.query-pane>* { min-width:0; min-height:0 }
.studio nav { overflow-x:auto; background:#e0e4ed; font-size:.95em }
.studio nav button { padding:.4em .8em }
.studio nav button[aria-pressed=true] { background:#fff0b5; font-weight:600 }
.studio .result-tabs { border-top:3px solid #c9d1dc; background:#edf0f5 }
.studio .result-tabs [aria-pressed=true] { background:white }
.sql-host { overflow:hidden }
.studio textarea { resize:none; border:0; padding:1em; font:1.06em/1.55 var(--mono) }
.query-results { overflow:auto; padding:.65em .85em; font-family:var(--mono) }
.query-results p { margin-bottom:.38em }
.query-results table { width:auto; margin-bottom:.72em }
.query-results th,.query-results td { font-size:1em; padding:.25em .72em; border:1px solid #d2d7df; white-space:nowrap; color:#18273c }
.query-results th { background:#f1f3f6; font-weight:500 }
.query-results .failure { color:#af271d }
.studio footer { background:#146aa9; color:white; padding:.22em .9em; gap:1.5em; font-size:.87em }
.studio footer span:first-child { margin-right:auto }
@media(max-width:680px){.explorer { display:none }.studio-main { grid-template-columns:100% }.studio footer span:last-child {display:none} }
</style>
