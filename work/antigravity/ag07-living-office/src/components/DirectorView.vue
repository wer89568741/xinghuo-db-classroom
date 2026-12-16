<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import LivingOfficeCanvas from './LivingOfficeCanvas.vue'
import type { LoadedAssets } from '../assets/assetLoader'
import type { LivingOfficeEngine } from '../behavior/officeEngine'
import { ACTION_CATALOG, type ActionId } from '../animation/actionLibrary'
import { CAST, CHARACTER_META, type CharacterId, type Facing } from '../navigation/officeMap'
import {
  PRESET_ALL_FREE_DEMO,
  PRESET_LESSON_24_LU_LEAVE,
  PRESET_NORMAL_OFFICE,
} from '../api/officeApi'

const props = defineProps<{
  engine: LivingOfficeEngine
  assets: LoadedAssets
}>()

const canvasComp = ref<InstanceType<typeof LivingOfficeCanvas> | null>(null)
const selectedWho = ref<CharacterId>('tang')
const selectedAction = ref<ActionId>('drink_coffee_desk')
const selectedFacing = ref<Facing>('right')
const cameraZoom = ref<number>(1)
const isolatedView = ref<boolean>(false)
const showAnchors = ref<boolean>(false)
const activePreset = ref<'normal' | 'e24' | 'free'>('normal')

const SPEEDS = [0.25, 0.5, 1, 2]
const ZOOMS = [1, 1.5, 2.2, 3.0]
const FACINGS: Array<{ id: Facing; label: string }> = [
  { id: 'front', label: '正面' },
  { id: 'back', label: '背面' },
  { id: 'left', label: '朝左' },
  { id: 'right', label: '朝右' },
]

const ALL_ACTIONS = Object.values(ACTION_CATALOG)

const selectedActor = computed(() => props.engine.state.actors[selectedWho.value])
const currentModeLabel = computed(() =>
  props.engine.state.directorOverride.enabled
    ? isolatedView.value
      ? '单人舞台逐帧检视'
      : '办公室单动作锁定预览'
    : '全办公室自主运行',
)

function selectCharacter(id: CharacterId): void {
  selectedWho.value = id
  props.engine.state.directorOverride.who = id
}

function playSingleAction(actionId: ActionId): void {
  selectedAction.value = actionId
  const ov = props.engine.state.directorOverride
  ov.enabled = true
  ov.who = selectedWho.value
  ov.action = actionId
  ov.facing = selectedFacing.value
  const actor = props.engine.state.actors[selectedWho.value]
  actor.actionTime = 0
  actor.walkDistance = 0
  // Place actor at sensible spot if inspecting in office scene
  if (actionId === 'walk') {
    actor.pos = { x: 640, y: 734 }
  } else if (actionId === 'coffee_machine') {
    actor.pos = { x: 176, y: 558 }
  } else if (actionId === 'restroom') {
    actor.pos = { x: 262, y: 498 }
  }
  props.engine.stepSingleFrame(0.001)
  canvasComp.value?.renderFrame()
}

function switchToAutoOffice(): void {
  props.engine.state.directorOverride.enabled = false
  isolatedView.value = false
  cameraZoom.value = 1
  props.engine.state.teacher.fullPaused = false
}

function toggleLoop(): void {
  props.engine.state.directorOverride.loop = !props.engine.state.directorOverride.loop
}

function togglePause(): void {
  props.engine.setFullPaused(!props.engine.state.teacher.fullPaused)
}

function stepFrame(dir: -1 | 1): void {
  props.engine.state.teacher.fullPaused = true
  props.engine.stepSingleFrame(dir * (1 / 24))
  canvasComp.value?.renderFrame()
}

function setFacing(f: Facing): void {
  selectedFacing.value = f
  props.engine.state.directorOverride.facing = f
  if (props.engine.state.directorOverride.enabled) {
    props.engine.stepSingleFrame(0.001)
    canvasComp.value?.renderFrame()
  }
}

function switchPreset(kind: 'normal' | 'e24' | 'free'): void {
  activePreset.value = kind
  props.engine.state.directorOverride.enabled = false
  isolatedView.value = false
  if (kind === 'e24') {
    props.engine.applyCourseConfig(PRESET_LESSON_24_LU_LEAVE)
    if (selectedWho.value === 'lu') selectedWho.value = 'tang'
  } else if (kind === 'free') {
    props.engine.applyCourseConfig(PRESET_ALL_FREE_DEMO)
  } else {
    props.engine.applyCourseConfig(PRESET_NORMAL_OFFICE)
  }
}

