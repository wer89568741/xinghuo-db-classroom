<script setup lang="ts">
import { computed, ref } from 'vue'
import OfficeStage from './components/OfficeStage.vue'
import ComputerReceiver from './components/ComputerReceiver.vue'
import type {
  ActorId,
  HeroId,
  LifeActionKind,
  OfficeRuntimeSnapshot,
  PersonId,
} from './types/office.ts'
import { ALL_PEOPLE } from './engine/motionEngine.ts'
import { PERSON_MAP } from './engine/routes.ts'

const stageRef = ref<InstanceType<typeof OfficeStage> | null>(null)

// Core AG01B OfficeStage props
const hero = ref<HeroId>('chen')
const paused = ref(false)
const reduced = ref(false)
const active = ref(true)
const sceneKey = ref('class-A/E09#1')

// Host demo state (independent from OfficeStage)
const viewMode = ref<'office' | 'computer' | 'dialogue'>('office')
const taskTargetRaw = ref<'' | PersonId>('su')
const taskTarget = computed<PersonId | null>(() => taskTargetRaw.value || null)
const quiet = ref(false)
const autoLife = ref(true)
const visitorVisible = ref(false)
const showNames = ref(false)
const debugOverlay = ref(false)
const compareOriginal = ref(false)
const speedScale = ref(1)
const selectedActor = ref<PersonId>('lu')
const lastNotice = ref('就绪：点击主角工位或按钮可进入电脑；空闲同事将自动在办公室进行三种轻动作。')
const enterEvents = ref<Array<{ hero: HeroId; sceneKey: string; at: number }>>([])
const draftNotes = ref<Record<HeroId, string>>({
  chen: 'A 桌草稿：核对商品 P1 库存约束。',
  tang: 'B 桌草稿：检查合作社 C999 订单归属。',
})
const classIndex = ref(1)
const snapshot = ref<OfficeRuntimeSnapshot | null>(null)

const isStageActive = computed(() => active.value && viewMode.value === 'office')

const idleCandidates = computed(() =>
  ALL_PEOPLE.filter((p) => p !== hero.value && p !== taskTarget.value),
)

function chooseHero(nextHero: HeroId) {
  hero.value = nextHero
  if (selectedActor.value === nextHero) {
    selectedActor.value = idleCandidates.value[0] ?? 'lu'
  }
  lastNotice.value = `已切换主角为 ${PERSON_MAP[nextHero].label}（${PERSON_MAP[nextHero].seat}）`
}

function onEnterComputer(enteredHero: HeroId) {
  enterEvents.value.push({ hero: enteredHero, sceneKey: sceneKey.value, at: Date.now() })
  viewMode.value = 'computer'
  lastNotice.value = `推镜完成：已进入 ${PERSON_MAP[enteredHero].label} 的电脑（累计触发 ${enterEvents.value.length} 次）`
}

function onReturnFromComputer() {
  viewMode.value = 'office'
  lastNotice.value = `已返回办公室 ${PERSON_MAP[hero.value].seat}，原后台动作恢复继续`
}

function toggleDialogueSuspend() {
  if (viewMode.value === 'dialogue') {
    viewMode.value = 'office'
    lastNotice.value = '已关闭对话挂起，恢复办公室现场'
  } else {
    viewMode.value = 'dialogue'
    lastNotice.value = '模拟进入正式对话（active=false），后台走动已挂起'
  }
}

function switchClassOrLesson() {
  classIndex.value++
  const classes = ['class-A/E09', 'class-B/E09', 'class-A/E17', 'class-C/E23']
  const base = classes[(classIndex.value - 1) % classes.length]
  sceneKey.value = `${base}#${classIndex.value}`
  viewMode.value = 'office'
  paused.value = false
  lastNotice.value = `已切换场景键 ${sceneKey.value}：旧动作取消、道具释放、全员回座`
}

function resetAll() {
  classIndex.value++
  sceneKey.value = `reset#${classIndex.value}`
  viewMode.value = 'office'
  paused.value = false
  quiet.value = false
  reduced.value = false
  active.value = true
  compareOriginal.value = false
  stageRef.value?.resetScene()
  lastNotice.value = '已执行全局复位：全员回座、道具释放、计时保持统计'
}

