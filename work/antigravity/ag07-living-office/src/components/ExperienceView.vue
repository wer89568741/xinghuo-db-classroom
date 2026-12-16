<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import LivingOfficeCanvas from './LivingOfficeCanvas.vue'
import type { LoadedAssets } from '../assets/assetLoader'
import type { LivingOfficeEngine } from '../behavior/officeEngine'
import { CHARACTER_META, type CharacterId } from '../navigation/officeMap'
import { PRESET_LESSON_24_LU_LEAVE, PRESET_NORMAL_OFFICE } from '../api/officeApi'

const props = defineProps<{
  engine: LivingOfficeEngine
  assets: LoadedAssets
}>()

const canvasComp = ref<InstanceType<typeof LivingOfficeCanvas> | null>(null)
const showLeaveNote = ref(false)
const computerOverlay = ref<{ open: boolean; hero: 'chen' | 'tang' }>({ open: false, hero: 'chen' })

const activeTalkerMeta = computed(() => {
  const id = props.engine.state.activeTalker
  if (!id) return null
  return {
    id,
    meta: CHARACTER_META[id],
    actor: props.engine.state.actors[id],
  }
})

const TALK_GREETINGS: Record<CharacterId, string> = {
  chen: '嗯？怎么啦？我刚把这段脚本跑通，要一起核对一下吗？',
  tang: '找我吗？我刚记完笔记，需要一起看看工单细节吗？',
  lu: '先别急，把现象和刚才跑出来的结果放一起看看。',
  su: '有情况？边界数据先留好现场，我马上帮你复现。',
  xu: '刚好有空，说一下你现在的进展和还需要确认的点。',
}

function onColleagueClick(id: CharacterId): void {
  showLeaveNote.value = false
  props.engine.clickColleague(id)
}

function onMonitorClick(hero: 'chen' | 'tang'): void {
  showLeaveNote.value = false
  if (props.engine.state.activeTalker) props.engine.resumeColleague()
  // Pause office animation cleanly while inside virtual computer (saves CPU/GPU!)
  props.engine.setBackgroundPaused(true)
  computerOverlay.value = { open: true, hero }
}

function closeComputer(): void {
  computerOverlay.value = { open: false, hero: computerOverlay.value.hero }
  props.engine.setBackgroundPaused(false)
}

function onLeaveNoteClick(): void {
  if (props.engine.state.activeTalker) props.engine.resumeColleague()
  showLeaveNote.value = !showLeaveNote.value
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'F7') {
    e.preventDefault()
    props.engine.setQuietMode(!props.engine.state.teacher.quietMode)
  } else if (e.key === 'F8') {
    e.preventDefault()
    props.engine.setFullPaused(!props.engine.state.teacher.fullPaused)
  } else if (e.key === 'Escape') {
    if (computerOverlay.value.open) {
      closeComputer()
    } else if (showLeaveNote.value) {
      showLeaveNote.value = false
    } else if (props.engine.state.activeTalker) {
      props.engine.resumeColleague()
    }
  }
}

function onVisibilityChange(): void {
  if (!computerOverlay.value.open) {
    props.engine.setBackgroundPaused(document.hidden)
  }
}

