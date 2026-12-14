<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowRight, ArrowLeft, Building2, Check, ChevronRight, Code2, FileCheck2, Maximize2, Minimize2, Lightbulb, ListChecks,
  Play, RefreshCcw, RotateCcw, Shield, ShieldCheck, Square, Table2, UserRoundPen, X,
} from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { cases, people, ruleName, sides } from '../lesson/course.ts'
import { currentRun, sampleMatches } from '../lesson/state.ts'
import SqlEditor from './SqlEditor.vue'
import ResultBoard from './ResultBoard.vue'
import Portrait from './Portrait.vue'

const c = useClassroom()
const stock = computed(() => c.item.kind === 'stock')
const busy = computed(() => c.pending.length > 0)
const last = computed(() => c.ws.step === cases.length - 1)
const hasRun = computed(() => sides.some(s => currentRun(c.trial, s)))
const hasDraft = computed(() => !sampleMatches(c.item, c.trial.sql))
const hero = computed(() => people[c.ws.hero ?? 'chen'])
const predictions = [
  { key: 'accept', text: '会写入' },
  { key: 'reject', text: '会拒绝' },
] as const
function next() {
  if (last.value) c.go('report')
  else c.go('lab', c.ws.step + 1)
}
</script>

<template>
  <section class="lab-view" :class="{ 'one-pane': c.zoom }" aria-label="SQL 工位">
    <nav class="task-path" aria-label="实验步骤">
      <button class="subtle back-office" @click="c.go('office')"><Building2 />回办公室</button>
      <div class="steps">
        <button v-for="(sample, i) in cases" :key="sample.id" :data-testid="sample.id" class="step"
          :aria-current="i === c.ws.step ? 'step' : undefined" :class="{ passed: c.completed.includes(i) }"
          @click="i !== c.ws.step && c.go('lab', i)">
          <i><Check v-if="c.completed.includes(i)" /><template v-else>{{ i + 1 }}</template></i>
          {{ sample.title }}
        </button>
      </div>
      <button class="subtle report-link" @click="c.go('report')"><FileCheck2 />汇报 <span>{{ c.completed.length }}/5</span></button>
    </nav>
    <div class="question">
      <Portrait :who="c.item.speaker" />
      <div class="question-content">
        <span>{{ people[c.item.speaker].name }}<template v-if="c.item.speaker === c.ws.hero">（我）</template><template
          v-else-if="c.item.speaker === 'tang' || c.item.speaker === 'chen'">（邻座）</template>
          <small>工单 04</small></span>
        <h1>{{ c.item.prompt }}</h1>
      </div>
      <button class="subtle hint-button" @click="c.explain"><Lightbulb />{{ c.quiet ? '一级提示' : '问陆工' }}</button>
    </div>
    <div class="lab-work">
      <section v-show="c.zoom !== 'results'" class="lab-panel editor-pane" aria-label="语句与预测">
        <div class="pane-head">
          <h2><Code2 />{{ hero.name }}的工位</h2>
          <span class="subfile">{{ stock ? 'stock.sql' : 'orders.sql' }}</span>
          <div class="pane-tools">
            <button class="icon-btn" title="表结构与实验起点" aria-label="表结构与实验起点" @click="c.panel = 'reference'"><Table2 /></button>
            <button class="icon-btn" title="恢复示例语句" aria-label="恢复示例语句" :disabled="busy" @click="c.restoreSQL"><RotateCcw /></button>
            <button class="icon-btn" :title="c.zoom ? '恢复并排' : '放大代码'" :aria-label="c.zoom ? '恢复并排' : '放大代码'"
              @click="c.zoom = c.zoom ? null : 'editor'"><Minimize2 v-if="c.zoom" /><Maximize2 v-else /></button>
          </div>
        </div>
        <SqlEditor />
        <div class="editor-status">
          <span><span class="dot"></span>{{ busy ? '执行中' : hasRun ? '本轮已返回' : '尚未执行' }}</span>
          <span v-if="hasDraft">自定义语句 · 只作试验</span>
          <span v-else>{{ stock ? '仓库入口为教学模拟' : '客户清单仅含 C1、C2' }}</span>
        </div>
        <div class="predict-box">
          <div class="prediction-label">
            <strong>全班预测</strong>
            <span>每次运行使用独立副本</span>
          </div>
          <div v-for="s in sides" :key="s" class="prediction-row" :data-testid="'prediction-' + s">
            <span class="rule"><Shield v-if="s === 'plain'" /><ShieldCheck v-else />{{ ruleName(c.item, s) }}</span>
            <span v-if="c.trial.predictions[s] === 'discuss' && (currentRun(c.trial, s) || busy)" class="oral-prediction">已口头预测</span>
            <div v-else class="predict-choices">
              <button v-for="p in predictions" :key="p.key" :disabled="busy || !!currentRun(c.trial, s)"
                :aria-pressed="c.trial.predictions[s] === p.key" @click="c.guess(s, p.key)">{{ p.text }}</button>
            </div>
            <button class="execute-side" :disabled="busy" :aria-label="'运行' + ruleName(c.item, s) + '副本'" @click="c.run([s])">
              <Play />{{ currentRun(c.trial, s) ? '重跑' : '运行' }}
            </button>
          </div>
          <button v-if="!busy" class="pair-btn primary" @click="c.run()"><Play />两组一起运行</button>
          <button v-else class="pair-btn danger" @click="c.cancel"><Square />取消运行</button>
        </div>
      </section>
      <ResultBoard v-show="c.zoom !== 'editor'" />
    </div>
    <footer class="lab-footer">
      <button class="subtle" @click="c.previous"><ArrowLeft />上一步</button>
      <button class="subtle" @click="c.panel = 'reset'"><RefreshCcw />重做本实验</button>
      <button class="subtle" :aria-pressed="c.quiet" @click="c.quiet = !c.quiet">
        <UserRoundPen />{{ c.quiet ? '退出独立作答' : '独立作答' }}
      </button>
      <span class="spacer"></span>
      <button v-if="c.zoom" class="secondary" @click="c.zoom = null"><X />恢复并排</button>
      <button v-else class="subtle evidence-link" @click="c.panel = 'ledger'"><ListChecks />回查清单</button>
      <button class="primary next-step" @click="next">
        <template v-if="last">向许岚汇报<ArrowRight /></template>
        <template v-else>下一题<span>{{ cases[c.ws.step + 1]?.title }}</span><ChevronRight /></template>
      </button>
    </footer>
  </section>
</template>
