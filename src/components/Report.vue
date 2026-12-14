<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft, ArrowRight, Check, ChevronRight, FilePlus2, History, Monitor, ShieldCheck } from '@lucide/vue'
import { useClassroom } from '../store/classroom.ts'
import { cases } from '../lesson/course.ts'
import { decisionError, fileCheck, scopeLabels, type Decision } from '../lesson/state.ts'
import Portrait from './Portrait.vue'
import Ledger from './Ledger.vue'

const c = useClassroom()
const done = computed(() => c.completed.length === cases.length)
const scope = computed<Decision['scope']>({
  get: () => done.value ? c.ws.proposal.scope ?? 'demo' : 'hold',
  set: value => { c.ws.proposal.scope = value },
})
const file = computed(() => c.ws.proposal.attachment)
const proof = computed(() => file.value ? fileCheck.safeParse(file.value).data : null)
const data = computed(() => ({ scope: scope.value, file: proof.value ?? null }))
const problem = computed(() => file.value && !proof.value ? '请把三项外部复测依据填全。' : decisionError(c.ws, data.value))
function toggleProof() {
  c.ws.proposal.attachment = file.value ? null : { sample: '', environment: '', verification: '' }
  if (!file.value && c.ws.proposal.scope === 'sample') c.ws.proposal.scope = null
}
async function accept() {
  if (problem.value || c.committing || c.lastReceipt) return
  if (await c.confirm(data.value)) {
    c.chime()
    window.scrollTo({ top: 0 })
  } else c.panel = 'save'
}
</script>

<template>
  <article class="paper-view report-view">
    <header class="paper-nav">
      <button class="subtle" @click="c.go('lab')"><ArrowLeft />回到工位</button>
      <button class="subtle" @click="c.panel = 'history'"><History />本班记录</button>
    </header>
    <div class="report-intro">
      <Portrait who="xu" />
      <div>
        <div class="caption">许岚　研发主管</div>
        <h1 v-if="!c.lastReceipt">周五能演示，那仓库能直接导单吗？</h1>
        <h1 v-else-if="c.lastReceipt.scope === 'hold'">先不开放。我和老周改时间，咱们把待核项补齐。</h1>
        <h1 v-else-if="c.lastReceipt.scope === 'demo'">周五只演示。上次是我没说清楚，这次我来回电话。</h1>
        <h1 v-else>只按核过的样本范围开放。其他格式，先让苏瑾补测。</h1>
      </div>
    </div>
    <div class="report-spread">
      <section class="paper">
        <div class="paper-title"><h2>工单 04 · 验证记录</h2><strong>{{ c.completed.length }} / 5 组</strong></div>
        <Ledger />
        <p class="verification-note"><ShieldCheck />苏瑾 · 复测说明</p>
        <p>这里用 SQL 模拟仓库入口，实际执行在沙盒副本中。{{ c.lastReceipt?.file ? '外部样本由教师另行核验。' : '真实文件导入需要单独的复测记录。' }}</p>
      </section>
      <section v-if="c.lastReceipt" class="paper receipt">
        <div class="caption"><Check />已保存至 {{ c.activeGroup }}记录</div>
        <h2>{{ scopeLabels[c.lastReceipt.scope] }}</h2>
        <p>可以演示<strong>{{ c.lastReceipt.scope === 'hold' ? '暂缓，按清单补测' : '库存与订单的副本验证' }}</strong></p>
        <p>可以上线<strong>{{ c.lastReceipt.scope === 'sample' ? '仅限教师另核的样本范围' : '暂不开放正式导入' }}</strong></p>
        <p v-if="c.lastReceipt.notes">{{ c.lastReceipt.notes }}</p>
        <p v-if="c.lastReceipt.file">另附样本 {{ c.lastReceipt.file.sample }} 的教师核验记录。</p>
        <p v-if="c.lastReceipt.pending.length">请苏瑾复核{{ c.lastReceipt.pending.map(i => cases[i].title).join('、') }}。</p>
        <p v-else-if="c.lastReceipt.scope === 'demo' && !c.lastReceipt.file">苏瑾准备合成样本。你们俩下午三点半带复测记录来，四点前我给客户回电话。</p>
        <button class="primary" @click="c.go('assignment')">第 10 次课 · 个人任务<ArrowRight /></button>
        <button class="secondary" @click="c.go('office')"><Monitor />回办公室</button>
      </section>
      <form v-else class="paper decision" @submit.prevent="accept">
        <div class="paper-title"><h2>本班建议</h2><span>教师确认后存档</span></div>
        <label for="summary">如果要给仓库回电话，你会怎么说？</label>
        <textarea id="summary" v-model="c.ws.notes" maxlength="200" rows="3"
          placeholder="我们验证了…，可以…，还需要…（可口头说明）"></textarea>
        <p class="small-text">只记合成案例的结论，请勿输入个人信息或真实订单。</p>
        <button type="button" class="link-btn proof-btn" :aria-expanded="!!file" @click="toggleProof">
          <FilePlus2 />{{ file ? '收起并移除外部记录' : '另有合成文件实测记录' }}<ChevronRight />
        </button>
        <div v-if="file" class="file-fields">
          <p>仅限教师已经核实的外部实测，课堂沙盒不会导入文件。</p>
          <input v-model="file.sample" aria-label="样本版本" maxlength="40" placeholder="合成样本版本" />
          <input v-model="file.environment" aria-label="复测环境" maxlength="60" placeholder="目标环境与实际入口" />
          <textarea v-model="file.verification" aria-label="复测结果" maxlength="150" rows="2" placeholder="成功与拒绝行数、回查和剩余风险"></textarea>
        </div>
        <fieldset class="scope-options">
          <legend>向许岚确认开放范围</legend>
          <label v-for="(name, key) in scopeLabels" :key="key">
            <input v-model="scope" type="radio" name="scope" :value="key"
              :disabled="(key !== 'hold' && !done) || (key === 'sample' && !proof)" />{{ name }}
          </label>
        </fieldset>
        <p v-if="!done" class="small-text">还有 {{ 5 - c.completed.length }} 组待复核。可暂缓开放并先收课。</p>
        <p v-if="problem" class="small-text">{{ problem }}</p>
        <button class="primary" type="submit" :disabled="!!problem || c.committing"><Check />教师确认并存档</button>
      </form>
    </div>
  </article>
</template>
