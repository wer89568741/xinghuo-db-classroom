<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  History,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  UsersRound,
  Volume2,
  VolumeX,
  X,
} from '@lucide/vue'
import { FICTIONAL_CLASSES, HOST_LESSONS, PEOPLE, type HostLessonTarget } from '../data/e01.ts'
import FirstLessonModule from '../components/FirstLessonModule.vue'
import CharacterAvatar from '../components/CharacterAvatar.vue'
import { usePreviewHost } from './hostStore.ts'

const h = usePreviewHost()

const hostLessonMeta = computed(() =>
  HOST_LESSONS.find((l) => l.id === h.activeLesson) ?? null,
)

const headerNumber = computed(() => (h.activeLesson === 'e01' ? '01' : hostLessonMeta.value?.number ?? '01'))
const headerHeading = computed(() =>
  h.activeLesson === 'e01' ? '入职与第一张工单' : hostLessonMeta.value?.title ?? '已有课次',
)

const classEvents = computed(() => h.events.filter((ev) => ev.classId === h.classId))

function handleKeydown(e: KeyboardEvent) {
  if (e.isComposing || e.repeat) return
  if (e.key === 'F8') {
    e.preventDefault()
    e.stopPropagation()
    h.togglePause()
    return
  }
  if (e.key === 'Escape') {
    if (h.panel) {
      e.preventDefault()
      h.panel = null
    } else if (h.paused) {
      e.preventDefault()
      h.togglePause()
    }
  }
}

function goHostLesson(lesson: HostLessonTarget) {
  h.onSwitchLesson({ lesson })
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown, true)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown, true)
})
</script>

