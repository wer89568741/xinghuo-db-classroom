import { reactive } from 'vue'
import {
  initEngine,
  listTables,
  queryProducts,
  resetDatabase,
  runBatch,
  type BatchOutcome,
  type TableInfo,
} from './sqlEngine'

export type AppId = 'ssms' | 'shop' | 'chat'

export interface DeskWindow {
  id: AppId
  title: string
  x: number
  y: number
  w: number
  h: number
  z: number
  open: boolean
  min: boolean
}

export interface ChatMsg {
  from: string
  color: string
  text: string
  time: string
}

/** 桌面逻辑宽度（像素）。迷你实例与全屏实例共用同一布局，只是缩放不同。 */
export const DESK_W = 1600

export const DEFAULT_SQL = `-- 工单 04 · 苏瑾：网页拦住了负数。绕过网页直接写入，数据库会接受吗？
-- 先预测，再执行（F5）。教学模拟：T-SQL 子集，底层为 SQLite。
USE XiangNong;
GO
SELECT ProductID, Name, Stock FROM dbo.Product WHERE ProductID = N'P1';

UPDATE dbo.Product SET Stock = -5 WHERE ProductID = N'P1';

SELECT ProductID, Name, Stock FROM dbo.Product WHERE ProductID = N'P1';
`

function nowHM(): string {
  return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export const desk = reactive({
  height: 1023,
  zTop: 3,
  windows: [
    { id: 'ssms', title: 'SQLQuery1.sql - XINGHUO-DEV\\SQLEXPRESS.XiangNong (sa (55)) - Microsoft SQL Server Management Studio', x: 108, y: 14, w: 936, h: 950, z: 3, open: true, min: false },
    { id: 'shop', title: '湘农鲜达 · 商家后台', x: 1058, y: 14, w: 528, h: 520, z: 2, open: true, min: false },
    { id: 'chat', title: '星火 IM', x: 1058, y: 546, w: 528, h: 418, z: 1, open: true, min: false },
  ] as DeskWindow[],
  focus: 'ssms' as AppId,
  sql: DEFAULT_SQL,
  caret: 0,
  outcome: null as BatchOutcome | null,
  tab: 'results' as 'results' | 'messages',
  running: false,
  engineReady: false,
  engineError: '',
  dbVersion: 0,
  tables: [] as TableInfo[],
  products: [] as ReturnType<typeof queryProducts>,
  expanded: { server: true, dbs: true, db: true, tables: true } as Record<string, boolean>,
  chat: [
    { from: '苏瑾', color: '#2f6b4f', text: '网页拦住了负数。绕过网页直接写入，数据库会接受吗？先预测，再动手。', time: '09:12' },
    { from: '唐悦', color: '#c8553d', text: '那最后一箱卖完，库存能写成零吗？', time: '09:13' },
    { from: '陆工', color: '#3d5a80', text: '报错先别急着关，读一读它说了什么。', time: '09:15' },
  ] as ChatMsg[],
  clock: nowHM(),
})

setInterval(() => {
  desk.clock = nowHM()
}, 15000)

function refreshDerived(): void {
  desk.tables = listTables()
  desk.products = queryProducts()
  desk.dbVersion++
}

export async function bootDesktop(): Promise<void> {
  try {
    await initEngine()
    desk.engineReady = true
    refreshDerived()
  } catch (err) {
    desk.engineError = String(err)
  }
}

export function focusWin(id: AppId): void {
  const w = desk.windows.find((x) => x.id === id)
  if (!w) return
  w.open = true
  w.min = false
  w.z = ++desk.zTop
  desk.focus = id
}

export function closeWin(id: AppId): void {
  const w = desk.windows.find((x) => x.id === id)
  if (w) w.open = false
}

export function minimizeWin(id: AppId): void {
  const w = desk.windows.find((x) => x.id === id)
  if (w) w.min = true
}

export function toggleTaskbar(id: AppId): void {
  const w = desk.windows.find((x) => x.id === id)
  if (!w) return
  if (w.open && !w.min && desk.focus === id) w.min = true
  else focusWin(id)
}

export function execute(): void {
  if (!desk.engineReady || desk.running) return
  desk.running = true
  // 让“正在执行查询…”至少可见一帧
  setTimeout(() => {
    const out = runBatch(desk.sql)
    desk.outcome = out
    desk.tab = out.results.length ? 'results' : 'messages'
    desk.running = false
    refreshDerived()
  }, 180)
}

export function resetDb(): void {
  resetDatabase()
  desk.outcome = null
  desk.sql = DEFAULT_SQL
  refreshDerived()
}
