<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Columns3,
  Database,
  FilePlus2,
  Folder,
  KeyRound,
  Play,
  RotateCcw,
  Server,
  Square,
  Table2,
  TriangleAlert,
} from '@lucide/vue'
import { desk, execute, resetDb } from './store'
import { DATABASE_NAME, SERVER_NAME } from './sqlEngine'

const props = defineProps<{ mini: boolean }>()

const KEYWORDS =
  'SELECT|FROM|WHERE|UPDATE|SET|INSERT|INTO|VALUES|DELETE|CREATE|TABLE|ALTER|DROP|ADD|CONSTRAINT|PRIMARY|KEY|FOREIGN|REFERENCES|CHECK|UNIQUE|NOT|NULL|AND|OR|IN|IS|AS|ON|JOIN|LEFT|RIGHT|INNER|OUTER|GROUP|BY|ORDER|HAVING|TOP|DISTINCT|USE|GO|BEGIN|END|TRANSACTION|COMMIT|ROLLBACK|DEFAULT|INT|NVARCHAR|VARCHAR|DECIMAL|DATE|DATETIME|IDENTITY|PRINT|EXISTS|BETWEEN|LIKE|CASE|WHEN|THEN|ELSE|DESC|ASC'
const FUNCS = 'COUNT|SUM|AVG|MIN|MAX|GETDATE|ISNULL|LEN|COALESCE|CAST|CONVERT'

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function highlight(src: string): string {
  const re = new RegExp(
    `(--[^\\n]*)|(N?'(?:[^']|'')*'?)|\\b(${KEYWORDS})\\b|\\b(${FUNCS})(?=\\s*\\()|(@@\\w+)|(-?\\b\\d+(?:\\.\\d+)?\\b)`,
    'gi',
  )
  let out = ''
  let last = 0
  for (const m of src.matchAll(re)) {
    out += esc(src.slice(last, m.index))
    const t = esc(m[0])
    if (m[1]) out += `<span class="c">${t}</span>`
    else if (m[2]) out += `<span class="s">${t}</span>`
    else if (m[3]) out += `<span class="k">${t}</span>`
    else if (m[4]) out += `<span class="f">${t}</span>`
    else if (m[5]) out += `<span class="f">${t}</span>`
    else out += `<span class="n">${t}</span>`
    last = (m.index ?? 0) + m[0].length
  }
  out += esc(src.slice(last))
  return out + '\n'
}

const highlighted = computed(() => highlight(desk.sql))
const lineCount = computed(() => desk.sql.split('\n').length)
const ta = ref<HTMLTextAreaElement | null>(null)
const pre = ref<HTMLElement | null>(null)
const gutter = ref<HTMLElement | null>(null)

function syncScroll(): void {
  if (!ta.value) return
  if (pre.value) {
    pre.value.scrollTop = ta.value.scrollTop
    pre.value.scrollLeft = ta.value.scrollLeft
  }
  if (gutter.value) gutter.value.scrollTop = ta.value.scrollTop
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'F5' || (e.ctrlKey && (e.key === 'e' || e.key === 'E')) || (e.ctrlKey && e.key === 'Enter')) {
    e.preventDefault()
    execute()
    return
  }
  if (e.key === 'Tab') {
    e.preventDefault()
    const el = e.target as HTMLTextAreaElement
    const s = el.selectionStart
    desk.sql = desk.sql.slice(0, s) + '    ' + desk.sql.slice(el.selectionEnd)
    requestAnimationFrame(() => el.setSelectionRange(s + 4, s + 4))
  }
}

function onCaret(e: Event): void {
  desk.caret = (e.target as HTMLTextAreaElement).selectionStart
}

const caretPos = computed(() => {
  const before = desk.sql.slice(0, desk.caret)
  const lines = before.split('\n')
  return { ln: lines.length, col: lines[lines.length - 1].length + 1 }
})

const statusText = computed(() => {
  if (desk.running) return '正在执行查询...'
  if (!desk.outcome) return desk.engineReady ? '已连接。' : '正在连接...'
  return desk.outcome.hasError ? '查询已完成，但有错误。' : '查询已成功执行。'
})

const tableOpen = ref<Record<string, boolean>>({ Product: true })

function fmtCell(v: string | number | null): string {
  return v === null ? 'NULL' : String(v)
}

const elapsed = computed(() => {
  const ms = desk.outcome?.elapsedMs ?? 0
  const s = Math.floor(ms / 1000)
  return `00:00:${String(s).padStart(2, '0')}`
})

