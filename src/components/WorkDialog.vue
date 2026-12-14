<script setup lang="ts">
import { computed } from 'vue'
import { Check, Download, BookOpen, ArrowRight } from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { workshopInfo, errorForDecision, coops, guidance, reportRows, completeReport } from '../lesson/workshop.ts'
import { courseCode, findMaterials, lessonTopics, materialScope, materialVersion, prerequisites } from '../lesson/materials.ts'
import { saveText } from '../lesson/export.ts'
import WorkEvidence from './WorkEvidence.vue'
import Portrait from './Portrait.vue'

const c = useClassroom()
const emit = defineEmits<{ close: [] }>()
const monthly = computed(() => c.workId === 'monthly')
const assignment = computed(() => c.ws.scene === 'assignment')
const reason = computed(() => errorForDecision(c.sheet, c.workId))
const validated = computed(() => c.workRun && completeReport(c.workRun.result) && c.workRun.result.crossCheck === 'pass')
const figures = computed(() => validated.value && c.workRun && reportRows(c.workRun.result))
const record = computed(() => c.records.find(x => x.id === c.workReceiptId))
const levels = computed(() => guidance(c.workId, c.workRun))
const cap = computed(() => c.paused || c.quiet || c.workVoice === 'xu' ? 1 : levels.value.length)
const relation = computed(() => prerequisites('K090', c.ws.workshop.prerequisite))
const materials = computed(() => findMaterials(lessonTopics[assignment.value ? 'assignment' : c.workId]))
const alreadySigned = computed(() => c.records.some(x => x.lesson === c.workId &&
  x.sheet.run?.id === c.workRun?.id && x.sheet.explanation === c.sheet.explanation))
function printRecord() {
  const r = record.value
  if (!r) return
  const info = workshopInfo[r.lesson]
  const { sheet } = r
  const runs = [sheet.preserved, sheet.preview, sheet.run].flatMap(run => !run ? [] : [
    '第 ' + run.id + ' 次　' + run.version + '　预测 ' + run.prediction, run.sql, run.result.message,
    run.result.affected !== null ? '影响行数　' + run.result.affected : '',
    run.result.before ? '原价　' + run.result.before.join('、') + '　回查　' + run.result.after?.join('、') : '',
    run.result.columns.join('　'), ...run.result.rows.map(row => row.map(v => v ?? 'NULL').join('　')),
  ])
  const rows = sheet.run && reportRows(sheet.run.result)
  saveText(c.group + '-工单' + info.ticket + '-确认' + r.id + '.txt', [
    '星火数科　' + c.activeGroup + '　工单 ' + info.ticket + '　' + info.title + '　' + sheet.run?.version,
    '教师确认　' + new Date(r.when).toLocaleString('zh-CN') + '　SQLite 沙盒实算',
    ...runs,
    monthlySummary(),
    '说明　' + sheet.explanation,
  ].filter(Boolean).join('\n'))
  function monthlySummary() {
    if (r?.lesson !== 'monthly' || !rows) return ''
    return `统计期 2026 年 10 月　已支付合计 ${rows.total} 元。已成交 ${rows.paid} 社，社均 ${rows.soldAverage} 元。签约 ${rows.count} 社，社均 ${rows.average} 元。零成交 ${sheet.zero.join('、')} 社，本期有取消单。另用合成订单复核通过。`
  }
}
</script>

