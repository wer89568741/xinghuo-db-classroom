<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowLeft, BookOpenCheck, Building2, Check, ClipboardCheck, Code2, FileCheck2, Info, Lightbulb,
  Maximize2, Minimize2, Play, RefreshCcw, RotateCcw, Square, UserRoundPen, UsersRound, Tags,
  Search, MessagesSquare, ChevronRight, Table2, TriangleAlert, LoaderCircle,
} from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { completeReport, corrected, isMissingC, isPricePreview, orders, prices, products, reportRows, workStatus, workVerb } from '../lesson/workshop.ts'
import { people } from '../lesson/course.ts'
import Portrait from './Portrait.vue'
import SqlEditor from './SqlEditor.vue'

const c = useClassroom()
const monthly = computed(() => c.workId === 'monthly')
const result = computed(() => c.sheet.run?.result)
const fresh = computed(() => c.workRun?.result)
const rows = computed(() => monthly.value && fresh.value && reportRows(fresh.value))
const querying = computed(() => !monthly.value && ['SELECT', 'WITH'].includes(workVerb(c.sheet.sql) ?? ''))
const previewed = computed(() => isPricePreview(c.sheet.preview) && c.sheet.preview?.id === c.sheet.serial)
const checked = computed(() => fresh.value && (monthly.value
  ? completeReport(fresh.value) && fresh.value.crossCheck === 'pass'
  : corrected(fresh.value) && isPricePreview(c.sheet.preview) && c.sheet.preview!.id + 1 === c.sheet.serial))
const stale = computed(() => !!c.sheet.run && !c.workRun)
const response = computed(() => {
  if (c.quiet || c.paused || !c.workRun || c.reaction !== c.workRun.id) return ''
  if (monthly.value && isMissingC(c.workRun)) return '我把签约单放在旁边了，咱们逐家对一下。'
  if (!monthly.value && fresh.value?.affected === 3) return '先别关掉。数一数，刚才改动了几行？'
  return ''
})
const title = computed(() => {
  if (monthly.value) {
    if (!c.quiet && isMissingC(c.workRun)) return '签约名单有三家，为什么月报里只有两家？'
    return '县里要看全部签约社的月报。这份结果能交吗？'
  }
  if (querying.value) return '改价前先查。选出的是 P1 和它的原价吗？'
  return '只把 P1 改成 1 元。这条语句会动几款商品？'
})
const status = computed(() => c.workBusy ? '运行中' : !fresh.value ? '尚未执行' : workStatus[fresh.value.status])
function toQuery() {
  const sql = 'SELECT ProductID, Price\nFROM Product;'
  if (c.edit(sql)) c.sheet.start = c.sheet.end = sql.length - 1
}
</script>

