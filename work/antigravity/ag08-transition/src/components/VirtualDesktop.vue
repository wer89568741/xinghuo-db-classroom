<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import type { HeroId } from '../core/types'
import xiangjiangWall from '../assets/office/xiangjiang.png'
import sparkLogo from '../assets/office/spark.svg'
import avatarChen from '../assets/office/avatar-chen.jpg'
import avatarTang from '../assets/office/avatar-tang.jpg'
import avatarXu from '../assets/office/avatar-xu.jpg'
import avatarSu from '../assets/office/avatar-su.jpg'

/**
 * Lightweight Interactive Windows 11 Virtual PC Test Desktop (AG08).
 * - Preserves 100% of window positions, open dialogs, SQL drafts, restore selections, and notes
 *   across unlimited Office <-> Desktop transitions because the host keeps a single live instance.
 * - Styled consistently with AG06 Win11 + Xiangjiang wallpaper + StarSpark brand language.
 * - Designed to be cleanly swapped out for AG06's formal Virtual Desktop component via `<slot name="desktop">`.
 */
const props = defineProps<{
  hero: HeroId
  interactive: boolean
  quietMode?: boolean
  dramaMode?: boolean
}>()

const emit = defineEmits<{
  exitDesktop: []
}>()

type AppId = 'ssms' | 'restore' | 'chat' | 'notes'

interface WinState {
  id: AppId
  title: string
  open: boolean
  minimized: boolean
  x: number
  y: number
  w: number
  h: number
  z: number
}

const heroName = computed(() => (props.hero === 'chen' ? '陈一航' : '唐悦'))
const heroSeat = computed(() => (props.hero === 'chen' ? 'A 工位 · 研发一组' : 'B 工位 · 研发一组'))
const heroAvatar = computed(() => (props.hero === 'chen' ? avatarChen : avatarTang))

const zCounter = ref(10)
const activeWin = ref<AppId>('ssms')

const windows = reactive<Record<AppId, WinState>>({
  ssms: {
    id: 'ssms',
    title: 'SQLQuery1.sql - XINGHUO\\SQLEXPRESS (XiangNong_Lab) - SSMS (教学模拟)',
    open: true,
    minimized: false,
    x: 9,
    y: 5,
    w: 56,
    h: 74,
    z: 10,
  },
  restore: {
    id: 'restore',
    title: '还原数据库 - XiangNong_Lab_Time',
    open: false,
    minimized: false,
    x: 24,
    y: 12,
    w: 44,
    h: 64,
    z: 9,
  },
  chat: {
    id: 'chat',
    title: '星火工作群 · 湘农鲜达研发一组',
    open: true,
    minimized: false,
    x: 67,
    y: 9,
    w: 29,
    h: 68,
    z: 8,
  },
  notes: {
    id: 'notes',
    title: '值班交接便签 - 陆工休假.txt',
    open: false,
    minimized: false,
    x: 16,
    y: 18,
    w: 38,
    h: 52,
    z: 7,
  },
})

// Persistent working states (preserved when exiting to office & re-entering!)
const sqlDraft = ref(
  `-- 第24课：备份恢复与安全管理（教学模拟）\nUSE XiangNong_Lab;\nGO\nSELECT ProductID, Name, Price, Stock\nFROM dbo.Product\nORDER BY ProductID;\n`,
)
const sqlRanCount = ref(0)
const sqlRows = ref([
  { id: 'P01', name: '黔阳冰糖橙 (5斤礼盒)', price: '48.00', stock: 120, alert: false },
  { id: 'P02', name: '麻阳红心猕猴桃', price: '36.00', stock: 85, alert: false },
  { id: 'P03', name: '炎陵高山黄桃', price: '58.00', stock: 64, alert: false },
])
const sqlMessage = ref('就绪：按执行按钮或 Ctrl+Enter 运行测试查询（支持离开电脑后继续保留草稿）。')

const restoreTarget = ref('XiangNong_Lab_Time')
const restorePoint = ref('2026-12-15 10:18:00（改价事故前 15 秒）')
const restoreWithNoRecovery = ref(false)
const restoreDeviceChecked = reactive({
  full: true,
  diff: true,
  log1: true,
  log2: true,
})
const restoreStatus = ref('已勾选完整 + 差异 + 日志链，待确认另库还原。')

