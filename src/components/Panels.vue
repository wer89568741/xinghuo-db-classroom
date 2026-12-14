<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowRight, BookOpen, Check, ChevronRight, Download, FileCheck2, FileText, History, Monitor, Play,
  RefreshCw, UserRound, X, ChartColumn, Tags, LibraryBig,
} from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { cases, GROUPS, people, ruleName, sides, VERSION, type Actor, type Hero } from '../lesson/course.ts'
import { formatE01ReceiptText } from '../lesson/e01.ts'
import { formatE02ReceiptText } from '../lesson/e02.ts'
import { currentRun, scopeLabels, type Run } from '../lesson/state.ts'
import { guessLabel, orderDetail, readback, statusText } from '../lesson/feedback.ts'
import { saveText, summarize } from '../lesson/export.ts'
import Ledger from './Ledger.vue'
import Portrait from './Portrait.vue'
import WorkDialog from './WorkDialog.vue'
import { workshopInfo, workshopIds, workStatus, PACKAGE_VERSION, type WorkRun, type WorkshopId } from '../lesson/workshop.ts'
import WorkEvidence from './WorkEvidence.vue'

const c = useClassroom()
const el = ref<HTMLDialogElement>()
const role = ref<Hero>(c.ws.hero ?? 'chen')
const roles: Hero[] = ['chen', 'tang']
const names = {
  lessons: '选择课次', classes: '切换班级', settings: '课堂设置', viewpoint: '确认本班主角',
  reset: '重做本实验？', reference: '表结构与实验起点', history: '本班记录',
  prediction: '先听听全班的预测', hints: '问陆工', detail: '运行详情', change: '保留当前现场？',
  person: '研发一组', ledger: '回查清单', save: '本机存档', checklist: '库存录入测试清单', attempts: '实验流水',
  workReset: '复位当前实验？', workSource: '看依据', workHint: '同事追问', workPrediction: '先做预测',
  workProof: '提交本班结论', workRecord: '已确认的班级记录', workResult: '执行与回查', prerequisite: '教师核对先修关系',
  e01Record: '首课交接记录', e02Record: '第 02 次课课堂记录',
}
const settings = computed(() => [
  { text: '操作提示音', on: !c.muted, info: '仅在确认主角或存档时发声，剧情使用字幕。', act: () => { c.muted = !c.muted } },
  { text: '减少动态效果', on: c.reduced, info: '进入工位时跳过镜头过渡。', act: () => { c.reduced = !c.reduced } },
  { text: '显示姓名', on: c.showNames, info: '在办公室标出每位同事。', act: () => { c.showNames = !c.showNames } },
  { text: '独立作答', on: c.quiet, info: '停止自动回应，老师可主动给一级提示。', act: () => { c.quiet = !c.quiet } },
])
const voices: Record<Actor, string> = {
  chen: '输入框我试过了。仓库送来的数据也得经过这个输入框吗？',
  tang: '我点过提交。不过最后一箱卖光时，仓库会填几箱？',
  su: '网页是一条路，仓库是另一条。你们想好怎么复测了吗？',
  lu: '先说你预计改哪一行。写完别急着走，回头再看一眼那条记录。',
  xu: '可以演示和可以上线，我要分两栏记。你们的证据呢？',
  zhou: '合作社等着我回电话。能让仓库直接导单了吗？',
}
const hasRead = computed(() => sides.some(s => currentRun(c.trial, s)?.result.actual))
const cap = computed(() => c.quiet || c.paused || !hasRead.value ? 1 : 3)
const sample = computed(() => cases.find(t => t.id === c.detail?.sample) ?? c.item)
const canRun = computed(() => c.predicting.every(s => !!c.trial.predictions[s]))
const jumping = computed(() => c.target && 'scene' in c.target && c.target.scene === 'lab')
const attempts = ref<(Run | WorkRun)[]>([])
const attemptLesson = ref<WorkshopId | undefined>(c.workActive ? c.workId : undefined)
const workDetail = ref<WorkRun>()
const more = ref(false)
const reading = ref(false)
const failed = ref(false)
async function readLog(earlier = false, lesson?: WorkshopId) {
  if (reading.value) return
  if (!earlier) {
    attemptLesson.value = lesson
    attempts.value = []
    more.value = false
  }
  c.panel = 'attempts'
  reading.value = true
  failed.value = false
  try {
    const page = await c.readAttempts(attemptLesson.value, earlier ? attempts.value.at(-1)?.id : undefined)
    attempts.value = earlier ? [...attempts.value, ...page.runs] : page.runs
    more.value = page.more
  } catch { failed.value = true }
  finally { reading.value = false }
}
function itemOf(row: Run) { return cases.find(item => item.id === row.sample)! }
function close() {
  if (c.panel === 'attempts' && workDetail.value) { workDetail.value = undefined; return }
  if (c.panel === 'detail' && c.returning) { c.panel = c.returning; c.returning = null; return }
  if (c.panel === 'attempts') { c.panel = 'history'; return }
  c.panel = null
  c.target = undefined
}
function oralRun() {
  for (const s of c.predicting) if (!c.trial.predictions[s]) c.guess(s, 'discuss')
  c.run(c.predicting)
}
function tryAgain() {
  if (!c.dirty || c.conflict || c.credBlocked) void c.reload()
  else c.flush().then(ok => { if (ok) close() })
}
function choice() { c.panel = 'viewpoint'; role.value = c.ws.hero ?? 'chen' }
function resetFocus() {
  if (el.value) {
    el.value.scrollTop = 0
    el.value.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }
}
onMounted(() => { el.value?.showModal(); resetFocus() })
watch(() => c.panel, () => nextTick(resetFocus))
onBeforeUnmount(() => el.value?.close())
</script>

