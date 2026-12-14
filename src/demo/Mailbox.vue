<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Circle, Database, FileText, Inbox, MailCheck, Paperclip, Reply, Send, Sunset } from '@lucide/vue'
import Portrait from '../components/Portrait.vue'
import type { Lesson } from './outline.ts'
import type { QueryReply, ReplayResult } from './workbench.ts'
import { saveText } from '../lesson/export.ts'
const props=defineProps<{lesson:Lesson;subject:string;draft:{questions:string[];checked:boolean};script:string;state?:QueryReply;proof?:ReplayResult}>()
const emit=defineEmits<{attachment:[];compose:[reply:boolean];finish:[];code:[];materials:[]}>()
const reply=defineModel<boolean>('reply',{required:true})
const receipt=defineModel<string>('receipt',{required:true})
const first=computed(()=>props.lesson===1)
const questions=['两张纸对应同一个订单号吗？','这笔订单分了几车发货？','各批次实际签收了多少箱？','直接按差额补发，行吗？']
const note=ref('')
const feedback=ref('')
const sent=ref<{body:string;sql:string;result:string}>()
const viewing=ref(false)
const checking=ref(false)
const labResult=computed(()=>{
  const e=props.state?.evidence
  if(!e||!e.sample) return '请核对商品、客户和订单的样例，应该分别有 1、2、4 行。'
  if(!e.primaryKeys) return '请逐表检查 ProductID、CustomerID、OrderID 是否各自为所在表的主键。'
  if(!e.origin) return 'P1 的产地还没填对。请用原商品号核对产地和库存。'
  if(!e.stockCheck || !e.foreignKey) return '再试一下 0、负库存和不存在的客户号，确认约束真的生效了。'
  if(!props.proof) return '在 SSMS 选中交付脚本所在的标签，点“复跑”。不要把建库和 USE 写进这份文件。'
  for(const [label,row] of [['首跑',props.proof.first],['再跑',props.proof.second]] as const){
    const r=row.evidence
    if(row.error) return label+'出错。去 SSMS 查看复跑记录，修订后再试。'
    if(!r.sample||!r.primaryKeys||!r.origin||!r.stockCheck||!r.foreignKey) return label+'的结果与交付要求不符。检查脚本有没有漏掉改表、样例或约束。'
  }
  return ''
})
watch([labResult,()=>props.draft.checked],()=>{feedback.value=''})
function toggle(q:string){
  const items=props.draft.questions
  const index=items.indexOf(q)
  if(index>=0) items.splice(index,1)
  else items.push(q)
  feedback.value=''
}
function show(write:boolean){
  viewing.value=false
  emit('compose',write)
}
function send(){
  if(first.value){
    if(props.draft.questions.includes(questions[3])){feedback.value='岚姐问，先说补发，还是先问清那几箱去了哪儿？';return}
    if(!props.draft.checked){feedback.value='先打开单据核对证据，再给合作社一个准信。';return}
  }else if(labResult.value){feedback.value='请先完成核对，再把脚本交给岚姐。';return}
  const result=first.value?'先请合作社核单号，再请仓库按批次对签收。':'两次复跑都核对过了。机房还要用真实 SQL Server 验证。'
  sent.value={body:(first.value?props.draft.questions.join('\n'):'附试运行库脚本和沙盒复跑记录。')+'\n'+note.value,sql:first.value?'':props.script,result}
  receipt.value=first.value?'已回复主管，列出订单号、发货批次和签收数量三个待核实问题。':'已交付 SQL 和两次沙盒复跑记录。商品 1 行、客户 2 行、订单 4 行，P1 产地为黔阳，库存 5 箱。'
  feedback.value=''
  viewing.value=true
}
</script>
<template>
  <div class="mailbox">
    <nav>
      <button :aria-pressed="!reply&&!viewing" @click="show(false)"><Inbox/>收件箱</button>
      <button :aria-pressed="reply&&!viewing" @click="show(true)"><Reply/>回复主管</button>
      <button :aria-pressed="viewing" :disabled="!sent" @click="viewing=true"><Send/>已发送</button>
    </nav>
    <article v-if="viewing && sent" class="letter">
      <h1>回复 · {{subject}}</h1>
      <div class="sender"><MailCheck/>已发送给研发主管 · 岚姐　<small>课堂模拟</small></div>
      <p class="sent-body">{{sent.body}}</p>
      <button v-if="sent.sql" class="attachment" @click="saveText('湘农鲜达.sql',sent.sql)"><Paperclip/>湘农鲜达.sql　·　保存已交付版本</button>
      <p v-if="sent.sql">{{receipt}}</p>
      <div class="ack" role="status"><Portrait who="xu"/><span><b>岚姐　·　模拟回执</b><br>{{sent.result}} 辛苦啦，今天就到这儿。</span></div>
      <button class="key-action" @click="emit('finish')"><Sunset/>下班</button>
      <button @click="show(false)">查看原邮件</button>
    </article>
    <article v-else-if="!reply" class="letter">
      <h1>{{subject}}</h1>
      <div class="sender"><Portrait who="xu"/>研发主管 · 岚姐 <small>许岚　发给我</small></div>
      <p v-if="first">仓库说这车发完了，桥头合作社却问还有几箱没到。<br>附件里是接单纸条和发货登记。帮我看看，能直接补发吗？<br>打电话前，把还要核实的三个问题回信给我。</p>
      <p v-else>还记得那批对不上单号的橙子吗？这次每一单都得找得到客户。<br>从空库建三张表，补上产地，再让同事从头跑两次。<br>下班前把 SQL 脚本和复跑结果回信给我。</p>
      <button class="attachment" @click="emit('attachment')"><FileText/>{{first?'接单纸条与发货登记':'试运行库三关任务书'}}<strong>打开附件</strong></button>
      <p class="tip">资料在项目文件夹里。有疑问，找带你的陆工聊聊。</p>
      <button class="pick" @click="show(true)"><Reply/>回复</button>
    </article>
    <article v-else class="letter compose">
      <h1>回复 · {{subject}}</h1>
      <div class="sender"><Portrait who="xu"/>收件人　研发主管 · 岚姐 <small>仅课堂模拟</small></div>
      <template v-if="first">
        <p>岚姐，打电话前请帮忙核实这三个问题。</p>
        <div class="checks">
          <button v-for="q in questions" :key="q" :aria-pressed="draft.questions.includes(q)"
            :disabled="draft.questions.length===3 && !draft.questions.includes(q)" @click="toggle(q)">
            <Check v-if="draft.questions.includes(q)"/><Circle v-else/>{{q}}</button>
        </div>
      </template>
      <template v-else>
        <p>岚姐，附件是本次试运行脚本。下方是 SQLite 沙盒的核对记录。</p>
        <button class="attachment" @click="checking=!checking"><Paperclip/>{{script?'湘农鲜达.sql　·　当前编辑内容':'还没有脚本'}}<strong>{{checking?'收起':'预览'}}</strong></button>
        <pre v-if="checking">{{script}}</pre>
        <p>{{state?.database??'未建库'}}　·　商品 / 客户 / 订单　{{state?.evidence.counts.map(x=>x??'—').join(' / ')??'待查询'}}</p>
        <p class="tip">{{labResult||'两次复跑均通过。主键和外键正常，库存允许 0、拒绝 −5，P1 产地为黔阳。'}}</p>
      </template>
      <textarea v-model="note" maxlength="400" rows="2" aria-label="回信补充说明" :placeholder="first?'补充你的判断和理由…':'说明你遇到的卡点、修改及机房待核对项…'"/>
      <div class="actions">
        <button class="key-action" :disabled="first && draft.questions.length!==3" @click="send">
          <Send/>{{first?'模拟回信　'+draft.questions.length+'/3':'发送模拟回信'}}</button>
        <button v-if="!first" @click="emit('code')"><Database/>回 SSMS</button>
        <button @click="first?emit('attachment'):emit('materials')">{{first?'再看单据':'交付要求'}}</button>
      </div>
      <p v-if="feedback" role="status" class="tip">{{feedback}}</p>
    </article>
  </div>