const noteText = ref(
  '1. 陆工今天休假，先确认完整备份与差异备份文件大小。\n2. 严禁直接覆盖原库，统一另库还原为 _Full / _Diff / _Time。\n3. 核对 Product 表价格恢复正常后再回复岚姐与苏师姐。',
)

const chatInput = ref('')
const chatMessages = ref([
  {
    sender: '研发主管 · 许岚',
    avatar: avatarXu,
    time: '09:42',
    text: '陆工今天休假，按值班手册先把 XiangNong_Lab 的完整备份和差异备份演练做完。',
    urgent: false,
  },
  {
    sender: '测试师姐 · 苏瑾',
    avatar: avatarSu,
    time: '10:19',
    text: '刚监控到测试库价格异常变成 1.00 元！快打开“还原数据库”做时间点恢复。',
    urgent: true,
  },
])

function focusWin(id: AppId) {
  zCounter.value += 1
  windows[id].z = zCounter.value
  windows[id].open = true
  windows[id].minimized = false
  activeWin.value = id
}

function toggleMinimize(id: AppId) {
  windows[id].minimized = !windows[id].minimized
  if (!windows[id].minimized) focusWin(id)
}

function closeWin(id: AppId) {
  windows[id].open = false
}

function runSql() {
  sqlRanCount.value += 1
  const text = sqlDraft.value.toLowerCase()
  if (text.includes('set price = 1') || text.includes('price=1')) {
    sqlRows.value = sqlRows.value.map((r) => ({ ...r, price: '1.00', alert: true }))
    sqlMessage.value = `(3 行受影响) 警告：未带 WHERE 条件导致全店商品价格变成 1.00 元！请用还原窗口恢复。`
  } else if (text.includes('restore')) {
    sqlRows.value = [
      { id: 'P01', name: '黔阳冰糖橙 (5斤礼盒)', price: '48.00', stock: 120, alert: false },
      { id: 'P02', name: '麻阳红心猕猴桃', price: '36.00', stock: 85, alert: false },
      { id: 'P03', name: '炎陵高山黄桃', price: '58.00', stock: 64, alert: false },
    ]
    sqlMessage.value = `第 ${sqlRanCount.value} 次执行完成：已模拟按时间点恢复商品原价（教学模拟）。`
  } else {
    sqlMessage.value = `第 ${sqlRanCount.value} 次执行成功：返回 ${sqlRows.value.length} 行（00:00:00.012 · 教学模拟）。`
  }
}

function simulateRestore() {
  sqlRows.value = [
    { id: 'P01', name: '黔阳冰糖橙 (5斤礼盒)', price: '48.00', stock: 120, alert: false },
    { id: 'P02', name: '麻阳红心猕猴桃', price: '36.00', stock: 85, alert: false },
    { id: 'P03', name: '炎陵高山黄桃', price: '58.00', stock: 64, alert: false },
  ]
  restoreStatus.value = `已完成模拟还原到 ${restoreTarget.value}（${restorePoint.value}），商品价格已恢复。`
}

function sendChat() {
  const txt = chatInput.value.trim()
  if (!txt) return
  chatMessages.value.push({
    sender: `${heroName.value}（我）`,
    avatar: heroAvatar.value,
    time: clockText.value.slice(0, 5),
    text: txt,
    urgent: false,
  })
  chatInput.value = ''
}

// Smooth window dragging inside percentage coordinate space (adapts to any viewport size!)
let dragState: {
  id: AppId
  startX: number
  startY: number
  origX: number
  origY: number
  areaW: number
  areaH: number
} | null = null

const desktopAreaRef = ref<HTMLElement | null>(null)

function onTitlePointerDown(id: AppId, e: PointerEvent) {
  if (!props.interactive) return
  if ((e.target as HTMLElement).closest('button')) return
  focusWin(id)
  const area = desktopAreaRef.value
  if (!area) return
  const rect = area.getBoundingClientRect()
  dragState = {
    id,
    startX: e.clientX,
    startY: e.clientY,
    origX: windows[id].x,
    origY: windows[id].y,
    areaW: Math.max(1, rect.width),
    areaH: Math.max(1, rect.height),
  }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
}

function onPointerMove(e: PointerEvent) {
  if (!dragState) return
  const dxPct = ((e.clientX - dragState.startX) / dragState.areaW) * 100
  const dyPct = ((e.clientY - dragState.startY) / dragState.areaH) * 100
  const win = windows[dragState.id]
  win.x = Math.max(0, Math.min(100 - win.w, dragState.origX + dxPct))
  win.y = Math.max(0, Math.min(92 - win.h, dragState.origY + dyPct))
}

