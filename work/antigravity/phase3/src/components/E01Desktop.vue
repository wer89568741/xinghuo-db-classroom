<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  FolderClosed,
  FolderOpen,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  StickyNote,
  X,
} from '@lucide/vue'
import {
  ALL_EVIDENCE,
  COOP_EVIDENCE,
  JUDGMENT_OPTIONS,
  LU_TUTORIAL_LINES,
  PEOPLE,
  WAREHOUSE_EVIDENCE,
  cloneE01State,
  evaluateE01Handoff,
  formatReceiptText,
  getFirstNeighborMessage,
  neighborOf,
  relationLabel,
  type E01ClassState,
  type E01HandoffReceipt,
  type EnvCheckDefinition,
  type EnvCheckEntry,
  type Hero,
  type JudgmentId,
} from '../data/e01.ts'
import CharacterAvatar from './CharacterAvatar.vue'
import CourseEnvChecklist from './CourseEnvChecklist.vue'

const props = defineProps<{
  classId: string
  hero: Hero
  state: E01ClassState
  paused: boolean
  muted: boolean
  reduced: boolean
}>()

const emit = defineEmits<{
  (e: 'update:state', next: E01ClassState): void
  (e: 'leave-computer'): void
  (e: 'rewatch-prologue'): void
  (e: 'confirm-handoff'): void
  (e: 'notify', message: string): void
}>()

const rootRef = ref<HTMLElement | null>(null)
const showTutorial = ref(false)
const tutorialStep = ref(0)
const activeReceiptModal = ref<E01HandoffReceipt | null>(null)
const submittingLock = ref(false)

const heroMeta = computed(() => PEOPLE[props.hero])
const neighbor = computed<Hero>(() => neighborOf(props.hero))
const neighborMeta = computed(() => PEOPLE[neighbor.value])
const dm = computed(() => getFirstNeighborMessage(props.hero))
const evaluation = computed(() => evaluateE01Handoff(props.state, props.hero))
const latestReceipt = computed(() => props.state.receipts[0] ?? null)
const isDuplicateSnapshot = computed(
  () => Boolean(latestReceipt.value && latestReceipt.value.fingerprint === evaluation.value.fingerprint),
)
const activeJudgmentMeta = computed(() =>
  JUDGMENT_OPTIONS.find((j) => j.id === props.state.currentJudgment) ?? null,
)
const activeFollowup = computed(() =>
  activeJudgmentMeta.value ? activeJudgmentMeta.value.getFollowup(props.hero) : null,
)
const circledEvidenceList = computed(() =>
  props.state.circledEvidenceIds
    .map((id) => ALL_EVIDENCE.find((e) => e.id === id))
    .filter((e): e is (typeof ALL_EVIDENCE)[number] => Boolean(e)),
)
const currentTutorialLine = computed(() => LU_TUTORIAL_LINES[tutorialStep.value] ?? LU_TUTORIAL_LINES[0])

watch(
  () => props.classId,
  () => {
    showTutorial.value = false
    tutorialStep.value = 0
    activeReceiptModal.value = null
    submittingLock.value = false
  },
)

watch(
  () => props.paused,
  (isPaused) => {
    if (isPaused) {
      showTutorial.value = false
      activeReceiptModal.value = null
    }
  },
)

function patchState(mutator: (draft: E01ClassState) => void) {
  if (props.paused) return
  const draft = cloneE01State(props.state)
  mutator(draft)
  emit('update:state', draft)
}

function rememberFocus(fieldId: string) {
  if (props.state.lastFocusId === fieldId) return
  const draft = cloneE01State(props.state)
  draft.lastFocusId = fieldId
  emit('update:state', draft)
}

function openAttachment(event?: MouseEvent) {
  if (props.paused) return
  if (event && event.detail > 1) return
  patchState((d) => {
    d.physicalSlipReceived = true
    d.attachmentOpened = true
    d.desktopTab = 'ticket'
    d.lastFocusId = 'evidence-coop-qty'
  })
  nextTick(() => {
    const el = rootRef.value?.querySelector<HTMLElement>('#evidence-coop-qty')
    el?.focus({ preventScroll: true })
  })
}

function setTab(tab: 'ticket' | 'env') {
  if (props.paused) return
  patchState((d) => {
    d.desktopTab = tab
  })
}