</template>

<style scoped>
.mailbox { height:100%; display:grid; grid-template-columns:17% minmax(0,1fr); font-size:1.25em }
.mailbox nav { padding:1.6em .6em; background:#eff4f9; display:flex; flex-direction:column; gap:.32em }
.mailbox nav button { justify-content:flex-start; font-weight:500; font-size:.9em; padding:.84em }
.mailbox [aria-pressed=true] { background:#d8e6f3; color:#124e82 }
.mailbox .letter { overflow:auto; padding:1.4em 2em; width:auto; box-shadow:none; border-radius:0; animation:none; background:white }
.mailbox h1 { font-size:1.48em; margin:0 0 .75em }
.mailbox .sender { padding-bottom:1em; border-bottom:1px solid #dce5ed }
.mailbox .tip { font-size:.9em; color:#486579 }
.mailbox .checks { gap:.53em }
.mailbox .checks button { font-size:.92em; padding:.75em; white-space:normal; text-align:left }
.mailbox .ack { display:flex; align-items:center; gap:.9em; background:#f0f7f5; padding:1em; margin:1em 0; color:#185446 }
.ack .portrait { width:2.8em; flex:none }
.sent-body,pre { white-space:pre-wrap; overflow-wrap:anywhere }
pre { font: .88em/1.5 var(--mono); background:#eff5fa; padding:1em }
.mailbox textarea { resize:vertical; width:100%; margin:.6em 0; border:1px solid #ccdbe5; border-radius:.32em; font-size:.94em; padding:.7em }
@media(max-width:800px) {
 .mailbox { display:flex; flex-direction:column; font-size:1.1em }
 .mailbox nav { flex-direction:row; padding:.3em; overflow:auto; flex:none }
 .mailbox .letter { padding:1em }
 .mailbox .attachment { white-space:normal }
}
</style>
