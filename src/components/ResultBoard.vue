<script setup lang="ts">
import { computed } from 'vue'
import { Check, ChevronRight, ClipboardList, LoaderCircle, Maximize2, Minimize2, Store, UserRound, UsersRound } from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { people, sides, ruleName } from '../lesson/course.ts'
import { currentRun, verifiesSide, type Run } from '../lesson/state.ts'
import { orderDetail, readback, statusText, signed } from '../lesson/feedback.ts'
import Orange from './Orange.vue'

const c = useClassroom()
const stock = computed(() => c.item.kind === 'stock')
const sideRows = computed(() => sides.map(s => ({
  side: s, run: c.trial.runs[s], current: currentRun(c.trial, s), passes: verifiesSide(c.item, c.trial, s),
})))
const latest = computed(() => sideRows.value.map(r => r.current).filter((r): r is Run => !!r)
  .sort((a, b) => b.id - a.id)[0])
const message = computed(() => {
  const r = latest.value
  if (!r || r.id !== c.reaction || c.quiet || c.paused || c.pending.length || !r.result.actual || r.result.readError) return
  if (!verifiesSide(c.item, c.trial, r.side)) return
  if (c.item.id === 'negative' && r.side === 'plain' && r.result.actual.stock === -5)
    return ['chen', '现在是橙子欠咱们五箱？'] as const
  if (c.item.id === 'unknown' && r.side === 'plain' && r.result.actual.orphanCount === 1)
    return ['zhou', '下单是成功了。这笔单，我该往哪儿送？'] as const
  if (c.completed.includes(c.ws.step) && c.item.id === 'negative')
    return ['tang', '那最后一箱卖完，库存能写成零吗？'] as const
  if (c.completed.includes(c.ws.step) && c.item.id === 'known')
    return ['su', '数据库查过了。真实文件那条路呢？'] as const
})
const observation = computed(() => latest.value?.result.actual)
</script>

<template>
  <section class="lab-panel preview-pane" aria-label="业务预览与回查">
    <div class="pane-head">
      <h2><Store v-if="stock" /><ClipboardList v-else />湘农鲜达</h2>
      <span class="sandbox-tag">沙盒实算</span>
      <button class="icon-btn" :title="c.zoom ? '恢复并排' : '放大结果'" :aria-label="c.zoom ? '恢复并排' : '放大结果'"
        @click="c.zoom = c.zoom ? null : 'results'"><Minimize2 v-if="c.zoom" /><Maximize2 v-else /></button>
    </div>
    <div class="preview-body">
      <div v-if="stock" class="product-preview" :class="{ 'is-negative': (observation?.stock ?? 0) < 0 }">
        <Orange />
        <div class="product-info">
          <small>商品 P1</small>
          <strong>黔阳冰糖橙</strong>
          <span v-if="observation">{{ latest?.side === 'plain' ? '无检查' : '有检查' }} · 起点 5 箱</span>
          <span v-else>仓库盘点单</span>
        </div>
        <div class="product-total">
          <small>{{ !observation ? '起始库存' : observation.stock !== null && observation.stock < 0 ? '库存异常' : observation.stock === 0 ? '已售罄' : '本次回查' }}</small>
          <div><b>{{ !observation ? '5' : observation.stock === null ? '—' : signed(observation.stock) }}</b> 箱</div>
        </div>
      </div>
      <div v-else class="product-preview order-preview">
        <span class="customer-icon"><UsersRound /></span>
        <div class="product-info">
          <small>客户清单</small>
          <strong>{{ observation?.customers.join('　') || 'C1　C2' }}</strong>
          <span v-if="observation">{{ latest?.side === 'plain' ? '无外键' : '有外键' }} · 起点 4 单</span>
          <span v-else>已有订单 1–4</span>
        </div>
        <div class="product-total">
          <small>{{ observation ? '本次回查' : '起始订单' }}</small>
          <div><b>{{ observation?.orders ?? 4 }}</b> 单</div>
        </div>
      </div>
      <div class="read-heading">
        <strong>对照回查</strong>
        <span v-if="c.completed.includes(c.ws.step)" class="matched"><Check />两侧已核对</span>
        <span v-else>同一起点 · 只改变一项规则</span>
      </div>
      <div class="read-grid" aria-live="polite">
        <template v-for="row in sideRows" :key="row.side">
          <div v-if="!row.run || c.pending.includes(row.side)" class="read-row blank">
            <strong>{{ ruleName(c.item, row.side) }}</strong>
            <span v-if="c.pending.includes(row.side)"><LoaderCircle class="spin" />执行中</span>
            <span v-else>等待运行</span>
          </div>
          <button v-else class="read-row" :class="{ stale: !row.current, rejected: row.run.result.status !== 'ok',
              abnormal: (row.run.result.actual?.stock ?? 0) < 0 || row.run.result.actual?.orphanCount }"
            @click="c.inspectRun(row.run)">
            <span class="read-main">
              <strong>{{ ruleName(c.item, row.side) }}</strong>
              <em v-if="!row.current">上次运行</em>
              <em v-else>{{ statusText(row.run) }}</em>
              <b>{{ readback(c.item, row.run) }}</b><ChevronRight />
            </span>
            <span v-if="row.run.result.message || row.run.result.readError" class="raw-error">
              {{ row.run.result.message || row.run.result.readError }}
            </span>
            <span v-if="!stock && row.run.result.actual" class="order-fact">{{ orderDetail(row.run) }}</span>
            <span v-if="row.run.result.columns.length" class="query-fact">{{ row.run.result.columns.join(' · ') }}　{{ row.run.result.rows[0]?.join(' · ') || '空结果' }}</span>
          </button>
        </template>
      </div>
      <div v-if="message" class="read-note" aria-live="polite"><UserRound /><strong>{{ people[message[0]].name }}<template
        v-if="message[0] === 'chen' || message[0] === 'tang'">{{ message[0] === c.ws.hero ? '（我）' : '（邻座）' }}</template></strong>{{ message[1] }}</div>
      <div v-else-if="c.quiet" class="read-note">独立作答中，自动提示已暂停。</div>
      <div v-else-if="latest" class="read-note">点开一侧的回查，核对运行编号、SQL 与原始反馈。</div>
      <div v-else class="read-note">{{ stock ? '执行后，这里会显示多少箱？' : '下单成功，就一定能找到客户吗？' }}</div>
    </div>
  </section>
</template>