function triggerOfficeScenario(
  kind:
    | 'coffee_trip'
    | 'restroom_trip'
    | 'visit_trip'
    | 'patrol_trip'
    | 'slack_signature'
    | 'drink_coffee_desk'
    | 'stretch'
    | 'tang_peek_chen'
    | 'su_caught_by_xu'
    | 'three_away',
): void {
  props.engine.state.directorOverride.enabled = false
  isolatedView.value = false
  props.engine.state.teacher.fullPaused = false
  props.engine.state.teacher.quietMode = false
  if (kind === 'three_away') {
    props.engine.triggerThreeAwayDemo()
    return
  }
  props.engine.triggerBehavior(selectedWho.value, kind)
}

function onColleagueClick(id: CharacterId): void {
  selectedWho.value = id
  if (!props.engine.state.directorOverride.enabled) {
    props.engine.clickColleague(id)
  }
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'F7') {
    e.preventDefault()
    props.engine.setQuietMode(!props.engine.state.teacher.quietMode)
  } else if (e.key === 'F8') {
    e.preventDefault()
    togglePause()
  } else if (e.key === 'ArrowRight' && props.engine.state.teacher.fullPaused) {
    e.preventDefault()
    stepFrame(1)
  } else if (e.key === 'ArrowLeft' && props.engine.state.teacher.fullPaused) {
    e.preventDefault()
    stepFrame(-1)
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <div class="director-layout" data-testid="director-mode">
    <!-- Left / Main Stage Area -->
    <section class="stage-column">
      <header class="director-topbar">
        <div class="brand-badge">
          <span class="dot" />
          <strong>AG07 动画导演模式</strong>
          <em>{{ currentModeLabel }}</em>
        </div>

        <div class="transport-bar">
          <button
            type="button"
            class="tbtn"
            :class="{ active: !engine.state.directorOverride.enabled }"
            @click="switchToAutoOffice"
          >
            自动运行办公室
          </button>
          <button type="button" class="tbtn" :class="{ warn: engine.state.teacher.fullPaused }" @click="togglePause">
            {{ engine.state.teacher.fullPaused ? '▶ 继续 (F8)' : '⏸ 暂停 (F8)' }}
          </button>
          <button type="button" class="tbtn" title="后退一帧 (←)" @click="stepFrame(-1)">◀ -1帧</button>
          <button type="button" class="tbtn" title="前进一帧 (→)" @click="stepFrame(1)">+1帧 ▶</button>

          <div class="seg-group" aria-label="播放速度">
            <button
              v-for="s in SPEEDS"
              :key="s"
              type="button"
              :class="{ active: engine.state.speed === s }"
              @click="engine.state.speed = s"
            >
              {{ s }}×
            </button>
          </div>

          <div class="seg-group" aria-label="镜头缩放">
            <button
              v-for="z in ZOOMS"
              :key="z"
              type="button"
              :class="{ active: cameraZoom === z }"
              @click="cameraZoom = z"
            >
              {{ z === 1 ? '全景' : `${z}×特写` }}
            </button>
          </div>
        </div>
      </header>

      <div class="stage-wrap">
        <LivingOfficeCanvas
          ref="canvasComp"
          :engine="engine"
          :assets="assets"
          :camera-zoom="cameraZoom"
          :camera-focus="cameraZoom > 1 ? selectedWho : null"
          :isolated-actor="isolatedView ? selectedWho : null"
          :show-anchors="showAnchors"
          @colleague-click="onColleagueClick"
        />
      </div>

      <footer class="telemetry-bar">
        <span>选中人物：<b>{{ CHARACTER_META[selectedWho].name }}</b></span>
        <span>当前动作：<b>{{ selectedActor.action }}</b></span>
        <span>阶段：<b>{{ selectedActor.pose.phaseLabel }}</b></span>
        <span>帧图：<code>{{ selectedActor.pose.spriteKey }}</code></span>
        <span>椅子滑出：<b>{{ Math.round(selectedActor.pose.chairSlide * 100) }}%</b></span>
        <span>桌面道具在手：<b>{{ selectedActor.pose.propInHand ? '是（桌面已隐藏）' : '否' }}</b></span>
        <span>离座人数：<b>{{ engine.awayCount() }}/3</b></span>
      </footer>
    </section>

    <!-- Right Director Inspection Sidebar -->
    <aside class="inspector-panel">
      <!-- 1. Scene Preset & Teacher Switches -->
      <section class="panel-block">
        <h4>场景与教师控制</h4>
        <div class="btn-row">
          <button type="button" :class="{ active: activePreset === 'normal' }" @click="switchPreset('normal')">
            正常全员办公室
          </button>
          <button
            type="button"
            data-testid="preset-e24"
            :class="{ active: activePreset === 'e24' }"
            @click="switchPreset('e24')"
          >
            第24课 · 陆工休假
          </button>
          <button type="button" :class="{ active: activePreset === 'free' }" @click="switchPreset('free')">
            全员自由活动
          </button>
        </div>
        <div class="toggle-grid">
          <label><input v-model="engine.state.teacher.quietMode" type="checkbox" @change="engine.setQuietMode(engine.state.teacher.quietMode)" /> F7 安静模式</label>
          <label><input v-model="engine.state.teacher.reducedMotion" type="checkbox" @change="engine.setReducedMotion(engine.state.teacher.reducedMotion)" /> 减少动态</label>
          <label><input v-model="engine.state.teacher.disableEnvironment" type="checkbox" /> 关闭环境动画</label>
          <label><input v-model="engine.state.teacher.showNameTags" type="checkbox" /> 显示全员姓名</label>
          <label><input v-model="isolatedView" type="checkbox" @change="isolatedView && playSingleAction(selectedAction)" /> 单独角色舞台</label>
          <label><input v-model="showAnchors" type="checkbox" /> 脚底基准点</label>
        </div>
      </section>

      <!-- 2. Character Selector -->
      <section class="panel-block">
        <h4>选择检视角色（5人）</h4>
        <div class="char-grid">
          <button
            v-for="id in CAST"
            :key="id"
            type="button"
            class="char-btn"
            :class="{ active: selectedWho === id, absent: !engine.state.actors[id].present }"
            @click="selectCharacter(id)"
          >
            <strong>{{ CHARACTER_META[id].name }}</strong>
            <small>{{ engine.state.actors[id].present ? CHARACTER_META[id].deskLabel : '休假中' }}</small>
          </button>
        </div>
      </section>

      <!-- 3. Trigger Live Office Behaviors & Interactions -->
      <section class="panel-block">
        <h4>触发完整自主行为与互动</h4>
        <div class="scenario-grid">
          <button type="button" @click="triggerOfficeScenario('coffee_trip')">☕ 去咖啡机</button>
          <button type="button" @click="triggerOfficeScenario('restroom_trip')">🚪 去洗手间</button>
          <button type="button" @click="triggerOfficeScenario('visit_trip')">💬 去串门交流</button>
          <button type="button" @click="triggerOfficeScenario('patrol_trip')">📋 主管巡视</button>
          <button type="button" @click="triggerOfficeScenario('drink_coffee_desk')">🥤 工位喝咖啡</button>
          <button type="button" @click="triggerOfficeScenario('slack_signature')">🎮 习惯 / 摸鱼</button>
          <button type="button" class="highlight" @click="triggerOfficeScenario('tang_peek_chen')">👀 唐悦探头看陈</button>
          <button type="button" class="highlight" @click="triggerOfficeScenario('su_caught_by_xu')">⚡ 苏瑾遇岚姐惊觉</button>
          <button type="button" class="highlight wide" data-testid="trigger-three-away" @click="triggerOfficeScenario('three_away')">
            🚶‍♂️ 触发三人同时离座测试
          </button>
        </div>
      </section>

      <!-- 4. Single Action Clip Inspector -->
      <section class="panel-block">
        <div class="block-head">
          <h4>单动作逐帧检视</h4>
          <label class="inline-check">
            <input :checked="engine.state.directorOverride.loop" type="checkbox" @change="toggleLoop" /> 循环播放
          </label>
        </div>
        <div class="facing-row">
          <span>行走朝向：</span>
          <button
            v-for="f in FACINGS"
            :key="f.id"
            type="button"
            :class="{ active: selectedFacing === f.id }"
            @click="setFacing(f.id)"
          >
            {{ f.label }}
          </button>
        </div>
        <div class="action-list">
          <button
            v-for="act in ALL_ACTIONS"
            :key="act.id"
            type="button"
            class="action-item"
            :class="{ active: engine.state.directorOverride.enabled && selectedAction === act.id }"
            @click="playSingleAction(act.id)"
          >
            <span>{{ act.label }}</span>
            <small>{{ act.duration.toFixed(1) }}s</small>
          </button>
        </div>
      </section>

      <!-- 5. Live Office Activity Log -->
      <section class="panel-block log-block">
        <h4>办公室实时行为日志</h4>
        <ul class="log-list">
          <li v-for="(item, idx) in engine.state.recentEvents" :key="idx">{{ item }}</li>
        </ul>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.director-layout {
  position: fixed;
  inset: 0;
  display: grid;
  grid-template-columns: 1fr 336px;
  background: #18212b;
  color: #edf2f7;
  font-family: 'Microsoft YaHei UI', 'PingFang SC', sans-serif;
  overflow: hidden;
}

.stage-column {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.director-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 14px;
  background: #1f2b38;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  flex-wrap: wrap;
}

.brand-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.brand-badge .dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #2dd4bf;
}
.brand-badge em {
  font-style: normal;
  font-size: 12px;
  color: #9bb0c7;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
}