function onPointerUp() {
  dragState = null
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
}

// Clock display
const clockText = ref('10:20')
const dateText = ref('2026/12/15')
let clockTimer = 0
function updateClock() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  clockText.value = `${p(d.getHours())}:${p(d.getMinutes())}`
  dateText.value = `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`
}

onMounted(() => {
  updateClock()
  clockTimer = window.setInterval(updateClock, 15000)
})
onBeforeUnmount(() => {
  clearInterval(clockTimer)
  onPointerUp()
})

// Expose test helpers so automated checks and host integration can inspect live state
defineExpose({
  openApp: focusWin,
  getStateSnapshot: () => ({
    sqlDraft: sqlDraft.value,
    restoreOpen: windows.restore.open && !windows.restore.minimized,
    ssmsPos: { x: windows.ssms.x, y: windows.ssms.y },
    noteText: noteText.value,
  }),
})
</script>

<template>
  <div
    class="ag08-win11"
    :class="{ 'is-passive': !interactive, 'is-drama': dramaMode }"
    :data-hero="hero"
    data-testid="virtual-desktop"
  >
    <!-- Desktop Area -->
    <div
      ref="desktopAreaRef"
      class="win11-area"
      :style="{ backgroundImage: `url(${xiangjiangWall})` }"
    >
      <!-- Top-Right StarSpark Watermark -->
      <div class="win11-brand">
        <img :src="sparkLogo" alt="" draggable="false" />
        <div class="win11-brand-text">
          <strong>星火数科</strong>
          <span>{{ heroName }} · {{ heroSeat }}</span>
        </div>
      </div>

      <!-- Left Desktop Icons -->
      <div class="win11-icons">
        <button type="button" class="desk-icon" data-testid="icon-ssms" @click="focusWin('ssms')">
          <span class="ico-badge ico-sql">SQL</span>
          <span>SSMS 20</span>
        </button>
        <button type="button" class="desk-icon" data-testid="icon-restore" @click="focusWin('restore')">
          <span class="ico-badge ico-restore">↺</span>
          <span>还原数据库</span>
        </button>
        <button type="button" class="desk-icon" data-testid="icon-chat" @click="focusWin('chat')">
          <span class="ico-badge ico-chat">群</span>
          <span>星火工作群</span>
          <em v-if="!quietMode" class="red-dot">1</em>
        </button>
        <button type="button" class="desk-icon" data-testid="icon-notes" @click="focusWin('notes')">
          <span class="ico-badge ico-note">记</span>
          <span>值班便签</span>
        </button>
      </div>

      <!-- Window 1: SSMS Light Editor -->
      <section
        v-if="windows.ssms.open && !windows.ssms.minimized"
        class="win11-frame"
        :class="{ 'is-active': activeWin === 'ssms' }"
        :style="{
          left: `${windows.ssms.x}%`,
          top: `${windows.ssms.y}%`,
          width: `${windows.ssms.w}%`,
          height: `${windows.ssms.h}%`,
          zIndex: windows.ssms.z,
        }"
        data-testid="win-ssms"
        @pointerdown="focusWin('ssms')"
      >
        <header class="win-titlebar" @pointerdown="onTitlePointerDown('ssms', $event)">
          <span class="win-pill sql">SSMS</span>
          <strong>{{ windows.ssms.title }}</strong>
          <div class="win-btns">
            <button type="button" aria-label="最小化" @click.stop="toggleMinimize('ssms')">─</button>
            <button type="button" class="close" aria-label="关闭" @click.stop="closeWin('ssms')">✕</button>
          </div>
        </header>
        <div class="ssms-toolbar">
          <button type="button" class="btn-run" data-testid="ssms-run-btn" @click="runSql">▶ 执行 (F5)</button>
          <button type="button" class="btn-sub" data-testid="ssms-open-restore" @click="focusWin('restore')">
            ↺ 还原数据库窗口
          </button>
          <span class="db-pill">XiangNong_Lab</span>
          <span class="sim-tag">测试桌面 · 教学模拟</span>
        </div>
        <div class="ssms-body">
          <textarea
            v-model="sqlDraft"
            class="sql-editor"
            spellcheck="false"
            data-testid="ssms-editor"
            @keydown.ctrl.enter.prevent="runSql"
          />
          <div class="sql-results">
            <div class="sql-msg">{{ sqlMessage }}</div>
            <table>
              <thead>
                <tr>
                  <th>ProductID</th>
                  <th>Name</th>
                  <th>Price</th>
                  <th>Stock</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in sqlRows" :key="row.id" :class="{ 'is-alert': row.alert }">
                  <td>{{ row.id }}</td>
                  <td>{{ row.name }}</td>
                  <td>¥{{ row.price }}</td>
                  <td>{{ row.stock }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Window 2: Restore Database Dialog -->
      <section
        v-if="windows.restore.open && !windows.restore.minimized"
        class="win11-frame"
        :class="{ 'is-active': activeWin === 'restore' }"
        :style="{
          left: `${windows.restore.x}%`,
          top: `${windows.restore.y}%`,
          width: `${windows.restore.w}%`,
          height: `${windows.restore.h}%`,
          zIndex: windows.restore.z,
        }"
        data-testid="win-restore"
        @pointerdown="focusWin('restore')"
      >
        <header class="win-titlebar" @pointerdown="onTitlePointerDown('restore', $event)">
          <span class="win-pill restore">还原</span>
          <strong>{{ windows.restore.title }}</strong>
          <div class="win-btns">
            <button type="button" aria-label="最小化" @click.stop="toggleMinimize('restore')">─</button>
            <button type="button" class="close" aria-label="关闭" @click.stop="closeWin('restore')">✕</button>
          </div>
        </header>
        <div class="restore-body">
          <div class="field-row">
            <label>目标数据库：</label>
            <input v-model="restoreTarget" type="text" data-testid="restore-target-input" />
          </div>
          <div class="field-row">
            <label>恢复时间点：</label>
            <input v-model="restorePoint" type="text" />
          </div>
          <div class="backup-list">
            <div class="backup-head">要还原的备份集（设备文件链）：</div>
            <label><input v-model="restoreDeviceChecked.full" type="checkbox" /> XiangNong_Lab.bak（完整备份 · 09:30）</label>
            <label><input v-model="restoreDeviceChecked.diff" type="checkbox" /> XiangNong_Lab_diff.bak（差异备份 · 10:05）</label>
            <label><input v-model="restoreDeviceChecked.log1" type="checkbox" /> XiangNong_Lab_Log1.trn（日志 1 · 10:15）</label>
            <label><input v-model="restoreDeviceChecked.log2" type="checkbox" /> XiangNong_Lab_Log2.trn（日志 2 · STOPAT 10:18）</label>
          </div>
          <label class="chk-inline">
            <input v-model="restoreWithNoRecovery" type="checkbox" /> 保持 RESTORING 状态（NORECOVERY）
          </label>
          <div class="restore-status">{{ restoreStatus }}</div>
          <div class="restore-actions">
            <button type="button" class="btn-primary" @click="simulateRestore">确定还原（模拟）</button>
            <button type="button" class="btn-sub" @click="closeWin('restore')">取消</button>
          </div>
        </div>
      </section>

      <!-- Window 3: StarSpark Group Chat -->
      <section
        v-if="windows.chat.open && !windows.chat.minimized"
        class="win11-frame"
        :class="{ 'is-active': activeWin === 'chat' }"
        :style="{
          left: `${windows.chat.x}%`,
          top: `${windows.chat.y}%`,
          width: `${windows.chat.w}%`,
          height: `${windows.chat.h}%`,
          zIndex: windows.chat.z,
        }"
        data-testid="win-chat"
        @pointerdown="focusWin('chat')"
      >
        <header class="win-titlebar" @pointerdown="onTitlePointerDown('chat', $event)">
          <span class="win-pill chat">IM</span>
          <strong>{{ windows.chat.title }}</strong>
          <div class="win-btns">
            <button type="button" aria-label="最小化" @click.stop="toggleMinimize('chat')">─</button>
            <button type="button" class="close" aria-label="关闭" @click.stop="closeWin('chat')">✕</button>
          </div>
        </header>
        <div class="chat-body">
          <div class="chat-list">
            <article v-for="(m, i) in chatMessages" :key="i" class="chat-item" :class="{ 'is-urgent': m.urgent }">
              <img :src="m.avatar" alt="" draggable="false" />
              <div>
                <div class="chat-meta"><b>{{ m.sender }}</b><span>{{ m.time }}</span></div>
                <p>{{ m.text }}</p>
              </div>
            </article>
          </div>
          <form class="chat-input" @submit.prevent="sendChat">
            <input v-model="chatInput" type="text" placeholder="向组内同步恢复进度..." />
            <button type="submit">发送</button>
          </form>
        </div>
      </section>

      <!-- Window 4: Shift Notes -->
      <section
        v-if="windows.notes.open && !windows.notes.minimized"
        class="win11-frame"
        :class="{ 'is-active': activeWin === 'notes' }"
        :style="{
          left: `${windows.notes.x}%`,
          top: `${windows.notes.y}%`,
          width: `${windows.notes.w}%`,
          height: `${windows.notes.h}%`,
          zIndex: windows.notes.z,
        }"
        data-testid="win-notes"
        @pointerdown="focusWin('notes')"
      >
        <header class="win-titlebar" @pointerdown="onTitlePointerDown('notes', $event)">
          <span class="win-pill note">便签</span>
          <strong>{{ windows.notes.title }}</strong>
          <div class="win-btns">
            <button type="button" aria-label="最小化" @click.stop="toggleMinimize('notes')">─</button>
            <button type="button" class="close" aria-label="关闭" @click.stop="closeWin('notes')">✕</button>
          </div>
        </header>
        <textarea v-model="noteText" class="notes-area" data-testid="notes-editor" />
      </section>
    </div>

    <!-- Win11 Centered Glass Taskbar -->
    <footer class="win11-taskbar">
      <div class="tb-left">
        <button
          type="button"
          class="tb-back-office"
          data-testid="btn-return-office"
          title="返回办公室 (Esc)"
          @click="emit('exitDesktop')"
        >
          <img :src="sparkLogo" alt="" draggable="false" />
          <span>返回办公室</span>
        </button>
      </div>

      <div class="tb-center">
        <button
          type="button"
          class="tb-app"
          :class="{ running: windows.ssms.open, front: activeWin === 'ssms' && !windows.ssms.minimized }"
          @click="focusWin('ssms')"
        >
          <span class="tb-ico sql">SQL</span>
        </button>
        <button
          type="button"
          class="tb-app"
          :class="{ running: windows.restore.open, front: activeWin === 'restore' && !windows.restore.minimized }"
          @click="focusWin('restore')"
        >
          <span class="tb-ico restore">↺</span>
        </button>
        <button
          type="button"
          class="tb-app"
          :class="{ running: windows.chat.open, front: activeWin === 'chat' && !windows.chat.minimized }"
          @click="focusWin('chat')"
        >
          <span class="tb-ico chat">群</span>
        </button>
        <button
          type="button"
          class="tb-app"
          :class="{ running: windows.notes.open, front: activeWin === 'notes' && !windows.notes.minimized }"
          @click="focusWin('notes')"
        >
          <span class="tb-ico note">记</span>
        </button>
      </div>

      <div class="tb-right">
        <div class="tb-user">
          <img :src="heroAvatar" alt="" draggable="false" />
          <span>{{ heroName }}</span>
        </div>
        <div class="tb-clock">
          <div>{{ clockText }}</div>
          <small>{{ dateText }}</small>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.ag08-win11 {
  position: relative;
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-rows: minmax(0, 1fr) 44px;
  font-family: "Segoe UI", "Microsoft YaHei UI", sans-serif;
  color: #162638;
  background: #062f5d;
  overflow: hidden;
  user-select: none;
}