<template>
  <div class="classroom p3-shell" :class="{ 'reduce-motion': h.reduced }">
    <header class="topbar" aria-label="教师控制台（模拟宿主）">
      <div class="brand">
        <span class="p3-brand-mark" aria-hidden="true"></span>
        星火数科
        <span class="p3-preview-tag">AG02 离线预览</span>
      </div>

      <div class="divider"></div>

      <button
        type="button"
        class="nav-btn lesson-trigger"
        data-testid="lessons-btn"
        @click="h.panel = 'lessons'"
      >
        <BookOpen />第 {{ headerNumber }} 次课<ChevronDown class="down" />
      </button>
      <span class="lesson-name">{{ headerHeading }}</span>

      <div class="top-actions">
        <button
          type="button"
          class="nav-btn group-trigger"
          data-testid="classes-btn"
          @click="h.panel = 'classes'"
        >
          <UsersRound />{{ h.classId }} 班<ChevronDown class="down" />
        </button>

        <div class="divider"></div>

        <button
          type="button"
          class="icon-btn history-btn"
          title="本班交接记录与宿主事件"
          aria-label="本班交接记录与宿主事件"
          data-testid="history-btn"
          @click="h.panel = 'history'"
        >
          <History />
          <span v-if="h.e01State.receipts.length" class="has-record"></span>
        </button>

        <button
          type="button"
          class="icon-btn sound-btn"
          :class="{ selected: h.muted }"
          :title="h.muted ? '当前静音（点击开启提示音）' : '静音'"
          :aria-label="h.muted ? '开启提示音' : '静音'"
          :aria-pressed="h.muted"
          data-testid="mute-btn"
          @click="h.toggleMute"
        >
          <VolumeX v-if="h.muted" />
          <Volume2 v-else />
        </button>

        <button
          type="button"
          class="icon-btn pause-btn"
          :class="{ selected: h.paused }"
          :title="h.paused ? '继续课堂 (F8)' : '暂停课堂 (F8)'"
          :aria-label="h.paused ? '继续课堂' : '暂停课堂'"
          :aria-pressed="h.paused"
          data-testid="pause-btn"
          @click="h.togglePause"
        >
          <Play v-if="h.paused" />
          <Pause v-else />
        </button>

        <button
          type="button"
          class="icon-btn"
          title="课堂设置"
          aria-label="课堂设置"
          data-testid="settings-btn"
          @click="h.panel = 'settings'"
        >
          <Settings2 />
        </button>
      </div>
    </header>

    <main class="p3-main" :inert="h.paused">
      <FirstLessonModule
        v-if="h.activeLesson === 'e01'"
        :class-id="h.classId"
        :class-label="h.activeClassLabel"
        :hero="h.hero"
        :paused="h.paused"
        :muted="h.muted"
        :reduced="h.reduced"
        :state="h.e01State"
        :external-scene-version="h.sceneVersion"
        @update:state="h.updateE01State"
        @select-hero="h.onSelectHero"
        @enter-computer="h.onEnterComputer"
        @leave-computer="h.onLeaveComputer"
        @switch-lesson="h.onSwitchLesson"
        @teacher-confirm="h.onTeacherConfirm"
        @notify="h.notify"
      />

      <!-- Simulated host handoff screen for existing 0.2.0 lessons (E09/E10/E12/E17) -->
      <section v-else class="p3-host-handoff" data-testid="host-lesson-handoff">
        <div class="p3-card p3-handoff-stub">
          <span class="p3-k-badge">交还主程序宿主处理 · 保持 0.2.0 不变</span>
          <h1>第 {{ hostLessonMeta?.number }} 次课 · {{ hostLessonMeta?.title }}</h1>
          <p class="p3-muted">{{ hostLessonMeta?.summary }}</p>
          <p>
            当前为第三阶段 AG02 独立离线预览。现有 E09、E10、E12、E17 的 SQL 沙盒、存档结构与 0.2.0 课包完全交由主程序宿主渲染，本模块只发出
            <code>switch-lesson({ lesson: '{{ h.activeLesson }}' })</code> 事件。
          </p>
          <div class="p3-stub-meta">
            <span>当前虚构班：<strong>{{ h.classId }} 班</strong></span>
            <span>本班主角：<strong>{{ h.hero ? `${PEOPLE[h.hero].name}（${PEOPLE[h.hero].seat} 桌）` : '尚未选定' }}</strong></span>
            <span>E01 草稿状态：<strong>已保留（返回后自动刷新 OfficeStage 的 sceneKey）</strong></span>
          </div>
          <div class="p3-stub-actions">
            <button
              type="button"
              class="primary large"
              data-testid="return-e01-btn"
              @click="h.returnToE01"
            >
              <ArrowLeft />返回第 01 次课（E01）
            </button>
          </div>
        </div>
      </section>
    </main>

    <!-- Pause Overlay -->
    <div v-if="h.paused" class="pause-overlay" data-testid="pause-overlay" role="dialog" aria-label="课堂暂停">
      <div class="pause-control">
        <Pause />
        <span>课堂暂停中（{{ h.classId }} 班现场已冻结，可切班或切课）</span>
        <button type="button" class="primary" data-testid="resume-btn" @click="h.togglePause">
          <Play />继续课堂
        </button>
      </div>
    </div>

    <!-- Toast Notification -->
    <div v-if="h.toast" class="toast" role="status" data-testid="host-toast">
      <CheckCheck />{{ h.toast }}
    </div>

    <!-- Modal Panels (Lessons / Classes / History / Settings) -->
    <div
      v-if="h.panel"
      class="p3-modal-backdrop"
      role="dialog"
      aria-modal="true"
      :data-testid="'panel-' + h.panel"
      @click.self="h.panel = null"
    >
      <div class="p3-modal-card p3-host-panel">
        <header class="p3-modal-head">
          <h3>
            {{
              h.panel === 'lessons'
                ? '选择课次'
                : h.panel === 'classes'
                  ? '切换虚构班级（隔离测试）'
                  : h.panel === 'history'
                    ? `${h.classId} 班交接记录与宿主事件`
                    : '课堂设置（离线预览）'
            }}
          </h3>
          <button type="button" class="icon-btn" aria-label="关闭面板" @click="h.panel = null"><X /></button>
        </header>

        <section v-if="h.panel === 'lessons'" class="p3-panel-body">
          <p class="p3-muted">数据库原理与应用 · {{ h.activeClassLabel }}</p>
          <button type="button" class="entry" data-testid="lesson-opt-e01" @click="h.returnToE01">
            <BookOpen />
            <span>第 01 次课 · 双主角序章与工单 01<small>回到首课当前进度</small></span>
            <ChevronRight />
          </button>
          <button type="button" class="entry" data-testid="lesson-opt-paper" @click="h.jumpDirectToPaper">
            <FileSpreadsheet />
            <span>直进工单 01 纸单工作区<small>新班先确认主角，已有班直接进入主角电脑</small></span>
            <ChevronRight />
          </button>
          <div class="p3-panel-divider">以下课次发出 switch-lesson 交还宿主（0.2.0）</div>
          <button
            v-for="item in HOST_LESSONS"
            :key="item.id"
            type="button"
            class="entry"
            :data-testid="'lesson-opt-' + item.id"
            @click="goHostLesson(item.id)"
          >
            <Sparkles />
            <span>第 {{ item.number }} 次课 · {{ item.title }}<small>{{ item.summary }}</small></span>
            <ChevronRight />
          </button>
        </section>

        <section v-else-if="h.panel === 'classes'" class="p3-panel-body">
          <p class="p3-muted">预览内置 4 个虚构班级，各自独立保存主角、序章进度、附件展开状态、圈选证据、三问与交接记录，互不串稿，也不读写主程序 SQLite 存档。</p>
          <div class="p3-class-grid">
            <button
              v-for="cid in FICTIONAL_CLASSES"
              :key="cid"
              type="button"
              class="p3-class-btn"
              :aria-pressed="cid === h.classId"
              :data-testid="'switch-class-' + cid"
              @click="h.switchClass(cid)"
            >
              <strong>{{ cid }} 班</strong>
              <small>
                {{
                  h.buckets[cid].hero
                    ? `${PEOPLE[h.buckets[cid].hero!].name} · ${PEOPLE[h.buckets[cid].hero!].seat} 桌`
                    : '未选角'
                }}
              </small>
              <Check v-if="cid === h.classId" />
            </button>
          </div>
        </section>

        <section v-else-if="h.panel === 'history'" class="p3-panel-body">
          <div class="p3-history-block">
            <strong>本班许岚交接记录（{{ h.e01State.receipts.length }}）</strong>
            <p v-if="!h.e01State.receipts.length" class="p3-muted">本班暂无已确认的交接记录。</p>
            <ul v-else class="p3-receipt-list">
              <li v-for="r in h.e01State.receipts" :key="r.id">
                <div>
                  <strong>#{{ r.id }} · {{ r.status === 'complete' ? '已完成三问交接' : '未完成项保留收课' }}</strong>
                  <span>{{ PEOPLE[r.hero].name }}（{{ r.seat }} 桌）· 圈选 {{ r.circledEvidenceIds.length }} 项 · 待补 {{ r.pendingItems.length }} 项</span>
                </div>
              </li>
            </ul>
          </div>

          <div class="p3-history-block">
            <strong>组件发出的宿主事件（{{ classEvents.length }}）</strong>
            <p v-if="!classEvents.length" class="p3-muted">尚无事件。</p>
            <ul v-else class="p3-event-list" data-testid="host-event-log">
              <li v-for="ev in classEvents" :key="ev.id">
                <code>{{ ev.type }}</code>
                <span>{{ ev.summary }}</span>
                <small>{{ ev.at }}</small>
              </li>
            </ul>
          </div>
        </section>

        <section v-else-if="h.panel === 'settings'" class="p3-panel-body">
          <div class="p3-setting-row">
            <div>
              <strong>静音模式（默认开启）</strong>
              <small>关闭本机提示音，全部剧情与工单均可靠字幕独立完成。</small>
            </div>
            <button
              type="button"
              role="switch"
              class="switch"
              :aria-checked="h.muted"
              aria-label="静音模式"
              data-testid="setting-mute-switch"
              @click="h.toggleMute"
            >
              <i></i>
            </button>
          </div>

          <div class="p3-setting-row">
            <div>
              <strong>减少动态效果</strong>
              <small>同步传入 OfficeStage 的 reduced 属性，关闭界面过渡动画。</small>
            </div>
            <button
              type="button"
              role="switch"
              class="switch"
              :aria-checked="h.reduced"
              aria-label="减少动态效果"
              data-testid="setting-reduced-switch"
              @click="h.toggleReduced"
            >
              <i></i>
            </button>
          </div>

          <div class="p3-panel-divider">本班视角（切换不改写既有纸单记录）</div>
          <div class="p3-mini-heroes">
            <button
              v-for="role in (['chen', 'tang'] as const)"
              :key="role"
              type="button"
              class="p3-mini-hero-btn"
              :aria-pressed="h.hero === role"
              :data-testid="'settings-hero-' + role"
              @click="h.switchHeroFromSettings(role)"
            >
              <CharacterAvatar :who="role" size="sm" />
              <span>{{ PEOPLE[role].name }} · {{ PEOPLE[role].seat }} 桌</span>
              <Check v-if="h.hero === role" />
            </button>
          </div>

          <button
            type="button"
            class="entry"
            data-testid="settings-rewatch-btn"
            @click="h.rewatchFromSettings"
          >
            <RotateCcw />
            <span>重看双主角序章<small>不重置当前工单批注、判断与交接记录</small></span>
            <ChevronRight />
          </button>

          <p class="p3-footnote">
            快捷键：F8 暂停/继续课堂 · Esc 关闭面板或解除暂停 · 全程完全离线运行，无云端服务。
          </p>
        </section>
      </div>
    </div>
  </div>
</template>