.transport-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.tbtn {
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: #2b3a4b;
  color: #f1f5f9;
  border-radius: 6px;
  padding: 5px 10px;
  font-size: 12px;
  cursor: pointer;
}
.tbtn:hover {
  background: #36495f;
}
.tbtn.active {
  background: #0d8a72;
  border-color: #16b394;
}
.tbtn.warn {
  background: #c84b3e;
  border-color: #e26456;
}

.seg-group {
  display: inline-flex;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 6px;
  overflow: hidden;
}
.seg-group button {
  border: none;
  background: #263444;
  color: #cbd5e1;
  padding: 5px 8px;
  font-size: 11px;
  cursor: pointer;
}
.seg-group button.active {
  background: #2b7de9;
  color: #fff;
  font-weight: 600;
}

.stage-wrap {
  flex: 1;
  min-height: 0;
  position: relative;
}

.telemetry-bar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 7px 14px;
  background: #141c24;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 12px;
  color: #9fb3c8;
  flex-wrap: wrap;
}
.telemetry-bar b {
  color: #f8fafc;
}
.telemetry-bar code {
  color: #5eead4;
  font-family: Consolas, monospace;
}

.inspector-panel {
  display: flex;
  flex-direction: column;
  background: #1e2834;
  border-left: 1px solid rgba(255, 255, 255, 0.09);
  overflow-y: auto;
  padding: 10px;
  gap: 10px;
}