.ag08-win11.is-passive {
  pointer-events: none;
}

.win11-area {
  position: relative;
  width: 100%;
  height: 100%;
  background-size: cover;
  background-position: center;
  overflow: hidden;
}

.win11-brand {
  position: absolute;
  top: 22px;
  right: 28px;
  display: flex;
  align-items: center;
  gap: 10px;
  color: #fff;
  text-shadow: 0 2px 10px rgba(0, 20, 48, 0.72);
  pointer-events: none;
}

.win11-brand img {
  width: 38px;
  height: 38px;
  filter: drop-shadow(0 3px 8px rgba(0, 0, 0, 0.35));
}

.win11-brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.win11-brand-text strong {
  font-size: 20px;
  letter-spacing: 0.08em;
}

.win11-brand-text span {
  font-size: 12px;
  opacity: 0.9;
}

.win11-icons {
  position: absolute;
  top: 16px;
  left: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  z-index: 2;
}

.desk-icon {
  position: relative;
  width: 78px;
  padding: 7px 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: #fff;
  font-size: 12px;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
  cursor: pointer;
}

.desk-icon:hover {
  background: rgba(215, 236, 255, 0.22);
  border-color: rgba(255, 255, 255, 0.32);
}

.ico-badge {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 13px;
  color: #fff;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
}

