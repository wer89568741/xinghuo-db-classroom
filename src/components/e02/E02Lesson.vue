<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronLeft, ChevronRight,
  Database, FileSpreadsheet, MessageSquare, PhoneCall, RotateCcw, ShieldAlert, Sparkles,
} from '@lucide/vue'
import { people } from '../../lesson/course.ts'
import { isSensitiveE01Text } from '../../lesson/e01.ts'
import {
  E02_CONFLICT_ITEMS,
  E02_DBMS_CAPABILITIES,
  E02_EXCEL_FILES,
  E02_JUDGMENT_OPTIONS,
  E02_KNOWLEDGE_CARDS,
  E02_PROBLEM_CATEGORIES,
  E02_TIMELINE_STEPS,
  evaluateE02Handoff,
  type E02JudgmentId,
  type E02ProblemCategoryId,
} from '../../lesson/e02.ts'
import { useClassroom } from '../../store/classroom.ts'
import ExcelBoard from './ExcelBoard.vue'

const c = useClassroom()
const e02 = computed(() => c.ws.e02)
const frozen = computed(() => c.paused || c.switching || c.loading || c.committing)
const evaluation = computed(() => evaluateE02Handoff(e02.value, c.ws.hero))
const latestReceipt = computed(() => c.e02Receipts[0] ?? null)
const duplicateHandoff = computed(() => Boolean(latestReceipt.value && latestReceipt.value.fingerprint === evaluation.value.fingerprint))
const currentStep = computed(() => E02_TIMELINE_STEPS[e02.value.timelineStep] ?? E02_TIMELINE_STEPS[0])
const currentJudgmentMeta = computed(() => E02_JUDGMENT_OPTIONS.find(o => o.id === e02.value.currentJudgment) ?? null)
const heroName = computed(() => c.ws.hero ? `${people[c.ws.hero].name}（${c.ws.hero === 'chen' ? 'A' : 'B'} 桌）` : '未指定视角')

const root = ref<HTMLElement>()
const board = ref<InstanceType<typeof ExcelBoard>>()
let previousFocus: HTMLElement | null = null

function toggleConflict(id: string) {
  if (frozen.value) return
  const list = e02.value.markedConflictIds
  e02.value.markedConflictIds = list.includes(id) ? list.filter(x => x !== id) : [...list, id]
}

function toggleCapability(id: string) {
  if (frozen.value) return
  const list = e02.value.selectedCapabilities
  e02.value.selectedCapabilities = list.includes(id) ? list.filter(x => x !== id) : [...list, id]
}

function chooseJudgment(id: E02JudgmentId) {
  if (frozen.value) return
  if (!e02.value.initialJudgment) e02.value.initialJudgment = id
  e02.value.currentJudgment = id
}

function setStep(idx: number) {
  if (frozen.value) return
  e02.value.timelineStep = Math.max(0, Math.min(E02_TIMELINE_STEPS.length - 1, idx))
}

function updateProblemNote(cat: E02ProblemCategoryId, value: string) {
  if (frozen.value) return
  e02.value.problemNotes[cat] = value
}

function noteFocus(e: FocusEvent) {
  if (!frozen.value && !c.panel && e.target instanceof HTMLElement) previousFocus = e.target
}

function restoreFocus() {
  if (frozen.value || c.panel) return
  if (c.e02Projecting) {
    board.value?.focusBoard()
    return
  }
  if (previousFocus?.isConnected && !previousFocus.closest('[inert]')) {
    previousFocus.focus({ preventScroll: true })
  } else if (root.value && !root.value.contains(document.activeElement)) {
    root.value.focus({ preventScroll: true })
  }
}

function onKey(e: KeyboardEvent) {
  if (e.repeat || e.isComposing || e.defaultPrevented || c.panel || frozen.value) return
  if (e.key === 'Escape' && c.e02Projecting) {
    c.e02Projecting = false
    e.preventDefault()
  }
}

watch(() => c.e02Projecting, () => {
  void nextTick(restoreFocus)
})

watch(() => c.paused, (isPaused, wasPaused) => {
  if (!isPaused && wasPaused) void nextTick(restoreFocus)
})

watch(() => c.panel, (next, prev) => {
  if (prev && !next) void nextTick(restoreFocus)
})