onMounted(() => {
  // Support URL param `?lesson=e24` or `?hero=tang` for clean course embedding without any debug UI!
  const params = new URLSearchParams(window.location.search)
  const lesson = params.get('lesson')
  const heroParam = params.get('hero')
  const basePreset = lesson === 'e24' ? { ...PRESET_LESSON_24_LU_LEAVE } : { ...PRESET_NORMAL_OFFICE }
  if (heroParam === 'tang' || heroParam === 'chen') {
    basePreset.hero = heroParam
    basePreset.ticketPinned = [heroParam]
    basePreset.canLeaveSeat = basePreset.onDuty.filter((id) => id !== heroParam)
  }
  props.engine.applyCourseConfig(basePreset)

  window.addEventListener('keydown', onKeyDown)
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <main class="experience-root" data-testid="experience-mode">
    <LivingOfficeCanvas
      ref="canvasComp"
      :engine="engine"
      :assets="assets"
      @colleague-click="onColleagueClick"
      @monitor-click="onMonitorClick"
      @leave-note-click="onLeaveNoteClick"
    />

    <!-- Restrained F7 / F8 teacher status badge (only visible when active) -->
    <div v-if="engine.state.teacher.fullPaused" class="status-pill paused" data-testid="paused-badge">
      已暂停（F8 恢复）
    </div>
    <div v-else-if="engine.state.teacher.quietMode" class="status-pill quiet" data-testid="quiet-badge">
      安静模式（F7 解除）
    </div>

    <!-- Subtle non-blocking colleague greeting card when user clicks a colleague -->
    <Transition name="fade-up">
      <div v-if="activeTalkerMeta" class="talk-card" data-testid="talk-card">
        <div class="talk-head">
          <strong>{{ activeTalkerMeta.meta.name }}</strong>
          <span>{{ activeTalkerMeta.meta.role }}</span>
          <button type="button" class="talk-close" @click="engine.resumeColleague()">结束交谈</button>
        </div>
        <p>{{ TALK_GREETINGS[activeTalkerMeta.id] }}</p>
      </div>
    </Transition>

    <!-- Lesson 24 Lu Gong sticky note modal -->
    <Transition name="fade-up">
      <article
        v-if="showLeaveNote && engine.state.config.leaveNotes?.lu"
        class="leave-note-card"
        data-testid="leave-note-card"
      >
        <button type="button" class="note-close" aria-label="关闭便签" @click="showLeaveNote = false">×</button>
        <h3>{{ engine.state.config.leaveNotes.lu.title }}</h3>
        <p v-for="(line, i) in engine.state.config.leaveNotes.lu.lines" :key="i">{{ line }}</p>
        <small>{{ engine.state.config.leaveNotes.lu.sign }}</small>
      </article>
    </Transition>

    <!-- Computer zoom hook placeholder (proves clean integration hook & background animation pause!) -->
    <Transition name="zoom-pc">
      <section v-if="computerOverlay.open" class="pc-hook-overlay" data-testid="computer-overlay">
        <div class="pc-window">
          <header class="pc-bar">
            <span>星火数科虚拟办公电脑 · {{ CHARACTER_META[computerOverlay.hero].name }} 的工位（接入预留接口）</span>
            <button type="button" class="pc-back" @click="closeComputer">返回办公室（Esc）</button>
          </header>
          <div class="pc-body">
            <div class="pc-badge">办公室动画已自动休眠，不占用前台性能</div>
            <h2>已成功触发主角显示器推镜接入点</h2>
            <p>
              正式整合时，此处直接对接 Windows 11 虚拟办公电脑与网页 SSMS（支持 E01–E24 全部数据库课程及其他专业课程复用）。
            </p>
            <button type="button" class="pc-return-btn" @click="closeComputer">返回动态办公室</button>
          </div>
        </div>
      </section>
    </Transition>
  </main>
</template>

<style scoped>
.experience-root {
  position: fixed;
  inset: 0;
  background: #e4e8e3;
  overflow: hidden;
  font-family: 'Microsoft YaHei UI', 'PingFang SC', sans-serif;
}

.status-pill {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 16px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  box-shadow: 0 4px 16px rgba(15, 28, 42, 0.22);
  pointer-events: none;
  z-index: 20;
}
.status-pill.paused {
  background: rgba(192, 66, 54, 0.92);
}
.status-pill.quiet {
  background: rgba(24, 96, 86, 0.92);
}

.talk-card {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  width: min(560px, calc(100vw - 32px));
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid rgba(30, 56, 78, 0.14);
  border-radius: 14px;
  padding: 14px 18px;
  box-shadow: 0 12px 32px rgba(20, 36, 52, 0.18);
  z-index: 30;
}
.talk-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}
.talk-head strong {
  font-size: 15px;
  color: #16293d;
}
.talk-head span {
  font-size: 12px;
  color: #5b7085;
}
.talk-close {
  margin-left: auto;
  border: 1px solid #d4dde6;
  background: #f5f8fb;
  color: #2c4359;
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}
.talk-close:hover {
  background: #e9f0f7;
}
.talk-card p {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
  color: #2a3d52;
}

.leave-note-card {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: min(360px, calc(100vw - 32px));
  background: #fff8bc;
  border: 1px solid #e1cb5b;
  border-radius: 12px;
  padding: 20px 22px;
  color: #4f3d04;
  box-shadow: 0 14px 36px rgba(42, 34, 8, 0.22);
  z-index: 35;
}
.leave-note-card h3 {
  margin: 0 0 10px;
  font-size: 17px;
}
.leave-note-card p {
  margin: 0 0 8px;
  font-size: 14px;
  line-height: 1.6;
}
.leave-note-card small {
  display: block;
  text-align: right;
  font-weight: 600;
  margin-top: 8px;
}
.note-close {
  position: absolute;
  right: 12px;
  top: 10px;
  border: none;
  background: transparent;
  font-size: 20px;
  color: #7c6210;
  cursor: pointer;
}

.pc-hook-overlay {
  position: fixed;
  inset: 0;
  background: rgba(17, 29, 43, 0.72);
  backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  z-index: 40;
}
.pc-window {
  width: min(760px, calc(100vw - 40px));
  background: #f5faf8;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.36);
}
.pc-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 18px;
  background: #14374a;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
}
.pc-back {
  border: 1px solid rgba(255, 255, 255, 0.3);
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  border-radius: 7px;
  padding: 5px 12px;
  font-size: 12px;
  cursor: pointer;
}
.pc-body {
  padding: 36px 32px;
  text-align: center;
  color: #1e3347;
}
.pc-badge {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 999px;
  background: #d9f3e7;
  color: #0e6650;
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 14px;
}
.pc-body h2 {
  margin: 0 0 10px;
  font-size: 20px;
}
.pc-body p {
  margin: 0 auto 24px;
  max-width: 520px;
  font-size: 14px;
  line-height: 1.65;
  color: #4f6478;
}
.pc-return-btn {
  border: none;
  background: #0d7a64;
  color: #fff;
  border-radius: 9px;
  padding: 10px 22px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.fade-up-enter-active,
.fade-up-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.fade-up-enter-from,
.fade-up-leave-to {
  opacity: 0;
  transform: translate(-50%, 10px);
}
.zoom-pc-enter-active,
.zoom-pc-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.zoom-pc-enter-from,
.zoom-pc-leave-to {
  opacity: 0;
  transform: scale(0.94);
}
</style>