defineExpose({ focusEditor: () => ta.value?.focus() })
void props
</script>

<template>
  <div class="ssms">
    <nav class="menubar">
      <span v-for="m in ['文件(F)', '编辑(E)', '视图(V)', '查询(Q)', '项目(P)', '工具(T)', '窗口(W)', '帮助(H)']" :key="m">{{ m }}</span>
    </nav>
    <div class="toolbar">
      <button tabindex="-1" class="tb"><FilePlus2 :size="16" /> 新建查询(N)</button>
      <span class="sep" />
      <label class="dbsel"><Database :size="14" /> {{ DATABASE_NAME }} <ChevronDown :size="13" /></label>
      <button class="tb run" :disabled="desk.running || !desk.engineReady" data-testid="ssms-run" @click="execute">
        <Play :size="15" /> 执行(X)
      </button>
      <button tabindex="-1" class="tb" disabled><Square :size="13" /></button>
      <button tabindex="-1" class="tb"><Check :size="15" /></button>
      <span class="sep" />
      <button class="tb" title="把练习库恢复到起点" @click="resetDb"><RotateCcw :size="14" /> 复位练习库</button>
      <span class="sim">教学模拟 · T-SQL 子集 · 底层 SQLite</span>
    </div>
    <div class="main">
      <aside class="explorer">
        <div class="pane-title">对象资源管理器</div>
        <div class="tree">
          <div class="node l0"><ChevronDown :size="13" /><Server :size="14" class="i-srv" /> {{ SERVER_NAME }} (SQL Server 16.0 - sa)</div>
          <div class="node l1"><ChevronDown :size="13" /><Folder :size="14" class="i-fld" /> 数据库</div>
          <div class="node l2"><ChevronRight :size="13" /><Folder :size="14" class="i-fld" /> 系统数据库</div>
          <div class="node l2"><ChevronDown :size="13" /><Database :size="14" class="i-db" /> {{ DATABASE_NAME }}</div>
          <div class="node l3"><ChevronRight :size="13" /><Folder :size="14" class="i-fld" /> 数据库关系图</div>
          <div class="node l3"><ChevronDown :size="13" /><Folder :size="14" class="i-fld" /> 表</div>
          <template v-for="t in desk.tables" :key="t.name">
            <div class="node l4 click" @click="tableOpen[t.name] = !tableOpen[t.name]">
              <component :is="tableOpen[t.name] ? ChevronDown : ChevronRight" :size="13" /><Table2 :size="14" class="i-tbl" /> dbo.{{ t.name }}
            </div>
            <template v-if="tableOpen[t.name]">
              <div class="node l5"><ChevronDown :size="13" /><Folder :size="14" class="i-fld" /> 列</div>
              <div v-for="c in t.columns" :key="c.name" class="node l6">
                <KeyRound v-if="c.pk" :size="13" class="i-key" /><Columns3 v-else :size="13" class="i-col" />
                {{ c.name }} ({{ c.pk ? 'PK, ' : '' }}{{ c.type }}, {{ c.notnull ? 'not null' : 'null' }})
              </div>
              <div class="node l5"><ChevronDown :size="13" /><Folder :size="14" class="i-fld" /> 约束</div>
              <div v-for="k in t.constraints" :key="k" class="node l6"><TriangleAlert v-if="k.startsWith('CK')" :size="13" class="i-ck" /><KeyRound v-else :size="13" class="i-key" /> {{ k }}</div>
            </template>
          </template>
          <div class="node l3"><ChevronRight :size="13" /><Folder :size="14" class="i-fld" /> 视图</div>
          <div class="node l3"><ChevronRight :size="13" /><Folder :size="14" class="i-fld" /> 可编程性</div>
          <div class="node l1"><ChevronRight :size="13" /><Folder :size="14" class="i-fld" /> 安全性</div>
        </div>
      </aside>
      <section class="doc">
        <div class="tabs">
          <span class="tab active">SQLQuery1.sql - {{ SERVER_NAME }}.{{ DATABASE_NAME }} (sa (55))*</span>
        </div>
        <div class="editor">
          <div ref="gutter" class="gutter"><div v-for="n in lineCount" :key="n">{{ n }}</div></div>
          <div class="code">
            <pre ref="pre" class="hl" aria-hidden="true" v-html="highlighted" />
            <textarea
              ref="ta"
              v-model="desk.sql"
              class="ta"
              spellcheck="false"
              :tabindex="mini ? -1 : 0"
              :readonly="mini"
              data-testid="ssms-editor"
              @scroll="syncScroll"
              @keydown="onKey"
              @keyup="onCaret"
              @click="onCaret"
            />
          </div>
        </div>
        <div class="splitter" />
        <div class="results">
          <div class="rtabs">
            <button :class="{ on: desk.tab === 'results' }" @click="desk.tab = 'results'">结果</button>
            <button :class="{ on: desk.tab === 'messages' }" data-testid="ssms-messages-tab" @click="desk.tab = 'messages'">消息</button>
          </div>
          <div class="rbody">
            <template v-if="desk.tab === 'results'">
              <div v-if="!desk.outcome" class="empty">按 F5 或点“执行”运行查询。</div>
              <div v-for="(rs, i) in desk.outcome?.results ?? []" :key="i" class="grid">
                <table>
                  <thead>
                    <tr>
                      <th class="rn" />
                      <th v-for="c in rs.columns" :key="c">{{ c }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(r, j) in rs.rows" :key="j">
                      <td class="rn">{{ j + 1 }}</td>
                      <td v-for="(v, k) in r" :key="k" :class="{ nul: v === null, neg: typeof v === 'number' && v < 0 }">{{ fmtCell(v) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-if="desk.outcome && !desk.outcome.results.length" class="empty">此批处理没有返回结果集，请查看“消息”。</div>
            </template>
            <div v-else class="msgs" data-testid="ssms-messages">
              <div v-for="(m, i) in desk.outcome?.messages ?? []" :key="i" :class="m.kind">{{ m.text }}</div>
            </div>
          </div>
        </div>
        <footer class="qstatus" :class="{ err: desk.outcome?.hasError, busy: desk.running }">
          <span class="st"><Check v-if="desk.outcome && !desk.outcome.hasError" :size="14" /><TriangleAlert v-else-if="desk.outcome?.hasError" :size="14" />{{ statusText }}</span>
          <span>{{ SERVER_NAME }} (16.0 RTM)</span>
          <span>sa (55)</span>
          <span>{{ DATABASE_NAME }}</span>
          <span>{{ elapsed }}</span>
          <span>{{ desk.outcome?.rowsReturned ?? 0 }} 行</span>
        </footer>
      </section>
    </div>
    <footer class="appstatus">
      <span>{{ desk.running ? '正在执行' : '就绪' }}</span>
      <span class="sp" />
      <span>行 {{ caretPos.ln }}</span><span>列 {{ caretPos.col }}</span><span>Ins</span>
    </footer>
  </div>
</template>

<style scoped>
.ssms {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #eef0f4;
  font-family: 'Microsoft YaHei UI', 'Microsoft YaHei', 'Segoe UI', sans-serif;
  font-size: 13px;
  color: #1e1e1e;
}
.menubar {
  display: flex;
  gap: 16px;
  padding: 5px 10px;
  background: #f5f6f8;
  font-size: 13px;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  background: #e7eaf0;
  border-bottom: 1px solid #ccd2db;
}
.tb {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  font: inherit;
  color: inherit;
}
.tb:hover:not(:disabled) {
  background: #d6e4f5;
  border-color: #9cbde0;
}
.tb.run {
  color: #0b6b2a;
  font-weight: 600;
}
.tb.run :deep(svg) {
  fill: #18a33f;
  color: #18a33f;
}
.tb:disabled {
  opacity: 0.5;
}
.sep {
  width: 1px;
  height: 20px;
  background: #c3c9d2;
  margin: 0 3px;
}
.dbsel {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 8px;
  background: #fff;
  border: 1px solid #b8c0cb;
  min-width: 150px;
}
.sim {
  margin-left: auto;
  padding: 3px 9px;
  border-radius: 999px;
  background: #fff4dc;
  color: #8a5a00;
  border: 1px solid #f0d49a;
  font-size: 12px;
}
.main {
  flex: 1;
  min-height: 0;
  display: flex;
}
.explorer {
  width: 330px;
  flex: none;
  display: flex;
  flex-direction: column;
  background: #fff;
  border-right: 1px solid #ccd2db;
}
.pane-title {
  padding: 6px 10px;
  background: #e9edf3;
  font-weight: 600;
  font-size: 12.5px;
}
.tree {
  flex: 1;
  overflow: auto;
  padding: 6px 4px;
  font-size: 12.5px;
}
.node {
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  line-height: 22px;
}
.node.click {
  cursor: pointer;
}
.node.click:hover {
  background: #e5f1fb;
}
.l1 { padding-left: 14px; }
.l2 { padding-left: 28px; }
.l3 { padding-left: 42px; }
.l4 { padding-left: 56px; }
.l5 { padding-left: 70px; }
.l6 { padding-left: 98px; }
.i-srv { color: #2a6db0; }
.i-fld { color: #d9a520; }
.i-db { color: #8a6d3b; }
.i-tbl { color: #2a6db0; }
.i-key { color: #c9a400; }
.i-col { color: #5a6b7d; }
.i-ck { color: #b05a2a; }
.doc {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: #fff;
}
.tabs {
  display: flex;
  background: #dfe4ec;
}
.tab {
  padding: 6px 12px;
  font-size: 12.5px;
  background: #fbe9a6;
  border-top: 2px solid #e8b93a;
}
.editor {
  flex: 1.15;
  min-height: 0;
  display: flex;
  font-family: Consolas, 'Cascadia Mono', 'Courier New', monospace;
  font-size: 16px;
  line-height: 23px;
}
.gutter {
  width: 44px;
  flex: none;
  padding: 8px 8px 8px 0;
  text-align: right;
  color: #2b91af;
  background: #fff;
  overflow: hidden;
  user-select: none;
  border-right: 1px solid #eee;
}
.code {
  position: relative;
  flex: 1;
  min-width: 0;
}
.hl,
.ta {
  position: absolute;
  inset: 0;
  margin: 0;
  padding: 8px 10px;
  font: inherit;
  line-height: inherit;
  white-space: pre;
  overflow: auto;
  tab-size: 4;
  border: 0;
}
.hl {
  color: #000;
  pointer-events: none;
  overflow: hidden;
}
.ta {
  color: transparent;
  caret-color: #000;
  background: transparent;
  resize: none;
  outline: none;
}
.ta::selection {
  background: rgba(51, 153, 255, 0.3);
}
.hl :deep(.k) { color: #0000ff; }
.hl :deep(.s) { color: #a31515; }
.hl :deep(.c) { color: #008000; }
.hl :deep(.f) { color: #ff00ff; }
.hl :deep(.n) { color: #098658; }
.splitter {
  height: 5px;
  background: #e1e5ec;
  border-top: 1px solid #cfd5de;
}
.results {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.rtabs {
  display: flex;
  gap: 2px;
  padding: 3px 6px 0;
  background: #eef1f5;
}
.rtabs button {
  padding: 4px 14px;
  border: 1px solid #c9d0da;
  border-bottom: 0;
  background: #e3e8ef;
  font: inherit;
  font-size: 12.5px;
}
.rtabs button.on {
  background: #fff;
  font-weight: 600;
}
.rbody {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 6px;
}
.empty {
  color: #6b7785;
  padding: 10px;
}
.grid {
  margin-bottom: 8px;
  display: inline-block;
  min-width: 60%;
  border: 1px solid #c9d0da;
}
table {
  border-collapse: collapse;
  font-size: 13px;
  width: 100%;
}
th,
td {
  border: 1px solid #dde2e9;
  padding: 3px 10px;
  text-align: left;
  white-space: nowrap;
}
th {
  background: #f0f2f5;
  font-weight: 600;
}
.rn {
  width: 30px;
  background: #f0f2f5;
  color: #555;
  text-align: center;
}
.nul {
  background: #fffde5;
  color: #777;
}
.neg {
  color: #c4141b;
  font-weight: 700;
}
.msgs {
  font-family: Consolas, 'Cascadia Mono', monospace;
  font-size: 14px;
  white-space: pre-wrap;
  line-height: 1.55;
}
.msgs .error {
  color: #d01010;
}
.qstatus {
  white-space: nowrap;
  overflow: hidden;
  display: flex;
  gap: 18px;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  font-size: 12.5px;
  background: #fff3b3;
  border-top: 1px solid #e3d27a;
}
.qstatus.err {
  background: #ffe1d6;
  border-top-color: #e7a58e;
}
.qstatus.busy {
  background: #e3ecf7;
}
.qstatus .st {
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 1;
  font-weight: 600;
}
.appstatus {
  display: flex;
  gap: 20px;
  height: 24px;
  align-items: center;
  padding: 0 12px;
  background: #007acc;
  color: #fff;
  font-size: 12.5px;
}
.appstatus .sp {
  flex: 1;
}
</style>