<template>
  <dialog ref="el" class="panel-dialog" :class="'panel-' + c.panel" aria-labelledby="dialog-heading"
    @cancel.prevent="close" @click.self="close">
    <div class="panel-shell" v-if="c.panel">
      <header>
        <h2 id="dialog-heading" tabindex="-1">{{ names[c.panel] }}</h2>
        <button class="icon-btn" title="关闭" aria-label="关闭" @click="close"><X /></button>
      </header>
      <section v-if="c.panel === 'lessons'" class="panel-block">
        <p>数据库原理与应用　/　{{ c.activeGroup }}</p>
          <p>顺序投影　<a href="/?demo=1">第一课 · 课程导论</a>　<a href="/?demo=10">第十课 · 建库与建表</a></p>
        <button class="entry" @click="c.requestSwitch({ scene: 'e01' })">
          <FileText /><span>第 01 次课 · 入职第一天<small>序章选角、纸单核对与交接</small></span><ChevronRight />
        </button>
        <button class="entry" @click="c.requestSwitch({ scene: 'e02' })">
          <FileText /><span>第 02 次课 · 到底听谁的 Excel<small>三份最终版冲突与 DBMS 价值（K003–K009）</small></span><ChevronRight />
        </button>
        <button class="entry" @click="c.requestSwitch({ scene: 'office' })">
          <BookOpen /><span>第 09 次课 · 研发一组<small>回办公室，保留工作现场</small></span><ChevronRight />
        </button>
        <button class="entry" @click="c.requestSwitch({ scene: 'lab' })">
          <Monitor /><span>直达 SQL 工位<small>验证库存范围和订单归属</small></span><ChevronRight />
        </button>
        <button class="entry" @click="c.requestSwitch({ scene: 'assignment' })">
          <FileCheck2 /><span>第 10 次课 · 个人任务单<small>独立建表、交换复跑与迁移</small></span><ChevronRight />
        </button>
        <button class="entry" @click="c.requestSwitch({ scene: 'price' })">
          <Tags /><span>第 12 次课 · 全场一元<small>核对改价范围与复位</small></span><ChevronRight />
        </button>
        <button class="entry" @click="c.requestSwitch({ scene: 'monthly' })">
          <ChartColumn /><span>第 17 次课 · 三社月报<small>消失的第三家合作社</small></span><ChevronRight />
        </button>
      </section>
      <section v-else-if="c.panel === 'classes'" class="panel-block">
        <p>每班单独保存主角、实验现场和教师确认的记录。</p>
        <div class="class-grid">
          <button v-for="id in GROUPS" :key="id" :aria-pressed="id === c.group"
            @click="id === c.group ? close() : c.requestSwitch({ group: id })">
            {{ id }} 班<Check v-if="id === c.group" />
          </button>
        </div>
      </section>
      <section v-else-if="c.panel === 'change' && c.target" class="panel-block">
        <p>保留本班草稿、光标、预测和已返回的结果再切换。正在执行的操作会停止，未确认的内容不会写入本班决定。</p>
        <div class="dialog-actions">
          <button class="secondary" @click="close">取消切换</button>
          <button class="primary" @click="c.switchTo(c.target)">保留草稿并切换</button>
        </div>
      </section>
      <section v-else-if="c.panel === 'viewpoint'" class="panel-block">
        <p>{{ c.ws.hero ? '切换视角会改变本班电脑署名和邻座，已有实验和归档不会改写。' : '本班共同使用这位实习生的电脑，另一位是邻座。' }}</p>
        <div class="choices">
          <button v-for="h in roles" :key="h" class="role-choice" :aria-pressed="role === h" @click="role = h">
            <Portrait :who="h" /><span>{{ people[h].name }}<small>{{ people[h].seat }} 桌</small></span>
            <i><Check v-if="role === h" /></i>
          </button>
        </div>
        <button class="primary" @click="c.choose(role, !!jumping)">确认{{ jumping ? '并进入工位' : '' }}<ArrowRight /></button>
      </section>
      <section v-else-if="c.panel === 'settings'" class="panel-block">
        <div class="setting-row" v-for="s in settings" :key="s.text">
          <div><strong>{{ s.text }}</strong><small>{{ s.info }}</small></div>
          <button role="switch" :aria-checked="s.on" :aria-label="s.text" class="switch" @click="s.act"><i></i></button>
        </div>
        <button class="entry" @click="choice"><UserRound /><span>本班主角　{{ c.ws.hero ? people[c.ws.hero].name : '未选择' }}</span><ChevronRight /></button>
        <button class="entry" @click="c.panel = 'history'"><History /><span>本班记录　{{ c.saveLabel }}</span><ChevronRight /></button>
        <button class="entry" @click="c.panel = 'prerequisite'"><LibraryBig /><span>核对先修关系<small>工单 06 · 本班教学材料</small></span><ChevronRight /></button>
        <button v-if="c.ws.scene === 'e01'" class="entry" @click="c.rewatchE01()"><RefreshCw /><span>重看首课序章<small>保留纸单草稿和已交接记录</small></span><ChevronRight /></button>
        <button v-else-if="c.ws.hero" class="entry" @click="c.go('office'); c.ws.line = 0"><RefreshCw /><span>重看工单开场<small>保留五组实验和已确认决定</small></span><ChevronRight /></button>
        <p class="small-text">F8 暂停或继续　Esc 关闭面板或取消运行<br>工具栏和预写字幕均可离线使用。本版未接入 AI 与配音。</p>
      </section>
      <section v-else-if="c.panel === 'reset'" class="panel-block">
        <p>恢复“{{ c.item.title }}”的标准语句和起始数据。当前题的草稿、预测和结果会清除，其他题和已确认记录保留。</p>
        <div class="dialog-actions"><button class="secondary" @click="close">取消</button><button class="primary" @click="c.resetTrial">确认重做</button></div>
      </section>
      <section v-else-if="c.panel === 'checklist'" class="panel-block">
        <div class="caption">湘农鲜达　/　工单 04　/　页面复测</div>
        <div class="test-slip">
          <p>输入框填写负数 <strong><Check />已拦截</strong></p>
          <p>点击页面提交按钮 <strong><Check />已拦截</strong></p>
          <p>仓库批量导入 <span>尚未测试</span></p>
          <p>签字　陈一航、唐悦</p>
        </div>
        <p>这两处签字能证明什么？老周还要等哪条消息，才能给合作社回电话？</p>
        <button class="primary" @click="close">返回课堂</button>
      </section>
      <section v-else-if="c.panel === 'reference'" class="panel-block">
        <p>三张试运行表均为课堂合成数据，每次执行从同一起点开始。</p>
        <dl class="schema">
          <dt>Product · 商品</dt><dd>ProductID　ProductName　Stock</dd><dd>P1　黔阳冰糖橙　5 箱</dd>
          <dt>Customer · 客户</dt><dd>CustomerID</dd><dd>C1、C2</dd>
          <dt>Orders · 订单</dt><dd>OrderID　CustomerID</dd><dd>订单 1、3 归 C1，2、4 归 C2</dd>
        </dl>
        <p>补单写入第 5 单。库存写入的是最终箱数。只切换当前实验对应的一项约束。</p>
        <p class="small-text">本机 SQLite 沙盒支持单条 UPDATE、INSERT 或查询。模拟仓库写入不会读取文件，也不会连接机房 SQL Server。</p>
        <button class="secondary" @click="c.panel = 'checklist'"><FileCheck2 />查看两位实习生的测试清单</button>
      </section>
      <section v-else-if="c.panel === 'prediction'" class="panel-block">
        <p>先判断能否写入，再让数据库给出反馈。</p>
        <div v-for="s in c.predicting" :key="s" class="predict-line">
          <strong>{{ ruleName(c.item, s) }}</strong>
          <div class="predict-choices">
            <button :aria-pressed="c.trial.predictions[s] === 'accept'" @click="c.guess(s, 'accept')">会写入</button>
            <button :aria-pressed="c.trial.predictions[s] === 'reject'" @click="c.guess(s, 'reject')">会拒绝</button>
          </div>
        </div>
        <div class="dialog-actions">
          <button class="link-btn" @click="oralRun">已口头预测，运行</button>
          <button class="primary" :disabled="!canRun" @click="c.run(c.predicting)"><Play />确认运行</button>
        </div>
      </section>
      <section v-else-if="c.panel === 'hints'" class="panel-block">
        <div class="hint-header"><Portrait who="lu" /><span>陆工　{{ c.hint }} 级提示</span></div>
        <p class="hint-text">{{ hasRead ? c.item.hints[c.hint-1] : '这份语句还没有本轮回查。你预计会影响哪条记录？' }}</p>
        <p class="small-text">依据　工单 04 · {{ c.item.kind === 'stock' ? 'K160' : 'K158' }} · {{ VERSION }}<br>
          {{ cap === 1 ? '暂停、独立作答或缺少回查时，只提供一级追问。' : '提示为预写内容，结果以本次执行为准。' }}</p>
        <div class="dialog-actions">
          <button v-if="c.hint > 1" class="link-btn" @click="c.hint--">上一级</button>
          <button v-if="c.hint < cap" class="secondary" @click="c.hint++">下一级提示</button>
          <button class="primary" @click="close">回到题面</button>
        </div>
      </section>
      <section v-else-if="c.panel === 'detail' && c.detail" class="panel-block">
        <div class="caption">运行 #{{ c.detail.id }}　{{ ruleName(sample, c.detail.side) }}　{{ c.detail.version }}</div>
        <p>预测　{{ guessLabel[c.detail.guess] }}　/　反馈　{{ statusText(c.detail) }}</p>
        <pre>{{ c.detail.inputSql }}</pre>
        <p v-if="c.detail.result.message" class="error-text">{{ c.detail.result.message }}</p>
        <p v-if="c.detail.result.affected !== null">影响行数　{{ c.detail.result.affected }}</p>
        <div v-if="c.detail.result.columns.length" class="query-results">
          <table>
            <thead><tr><th v-for="(h,i) in c.detail.result.columns" :key="i">{{ h }}</th></tr></thead>
            <tbody><tr v-for="(row,i) in c.detail.result.rows" :key="i"><td v-for="(v,j) in row" :key="j">{{ v }}</td></tr></tbody>
          </table>
          <small v-if="c.detail.result.clipped">仅展示前 8 行、6 列。</small>
        </div>
        <p>起点　{{ sample.kind === 'stock' ? 'P1 有 5 箱' : '客户 C1、C2，共 4 单' }}</p>
        <strong>回查　{{ readback(sample, c.detail) }}　{{ sample.kind === 'order' ? orderDetail(c.detail) : '' }}</strong>
        <p v-if="c.detail.result.readError" class="error-text">{{ c.detail.result.readError }}</p>
        <p class="small-text">SQLite 课堂副本 · {{ sample.kind === 'stock' ? '仓库入口为教学模拟，未导入文件' : '使用合成订单' }}</p>
        <button class="primary" @click="close">返回</button>
      </section>
      <section v-else-if="c.panel === 'ledger'" class="panel-block">
        <Ledger />
        <p class="small-text">点输入值返回对应题目，点回查值查看运行记录。改稿后须重新验证。</p>
        <button class="primary" @click="c.go('report')">向许岚汇报<ArrowRight /></button>
      </section>
      <section v-else-if="c.panel === 'history'" class="panel-block">
        <button class="entry" @click="readLog(false, attemptLesson)"><History /><span>查看实验流水<small>第 09、12、17 次课的输入、原始反馈与回查</small></span><ChevronRight /></button>
        <p>{{ c.activeGroup }} · 以下仅列教师确认的成果。第 09 次课及其他实验各显示最近 20 条。</p>
        <button v-for="rec in c.e01Receipts" :key="'e01-' + rec.id" class="entry work-entry" @click="c.e01Detail = rec; c.panel = 'e01Record'">
          <FileCheck2 /><span>第 01 次课 · 工单 01 交接 #{{ rec.id }}
          <small>{{ new Date(rec.submittedAt).toLocaleString('zh-CN') }} · {{ rec.status === 'complete' ? '已完成三问交接' : '未完成项保留收课' }}</small></span><ChevronRight />
        </button>
        <button v-for="rec in c.e02Receipts" :key="'e02-' + rec.id" class="entry work-entry" @click="c.e02Detail = rec; c.panel = 'e02Record'">
          <FileCheck2 /><span>第 02 次课 · 到底听谁的 Excel #{{ rec.id }}
          <small>{{ new Date(rec.confirmedAt).toLocaleString('zh-CN') }} · {{ rec.status === 'complete' ? '已完成三类问题与 DBMS 说明' : '未完成项保留收课' }}</small></span><ChevronRight />
        </button>
        <button v-for="rec in c.records" :key="rec.id" class="entry work-entry" @click="c.workReceiptId=rec.id; c.panel='workRecord'">
          <FileCheck2 /><span>第 {{ workshopInfo[rec.lesson].number }} 次课 · {{ workshopInfo[rec.lesson].title }}
          <small>{{ new Date(rec.when).toLocaleString('zh-CN') }}</small></span><ChevronRight />
        </button>
        <p v-if="!c.receipts.length && !c.records.length && !c.e01Receipts.length && !c.e02Receipts.length">暂时没有交付记录。草稿自动保存，教师确认后再归档。</p>
        <article v-for="r in c.receipts" :key="r.id" class="history-item">
          <strong>{{ scopeLabels[r.scope] }}　{{ r.completed.length }}/5 组</strong>
          <p>{{ new Date(r.when).toLocaleString('zh-CN') }}　{{ r.hero ? people[r.hero].name : '' }}</p>
          <p v-if="r.notes">{{ r.notes }}</p>
          <p>{{ r.file ? '教师另核样本 ' + r.file.sample : '真实文件导入待验' }}</p>
          <button class="subtle" @click="saveText(c.group + '-工单04-' + r.id + '.txt', summarize(c.activeGroup, r))"><Download />导出教师走查记录</button>
        </article>
        <p class="small-text">本机 · {{ c.saveLabel }}　课包 {{ PACKAGE_VERSION }}</p>
      </section>
      <section v-else-if="c.panel === 'attempts' && workDetail" class="panel-block">
        <WorkEvidence :run="workDetail" :title="'第 ' + workshopInfo[workDetail.lesson].number + ' 次课'" />
        <button class="secondary" @click="close">返回流水</button>
      </section>
      <section v-else-if="c.panel === 'attempts'" class="panel-block">
        <p>{{ c.activeGroup }} · 实验流水仅供复核，教师确认的决定另存。</p>
        <div class="work-options" aria-label="按课次查流水">
          <button :disabled="reading" :aria-pressed="!attemptLesson" @click="readLog()">09 库存</button>
          <button v-for="id in workshopIds" :key="id" :disabled="reading" :aria-pressed="attemptLesson===id"
            @click="readLog(false,id)">{{ workshopInfo[id].number }} {{ id==='price' ? '改价' : '月报' }}</button>
        </div>
        <button class="entry attempt-row" v-for="row in attempts" :key="row.id"
          @click="'lesson' in row ? workDetail=row : c.inspectRun(row)">
          <span v-if="'lesson' in row">#{{ row.id }}　{{ workStatus[row.result.status] }} · {{ row.prediction }}
            <small>{{ row.sql.slice(0,75) }}</small>
          </span>
          <span v-else>#{{ row.id }}　{{ itemOf(row).title }} · {{ ruleName(itemOf(row), row.side) }}
            <small>{{ statusText(row) }}　{{ readback(itemOf(row), row) }}</small>
          </span><ChevronRight />
        </button>
        <p v-if="reading">正在读取…</p>
        <p v-else-if="failed">读取失败，请确认本机存档可用后重试。</p>
        <p v-else-if="!attempts.length">这个班还没有运行记录。</p>
        <div class="dialog-actions">
          <button class="secondary" @click="close">返回本班记录</button>
          <button v-if="more || failed" class="primary" :disabled="reading" @click="readLog(!!attempts.length,attemptLesson)">{{ failed ? '重试' : '查看更早记录' }}</button>
        </div>
      </section>
      <section v-else-if="c.panel === 'person'" class="panel-block">
        <div class="hint-header"><Portrait :who="c.actor" /><strong>{{ people[c.actor].name }}</strong>{{ people[c.actor].job }}</div>
        <p class="hint-text">{{ voices[c.actor] }}</p>
        <div class="dialog-actions">
          <button class="secondary" @click="close">回办公室</button>
          <button v-if="c.ws.hero" class="primary" @click="c.go(c.actor === 'xu' ? 'report' : 'lab')">
            {{ c.actor === 'xu' ? '提交证据' : '打开我的电脑' }}
          </button>
        </div>
      </section>
      <section v-else-if="c.panel === 'e01Record' && c.e01Detail" class="panel-block">
        <div class="caption"><Check />{{ c.activeGroup }} · 工单 01 交接 #{{ c.e01Detail.id }}</div>
        <pre class="e01-receipt-pre">{{ formatE01ReceiptText(c.e01Detail) }}</pre>
        <div class="dialog-actions">
          <button class="secondary" @click="c.panel = 'history'">返回本班记录</button>
          <button class="primary" @click="saveText(c.e01Detail.classId + '班-E01-工单01交接-' + c.e01Detail.id + '.txt', formatE01ReceiptText(c.e01Detail))"><Download />导出文本摘要</button>
        </div>
      </section>
      <section v-else-if="c.panel === 'e02Record' && c.e02Detail" class="panel-block">
        <div class="caption"><Check />{{ c.activeGroup }} · 到底听谁的 Excel #{{ c.e02Detail.id }}</div>
        <pre class="e01-receipt-pre">{{ formatE02ReceiptText(c.e02Detail) }}</pre>
        <div class="dialog-actions">
          <button class="secondary" @click="c.panel = 'history'">返回本班记录</button>
          <button class="primary" @click="saveText(c.e02Detail.group + '班-E02-Excel冲突记录-' + c.e02Detail.id + '.txt', formatE02ReceiptText(c.e02Detail))"><Download />导出文本摘要</button>
        </div>
      </section>
      <section v-else-if="c.panel === 'save'" class="panel-block">
        <p>{{ c.fault || '已连接教师机。' }}</p>
        <p v-if="c.credBlocked">请先返回当前课次清除疑似账号、密码、口令或密钥，清除后会自动保存；也可放弃未保存编辑并载入服务器上的安全现场。</p>
        <p v-else-if="c.conflict">重新载入会放弃这个窗口中尚未保存的编辑。请先复制需要保留的语句。</p>
        <div class="dialog-actions">
          <button class="secondary" @click="close">留在本页</button>
          <button class="primary" @click="tryAgain">{{ c.conflict || c.credBlocked ? '载入新现场' : '重试' }}</button>
        </div>
      </section>
      <WorkDialog v-else @close="close" />
    </div>
  </dialog>
</template>