.panel-block {
  background: #253140;
  border-radius: 10px;
  padding: 10px;
  border: 1px solid rgba(255, 255, 255, 0.06);
}
.panel-block h4 {
  margin: 0 0 8px;
  font-size: 12px;
  letter-spacing: 0.04em;
  color: #93b4d4;
}
.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}
.block-head h4 {
  margin: 0;
}
.inline-check {
  font-size: 11px;
  color: #cbd5e1;
  display: flex;
  align-items: center;
  gap: 4px;
}

.btn-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
  margin-bottom: 8px;
}
.btn-row button {
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #1d2733;
  color: #d6e2ee;
  border-radius: 6px;
  padding: 6px 4px;
  font-size: 11px;
  cursor: pointer;
}
.btn-row button.active {
  background: #0d8a72;
  color: #fff;
  border-color: #16b394;
}

.toggle-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  font-size: 11px;
  color: #cbd5e1;
}
.toggle-grid label {
  display: flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.char-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 5px;
}
.char-btn {
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #1d2733;
  color: #e2e8f0;
  border-radius: 7px;
  padding: 6px 2px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.char-btn strong {
  font-size: 12px;
}
.char-btn small {
  font-size: 10px;
  color: #8fa6bd;
}
.char-btn.active {
  background: #2b7de9;
  border-color: #5ca1ff;
}
.char-btn.active small {
  color: #dbeafe;
}
.char-btn.absent {
  opacity: 0.52;
}

.scenario-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
}
.scenario-grid button {
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #1d2733;
  color: #e2e8f0;
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 11px;
  cursor: pointer;
  text-align: left;
}
.scenario-grid button:hover {
  background: #304256;
}
.scenario-grid button.highlight {
  background: #2c435c;
  border-color: #4f79a8;
}
.scenario-grid button.wide {
  grid-column: 1 / -1;
  text-align: center;
  font-weight: 600;
}

.facing-row {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  margin-bottom: 8px;
  color: #9fb3c8;
}
.facing-row button {
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #1d2733;
  color: #cbd5e1;
  border-radius: 5px;
  padding: 3px 7px;
  font-size: 11px;
  cursor: pointer;
}
.facing-row button.active {
  background: #2b7de9;
  color: #fff;
}

.action-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 220px;
  overflow-y: auto;
}
.action-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #1c2531;
  color: #dbe6f2;
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 11px;
  cursor: pointer;
  text-align: left;
}
.action-item:hover {
  background: #2c3b4d;
}
.action-item.active {
  background: #0d8a72;
  border-color: #1cd1ae;
  color: #fff;
}
.action-item small {
  opacity: 0.7;
}

.log-list {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 11px;
  color: #9cb2c8;
  max-height: 120px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.log-list li {
  line-height: 1.4;
}
</style>