<template>
  <section class="lab-view studio" :class="{ 'one-pane': c.zoom, 'is-monthly': monthly }" :aria-label="c.workInfo.title">
    <nav class="task-path">
      <button class="subtle" @click="c.go('office')"><Building2 />第 9 次课 · 办公室</button>
      <strong class="studio-name"><span>工单 {{ c.workInfo.ticket }}</span>{{ c.workInfo.title }}</strong>
      <button class="subtle report-link" @click="c.panel='workSource'"><BookOpenCheck />看依据</button>
    </nav>
    <div class="question">
      <Portrait :who="monthly ? 'tang' : 'chen'" />
      <div class="question-content">
        <span>{{ monthly ? '唐悦' : '陈一航' }}<small>{{ monthly ? '县里要一份回访名单' : '湘农鲜达 · 单品调价' }}</small></span>
        <h1>{{ title }}</h1>
      </div>
      <div class="work-ask">
        <button class="subtle hint-button" :disabled="c.workBusy" @click="c.askAboutWork('lu')"><Lightbulb />{{ c.quiet ? '一级提示' : '问陆工' }}</button>
        <button v-if="!c.quiet" class="subtle" :disabled="c.workBusy" @click="c.askAboutWork('xu')"><MessagesSquare />问许岚</button>
      </div>
    </div>
    <div class="lab-work">
      <section v-show="c.zoom !== 'results'" class="lab-panel editor-pane">
        <div class="pane-head">
          <h2><Code2 />{{ c.ws.hero ? people[c.ws.hero].name + '的工位' : '课堂工位' }}</h2>
          <span class="subfile">{{ c.workInfo.file }}</span>
          <div class="pane-tools">
            <button class="icon-btn" title="表结构与样本" aria-label="表结构与样本" @click="c.panel='workSource'"><Table2 /></button>
            <button class="icon-btn" title="恢复起始 SQL" aria-label="恢复起始 SQL" :disabled="c.workBusy" @click="c.restoreSQL"><RotateCcw /></button>
            <button class="icon-btn" :aria-label="c.zoom ? '恢复并排' : '放大代码'" :title="c.zoom ? '恢复并排' : '放大代码'"
              @click="c.zoom = c.zoom ? null : 'editor'"><Minimize2 v-if="c.zoom"/><Maximize2 v-else/></button>
          </div>
        </div>
        <SqlEditor />
        <div class="editor-status">
          <span><span class="dot"></span>{{ status }}</span>
          <span v-if="monthly">第一列社号 · 第二列成交额（元）</span>
          <span v-else-if="querying">第一列商品号 · 第二列单价（元）</span>
          <span v-else>{{ previewed ? '已预查 P1 · 核对改价条件' : '提交前须先查 P1，再单独改价' }}</span>
        </div>
        <div class="work-action">
          <div class="prediction-label">
            <strong>全班预测</strong>
            <span v-if="monthly">结果中能找到 C 社吗？</span>
            <span v-else-if="!c.workBusy">
              <button class="link-btn" @click="toQuery"><Search />切到查询</button>
              <button class="link-btn" @click="c.restoreSQL"><Tags />切到改价</button>
            </span>
          </div>
          <div class="work-options">
            <button v-for="p in c.workOptions" :key="p" :disabled="c.workBusy || !!c.workRun" :aria-pressed="c.sheet.prediction === p"
              @click="c.sheet.prediction=p">{{ p }}<Check v-if="c.sheet.prediction === p" /></button>
          </div>
          <button v-if="c.workBusy" class="danger pair-btn" @click="c.cancel"><Square />取消运行</button>
          <button v-else class="primary pair-btn" @click="c.runWork()"><Play />{{ monthly ? '运行月报' : '运行并回查' }}</button>
        </div>
      </section>
      <section v-show="c.zoom !== 'editor'" class="lab-panel preview-pane workshop-results">
        <div class="pane-head">
          <h2><UsersRound v-if="monthly" /><Tags v-else />{{ monthly ? '十月签约名册' : '商城商品价签' }}</h2>
          <span class="sandbox-tag">沙盒实算</span>
          <button class="icon-btn" :aria-label="c.zoom ? '恢复并排' : '放大结果'" :title="c.zoom ? '恢复并排' : '放大结果'"
              @click="c.zoom = c.zoom ? null : 'results'"><Minimize2 v-if="c.zoom"/><Maximize2 v-else/></button>
        </div>
        <div class="work-preview">
          <template v-if="monthly">
            <div class="source-label"><span>原始订单 · 2026 年 10 月</span><span>3 家签约社</span></div>
            <div class="source-cards">
              <div v-for="order in orders" :key="order.id" :class="{ 'is-cancel': order.status === '已取消' }">
                <div><b>{{ order.coop }} 社</b><span>{{ order.status }}</span></div>
                <strong>¥ {{ order.amount }}</strong><small>{{ order.date.slice(5).replace('-',' / ') }}</small>
              </div>
            </div>
          </template>
          <template v-else>
            <div class="source-label"><span>单价（元）</span><span>目标仅限 P1</span></div>
            <div class="prices-list" aria-label="当前价格">
              <div v-for="(p,i) in products" :key="p.id" :class="{ changed: c.sheet.currentPrices[i] !== p.price }">
                <span class="sku">{{ p.id }}</span><span>{{ p.name }}</span>
                <s v-if="c.sheet.currentPrices[i] !== p.price">¥ {{ p.price }}</s><b>¥ {{ c.sheet.currentPrices[i] }}</b>
              </div>
            </div>
          </template>
          <div class="result-title">
            <strong>{{ monthly ? '待核月报' : result?.affected === null && result.status === 'ok' ? '预查范围' : '影响范围' }}</strong>
            <span v-if="c.workBusy"><LoaderCircle class="spin" />执行中</span>
            <span v-else-if="stale">上次运行 · 改稿后待复跑</span>
            <span v-else-if="checked" class="matched"><Check />{{ monthly ? '明细已核对' : '改价范围已核对' }}</span>
            <span v-else-if="previewed" class="matched"><Check />已查到目标与原价</span>
            <span v-else-if="c.workRun">第 {{ c.workRun.id }} 次 · {{ status }}</span>
            <span v-else>{{ monthly ? '口径未确认' : '起点 2、3、4 元' }}</span>
          </div>
          <div class="observations" aria-live="polite" :class="{ 'is-stale': stale }">
            <div v-if="c.workBusy || !result" class="work-empty">
              <Info v-if="!c.workBusy" /><LoaderCircle class="spin" v-else />
              <span>{{ c.workBusy ? '正在执行当前语句…' : monthly ? '先预测 C 社是否会出现，再看实际行数。' : querying ? '筛选出要改价的那一款，检查商品号与单价。' : '执行后核对影响行数和每款商品的价格。' }}</span>
            </div>
            <template v-else-if="result.status !== 'ok'">
              <div class="issue"><TriangleAlert />{{ result.message }}</div>
            </template>
            <template v-else-if="monthly">
              <div v-if="result.rows.length && result.columns.length >= 2 && result.rows.length <= 4" class="report-bars">
                <div v-for="(row,i) in result.rows" :key="i">
                  <b>{{ row[0] || 'NULL' }}</b>
                  <span><i :style="{width:(Math.max(0, Math.min(100,Number(row[1])/2)) || 0)+'%'}"></i></span>
                  <strong>{{ row[1] ?? 'NULL' }}</strong>
                </div>
              </div>
              <div v-else class="work-empty">返回 {{ result.clipped ? '至少 ' : '' }}{{ result.rows.length }} 行 · 请核对结果列与分组</div>
              <div v-if="rows" class="report-math">
                <span>{{ rows.count }} 家　合计 <b>{{ rows.total }}</b> 元</span>
                <span>表内社均 <b>{{ Number(rows.average.toFixed(2)) }}</b> 元</span>
              </div>
              <p v-if="fresh?.crossCheck === 'different'" class="issue">换一份金额副本后，查询结果不再对应单据。</p>
            </template>
            <template v-else-if="result.affected !== null">
              <div class="price-read" :class="{ alert: result.affected > 1 }">
                <span>影响 <b>{{ result.affected }}</b> 行</span>
                <span>回查 <b>{{ result.after?.join('、') }}</b> 元</span>
              </div>
            </template>
            <div v-else class="work-empty query-summary">{{ result.clipped ? '已截取 · ' : '' }}{{ result.rows.length }} 行　{{ result.rows.slice(0,3).map(r => r.slice(0,2).map(v => v ?? 'NULL').join('　')).join('　｜　') }}</div>
          </div>
          <div class="work-note">
            <span v-if="response">{{ monthly ? '陈一航' : '唐悦' }}　{{ response }}</span>
            <span v-else-if="c.quiet">独立作答中</span>
            <span v-else-if="!monthly && previewed">保留第 {{ c.sheet.preview?.id }} 次预查，下一步核对改价条件</span>
            <span v-else-if="!monthly && !checked && c.sheet.currentPrices.join() !== prices.join()">当前价格已变，复位后可重新预查</span>
            <span v-else-if="c.sheet.preserved">{{ monthly ? '已保留漏行月报' : '已保留三款误改记录' }}</span>
            <span v-else-if="!monthly && c.sheet.currentPrices.join() !== prices.join()">再次运行会沿用当前价格</span>
            <span v-else>{{ monthly ? '统计期间内只计已支付金额' : '复位只影响本题' }}</span>
            <button class="link-btn" :disabled="!result && !c.sheet.preserved" @click="c.panel='workResult'">运行详情<ChevronRight /></button>
          </div>
        </div>
      </section>
    </div>
    <footer class="lab-footer">
      <button class="subtle" @click="c.previous"><ArrowLeft />上一步</button>
      <button class="subtle" @click="c.panel='workReset'"><RefreshCcw />复位实验</button>
      <button class="subtle" :aria-pressed="c.quiet" @click="c.quiet = !c.quiet"><UserRoundPen />{{ c.quiet ? '退出独立作答' : '独立作答' }}</button>
      <span class="spacer"></span>
      <button class="subtle" @click="c.panel='history'"><ClipboardCheck />已确认记录</button>
      <button class="primary" :disabled="c.workBusy" @click="c.panel='workProof'"><FileCheck2 />{{ monthly ? '核对口径' : '说明改价范围' }}</button>
    </footer>
  </section>
</template>