onMounted(() => {
  c.e02CanProject = true
  window.addEventListener('keydown', onKey)
  void nextTick(restoreFocus)
})

onBeforeUnmount(() => {
  c.e02CanProject = false
  c.e02Projecting = false
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <section
    ref="root"
    class="e02-stage"
    :class="{ frozen }"
    tabindex="-1"
    data-testid="e02-lesson"
    :data-tab="e02.activeTab"
    :data-step="e02.timelineStep"
    aria-label="第 02 次课 · 到底听谁的 Excel"
    @focusin="noteFocus"
  >
    <div class="e02-scroll" :inert="c.e02Projecting" :aria-hidden="c.e02Projecting || undefined">
      <header class="e02-head">
        <div class="e02-head-title">
          <span class="e02-badge">T01 · K003–K009 · 2.1–2.3</span>
          <h1>到底听谁的 Excel</h1>
          <p class="e02-head-sub">
            <span>{{ c.activeGroup }} · {{ heroName }}</span>
            <span v-if="c.e01Receipts.length">· 接续工单 01（已有 {{ c.e01Receipts.length }} 条首课交接）</span>
            <span v-else>· 独立跳课入口（无需先完成 E01）</span>
          </p>
        </div>

        <div class="e02-tabs" role="tablist" aria-label="第 02 次课工作区切换">
          <button
            type="button"
            role="tab"
            class="e02-tab"
            :aria-selected="e02.activeTab === 'conflict'"
            data-testid="e02-tab-conflict"
            @click="e02.activeTab = 'conflict'"
          >
            <FileSpreadsheet />1. 三份“最终版”与问题梳理
          </button>
          <button
            type="button"
            role="tab"
            class="e02-tab"
            :aria-selected="e02.activeTab === 'dbms'"
            data-testid="e02-tab-dbms"
            @click="e02.activeTab = 'dbms'"
          >
            <Database />2. DBMS 如何解决（K003–K009）
          </button>
        </div>

        <div class="e02-head-actions">
          <button type="button" class="e02-ghost-btn" data-testid="e02-reset-btn" @click="c.resetE02">
            <RotateCcw />复位草稿
          </button>
          <button type="button" class="e02-back-btn" @click="c.requestSwitch({ scene: 'office' })">
            <ArrowLeft />回办公室
          </button>
        </div>
      </header>

      <div class="e02-body">
        <!-- Story prompt bar -->
        <section class="e02-story-strip" aria-label="老周群消息">
          <div class="e02-story-icon"><MessageSquare /></div>
          <div class="e02-story-copy">
            <strong>老周（运营主管 · 群里连发三份附件）</strong>
            <p>“刚跟合作社和仓库都通了气，我把三份‘最终版’都发群里了。有人改了地址，有人改了数量，你们赶紧合一份发给仓库，别耽误今天发货！”</p>
          </div>
          <div v-if="!c.ws.hero" class="e02-hero-hint">
            <button type="button" class="secondary" data-testid="e02-pick-hero" @click="c.panel = 'viewpoint'">
              确认本班主角（可选）
            </button>
          </div>
        </section>

        <!-- TAB 1: Conflict replay + 3 files + 3 problem categories -->
        <template v-if="e02.activeTab === 'conflict'">
          <section class="e02-card" aria-labelledby="e02-timeline-heading">
            <div class="e02-card-head">
              <div>
                <h2 id="e02-timeline-heading">第一步：还原两人同时改表的过程</h2>
                <p class="e02-muted">按时间顺序重放 09:00 → 09:30 的修改轨迹，观察为什么新旧文件各对一半。</p>
              </div>
              <div class="e02-step-nav">
                <button
                  type="button"
                  class="secondary"
                  :disabled="e02.timelineStep === 0"
                  data-testid="e02-step-prev"
                  @click="setStep(e02.timelineStep - 1)"
                >
                  <ChevronLeft />上一步
                </button>
                <button
                  type="button"
                  class="primary"
                  :disabled="e02.timelineStep === E02_TIMELINE_STEPS.length - 1"
                  data-testid="e02-step-next"
                  @click="setStep(e02.timelineStep + 1)"
                >
                  下一步<ChevronRight />
                </button>
              </div>
            </div>

            <ol class="e02-timeline" role="tablist" aria-label="改表时间线">
              <li v-for="step in E02_TIMELINE_STEPS" :key="step.index">
                <button
                  type="button"
                  class="e02-step-btn"
                  :class="{ active: e02.timelineStep === step.index, done: step.index < e02.timelineStep }"
                  :data-testid="'e02-step-' + step.index"
                  @click="setStep(step.index)"
                >
                  <span class="e02-step-time">{{ step.time }} · {{ step.actor }}</span>
                  <strong>{{ step.title }}</strong>
                </button>
              </li>
            </ol>

            <p class="e02-step-summary" data-testid="e02-step-summary">
              <strong>{{ currentStep.time }} {{ currentStep.actor }}：</strong>{{ currentStep.summary }}
            </p>

            <div class="e02-files-grid">
              <article
                v-for="file in E02_EXCEL_FILES"
                :key="file.id"
                class="e02-file-card"
                :class="{ inactive: !currentStep.activeFiles.includes(file.id) }"
                :data-testid="'e02-file-' + file.id"
              >
                <div class="e02-file-head">
                  <div>
                    <strong class="e02-filename">{{ file.filename }}</strong>
                    <small>{{ file.savedAt }} · {{ file.editor }}</small>
                  </div>
                  <span class="e02-file-badge">{{ file.badge }}</span>
                </div>
                <div class="e02-file-rows">
                  <div v-for="row in file.rows" :key="row.id" class="e02-row-box" :class="'is-' + (row.status ?? 'normal')">
                    <div class="e02-row-line">
                      <strong>{{ row.orderHint }}</strong>
                      <span>{{ row.qty }}</span>
                    </div>
                    <div class="e02-row-meta">
                      <span>地址：<b>{{ row.address }}</b></span>
                      <span>合作社：{{ row.coop }} / {{ row.phone }}</span>
                      <span>单价：<b>{{ row.price }}</b> · {{ row.note }}</span>
                    </div>
                  </div>
                </div>
              </article>
            </div>

            <div class="e02-conflict-bar">
              <div class="e02-conflict-head">
                <strong>点击圈选冲突证据（同步投影对照）</strong>
                <span class="e02-pill" data-testid="e02-marked-count">已圈选 {{ evaluation.markedCount }} / {{ E02_CONFLICT_ITEMS.length }}</span>
              </div>
              <div class="e02-conflict-chips">
                <button
                  v-for="item in E02_CONFLICT_ITEMS"
                  :key="item.id"
                  type="button"
                  class="e02-conflict-chip"
                  :class="{ active: e02.markedConflictIds.includes(item.id) }"
                  :aria-pressed="e02.markedConflictIds.includes(item.id)"
                  :data-testid="'e02-conflict-' + item.id"
                  @click="toggleConflict(item.id)"
                >
                  <Check v-if="e02.markedConflictIds.includes(item.id)" />
                  <span>{{ item.label }}</span>
                </button>
              </div>
            </div>
          </section>

          <div class="e02-two-col">
            <!-- Judgment card -->
            <section class="e02-card" aria-labelledby="e02-judgment-heading">
              <div class="e02-card-head">
                <div>
                  <h2 id="e02-judgment-heading">第二步：现在先怎么发给仓库？</h2>
                  <p class="e02-muted">把判断交给全班；允许先选任意方案并保留初步判断，不自动评分。</p>
                </div>
              </div>
              <div class="e02-judgment-list">
                <button
                  v-for="opt in E02_JUDGMENT_OPTIONS"
                  :key="opt.id"
                  type="button"
                  class="e02-judgment-btn"
                  :class="{ active: e02.currentJudgment === opt.id }"
                  :aria-pressed="e02.currentJudgment === opt.id"
                  :data-testid="'e02-judgment-' + opt.id"
                  @click="chooseJudgment(opt.id)"
                >
                  <strong>{{ opt.title }}</strong>
                  <span>{{ opt.desc }}</span>
                </button>
              </div>
              <p v-if="currentJudgmentMeta" class="e02-feedback" data-testid="e02-judgment-feedback">
                {{ currentJudgmentMeta.feedback }}
              </p>
            </section>

            <!-- 3 problem categories -->
            <section class="e02-card" aria-labelledby="e02-problems-heading">
              <div class="e02-card-head">
                <div>
                  <h2 id="e02-problems-heading">第三步：列出覆盖、重复与权限三类问题</h2>
                  <p class="e02-muted">请勿写入真实手机号、密码或连接密钥。</p>
                </div>
                <span class="e02-pill" :class="evaluation.filledProblemCount === 3 ? 'is-ok' : ''" data-testid="e02-problem-count">
                  已记 {{ evaluation.filledProblemCount }} / 3
                </span>
              </div>

              <div class="e02-problem-fields">
                <div v-for="cat in E02_PROBLEM_CATEGORIES" :key="cat.id" class="e02-field-group">
                  <label :for="'e02-note-' + cat.id">
                    <span class="e02-cat-tag">{{ cat.tag }}</span>
                    <strong>{{ cat.title }}</strong>
                  </label>
                  <textarea
                    :id="'e02-note-' + cat.id"
                    rows="2"
                    :placeholder="cat.prompt"
                    :value="e02.problemNotes[cat.id]"
                    @input="updateProblemNote(cat.id, ($event.target as HTMLTextAreaElement).value)"
                  ></textarea>
                  <p v-if="isSensitiveE01Text(e02.problemNotes[cat.id])" class="e02-cred-warn" role="alert" :data-testid="'e02-cred-' + cat.id">
                    <AlertTriangle />
                    <span>检测到疑似账号/密码或密钥写法，已拦截保存。</span>
                    <button type="button" class="link-btn" @click="updateProblemNote(cat.id, '')">清空此项</button>
                  </p>
                </div>
              </div>

              <div class="e02-next-tab-row">
                <button type="button" class="soft-btn" @click="e02.activeTab = 'dbms'">
                  继续整理 DBMS 能力对照<ArrowRight />
                </button>
              </div>
            </section>
          </div>
        </template>

        <!-- TAB 2: DBMS capabilities + K003-K009 + class summary -->
        <template v-else>
          <div class="e02-two-col">
            <section class="e02-card" aria-labelledby="e02-dbms-heading">
              <div class="e02-card-head">
                <div>
                  <h2 id="e02-dbms-heading">数据库管理系统（DBMS）能帮团队解决什么？</h2>
                  <p class="e02-muted">勾选能够解决“三份最终版”冲突的 DBMS 核心功能（对应 K004–K009）。</p>
                </div>
                <span class="e02-pill" :class="evaluation.selectedCapCount > 0 ? 'is-ok' : ''" data-testid="e02-cap-count">
                  已选 {{ evaluation.selectedCapCount }} / {{ E02_DBMS_CAPABILITIES.length }}
                </span>
              </div>

              <div class="e02-cap-list">
                <button
                  v-for="cap in E02_DBMS_CAPABILITIES"
                  :key="cap.id"
                  type="button"
                  class="e02-cap-btn"
                  :class="{ active: e02.selectedCapabilities.includes(cap.id) }"
                  :aria-pressed="e02.selectedCapabilities.includes(cap.id)"
                  :data-testid="'e02-cap-' + cap.id"
                  @click="toggleCapability(cap.id)"
                >
                  <div class="e02-cap-top">
                    <span class="e02-cap-code">{{ cap.code }}</span>
                    <Check v-if="e02.selectedCapabilities.includes(cap.id)" />
                  </div>
                  <strong>{{ cap.title }}</strong>
                  <p>{{ cap.desc }}</p>
                </button>
              </div>

              <div class="e02-field-group e02-summary-box">
                <label for="e02-dbms-summary">
                  <strong>课堂结论：用多人改同一份进销存表的冲突，说明为什么要用 DBMS</strong>
                </label>
                <textarea
                  id="e02-dbms-summary"
                  rows="3"
                  placeholder="例如：多人分别改地址和数量时，文件副本会互相覆盖、信息重复且无权限边界；DBMS 通过集中存储、并发控制、完整性约束与角色权限统一管理。"
                  :value="e02.dbmsSummary"
                  @input="e02.dbmsSummary = ($event.target as HTMLTextAreaElement).value"
                ></textarea>
                <p v-if="isSensitiveE01Text(e02.dbmsSummary)" class="e02-cred-warn" role="alert" data-testid="e02-cred-summary">
                  <AlertTriangle />
                  <span>检测到疑似账号/密码或密钥写法，已拦截保存。</span>
                  <button type="button" class="link-btn" @click="e02.dbmsSummary = ''">清空此项</button>
                </p>
              </div>
            </section>

            <section class="e02-card" aria-labelledby="e02-k-heading">
              <div class="e02-card-head">
                <div>
                  <span class="e02-k-badge">2.1–2.3 知识对照</span>
                  <h2 id="e02-k-heading">本课核心概念（K003–K009）</h2>
                </div>
              </div>
              <div class="e02-boundary-note" role="note">
                <ShieldAlert />
                <span>本课为理论建模与概念辨析课，不连接真实数据库；所有 Excel 样例均为虚构教学数据，不自动打分。</span>
              </div>
              <ul class="e02-k-list">
                <li v-for="card in E02_KNOWLEDGE_CARDS" :key="card.code">
                  <div class="e02-k-top">
                    <span class="e02-k-code">{{ card.code }}</span>
                    <strong>{{ card.name }}</strong>
                    <span class="e02-k-sec">{{ card.section }}</span>
                  </div>
                  <p>{{ card.note }}</p>
                </li>
              </ul>
            </section>
          </div>
        </template>

        <!-- Shared Handoff & E03 Epilogue Card -->
        <section class="e02-card e02-handoff-card" aria-labelledby="e02-handoff-heading" data-testid="e02-handoff-panel">
          <div class="e02-handoff-head">
            <div>
              <h2 id="e02-handoff-heading">课堂收尾与本班归档</h2>
              <p class="e02-muted">支持完整确认与未完成项保留收课；确认后自动写入本班记录，并解锁留给第 03 次课的回电线索。</p>
            </div>
            <div class="e02-handoff-actions">
              <button
                type="button"
                class="secondary"
                data-testid="e02-toggle-epilogue"
                @click="e02.epilogueUnlocked = !e02.epilogueUnlocked"
              >
                <Sparkles />{{ e02.epilogueUnlocked ? '收起本集尾声' : '展开本集尾声' }}
              </button>
              <button
                type="button"
                class="primary"
                :disabled="duplicateHandoff || c.committing"
                data-testid="e02-confirm-btn"
                @click="c.confirmE02"
              >
                <CheckCircle2 />{{ duplicateHandoff ? '当前内容已归档' : '确认并记录本班结论' }}
              </button>
            </div>
          </div>

          <div class="e02-handoff-status">
            <span>冲突圈选：<b>{{ evaluation.markedCount }} / {{ E02_CONFLICT_ITEMS.length }}</b></span>
            <span>三类问题：<b>{{ evaluation.filledProblemCount }} / 3</b></span>
            <span>DBMS 功能：<b>{{ evaluation.selectedCapCount }} / {{ E02_DBMS_CAPABILITIES.length }}</b></span>
            <span>结论填写：<b>{{ evaluation.hasSummary ? '已填' : '待填' }}</b></span>
          </div>

          <div v-if="latestReceipt" class="e02-receipt-banner" data-testid="e02-latest-receipt">
            <BookOpen />
            <span>
              最新归档 <b>#{{ latestReceipt.id }}</b>（{{ latestReceipt.status === 'complete' ? '已完成三类问题与 DBMS 说明' : '未完成项保留收课' }}）
            </span>
            <button
              type="button"
              class="link-btn"
              @click="c.e02Detail = latestReceipt; c.panel = 'e02Record'"
            >
              查看 / 导出摘要
            </button>
          </div>

          <article v-if="e02.epilogueUnlocked" class="e02-epilogue" data-testid="e02-epilogue">
            <div class="e02-epilogue-icon"><PhoneCall /></div>
            <div>
              <span class="e02-epilogue-tag">留给第 03 次课 ·《两位陈老师，五箱橙子》</span>
              <p>合作社与客户回电确认：<strong>9 月 8 日当天确实有两位“陈老师”下单。</strong></p>
              <p class="e02-epilogue-quote">唐悦把两张纸并排放下，抬眼看向大家：“现在，还敢只用名字对账吗？”</p>
            </div>
          </article>
        </section>
      </div>
    </div>

    <ExcelBoard
      v-if="c.e02Projecting"
      ref="board"
      :marked="e02.markedConflictIds"
      @mark="toggleConflict"
      @close="c.e02Projecting = false"
    />
  </section>
</template>