function triggerDemoAction(kind: LifeActionKind) {
  if (viewMode.value !== 'office') {
    viewMode.value = 'office'
  }
  if (quiet.value) {
    quiet.value = false
  }
  const person = selectedActor.value
  const res = stageRef.value?.triggerAction(person, kind)
  if (!res) return
  if (res.ok) {
    const map: Record<LifeActionKind, string> = {
      slack: '在座摸鱼',
      coffee: '前往咖啡台喝咖啡',
      restroom: '前往洗手间',
    }
    lastNotice.value = `${PERSON_MAP[person].label} 开始${map[kind]}`
  } else {
    lastNotice.value = `未触发：${res.reason ?? '当前不可执行'}`
  }
}

function onSelectPerson(who: ActorId) {
  if (who === 'zhou') {
    lastNotice.value = '已点击老周来访入口（立即可响应，无需等待他人回座）'
    return
  }
  lastNotice.value = `已点击 ${PERSON_MAP[who].label}（${PERSON_MAP[who].seat}），立即响应交互`
}

function toggleQuiet() {
  quiet.value = !quiet.value
  if (quiet.value) {
    stageRef.value?.quietAll()
    lastNotice.value = '已一键安静：所有离座与摸鱼立即取消，全员安静工作'
  } else {
    lastNotice.value = '已恢复空闲同事轻动作'
  }
}

const phaseLabel = computed(() => {
  const m = snapshot.value?.activeMotion
  if (!m) return '全员在座办公'
  const who = PERSON_MAP[m.person].label
  const map: Record<string, string> = {
    slack_lean: `${who} · 摸鱼靠背`,
    slack_rest: `${who} · 在座走神`,
    slack_recover: `${who} · 自行回神`,
    walk_to_target: `${who} · 沿过道前往${m.kind === 'coffee' ? '咖啡台' : '洗手间'}`,
    coffee_pickup: `${who} · 咖啡台拿杯`,
    coffee_sip: `${who} · 喝一口咖啡`,
    coffee_putdown: `${who} · 放回咖啡杯`,
    door_open_enter: `${who} · 洗手间开门`,
    enter_restroom: `${who} · 进入洗手间`,
    inside_restroom: `${who} · 在洗手间内（门已合）`,
    door_open_exit: `${who} · 准备出洗手间`,
    exit_restroom: `${who} · 走出洗手间`,
    door_close_exit: `${who} · 关好洗手间门`,
    walk_back: `${who} · 原路返回${PERSON_MAP[m.person].seat}`,
  }
  return map[m.phase] ?? `${who} · ${m.phase}`
})

const maxVisibleCount = computed(() => {
  if (!snapshot.value) return 1
  return Math.max(...Object.values(snapshot.value.visibleCounts))
})

const uptimeFormatted = computed(() => {
  const sec = Math.floor((snapshot.value?.uptimeMs ?? 0) / 1000)
  const mm = String(Math.floor(sec / 60)).padStart(2, '0')
  const ss = String(sec % 60).padStart(2, '0')
  return `${mm}:${ss}`
})

// Expose test hooks for Playwright verification
;(window as unknown as Record<string, unknown>).__AG01B_HOST__ = {
  getSnapshot: () => stageRef.value?.getSnapshot() ?? null,
  getEnterEvents: () => [...enterEvents.value],
  triggerAction: (person: PersonId, kind: LifeActionKind) => stageRef.value?.triggerAction(person, kind),
  enterComputer: (skip = false) => stageRef.value?.enterComputer(skip),
  skipTransition: () => stageRef.value?.skipTransition(),
  setSpeed: (s: number) => { speedScale.value = s },
}
</script>