function toggleEvidence(id: string) {
  if (props.paused) return
  patchState((d) => {
    if (d.circledEvidenceIds.includes(id)) {
      d.circledEvidenceIds = d.circledEvidenceIds.filter((x) => x !== id)
    } else {
      d.circledEvidenceIds.push(id)
    }
    d.lastFocusId = 'evidence-' + id
  })
}

function chooseJudgment(id: JudgmentId) {
  if (props.paused) return
  patchState((d) => {
    if (!d.initialJudgment) d.initialJudgment = id
    d.currentJudgment = id
    d.lastFocusId = 'judgment-' + id
  })
}

function clearJudgment() {
  if (props.paused) return
  patchState((d) => {
    d.currentJudgment = null
  })
}

function updateField(
  key: 'recheckNote' | 'fact' | 'assumption' | 'missingField',
  value: string,
) {
  patchState((d) => {
    d[key] = value
  })
}

function updateQuestion(index: 0 | 1 | 2, value: string) {
  patchState((d) => {
    d.questions[index] = value
  })
}

function updateEnv(payload: { id: EnvCheckDefinition['id']; entry: EnvCheckEntry }) {
  patchState((d) => {
    d.envChecks[payload.id] = payload.entry
  })
}

function openTutorial() {
  if (props.paused) return
  tutorialStep.value = 0
  showTutorial.value = true
}

function closeTutorial() {
  showTutorial.value = false
  if (!props.state.tutorialSeen) {
    patchState((d) => {
      d.tutorialSeen = true
    })
  }
  nextTick(() => restoreFocus())
}

function nextTutorialLine() {
  if (tutorialStep.value < LU_TUTORIAL_LINES.length - 1) {
    tutorialStep.value++
  } else {
    closeTutorial()
  }
}

function handleConfirmHandoff() {
  if (props.paused || submittingLock.value) return
  if (isDuplicateSnapshot.value) {
    emit('notify', '当前内容已交接给许岚，修改后可补充新交接。')
    return
  }
  submittingLock.value = true
  emit('confirm-handoff')
  queueMicrotask(() => {
    submittingLock.value = false
  })
}