.ico-sql { background: linear-gradient(135deg, #2563eb, #1e40af); }
.ico-restore { background: linear-gradient(135deg, #0d9488, #0f766e); font-size: 18px; }
.ico-chat { background: linear-gradient(135deg, #ea580c, #c2410c); }
.ico-note { background: linear-gradient(135deg, #eab308, #ca8a04); }

.red-dot {
  position: absolute;
  top: 4px;
  right: 12px;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: #e11d48;
  color: #fff;
  font-style: normal;
  font-size: 11px;
  font-weight: 700;
  display: grid;
  place-items: center;
  border: 1.5px solid #fff;
  text-shadow: none;
}

.win11-frame {
  position: absolute;
  display: grid;
  grid-template-rows: 34px minmax(0, 1fr);
  background: #ffffff;
  border: 1px solid rgba(20, 42, 72, 0.32);
  border-radius: 10px;
  box-shadow: 0 12px 32px rgba(5, 18, 42, 0.36);
  overflow: hidden;
  user-select: text;
}

.win11-frame.is-active {
  border-color: rgba(37, 99, 235, 0.55);
  box-shadow: 0 18px 46px rgba(4, 16, 38, 0.5);
}

.win-titlebar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 0 0 10px;
  background: #eaf1fa;
  border-bottom: 1px solid #d5e1f0;
  cursor: move;
  user-select: none;
  font-size: 12.5px;
}

.win11-frame.is-active .win-titlebar {
  background: #dceafe;
}

.win-titlebar strong {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: #162e49;
}

.win-pill {
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  color: #fff;
}
.win-pill.sql { background: #2563eb; }
.win-pill.restore { background: #0f766e; }
.win-pill.chat { background: #ea580c; }
.win-pill.note { background: #ca8a04; }

.win-btns {
  display: flex;
  height: 100%;
}

.win-btns button {
  width: 38px;
  height: 100%;
  border: 0;
  background: transparent;
  color: #2c3e50;
  cursor: pointer;
  font-size: 12px;
}

.win-btns button:hover {
  background: rgba(0, 0, 0, 0.08);
}

.win-btns button.close:hover {
  background: #dc2626;
  color: #fff;
}

/* SSMS body */
.ssms-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: #f5f8fc;
  border-bottom: 1px solid #dce4ef;
  font-size: 12px;
}

.btn-run {
  padding: 4px 11px;
  border: 1px solid #15803d;
  border-radius: 5px;
  background: #16a34a;
  color: #fff;
  font-weight: 600;
  cursor: pointer;
}

.btn-run:hover { background: #15803d; }

.btn-sub {
  padding: 4px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  background: #fff;
  color: #1e3a5f;
  cursor: pointer;
  font-size: 12px;
}

.btn-sub:hover { background: #eff6ff; }

.db-pill {
  padding: 3px 8px;
  border-radius: 4px;
  background: #e2e8f0;
  color: #1e293b;
  font-family: Consolas, monospace;
  font-size: 11.5px;
}

.sim-tag {
  margin-left: auto;
  font-size: 11px;
  color: #64748b;
}

.ssms-body {
  display: grid;
  grid-template-rows: minmax(0, 1.15fr) minmax(0, 0.85fr);
  min-height: 0;
  height: calc(100% - 37px);
}

.sql-editor {
  width: 100%;
  height: 100%;
  border: 0;
  border-bottom: 1px solid #d5e0ec;
  padding: 10px 12px;
  font: 13.5px/1.55 Consolas, "Cascadia Mono", monospace;
  color: #0f172a;
  background: #ffffff;
  resize: none;
  outline: none;
}

.sql-results {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: auto;
  background: #fafcff;
}

.sql-msg {
  padding: 6px 10px;
  font-size: 12px;
  color: #1e40af;
  background: #eff6ff;
  border-bottom: 1px solid #dbeafe;
}

.sql-results table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.sql-results th,
.sql-results td {
  padding: 5px 10px;
  border-bottom: 1px solid #e2e8f0;
  text-align: left;
}

.sql-results th {
  background: #f1f5f9;
  font-weight: 600;
  color: #334155;
}

.sql-results tr.is-alert td {
  background: #fef2f2;
  color: #b91c1c;
  font-weight: 600;
}

/* Restore window */
.restore-body {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12.5px;
  overflow: auto;
}

.field-row {
  display: grid;
  grid-template-columns: 96px 1fr;
  align-items: center;
  gap: 8px;
}

.field-row input {
  padding: 5px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  font-size: 12.5px;
}

.backup-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border: 1px solid #dbe4f0;
  border-radius: 6px;
  background: #f8fafc;
}

.backup-head {
  font-weight: 600;
  color: #1e3a5f;
}

.backup-list label,
.chk-inline {
  display: flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
}

.restore-status {
  padding: 7px 10px;
  border-radius: 6px;
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
  font-size: 12px;
}

.restore-actions {
  margin-top: auto;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.btn-primary {
  padding: 6px 14px;
  border: 0;
  border-radius: 6px;
  background: #0284c7;
  color: #fff;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary:hover { background: #0369a1; }

/* Chat window */
.chat-body {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-height: 0;
  height: 100%;
  background: #f8fafc;
}

.chat-list {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: auto;
}

.chat-item {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  padding: 8px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid #e2e8f0;
}

.chat-item.is-urgent {
  border-color: #fca5a5;
  background: #fef2f2;
}

.chat-item img {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  object-fit: cover;
  flex: none;
}

.chat-meta {
  display: flex;
  gap: 6px;
  align-items: baseline;
  font-size: 11.5px;
  margin-bottom: 3px;
}

.chat-meta span {
  color: #64748b;
  font-size: 10.5px;
}

.chat-item p {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: #1e293b;
}

.chat-input {
  display: flex;
  gap: 6px;
  padding: 8px;
  border-top: 1px solid #e2e8f0;
  background: #fff;
}

.chat-input input {
  flex: 1;
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  font-size: 12px;
}

.chat-input button {
  padding: 5px 10px;
  border: 0;
  border-radius: 5px;
  background: #2563eb;
  color: #fff;
  font-size: 12px;
  cursor: pointer;
}

/* Notes */
.notes-area {
  width: 100%;
  height: 100%;
  border: 0;
  padding: 12px;
  font: 13px/1.6 "Microsoft YaHei UI", sans-serif;
  background: #fffef5;
  color: #292524;
  resize: none;
  outline: none;
}

/* Win11 Taskbar */
.win11-taskbar {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  padding: 0 12px;
  background: linear-gradient(90deg, rgba(232, 243, 255, 0.94), rgba(244, 248, 252, 0.96) 50%, rgba(229, 240, 251, 0.94));
  border-top: 1px solid rgba(255, 255, 255, 0.85);
  z-index: 40;
}

.tb-left,
.tb-center,
.tb-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tb-right {
  justify-self: end;
}

.tb-back-office {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border: 1px solid rgba(21, 94, 158, 0.24);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.85);
  color: #133253;
  font-weight: 600;
  font-size: 12.5px;
  cursor: pointer;
}

.tb-back-office:hover {
  background: #fff;
  border-color: #2563eb;
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.18);
}

.tb-back-office img {
  width: 18px;
  height: 18px;
}

.tb-app {
  position: relative;
  width: 36px;
  height: 34px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.tb-app:hover,
.tb-app.front {
  background: rgba(255, 255, 255, 0.82);
  border-color: rgba(148, 163, 184, 0.28);
}

.tb-app.running::after {
  content: "";
  position: absolute;
  bottom: 2px;
  width: 8px;
  height: 3px;
  border-radius: 2px;
  background: #64748b;
}

.tb-app.front::after {
  width: 16px;
  background: #0067c0;
}

.tb-ico {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  font-size: 10px;
  font-weight: 700;
  color: #fff;
}
.tb-ico.sql { background: #2563eb; }
.tb-ico.restore { background: #0d9488; font-size: 13px; }
.tb-ico.chat { background: #ea580c; }
.tb-ico.note { background: #ca8a04; }

.tb-user {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: #1e3a5f;
}

.tb-user img {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  object-fit: cover;
}

.tb-clock {
  text-align: right;
  font-size: 11.5px;
  line-height: 1.15;
  color: #1e293b;
  font-variant-numeric: tabular-nums;
}

.tb-clock small {
  font-size: 10px;
  color: #475569;
}
</style>