<template>
  <main class="host-shell">
    <header class="host-header">
      <div class="title-block">
        <h1>AG01B · 星火数科常驻办公室动画与转场预览</h1>
        <span class="notice-text" data-testid="notice-text">{{ lastNotice }}</span>
      </div>
      <div class="telemetry-strip">
        <span class="badge ok" data-testid="phase-badge">{{ phaseLabel }}</span>
        <span class="badge" data-testid="scene-badge">场景：{{ sceneKey }}</span>
        <span class="badge" :class="maxVisibleCount <= 1 ? 'ok' : 'err'" data-testid="dup-badge">
          单人最大实景数：{{ maxVisibleCount }}
        </span>
        <span class="badge" data-testid="props-badge">
          咖啡杯：{{ snapshot?.coffeeCupTaken ? '已拿起' : '在台面' }} · 门角：{{ snapshot?.restroomDoorAngle ?? 0 }}°
        </span>
        <span class="badge" data-testid="enter-count-badge">进电脑：{{ enterEvents.length }} 次</span>
        <span class="badge" data-testid="uptime-badge">计时：{{ uptimeFormatted }}</span>
      </div>
    </header>

    <section class="viewport-area">
      <OfficeStage
        v-show="viewMode !== 'computer'"
        ref="stageRef"
        :hero="hero"
        :paused="paused"
        :reduced="reduced"
        :active="isStageActive"
        :scene-key="sceneKey"
        :task-target="taskTarget"
        :visitor-visible="visitorVisible"
        :quiet="quiet"
        :show-names="showNames"
        :auto-life="autoLife"
        :speed-scale="speedScale"
        :debug-overlay="debugOverlay"
        :compare-original="compareOriginal"
        @enter-computer="onEnterComputer"
        @select-person="onSelectPerson"
        @state-change="snapshot = $event"
      />

      <!-- Simulated dialogue suspension banner (active=false while keeping office visible underneath) -->
      <div v-if="viewMode === 'dialogue'" class="dialogue-veil" data-testid="dialogue-veil">
        <div class="dialogue-box">
          <strong>模拟正式对话挂起（<code>active = false</code>）</strong>
          <p>进入剧情或前辈对话时后台走动立即挂起，关闭对话后从离开处平滑恢复。</p>
          <button type="button" class="primary" data-testid="btn-resume-dialogue" @click="toggleDialogueSuspend">
            结束对话并恢复办公室
          </button>
        </div>
      </div>

      <ComputerReceiver
        v-if="viewMode === 'computer'"
        :hero="hero"
        :scene-key="sceneKey"
        :enter-count="enterEvents.length"
        :draft-note="draftNotes[hero]"
        @update:draft-note="draftNotes[hero] = $event"
        @return="onReturnFromComputer"
      />
    </section>

    <footer class="control-tray">
      <div class="ctrl-row">
        <div class="ctrl-group">
          <span class="lbl">主角</span>
          <button type="button" :class="{ active: hero === 'chen' }" data-testid="btn-hero-chen" @click="chooseHero('chen')">
            陈一航（A 桌）
          </button>
          <button type="button" :class="{ active: hero === 'tang' }" data-testid="btn-hero-tang" @click="chooseHero('tang')">
            唐悦（B 桌）
          </button>
          <button
            type="button"
            class="primary"
            data-testid="btn-enter-computer"
            @click="viewMode = 'office'; stageRef?.enterComputer(false)"
          >
            进入主角电脑（~1s 推镜）
          </button>
        </div>

        <div class="ctrl-group">
          <span class="lbl">任务对象</span>
          <select v-model="taskTargetRaw" aria-label="当前工单任务对象" data-testid="select-task-target">
            <option value="">无锁定</option>
            <option value="lu">陆工</option>
            <option value="su">苏瑾</option>
            <option value="xu">许岚</option>
            <option value="chen">陈一航</option>
            <option value="tang">唐悦</option>
          </select>
        </div>

        <div class="ctrl-group">
          <span class="lbl">触发生活动作</span>
          <select v-model="selectedActor" aria-label="选择要测试动作的同事" data-testid="select-actor">
            <option v-for="p in ALL_PEOPLE" :key="p" :value="p">
              {{ PERSON_MAP[p].label }}{{ p === hero ? '（主角）' : p === taskTarget ? '（任务对象）' : '' }}
            </option>
          </select>
          <button type="button" data-testid="btn-act-slack" @click="triggerDemoAction('slack')">摸鱼</button>
          <button type="button" data-testid="btn-act-coffee" @click="triggerDemoAction('coffee')">喝咖啡</button>
          <button type="button" data-testid="btn-act-restroom" @click="triggerDemoAction('restroom')">去洗手间</button>
        </div>
      </div>

      <div class="ctrl-row">
        <div class="ctrl-group">
          <span class="lbl">课堂控制</span>
          <button type="button" :class="{ warn: paused }" data-testid="btn-pause" @click="paused = !paused">
            {{ paused ? '恢复课堂' : '暂停冻结' }}
          </button>
          <button type="button" :class="{ active: viewMode === 'dialogue' }" data-testid="btn-dialogue" @click="toggleDialogueSuspend">
            {{ viewMode === 'dialogue' ? '结束对话' : '对话挂起' }}
          </button>
          <button type="button" data-testid="btn-switch-scene" @click="switchClassOrLesson">切班 / 切课</button>
          <button type="button" :class="{ warn: quiet }" data-testid="btn-quiet" @click="toggleQuiet">
            {{ quiet ? '已安静（点此恢复）' : '一键安静' }}
          </button>
          <button type="button" :class="{ active: reduced }" data-testid="btn-reduced" @click="reduced = !reduced">
            减少动态：{{ reduced ? '开' : '关' }}
          </button>
          <button type="button" data-testid="btn-reset" @click="resetAll">复位</button>
        </div>

        <div class="ctrl-group">
          <span class="lbl">核对辅助</span>
          <button type="button" :class="{ active: visitorVisible }" data-testid="btn-visitor" @click="visitorVisible = !visitorVisible">
            老周来访
          </button>
          <button type="button" :class="{ active: showNames }" data-testid="btn-names" @click="showNames = !showNames">
            姓名
          </button>
          <button type="button" :class="{ active: debugOverlay }" data-testid="btn-debug" @click="debugOverlay = !debugOverlay">
            屏幕与路径
          </button>
          <button type="button" :class="{ active: compareOriginal }" data-testid="btn-compare" @click="compareOriginal = !compareOriginal">
            原图对照
          </button>
          <button type="button" :class="{ active: autoLife }" data-testid="btn-autolife" @click="autoLife = !autoLife">
            自动调度：{{ autoLife ? '开' : '关' }}
          </button>
          <select v-model.number="speedScale" aria-label="演示倍速" data-testid="select-speed">
            <option :value="1">1× 实速</option>
            <option :value="2">2× 预览</option>
            <option :value="4">4× 速检</option>
          </select>
        </div>
      </div>
    </footer>
  </main>
