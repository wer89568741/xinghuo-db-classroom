<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { ArrowUpRight, ChevronLeft, ChevronRight, Monitor, Printer, Search } from '@lucide/vue'
import { CAST_ASSETS } from '../../work/antigravity/ag04/src/portraits.ts'
import { cast } from './outline.ts'
import { semester } from './semester.ts'

const initial=Number(new URLSearchParams(location.search).get('semester'))
const index=ref(semester.findIndex(x=>x.no===initial) < 0 ? 0 : initial-1)
const item=computed(()=>semester[index.value])
const query=ref('')
const nav=ref<HTMLElement>()
const details=ref<HTMLElement>()
const layout=ref<'全部'|'教室'|'机房'>('全部')
const rooms=['全部','教室','机房'] as const
const filtered=computed(()=>semester.filter(x=>(layout.value==='全部'||layout.value===x.room)&&
  [x.title,x.subject,x.task,x.goal,x.recap,x.ticket,x.knowledge,x.story,'第'+x.no+'课',...x.cast.flatMap(person=>cast[person].slice(0,2))].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
function pretty(n:number){return String(n).padStart(2,'0')}
function show(n:number){
  index.value=n-1
  history.replaceState(null,'','?semester='+n)
  document.title='第 '+pretty(n)+' 课　'+item.value.title+' | 湘农鲜达 · 课程设计'
  void nextTick(()=>{
    nav.value?.querySelector('[aria-current]')?.scrollIntoView({block:'nearest',inline:'center'})
    if(details.value)details.value.scrollTop=0
  })
}
function selectRoom(room:typeof rooms[number]){
  layout.value=room
  if(!filtered.value.includes(item.value)&&filtered.value[0]) show(filtered.value[0].no)
}
const position=computed(()=>filtered.value.indexOf(item.value))
function print(){window.print()}
onMounted(()=>show(item.value.no))
</script>
<template>
  <main class="term">
    <header class="term-head">
      <img src="/spark.svg" alt=""><strong>星火数科</strong>
      <span>数据库原理与应用</span>
      <small>24 次课　48 学时</small>
      <button @click="print"><Printer/>打印全学期</button>
    </header>
    <aside>
      <label><Search/><input v-model="query" type="search" aria-label="查找课次" placeholder="查课题、同事或工单" @keydown.enter="filtered[0] && show(filtered[0].no)"/></label>
      <div class="venues">
        <button v-for="room in rooms" :key="room" :aria-pressed="layout===room" @click="selectRoom(room)">{{room}} <small>{{room==='全部'?24:room==='教室'?8:16}}</small></button>
      </div>
      <nav ref="nav" aria-label="学期课次">
        <p v-if="!filtered.length">没有匹配课次，请换个关键词。</p>
        <button v-for="row in filtered" :key="row.no" :aria-current="row.no===item.no?'page':undefined" @click="show(row.no)">
          <b>{{pretty(row.no)}}</b><span>{{row.title}}</span><Monitor v-if="row.room==='机房'" aria-label="机房"/>
        </button>
      </nav>
    </aside>
    <div ref="details" class="lesson-sheet">
      <article :key="item.no">
        <div class="term-nav">
          <span>第 {{pretty(item.no)}} 课　/　{{item.room}}　/　{{item.ticket}}</span>
          <button :disabled="position<1" aria-label="上一课" @click="show(filtered[position-1].no)"><ChevronLeft/></button>
          <button :disabled="position<0||position===filtered.length-1" aria-label="下一课" @click="show(filtered[position+1].no)"><ChevronRight/></button>
        </div>
        <h1>{{item.title}}</h1>
        <div class="brief-art">
          <img :src="CAST_ASSETS[item.cast[0]].portrait" :alt="cast[item.cast[0]][0]+'立绘'"/>
          <div>
            <span><img :src="CAST_ASSETS.xu.avatar" alt="">主管岚姐来信　·　湘农鲜达</span>
            <h2>{{item.subject}}</h2>
            <p>{{item.task}}</p>
          </div>
        </div>
        <dl>
          <div><dt>学习目标</dt><dd>{{item.goal}}</dd></div>
          <div><dt>开场提问</dt><dd>{{item.prediction}}</dd></div>
          <div><dt>工位任务</dt><dd>{{item.action}}</dd></div>
          <div><dt>核对证据</dt><dd>{{item.proof}}</dd></div>
          <div><dt>下班回信</dt><dd>{{item.deliverable}}</dd></div>
          <div><dt>回到课堂</dt><dd>{{item.recap}}</dd></div>
        </dl>
        <section>
          <div class="cast-row">
            <span v-for="person in item.cast" :key="person"><img :src="CAST_ASSETS[person].avatar" alt=""/>{{cast[person][0]}}</span>
            <a v-if="item.no===1||item.no===10" :href="'/?demo='+item.no" target="_blank" rel="noopener">体验本课 <ArrowUpRight/></a>
            <small v-else>教学设计稿</small>
          </div>
          <p>{{item.story}}</p>
          <p>{{item.media}}</p>
        </section>
        <footer>知识点　{{item.knowledge}}<br>场地为建议排布。第 1、10 课可完整体验，其余课次展示设计与素材安排。</footer>
      </article>
    </div>
    <div class="term-paper">
      <article v-for="row in semester" :key="row.no">
        <small>星火数科　/　数据库原理与应用　/　{{row.room}}　/　{{row.ticket}}</small>
        <h1>第 {{pretty(row.no)}} 课　{{row.title}}</h1>
        <h2>{{row.subject}}</h2><p>{{row.task}}</p>
        <dl>
          <div><dt>目标</dt><dd>{{row.goal}}</dd></div>
          <div><dt>提问</dt><dd>{{row.prediction}}</dd></div><div><dt>操作</dt><dd>{{row.action}}</dd></div>
          <div><dt>证据</dt><dd>{{row.proof}}</dd></div><div><dt>回信</dt><dd>{{row.deliverable}}</dd></div>
          <div><dt>复盘</dt><dd>{{row.recap}}</dd></div>
          <div><dt>剧情</dt><dd>{{row.story}}</dd></div><div><dt>素材</dt><dd>{{row.media}}</dd></div>
        </dl>
        <small>{{row.knowledge}}　·　{{row.no===1||row.no===10?'工位样板':'设计稿'}}　·　场地为建议安排</small>
      </article>
    </div>
  </main>
</template>

<style scoped>
.term { --navy:#162f42; --green:#086351; --paper:#fffcf4; color:var(--navy); height:100dvh; background:white; display:grid; grid-template-columns:clamp(18em,25vw,25em) minmax(0,1fr); grid-template-rows:auto minmax(0,1fr); font-size:clamp(15px,1.07vw,23px) }
.term-head,.term-head button,.term aside label,.term .venues,.term nav button,.term-nav,.cast-row,.cast-row span,.cast-row a,.brief-art span {display:flex; align-items:center}
.term-head { grid-column:1/-1; padding:1em 2em; gap:.58em; border-bottom:1px solid #e2e9e7 }
.term-head img { width:2.1em }
.term-head strong { font-size:1.38em }
.term-head span { margin-left:.75em; padding-left:1.2em; border-left:1px solid #ced9d6; color:#516878 }
.term-head small { margin-left:auto; color:#496174; font-size:1em }
.term-head button { padding:.55em .9em; margin-left:1em; background:#edf5ef; color:var(--green) }
.term aside { display:grid; grid-template-rows:auto auto minmax(0,1fr); background:#f4f8f6; border-right:1px solid #dae6de; min-height:0 }
.term aside label { margin:1.4em 1.3em 0; padding:.65em .85em; background:white; border:1px solid #d0dedb; border-radius:.42em; gap:.7em; color:#667984 }
.term aside label:focus-within { border-color:var(--green) }
.term aside input { width:100%; min-width:0; outline:0; border:0; color:#142e42 }
.venues { margin:1.05em 1.54em .55em; gap:1.15em }
.venues button { padding:.32em .1em; border-radius:0; color:#587268; border-bottom:2px solid transparent }
.venues button[aria-pressed=true] { border-color:#e78039; color:#0f5044 }
.venues small { font-size:.85em; font-weight:400 }
.term nav { overflow:auto; scrollbar-width:thin; padding-bottom:1em }
.term nav button { width:100%; padding:.93em 1.3em; border-radius:0; text-align:left; justify-content:flex-start; font-weight:500; line-height:1.5; white-space:normal; border-left:.26em solid transparent; gap:.9em }
.term nav b { color:#657984; font-size:1.07em; font-family:Georgia,serif }
.term nav svg { margin-left:auto; color:#6d8885; width:1em }
.term nav button:hover { background:#e6eeeb }
.term nav [aria-current] { border-left-color:#ef883f; background:#dcece4; font-weight:700; color:#075245 }
.term nav p { padding:1em 1.4em }
.lesson-sheet { overflow:auto }
.lesson-sheet article { width:min(100%,67em); margin:0 auto; padding:1.7em 3.7em 3em }
.term-nav { color:var(--green); font-weight:600; gap:.6em }
.term-nav span { margin-right:auto }
.term-nav button { border:1px solid #dbe5df; padding:.36em }
.term-nav button:hover { background:#eaf3eb }
.term h1 { font-family:"Source Han Serif SC","STZhongsong","Microsoft YaHei UI",sans-serif; font-size:2.35em; line-height:1.32; margin:.32em 0 .58em }
.brief-art { position:relative; min-height:13em; display:flex; align-items:center; overflow:hidden; background:var(--paper); border-left:.3em solid #e58140 }
.brief-art>img {position:absolute; right:0; height:100%; width:34%; object-fit:cover; object-position:center 21%; mask-image:linear-gradient(to right,transparent,#000 38%)}
.brief-art span img {width:2em; height:2em; border-radius:50%}
.brief-art>div { width:73%; position:relative; padding:1.45em 0 1.5em 1.65em }
.brief-art span { color:#826144; gap:.6em }
.brief-art h2 { margin:.5em 0; font-size:1.58em }
.brief-art p,.term dd,.lesson-sheet section p { font-size:1.1em; line-height:1.65 }
.term dl { padding:.85em 0 }
.term dl div { display:flex; gap:1.5em; border-bottom:1px solid #e0e7e5; padding:.56em 0 }
.term dt { color:var(--green); flex:none; font-weight:700; line-height:1.83 }
.cast-row { gap:1.2em; margin:.6em 0 .85em; flex-wrap:wrap }
.cast-row span { gap:.48em; font-weight:600 }
.cast-row img { width:2.4em; height:2.4em; border-radius:50% }
.cast-row a,.cast-row small { margin-left:auto }
.cast-row small { color:#637777; font-size:1em }
.cast-row a { gap:.45em; text-decoration:none; background:var(--green); color:white; border-radius:.45em; padding:.63em 1.15em }
.lesson-sheet section p { color:#3a5262 }
.lesson-sheet footer { margin-top:1.75em; font-size:.92em; color:#607782; line-height:1.85 }
.term-paper {display:none}
@media screen and (min-width:1101px) and (max-height:820px) {
  .lesson-sheet article {padding-top:1em}
  .brief-art {min-height:11em}
  .term dl {padding:.5em 0}
  .term dl div {padding:.45em 0}
}
@media(max-width:1100px) { .lesson-sheet article { padding:1.35em 2em } }
@media(max-width:820px) {
 .term { display:flex; flex-direction:column }
 .term-head { padding:.7em 1em }
 .term-head span,.term-head small,.venues,.term .venues { display:none }
 .term-head button { margin-left:auto }
 .term aside { display:block; flex:none }
 .term aside label { margin:.6em 1em }
 .term nav { display:flex; padding-bottom:0 }
 .term nav button { width:auto; flex:none; padding:.5em .94em; gap:.5em }
 .lesson-sheet article { padding:1em }
 .term h1 { font-size:1.7em }
 .brief-art { font-size:.9em }
 .brief-art>div {padding:1em}
 .brief-art>img {width:32%;object-position:50% 28%}
 .term dl div {gap:1em}
 .cast-row {gap:.58em}
}
@media print {
 @page {size:A4; margin:14mm}
 .term { display:block; height:auto; font-size:10pt }
 .term-head,.term aside,.lesson-sheet {display:none}
 .term-paper {display:block}
 .term-paper article {break-inside:avoid; min-height:130mm; padding:3mm 0}
 .term-paper article:nth-of-type(even) {break-after:page}
 .term-paper h1 {font-size:1.48em}
 .term-paper h2 {font-size:1.15em}
 .term-paper dl div {padding:.18em 0}
 .term-paper small {color:#4c665f}
}
</style>