<template>
  <section v-if="c.panel === 'workSource'" class="panel-block">
    <div class="caption"><BookOpen />{{ courseCode }} · 星火数科试讲材料 · {{ materialVersion }}</div>
    <dl v-if="!assignment" class="schema">
      <template v-if="monthly">
        <dt>Coop · 当期全部签约社</dt><dd>ID　社号 A、B、C</dd>
        <dt>MonthOrders · 2026 年 10 月订单</dt>
        <dd>OrderID　CoopID　OrderDate　Amount　Status</dd>
        <dd>单号、社号、下单日期、订单金额（元）、状态。只计已支付的成交额。10 月 1 日含，11 月 1 日不含。</dd>
      </template>
      <template v-else>
        <dt>Product · 本班商品副本</dt><dd>ProductID　ProductName　Price</dd>
        <dd>P1、P2、P3 依次为 2、3、4 元。Price 为非负整元，仅改第一款。</dd>
        <dd>先查询目标行，前两列给出商品号和原价。确认只有一行后，下一次运行再改价。每次运行沿用本班当前价格，可复位重来。</dd>
      </template>
    </dl>
    <article v-for="m in materials" :key="m.id" class="source-item">
      <strong>{{ m.id }} · {{ m.title }}</strong><p>{{ m.content }}</p>
      <small>{{ m.source }} · 试讲题面可见</small>
    </article>
    <div v-if="monthly && !assignment">
      <strong>K090 回顾先修</strong>
      <p v-if="relation.length">{{ relation[0].from }} → {{ relation[0].to }}　{{ relation[0].reason }} {{ relation[0].source }} · 本班教师已确认</p>
      <p v-else>本班尚未确认先修关系。可直接阅读上面的题面，继续月报练习。</p>
      <p class="small-text">K175 与两种连接为本次练习的关联。课堂设置中可单独核对先修方向。</p>
    </div>
    <p class="small-text">{{ materialScope }}。未载入知识库原稿。</p>
    <button class="primary" @click="emit('close')">回到课堂</button>
  </section>
  <section v-else-if="c.panel === 'prerequisite'" class="panel-block">
    <p>{{ c.activeGroup }} · {{ materialVersion }}</p>
    <div class="relation"><strong>K089 内连接</strong><ArrowRight /><strong>K090 左外连接</strong></div>
    <p>由基础概念指向后续概念。确认后，K090 可回查 K089。此设置只作用于本班的这条关系。</p>
    <p class="small-text">来源　课程映射 5.6 · PRD 6.7。K175 仅作综合练习，不据此推断先修或掌握程度。</p>
    <div class="dialog-actions">
      <button class="secondary" @click="emit('close')">返回</button>
      <button class="primary" @click="c.ws.workshop.prerequisite=!c.ws.workshop.prerequisite; emit('close')">
        {{ c.ws.workshop.prerequisite ? '撤回本班确认' : '确认本班先修方向' }}
      </button>
    </div>
  </section>
  <section v-else-if="c.panel === 'workPrediction'" class="panel-block">
    <p>本轮还没有预测。先选一个判断，再运行。</p>
    <button class="entry" v-for="choice in c.workOptions" :key="choice" @click="c.sheet.prediction=choice; c.runWork()">
      {{ choice }}<ArrowRight />
    </button>
  </section>
  <section v-else-if="c.panel === 'workHint'" class="panel-block">
    <div class="hint-header"><Portrait :who="c.workVoice" /><span>{{ c.workVoice === 'lu' ? '陆工　' + c.hint + ' 级提示' : '许岚 · 研发主管' }}</span></div>
    <p class="hint-text" aria-live="polite">{{ c.workHint ? c.hint === 1 ? c.workHint : levels[c.hint-1] : '正在核对当前现场…' }}</p>
    <p class="small-text">预写追问 · {{ c.workInfo.k }} · {{ c.workInfo.version }} · {{ c.workRun ? '第 ' + c.workRun.id + ' 次运行' : '本轮尚未执行' }}</p>
    <div class="dialog-actions">
      <button v-if="c.hint > 1" class="link-btn" @click="c.hint--">上一级</button>
      <button v-if="c.workHint && c.hint < cap" class="secondary" @click="c.hint++">下一级提示</button>
      <button class="primary" @click="emit('close')">回到题面</button>
    </div>
  </section>
  <section v-else-if="c.panel === 'workReset'" class="panel-block">
    <p>{{ monthly ? '恢复原始语句、当月单据与待核月报。' : '恢复三款商品的起始价 2、3、4 元。保留最近一次三款误改的证据。' }}当前草稿、预测与未提交的说明会清除。其他课次和已确认成果都保留。</p>
    <div class="dialog-actions"><button class="secondary" @click="emit('close')">取消</button><button class="primary" @click="c.resetWork">确认复位</button></div>
  </section>
  <section v-else-if="c.panel === 'workResult'" class="panel-block">
    <WorkEvidence v-if="c.sheet.run" :run="c.sheet.run" :title="c.workRun ? '当前语句' : '上次运行'" />
    <WorkEvidence v-if="c.sheet.preview && c.sheet.preview.id !== c.sheet.run?.id" :run="c.sheet.preview" title="改价前查询" />
    <WorkEvidence v-if="c.sheet.preserved && c.sheet.preserved.id !== c.sheet.run?.id" :run="c.sheet.preserved" :title="monthly ? '漏行月报' : '误改现场'" />
    <button class="primary" @click="emit('close')">返回</button>
  </section>
  <form v-else-if="c.panel === 'workProof'" class="panel-block decision" @submit.prevent="!reason && !alreadySigned && c.signWork()">
    <div class="caption">{{ c.activeGroup }} · {{ c.workInfo.title }} · 沙盒实算</div>
    <template v-if="monthly && figures">
      <p>已核对 2026 年 10 月的 {{ figures.count }} 家签约社，成交合计 {{ figures.total }} 元。请按两种需求选择分母。</p>
      <div class="divisors">
        <label>运营 · 已成交社<input v-model="c.sheet.soldDenominator" inputmode="numeric" maxlength="2" placeholder="家数" aria-label="已成交社分母">
          <span>社均 {{ Number(c.sheet.soldDenominator)>0 ? +(figures.total/Number(c.sheet.soldDenominator)).toFixed(2) : '—' }} 元</span>
        </label>
        <label>县里 · 全部签约社<input v-model="c.sheet.allDenominator" inputmode="numeric" maxlength="2" placeholder="家数" aria-label="全部签约社分母">
          <span>社均 {{ Number(c.sheet.allDenominator)>0 ? +(figures.total/Number(c.sheet.allDenominator)).toFixed(2) : '—' }} 元</span>
        </label>
      </div>
      <fieldset class="zero-list"><legend>回访名单 · 选出本期零成交的合作社</legend>
        <label v-for="id in coops" :key="id"><input type="checkbox" v-model="c.sheet.zero" :value="id" />{{ id }} 社</label>
      </fieldset>
    </template>
    <p v-else-if="monthly">需要完整、无重复的逐社金额明细。只交一个平均数无法说明谁被漏掉了。</p>
    <p v-else>先查询目标商品号和原价，再改价。结合预查、影响行数和三款商品的实际价格说明范围。</p>
    <label>本班说明<textarea v-model="c.sheet.explanation" aria-label="本班说明" rows="3" maxlength="240"
      :placeholder="monthly ? '为什么分母不同？忽略取消单所在的合作社会影响谁？' : '实际改了几行？如何确认另外两款没有变化？'"></textarea></label>
    <p class="small-text">{{ reason || (alreadySigned ? '该结论已经归档。' : '仅记录合成数据和本班结论，请勿填写身份信息。') }}</p>
    <div class="dialog-actions"><button type="button" class="secondary" @click="emit('close')">返回核对</button>
      <button type="submit" class="primary" :disabled="!!reason || alreadySigned || c.committing"><Check />教师确认并归档</button>
    </div>
  </form>
  <section v-else-if="c.panel === 'workRecord' && record" class="panel-block">
    <div class="caption"><Check />{{ c.activeGroup }} · {{ workshopInfo[record.lesson].title }}</div>
    <div v-if="record.lesson==='monthly'" class="signed-values">
      <strong>已成交 {{ record.sheet.soldDenominator }} 社 · 社均 {{ record.sheet.run && reportRows(record.sheet.run.result)?.soldAverage }} 元</strong>
      <strong>已签约 {{ record.sheet.allDenominator }} 社 · 社均 {{ record.sheet.run && reportRows(record.sheet.run.result)?.average }} 元</strong>
      <p>2026 年 10 月回访名单　{{ record.sheet.zero.join('、') }} 社 · 本期只有取消单</p>
    </div>
    <p>{{ record.sheet.explanation }}</p>
    <WorkEvidence v-if="record.sheet.run" :run="record.sheet.run" title="归档证据" />
    <WorkEvidence v-if="record.sheet.preview" :run="record.sheet.preview" title="改价前查询" />
    <WorkEvidence v-if="record.sheet.preserved" :run="record.sheet.preserved" title="保留的对照" />
    <button class="secondary" @click="printRecord"><Download />导出本班记录</button>
  </section>
</template>