</template>

<style>
:root {
  --floor: #f8f1ef;
  --surface: #fffefd;
  --line: #e4dad6;
  --ink: #22323c;
  --muted: #5e6e78;
  --pine: #0b6b56;
  --pine-soft: #e8f5f1;
  --amber: #c76b18;
  --amber-soft: #fff4e8;
}
* { box-sizing: border-box; }
html, body, #app {
  margin: 0;
  height: 100%;
  background: var(--floor);
  color: var(--ink);
  font-family: 'Microsoft YaHei UI', 'PingFang SC', 'Segoe UI', system-ui, sans-serif;
}
.host-shell {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  gap: 8px;
  padding: 8px 14px 10px;
  overflow: hidden;
}
.host-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 7px 12px;
  box-shadow: 0 4px 16px rgba(68, 43, 31, 0.06);
}
.title-block {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}
.title-block h1 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  white-space: nowrap;
}
.notice-text {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 46vw;
}
.telemetry-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.badge {
  font-size: 11.5px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 999px;
  background: #f4eeec;
  color: var(--ink);
  white-space: nowrap;
}
.badge.ok { background: var(--pine-soft); color: var(--pine); }
.badge.err { background: #fdeaea; color: #b42318; }

.viewport-area {
  position: relative;
  min-height: 0;
  border-radius: 12px;
  overflow: hidden;
}

.dialogue-veil {
  position: absolute;
  inset: 0;
  z-index: 96;
  background: rgba(34, 50, 60, 0.34);
  backdrop-filter: blur(2px);
  display: grid;
  place-items: center;
}
.dialogue-box {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 18px 22px;
  width: min(440px, 90%);
  box-shadow: 0 18px 42px rgba(20, 32, 40, 0.22);
  display: grid;
  gap: 10px;
}
.dialogue-box p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.5;
}

.control-tray {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 8px 12px;
  display: grid;
  gap: 6px;
  box-shadow: 0 4px 16px rgba(68, 43, 31, 0.06);
}
.ctrl-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.ctrl-group {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.lbl {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--muted);
  margin-right: 2px;
}
.control-tray button,
.control-tray select,
.dialogue-box button {
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 4px 9px;
  border-radius: 8px;
  border: 1px solid #d7ceca;
  background: #fff;
  color: var(--ink);
  cursor: pointer;
}
.control-tray button:hover { background: #f6f1ef; }
.control-tray button.active {
  background: var(--pine);
  border-color: var(--pine);
  color: #fff;
}
.control-tray button.primary,
.dialogue-box button.primary {
  background: var(--pine);
  border-color: var(--pine);
  color: #fff;
}
.control-tray button.warn {
  background: var(--amber);
  border-color: var(--amber);
  color: #fff;
}
</style>
