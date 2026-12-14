<script setup lang="ts">
import { CornerDownRight, FileSpreadsheet, RotateCcw } from '@lucide/vue'
import type { Step } from './outline.ts'
import { syllabus } from './outline.ts'
import { E01_ALL_EVIDENCE, E01_JUDGMENT_TITLES, type E01JudgmentId } from '../lesson/e01.ts'

defineProps<{ page: Step }>()
const draft = defineModel<{
  choice: E01JudgmentId | null; marked:string[]; questions:string[]; version:number; checked:boolean; summary:boolean
}>({required:true})
const facts = ['coop-qty','wh-qty','wh-remark','coop-no-id','wh-no-id'].map(id=>E01_ALL_EVIDENCE.find(item=>item.id===id)!)
const feedback = {
  reship:'两张纸还没对上单号。若仓库分车发货，补发就可能发重。',
  complete:'“本车已发完”只描述一辆车。用它结单，可能漏掉下一车。',
  verify:'先核对订单号和发货批次，再决定是否补发。现在还不能认定少发。',
}
function toggle(list:string[], value:string) {
  const i=list.indexOf(value)
  if(i<0) list.push(value)
  else list.splice(i,1)
}
const duties = [
  ['统一存储','让两处台账引用同一条商品记录。'],
  ['并发控制','多人改同一条记录时，协调写入顺序。'],
  ['完整性约束','按业务规则，拦下不存在的客户号。'],
  ['故障恢复','写入时断电，用日志恢复到一致状态。'],
]
</script>

<template>
  <section v-if="page==='slips'" class="file-content slips">
    <h1>能直接补发两箱吗？</h1>
    <p class="lead">9 月 8 日　桥头合作社　黔阳冰糖橙　收货人均为陈老师</p>
    <div class="receipt-pair">
      <article v-for="(name,i) in ['合作社接单纸条','仓库发货登记']" :key="name">
        <h2>{{ name }}</h2>
        <button v-for="f in facts.filter(f=>f.slip===(i?'warehouse':'coop'))" :key="f.id" :aria-pressed="draft.marked.includes(f.id)"
          @click="toggle(draft.marked,f.id)">{{ f.label }}<strong>{{ f.value }}</strong></button>
      </article>
    </div>
    <div class="actions">
      <button v-for="(label,id) in E01_JUDGMENT_TITLES" :key="id" class="pick" :aria-pressed="draft.choice===id" @click="draft.choice=id;draft.checked=draft.summary=false">{{ label }}</button>
    </div>
    <div class="actions feedback" role="status">
      <span v-if="!draft.choice">点选单据圈出证据。请全班举手，老师代选。</span>
      <template v-else-if="!draft.checked">
        <span>可以回办公室问陆工，也可以直接核对。</span>
        <button class="key-action" @click="draft.checked=true">核对证据</button>
      </template>
      <template v-else-if="!draft.summary">
        <span>两张单据都缺订单号，“本车”只说明一次发货。</span>
        <button class="key-action" @click="draft.summary=true">教师小结</button>
      </template>
      <span v-else>{{feedback[draft.choice]}}</span>
    </div>
    <p v-if="draft.checked && !draft.summary" class="small-note">预设对话　小陈：“差两箱就补两箱？”　小唐：“先等等，接单和发货对得上吗？”</p>
  </section>
  <section v-else-if="page==='excel'" class="file-content">
    <h1>两个人都保存了，谁的改动没了？</h1>
    <p class="lead">合作社和仓库各自打开同一份旧台账。商品名在两行重复登记。</p>
    <div class="sheet">
      <h2><FileSpreadsheet/> 桥头合作社.xlsx　<span>{{ ['原始副本','小陈先保存，只改了第一行的品名','小唐用旧副本覆盖，改了第二行的数量'][draft.version] }}</span></h2>
      <table><thead><tr><th>行号</th><th>商品号</th><th>品名</th><th>订购量</th></tr></thead>
        <tbody><tr><td>1</td><td>P1</td><td :class="{edit:draft.version>0}">{{ draft.version===1?'黔阳冰糖橙':'冰糖橙' }}</td><td>5 箱</td></tr>
        <tr><td>2</td><td>P1</td><td>冰糖橙</td><td :class="{edit:draft.version===2}">{{ draft.version===2?4:2 }} 箱</td></tr></tbody>
      </table>
    </div>
    <div class="actions"><button class="key-action" @click="draft.version=(draft.version+1)%3">
      <RotateCcw v-if="draft.version===2"/>{{ ['小陈改名并保存','小唐覆盖旧副本','还原台账'][draft.version] }}</button>
      <p>{{ ['同一商品要改几处？','同一个 P1，现在有了两个名字。','数量改了，小陈刚补的“黔阳”却丢了。'][draft.version] }}</p></div>
  </section>
  <section v-else-if="page==='dbms'" class="file-content">
    <h1>数据库管理系统能管什么？</h1>
    <p class="lead">先确定一条事实该存在哪里，再写程序读写它。</p>
    <dl class="lesson-list"><div v-for="[term,caseText] in duties" :key="term"><dt>{{ term }}</dt><dd>{{ caseText }}</dd></div></dl>
  </section>
  <section v-else-if="page==='map'" class="file-content">
    <h1>24 次课，48 学时</h1>
    <p class="lead">教室 8 次，机房 16 次。用一个助农平台，把业务单据变成可交接的数据库。</p>
    <div class="syllabus">
      <div v-for="[block,hours] in syllabus" :key="block"><span>{{block}}</span><i :style="{width:hours*6.25+'%'}"></i><b>{{hours}} 学时</b></div>
    </div>
  </section>
  <section v-else-if="page==='criteria'" class="file-content">
    <h1>怎样算学会了？</h1>
    <dl class="lesson-list">
      <div><dt>独立做</dt><dd>自己建一个库、三张表，写入数据再查出来。</dd></div>
      <div><dt>换机跑</dt><dd>交 .sql 文件。别人从空库跑通，原库再跑不报错。</dd></div>
      <div><dt>说得清</dt><dd>能逐行解释自己的脚本，说明改动会影响谁。</dd></div>
    </dl>
    <p class="note-line"><CornerDownRight/>期末闭卷，综合题占卷面 40%，按业务需求写 SQL。</p>
  </section>
  <section v-else-if="page==='homework'" class="file-content">
    <h1>下次见面，带来三样东西</h1>
    <dl class="lesson-list">
      <div><dt>连接证据</dt><dd>独立完成环境检查，按课程要求提交脱敏截图。</dd></div>
      <div><dt>150 字短文</dt><dd>用身边的例子，说说数据库和 Excel 有什么不同。</dd></div>
      <div><dt>一个问题</dt><dd>预习 1.1，数据管理技术经历了哪三个阶段？</dd></div>
    </dl>
    <p class="note-line">课外想一想，合作社把数据托付给我们，谁能决定它的用途？</p>
  </section>
</template>