function downloadReceipt(receipt: E01HandoffReceipt) {
  const text = formatReceiptText(receipt)
  const blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${receipt.classId}班-E01-工单01交接-${receipt.id}.txt`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  emit('notify', '已导出交接摘要文本')
}

function restoreFocus() {
  if (!rootRef.value || props.paused) return
  if (!props.state.attachmentOpened && props.state.desktopTab === 'ticket') {
    const btn = rootRef.value.querySelector<HTMLElement>('[data-testid="open-attachment"]')
    btn?.focus({ preventScroll: true })
    return
  }
  const targetId = props.state.lastFocusId
  if (targetId) {
    const exact = rootRef.value.querySelector<HTMLElement>('#' + CSS.escape(targetId))
    if (exact && !exact.hasAttribute('disabled')) {
      exact.focus({ preventScroll: true })
      if (exact instanceof HTMLInputElement || exact instanceof HTMLTextAreaElement) {
        const end = exact.value.length
        exact.setSelectionRange(end, end)
      }
      return
    }
  }
  const fallback =
    rootRef.value.querySelector<HTMLElement>('#e01-q1') ??
    rootRef.value.querySelector<HTMLElement>('[data-testid="evidence-coop-qty"]') ??
    rootRef.value.querySelector<HTMLElement>('[data-testid="leave-computer-btn"]')
  fallback?.focus({ preventScroll: true })
}

defineExpose({ restoreFocus })
</script>

<template>
  <section
    ref="rootRef"
    class="p3-desktop"
    :class="{ 'is-reduced': reduced }"
    data-testid="e01-desktop"
    :data-hero="hero"
    :data-seat="heroMeta.seat"
    :aria-label="`${heroMeta.name}的电脑（${heroMeta.seat} 桌）`"
  >
    <!-- Protagonist computer identity bar -->
    <header class="p3-desktop-bar">
      <div class="p3-desktop-identity">
        <span class="p3-orange-dot" aria-hidden="true"></span>
        <div>
          <h1 data-testid="desktop-owner">{{ heroMeta.name }}的电脑 · {{ heroMeta.seat }} 桌</h1>
          <p class="p3-desktop-sub">
            <span data-testid="desktop-neighbor">邻座：{{ neighborMeta.name }}（{{ neighborMeta.seat }} 桌）</span>
            <span>·</span>
            <span>V1.0 接到第一单 · E01 · 工单 01</span>
          </p>
        </div>
      </div>

      <div class="p3-desktop-tabs" role="tablist" aria-label="主角电脑工作区切换">
        <button
          type="button"
          role="tab"
          class="p3-tab-btn"
          :aria-selected="state.desktopTab === 'ticket'"
          :disabled="paused"
          data-testid="tab-ticket"
          @click="setTab('ticket')"
        >
          <FileSpreadsheet />工单 01 纸单核对
        </button>
        <button
          type="button"
          role="tab"
          class="p3-tab-btn"
          :aria-selected="state.desktopTab === 'env'"
          :disabled="paused"
          data-testid="tab-env"
          @click="setTab('env')"
        >
          <ClipboardList />课程目标与环境核对（K001–K002）
        </button>
      </div>

      <div class="p3-desktop-actions">
        <button
          type="button"
          class="secondary"
          :disabled="paused"
          data-testid="open-lu-dialogue"
          @click="openTutorial"
        >
          <MessageSquare />与陆工对话
        </button>
        <button
          type="button"
          class="secondary"
          :disabled="paused"
          data-testid="rewatch-prologue-btn"
          @click="emit('rewatch-prologue')"
        >
          <RotateCcw />重看序章
        </button>
        <button
          type="button"
          class="primary"
          :disabled="paused"
          data-testid="leave-computer-btn"
          @click="emit('leave-computer')"
        >
          <ArrowLeft />回办公室
        </button>
      </div>
    </header>

    <!-- Desktop context strip: Neighbor's first DM + folders + physical slip trace -->
    <div class="p3-desktop-strip">
      <article class="p3-dm-card" data-testid="neighbor-first-dm" aria-label="邻座首条私信">
        <CharacterAvatar :who="dm.from" size="sm" />
        <div class="p3-dm-body">
          <div class="p3-dm-head">
            <strong data-testid="dm-sender">{{ dm.fromName }}</strong>
            <span>邻座 · {{ dm.fromSeat }} 桌 · 首条私信</span>
          </div>
          <p class="p3-dm-text">“{{ dm.text }}”</p>
        </div>
        <span class="p3-sticky-note">
          <StickyNote />{{ dm.stickyNote }}
        </span>
      </article>

      <div class="p3-folders-card" aria-label="桌面项目文件夹">
        <span class="p3-folder-chip"><FolderClosed />实习周报</span>
        <span class="p3-folder-chip is-active"><FolderOpen />湘农鲜达 · 工单 01</span>
        <span class="p3-folder-chip is-slip">
          <FileText />{{ state.physicalSlipReceived ? '已收到许岚实体纸单' : '待展开同单附件' }}
        </span>
      </div>
    </div>

    <!-- Main tab 2: K001-K002 Course Goals & Environment Checklist -->
    <CourseEnvChecklist
      v-if="state.desktopTab === 'env'"
      :env-checks="state.envChecks"
      :disabled="paused"
      @update-env="updateEnv"
      @focus-field="rememberFocus"
    />

    <!-- Main tab 1: Ticket 01 Workspace -->
    <div v-else class="p3-ticket-area">
      <!-- Folded attachment gate (physical slip -> click to open same-ticket attachment) -->
      <section v-if="!state.attachmentOpened" class="p3-folded-gate" data-testid="folded-attachment-gate">
        <div class="p3-folded-paper">
          <div class="p3-folded-crease"></div>
          <span class="p3-k-badge">工单 01 · 同单电子附件</span>
          <h2>折过的纸单附件尚未展开</h2>
          <p v-if="state.skippedPrologue" class="p3-skip-summary" data-testid="skip-handoff-summary">
            <strong>交接摘要：</strong>许岚已派发工单 01 实体纸单，陆工已开好测试账号；点开同单电子附件核对合作社与仓库记录，下班前整理三个待确认问题交给许岚。
          </p>
          <p v-else>
            刚才在前台与工位交接时，你已经接过许岚递来的对折实体纸单。现在在{{ heroMeta.name }}的电脑上展开同一张工单的电子附件，先看单据细节，再由全班讨论判断。
          </p>
          <div class="p3-folded-actions">
            <button
              type="button"
              class="primary large"
              :disabled="paused"
              data-testid="open-attachment"
              @click="openAttachment($event)"
            >
              <FileSpreadsheet />展开工单 01 附件<ArrowRight />
            </button>
            <button
              type="button"
              class="secondary"
              :disabled="paused"
              @click="openTutorial"
            >
              <MessageSquare />先听陆工交代背景
            </button>
          </div>
        </div>
      </section>

      <!-- Unfolded side-by-side slips & interactive analysis -->
      <template v-else>
        <!-- Side-by-side original slips -->
        <section class="p3-slips-section" aria-label="工单 01 两张原始单据并排对照" data-testid="side-by-side-slips">
          <div class="p3-section-head">
            <div>
              <h2>合作社接单纸条 vs 仓库发货登记（点击词条可圈选证据）</h2>
              <p class="p3-muted">
                虚构教学数据 · 两张单据刻意保留共同订单号缺失，供全班核实与追问（不预填结论，不评分）。
              </p>
            </div>
            <div class="p3-circled-counter" data-testid="circled-count">
              已圈选 <strong>{{ state.circledEvidenceIds.length }}</strong> 处证据
            </div>
          </div>

          <div class="p3-slips-grid">
            <article class="p3-slip-card is-coop" data-testid="slip-coop">
              <header>
                <span class="p3-slip-tag">合作社侧</span>
                <h3>合作社接单纸条</h3>
              </header>
              <div class="p3-evidence-tokens">
                <button
                  v-for="ev in COOP_EVIDENCE"
                  :id="'evidence-' + ev.id"
                  :key="ev.id"
                  type="button"
                  class="p3-evidence-btn"
                  :class="{ 'is-key': ev.highlight }"
                  :aria-pressed="state.circledEvidenceIds.includes(ev.id)"
                  :disabled="paused"
                  :data-testid="'evidence-' + ev.id"
                  @focus="rememberFocus('evidence-' + ev.id)"
                  @click="toggleEvidence(ev.id)"
                >
                  <small>{{ ev.label }}</small>
                  <strong>{{ ev.value }}</strong>
                  <Check v-if="state.circledEvidenceIds.includes(ev.id)" class="p3-ev-check" />
                </button>
              </div>
            </article>

            <article class="p3-slip-card is-warehouse" data-testid="slip-warehouse">
              <header>
                <span class="p3-slip-tag">仓库侧</span>
                <h3>仓库发货登记</h3>
              </header>
              <div class="p3-evidence-tokens">
                <button
                  v-for="ev in WAREHOUSE_EVIDENCE"
                  :id="'evidence-' + ev.id"
                  :key="ev.id"
                  type="button"
                  class="p3-evidence-btn"
                  :class="{ 'is-key': ev.highlight }"
                  :aria-pressed="state.circledEvidenceIds.includes(ev.id)"
                  :disabled="paused"
                  :data-testid="'evidence-' + ev.id"
                  @focus="rememberFocus('evidence-' + ev.id)"
                  @click="toggleEvidence(ev.id)"
                >
                  <small>{{ ev.label }}</small>
                  <strong>{{ ev.value }}</strong>
                  <Check v-if="state.circledEvidenceIds.includes(ev.id)" class="p3-ev-check" />
                </button>
              </div>
            </article>
          </div>

          <div v-if="circledEvidenceList.length" class="p3-circled-tray" data-testid="circled-tray">
            <span>已圈选证据：</span>
            <button
              v-for="ev in circledEvidenceList"
              :key="'picked-' + ev.id"
              type="button"
              class="p3-picked-chip"
              :disabled="paused"
              :title="'取消圈选：' + ev.value"
              @click="toggleEvidence(ev.id)"
            >
              [{{ ev.slip === 'coop' ? '合作社' : '仓库' }}] {{ ev.label }}：{{ ev.value }} <X />
            </button>
          </div>
        </section>

        <!-- Interactive 2-column judgment + 3 questions + handoff -->
        <div class="p3-work-grid">
          <div class="p3-work-col">
            <!-- Step 1: Three Judgments & Recheck -->
            <section class="p3-card" aria-labelledby="judgment-heading">
              <div class="p3-card-head">
                <div>
                  <h2 id="judgment-heading">1. 全班判断与补查记录</h2>
                  <p class="p3-muted">现在就补发两箱，敢点确认吗？允许不同判断，保留原判断并支持随时补查。</p>
                </div>
                <button
                  v-if="state.currentJudgment"
                  type="button"
                  class="link-btn"
                  :disabled="paused"
                  @click="clearJudgment"
                >
                  暂置未定
                </button>
              </div>

              <div class="p3-judgment-grid" role="group" aria-label="工单 01 课堂初步判断">
                <button
                  v-for="j in JUDGMENT_OPTIONS"
                  :id="'judgment-' + j.id"
                  :key="j.id"
                  type="button"
                  class="p3-judgment-btn"
                  :aria-pressed="state.currentJudgment === j.id"
                  :disabled="paused"
                  :data-testid="'judgment-' + j.id"
                  @focus="rememberFocus('judgment-' + j.id)"
                  @click="chooseJudgment(j.id)"
                >
                  <strong>{{ j.title }}</strong>
                  <small>{{ j.prompt }}</small>
                </button>
              </div>

              <div
                v-if="activeFollowup && activeJudgmentMeta"
                class="p3-followup-box"
                data-testid="judgment-followup"
                aria-live="polite"
              >
                <CharacterAvatar :who="activeFollowup.who" size="sm" />
                <div>
                  <div class="p3-followup-head">
                    <strong>{{ PEOPLE[activeFollowup.who].name }}</strong>
                    <span>{{ relationLabel(activeFollowup.who, hero) }}</span>
                    <em v-if="state.initialJudgment && state.initialJudgment !== state.currentJudgment" class="p3-revised-tag">
                      首次判断：{{ JUDGMENT_OPTIONS.find((x) => x.id === state.initialJudgment)?.shortLabel }} → 已补查调整
                    </em>
                  </div>
                  <p class="p3-followup-text">“{{ activeFollowup.text }}”</p>
                  <small class="p3-followup-tip">{{ activeFollowup.tip }}</small>
                </div>
              </div>

              <label class="p3-field" for="e01-recheck">
                <span>补查与讨论说明（选填，不评分）</span>
                <textarea
                  id="e01-recheck"
                  rows="2"
                  :disabled="paused"
                  placeholder="记录全班对原判断的质疑、补充查证理由或暂时保留分歧的原因…"
                  :value="state.recheckNote"
                  @focus="rememberFocus('e01-recheck')"
                  @input="updateField('recheckNote', ($event.target as HTMLTextAreaElement).value)"
                ></textarea>
              </label>
            </section>

            <!-- Step 2: Fact / Assumption / Missing Field -->
            <section class="p3-card" aria-labelledby="analysis-heading">
              <div class="p3-card-head">
                <div>
                  <h2 id="analysis-heading">2. 区分事实、假设与待补字段</h2>
                  <p class="p3-muted">由全班口头或上台填写，系统不预填答案、不自动判分。</p>
                </div>
              </div>

              <label class="p3-field" for="e01-fact">
                <span>已知事实（单据上可直接核对的客观信息）</span>
                <textarea
                  id="e01-fact"
                  rows="2"
                  :disabled="paused"
                  placeholder="填入从两张纸单上能直接看到、无需猜测的客观记录…"
                  :value="state.fact"
                  @focus="rememberFocus('e01-fact')"
                  @input="updateField('fact', ($event.target as HTMLTextAreaElement).value)"
                ></textarea>
              </label>

              <label class="p3-field" for="e01-assumption">
                <span>未证实的假设（目前没有单据支撑的推测）</span>
                <textarea
                  id="e01-assumption"
                  rows="2"
                  :disabled="paused"
                  placeholder="填入全班讨论中尚未被纸单证实的假设…"
                  :value="state.assumption"
                  @focus="rememberFocus('e01-assumption')"
                  @input="updateField('assumption', ($event.target as HTMLTextAreaElement).value)"
                ></textarea>
              </label>

              <label class="p3-field" for="e01-missing-field">
                <span>待补记字段（为了以后不再对不上账，系统还应记什么）</span>
                <textarea
                  id="e01-missing-field"
                  rows="2"
                  :disabled="paused"
                  placeholder="填入准备在后续建模与单据里补齐的字段…"
                  :value="state.missingField"
                  @focus="rememberFocus('e01-missing-field')"
                  @input="updateField('missingField', ($event.target as HTMLTextAreaElement).value)"
                ></textarea>
              </label>
            </section>
          </div>

          <div class="p3-work-col">
            <!-- Step 3: Three Questions to Xu Lan -->
            <section class="p3-card" aria-labelledby="questions-heading">
              <div class="p3-card-head">
                <div>
                  <h2 id="questions-heading">3. 交给许岚的三个问题</h2>
                  <p class="p3-muted">下班前带着这三个还没弄明白的问题向许岚交接；允许其他合理提问，不设唯一标准句。</p>
                </div>
                <span class="p3-pill" :class="evaluation.filledQuestionCount === 3 ? 'is-ok' : 'is-pending'">
                  已填 {{ evaluation.filledQuestionCount }} / 3
                </span>
              </div>

              <label class="p3-field" for="e01-q1">
                <span>问题 1</span>
                <input
                  id="e01-q1"
                  type="text"
                  :disabled="paused"
                  placeholder="写下准备向合作社、仓库或客户核实的第一问…"
                  :value="state.questions[0]"
                  @focus="rememberFocus('e01-q1')"
                  @input="updateQuestion(0, ($event.target as HTMLInputElement).value)"
                />
              </label>

              <label class="p3-field" for="e01-q2">
                <span>问题 2</span>
                <input
                  id="e01-q2"
                  type="text"
                  :disabled="paused"
                  placeholder="写下准备核实的第二问…"
                  :value="state.questions[1]"
                  @focus="rememberFocus('e01-q2')"
                  @input="updateQuestion(1, ($event.target as HTMLInputElement).value)"
                />
              </label>

              <label class="p3-field" for="e01-q3">
                <span>问题 3</span>
                <input
                  id="e01-q3"
                  type="text"
                  :disabled="paused"
                  placeholder="写下准备核实的第三问…"
                  :value="state.questions[2]"
                  @focus="rememberFocus('e01-q3')"
                  @input="updateQuestion(2, ($event.target as HTMLInputElement).value)"
                />
              </label>
            </section>

            <!-- Step 4: Xu Lan Handoff Panel -->
            <section class="p3-card p3-handoff-card" aria-labelledby="handoff-heading" data-testid="xulan-handoff-panel">
              <div class="p3-handoff-head">
                <CharacterAvatar who="xu" size="md" />
                <div>
                  <span class="p3-k-badge is-blue">蓝文件夹 · 主管交接</span>
                  <h2 id="handoff-heading">向许岚交接（支持完整交接与未完成收课）</h2>
                  <p class="p3-muted">教师确认后写入本班记录；未完成的条目如实留待下次课，不评分、不强迫补齐。</p>
                </div>
              </div>

              <div class="p3-handoff-checklist">
                <div v-if="evaluation.completedItems.length" class="p3-check-group">
                  <strong>已整理项</strong>
                  <ul>
                    <li v-for="item in evaluation.completedItems" :key="item">
                      <CheckCircle2 />{{ item }}
                    </li>
                  </ul>
                </div>

                <div v-if="evaluation.pendingItems.length" class="p3-check-group is-pending">
                  <strong>待补 / 未完成项</strong>
                  <ul>
                    <li v-for="item in evaluation.pendingItems" :key="item">
                      <Sparkles />{{ item }}
                    </li>
                  </ul>
                </div>
              </div>

              <div class="p3-handoff-actions">
                <button
                  type="button"
                  class="primary large"
                  :disabled="paused || isDuplicateSnapshot"
                  data-testid="confirm-handoff-btn"
                  @click="handleConfirmHandoff"
                >
                  <Send />
                  <template v-if="isDuplicateSnapshot">当前内容已交接（修改后可补充）</template>
                  <template v-else-if="evaluation.status === 'complete'">教师确认 · 交给许岚</template>
                  <template v-else>未完成项保留收课 · 交接给许岚</template>
                </button>
              </div>

              <article v-if="latestReceipt" class="p3-receipt-card" data-testid="latest-receipt-card">
                <div class="p3-receipt-top">
                  <strong>
                    蓝文件夹已登记 #{{ latestReceipt.id }} ·
                    {{ latestReceipt.status === 'complete' ? '已完成三问交接' : '未完成项保留收课' }}
                  </strong>
                  <span>{{ PEOPLE[latestReceipt.hero].name }}（{{ latestReceipt.seat }} 桌）</span>
                </div>
                <p class="p3-muted">
                  已登记 {{ state.receipts.length }} 份交接记录；待补项 {{ latestReceipt.pendingItems.length }} 条。
                </p>
                <div class="p3-receipt-actions">
                  <button
                    type="button"
                    class="secondary"
                    :disabled="paused"
                    data-testid="view-receipt-detail"
                    @click="activeReceiptModal = latestReceipt"
                  >
                    <BookOpen />查看交接清单
                  </button>
                  <button
                    type="button"
                    class="secondary"
                    :disabled="paused"
                    data-testid="export-receipt-btn"
                    @click="downloadReceipt(latestReceipt)"
                  >
                    <Download />导出文本摘要
                  </button>
                </div>
              </article>
            </section>
          </div>
        </div>
      </template>
    </div>

    <!-- Teacher-triggered Lu Gong Coaching Dialogue Overlay (normal proportions ONLY here) -->
    <div
      v-if="showTutorial && !paused"
      class="p3-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="陆工带教对话"
      data-testid="lu-tutorial-dialog"
      @click.self="closeTutorial"
    >
      <div class="p3-modal-card p3-tutorial-card">
        <header class="p3-modal-head">
          <div>
            <span class="p3-k-badge">工单 01 · 陆工带教对话</span>
            <h3>今天要交的第一份东西（{{ tutorialStep + 1 }} / {{ LU_TUTORIAL_LINES.length }}）</h3>
          </div>
          <button type="button" class="icon-btn" aria-label="关闭对话" @click="closeTutorial"><X /></button>
        </header>

        <div class="p3-tutorial-body">
          <CharacterAvatar :who="currentTutorialLine.who" size="lg" />
          <div class="p3-tutorial-copy">
            <div class="p3-line-speaker">
              <strong data-testid="tutorial-speaker">{{ PEOPLE[currentTutorialLine.who].name }}</strong>
              <span data-testid="tutorial-relation">{{ relationLabel(currentTutorialLine.who, hero) }}</span>
            </div>
            <p class="p3-tutorial-quote" data-testid="tutorial-text">{{ currentTutorialLine.text }}</p>
            <p class="p3-footnote">
              注：无论本班选择陈一航还是唐悦，均由陈一航提出“五减三补两箱”、唐悦追问“是否是同一单”，选角只改变“我”与“邻座”的视角归属。
            </p>
          </div>
        </div>

        <footer class="p3-modal-foot">
          <button
            type="button"
            class="secondary"
            :disabled="tutorialStep === 0"
            @click="tutorialStep--"
          >
            上一句
          </button>
          <button type="button" class="link-btn" @click="closeTutorial">收起立绘，回到纸单</button>
          <button
            type="button"
            class="primary"
            data-testid="tutorial-next-btn"
            @click="nextTutorialLine"
          >
            {{ tutorialStep === LU_TUTORIAL_LINES.length - 1 ? '收起并开始核对' : '下一句' }}<ArrowRight />
          </button>
        </footer>
      </div>
    </div>

    <!-- Receipt Detail Modal -->
    <div
      v-if="activeReceiptModal && !paused"
      class="p3-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="许岚蓝文件夹交接详情"
      data-testid="receipt-detail-modal"
      @click.self="activeReceiptModal = null"
    >
      <div class="p3-modal-card">
        <header class="p3-modal-head">
          <div>
            <span class="p3-k-badge is-blue">蓝文件夹归档 #{{ activeReceiptModal.id }}</span>
            <h3>
              {{ activeReceiptModal.classId }} 班 ·
              {{ activeReceiptModal.status === 'complete' ? '已完成三问交接' : '未完成项保留收课' }}
            </h3>
          </div>
          <button type="button" class="icon-btn" aria-label="关闭" @click="activeReceiptModal = null"><X /></button>
        </header>
        <pre class="p3-receipt-pre">{{ formatReceiptText(activeReceiptModal) }}</pre>
        <footer class="p3-modal-foot">
          <button type="button" class="secondary" @click="downloadReceipt(activeReceiptModal)">
            <Download />导出文本
          </button>
          <button type="button" class="primary" @click="activeReceiptModal = null">返回电脑</button>
        </footer>
      </div>
    </div>
  </section>
</template>
