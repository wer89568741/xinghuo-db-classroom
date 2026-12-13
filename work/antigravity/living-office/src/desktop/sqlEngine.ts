// 教学模拟：界面与报错仿 SQL Server / SSMS，底层为浏览器内 SQLite（sql.js）。
// 只覆盖课堂用到的 T-SQL 子集，结果不等于 SQL Server 实测。
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
import wasmDataUrl from 'sql.js/dist/sql-wasm.wasm?inline'

export interface ResultSet {
  columns: string[]
  rows: (string | number | null)[][]
}

export interface MessageLine {
  kind: 'info' | 'error'
  text: string
}

export interface BatchOutcome {
  results: ResultSet[]
  messages: MessageLine[]
  hasError: boolean
  rowsReturned: number
  elapsedMs: number
}

export interface TableInfo {
  name: string
  columns: { name: string; type: string; pk: boolean; notnull: boolean }[]
  constraints: string[]
}

export const SERVER_NAME = 'XINGHUO-DEV\\SQLEXPRESS'
export const DATABASE_NAME = 'XiangNong'

const SEED = `
PRAGMA foreign_keys = ON;
CREATE TABLE Cooperative (
  CoopID TEXT NOT NULL CONSTRAINT PK_Cooperative PRIMARY KEY,
  Name   TEXT NOT NULL
);
CREATE TABLE Product (
  ProductID TEXT NOT NULL CONSTRAINT PK_Product PRIMARY KEY,
  Name      TEXT NOT NULL,
  CoopID    TEXT NOT NULL CONSTRAINT FK_Product_Cooperative REFERENCES Cooperative(CoopID),
  Price     NUMERIC NOT NULL,
  Stock     INTEGER NOT NULL CONSTRAINT CK_Product_Stock CHECK (Stock >= 0)
);
CREATE TABLE Customer (
  CustomerID TEXT NOT NULL CONSTRAINT PK_Customer PRIMARY KEY,
  Name       TEXT NOT NULL,
  City       TEXT
);
CREATE TABLE Orders (
  OrderID    TEXT NOT NULL CONSTRAINT PK_Orders PRIMARY KEY,
  CustomerID TEXT NOT NULL CONSTRAINT FK_Orders_Customer REFERENCES Customer(CustomerID),
  OrderDate  TEXT NOT NULL,
  Status     TEXT NOT NULL
);
INSERT INTO Cooperative VALUES ('A', '黔阳柑橘合作社'), ('B', '麻阳果蔬合作社'), ('C', '炎陵黄桃合作社');
INSERT INTO Product VALUES
  ('P1', '黔阳冰糖橙', 'A', 59.0, 5),
  ('P2', '麻阳冰糖橙', 'B', 49.0, 12),
  ('P3', '炎陵黄桃',   'C', 88.0, 0);
INSERT INTO Customer VALUES ('C1', '刘女士', '长沙'), ('C2', '王先生', '株洲');
INSERT INTO Orders VALUES ('O1001', 'C1', '2026-11-28', '已成交');
`

let sqlStatic: SqlJsStatic | null = null
let db: Database | null = null

function dataUrlToBytes(url: string): Uint8Array {
  const base64 = url.slice(url.indexOf(',') + 1)
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

export async function initEngine(): Promise<void> {
  if (!sqlStatic) {
    const wasmBinary = dataUrlToBytes(wasmDataUrl)
    sqlStatic = await initSqlJs({ wasmBinary: wasmBinary.buffer as ArrayBuffer })
  }
  resetDatabase()
}

export function resetDatabase(): void {
  if (!sqlStatic) return
  db?.close()
  db = new sqlStatic.Database()
  db.exec(SEED)
}

export function isReady(): boolean {
  return db !== null
}

// ---------- T-SQL 子集翻译 ----------

interface Translated {
  sql: string
  notes: MessageLine[]
}

function translateStatement(src: string): Translated | null {
  const notes: MessageLine[] = []
  let s = src.trim()
  if (!s) return null
  const use = /^USE\s+\[?(\w+)\]?\s*;?$/i.exec(s)
  if (use) {
    if (use[1].toLowerCase() === DATABASE_NAME.toLowerCase()) {
      notes.push({ kind: 'info', text: `已将数据库上下文更改为 '${DATABASE_NAME}'。` })
    } else {
      notes.push({ kind: 'error', text: `消息 911，级别 16，状态 1\n数据库 '${use[1]}' 不存在。请确保正确地输入了名称。` })
    }
    return { sql: '', notes }
  }
  const print = /^PRINT\s+N?'([\s\S]*)'\s*;?$/i.exec(s)
  if (print) {
    notes.push({ kind: 'info', text: print[1].replace(/''/g, "'") })
    return { sql: '', notes }
  }
  if (/^SELECT\s+@@VERSION\s*;?$/i.test(s)) {
    return {
      sql: `SELECT 'Microsoft SQL Server 2022 (教学模拟，实际引擎为浏览器内 SQLite ' || sqlite_version() || ')' AS [版本]`.replace(/\[(.*?)\]/g, '"$1"'),
      notes,
    }
  }
  s = s.replace(/\bN'/g, "'")
  s = s.replace(/\[(\w+)\]/g, '"$1"')
  s = s.replace(/\b(?:XiangNong\.)?dbo\./gi, '')
  s = s.replace(/\bGETDATE\s*\(\s*\)/gi, "datetime('now','localtime')")
  s = s.replace(/\bISNULL\s*\(/gi, 'IFNULL(')
  s = s.replace(/\bLEN\s*\(/gi, 'LENGTH(')
  s = s.replace(/\bINT\s+IDENTITY\s*\(\s*\d+\s*,\s*\d+\s*\)/gi, 'INTEGER')
  s = s.replace(/\bN?VARCHAR\s*\(\s*MAX\s*\)/gi, 'TEXT')
  const top = /^SELECT\s+TOP\s*\(?\s*(\d+)\s*\)?\s+/i.exec(s)
  if (top) {
    s = 'SELECT ' + s.slice(top[0].length)
    s = s.replace(/;\s*$/, '') + ` LIMIT ${top[1]}`
  }
  return { sql: s, notes }
}

function splitBatches(text: string): { body: string; line: number }[] {
  const lines = text.split(/\r?\n/)
  const batches: { body: string; line: number }[] = []
  let cur: string[] = []
  let start = 1
  lines.forEach((ln, i) => {
    if (/^\s*GO\s*$/i.test(ln)) {
      batches.push({ body: cur.join('\n'), line: start })
      cur = []
      start = i + 2
    } else {
      cur.push(ln)
    }
  })
  batches.push({ body: cur.join('\n'), line: start })
  return batches
}

function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, (m) => ' '.repeat(m.length)).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
}

function splitStatements(body: string, baseLine: number): { sql: string; line: number }[] {
  const clean = stripComments(body)
  const out: { sql: string; line: number }[] = []
  let buf = ''
  let inStr = false
  let stmtStart = 0
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (ch === "'") inStr = !inStr
    if (ch === ';' && !inStr) {
      out.push({ sql: buf, line: lineOf(clean, stmtStart, baseLine) })
      buf = ''
      stmtStart = i + 1
      continue
    }
    buf += ch
  }
  if (buf.trim()) out.push({ sql: buf, line: lineOf(clean, stmtStart, baseLine) })
  return out.filter((s) => s.sql.trim())
}

function lineOf(text: string, idx: number, base: number): number {
  let n = base
  for (let i = 0; i < idx && i < text.length; i++) if (text[i] === '\n') n++
  // 跳过语句前的空行
  let j = idx
  while (j < text.length && /\s/.test(text[j])) {
    if (text[j] === '\n') n++
    j++
  }
  return n
}

function verbOf(sql: string): string {
  const m = /^\s*(\w+)/.exec(sql)
  return m ? m[1].toUpperCase() : 'SQL'
}

function tableOf(sql: string): string {
  const m = /\b(?:UPDATE|INSERT\s+INTO|DELETE\s+FROM|FROM)\s+(?:\w+\.)?(?:dbo\.)?\[?"?(\w+)/i.exec(sql)
  return m ? m[1] : '?'
}

function mapError(raw: string, sql: string, line: number): { text: string; abortBatch: boolean } {
  const verb = verbOf(sql)
  const table = tableOf(sql)
  let m: RegExpExecArray | null
  if ((m = /CHECK constraint failed: (\w+)/.exec(raw))) {
    return {
      text: `消息 547，级别 16，状态 0，第 ${line} 行\n${verb} 语句与 CHECK 约束"${m[1]}"冲突。该冲突发生于数据库"${DATABASE_NAME}"，表"dbo.${table}"。\n语句已终止。`,
      abortBatch: false,
    }
  }
  if (/FOREIGN KEY constraint failed/.test(raw)) {
    return {
      text: `消息 547，级别 16，状态 0，第 ${line} 行\n${verb} 语句与 FOREIGN KEY 约束冲突。该冲突发生于数据库"${DATABASE_NAME}"，表"dbo.${table}"。\n语句已终止。`,
      abortBatch: false,
    }
  }
  if ((m = /UNIQUE constraint failed: (\w+)\.(\w+)/.exec(raw))) {
    return {
      text: `消息 2627，级别 14，状态 1，第 ${line} 行\n违反了 PRIMARY KEY 约束"PK_${m[1]}"。不能在对象"dbo.${m[1]}"中插入重复键。\n语句已终止。`,
      abortBatch: false,
    }
  }
  if ((m = /NOT NULL constraint failed: (\w+)\.(\w+)/.exec(raw))) {
    return {
      text: `消息 515，级别 16，状态 2，第 ${line} 行\n不能将值 NULL 插入列 '${m[2]}'，表 '${DATABASE_NAME}.dbo.${m[1]}'；列不允许有 Null 值。${verb} 失败。\n语句已终止。`,
      abortBatch: false,
    }
  }
  if ((m = /no such table: (\w+)/.exec(raw))) {
    return { text: `消息 208，级别 16，状态 1，第 ${line} 行\n对象名 '${m[1]}' 无效。`, abortBatch: false }
  }
  if ((m = /no such column: ([\w.]+)/.exec(raw))) {
    return { text: `消息 207，级别 16，状态 1，第 ${line} 行\n列名 '${m[1]}' 无效。`, abortBatch: false }
  }
  if ((m = /table (\w+) already exists/.exec(raw))) {
    return { text: `消息 2714，级别 16，状态 6，第 ${line} 行\n数据库中已存在名为 '${m[1]}' 的对象。`, abortBatch: false }
  }
  if ((m = /near "([^"]+)": syntax error/.exec(raw))) {
    return { text: `消息 102，级别 15，状态 1，第 ${line} 行\n'${m[1]}' 附近有语法错误。`, abortBatch: true }
  }
  if (/incomplete input/.test(raw)) {
    return { text: `消息 102，级别 15，状态 1，第 ${line} 行\n语句不完整，附近有语法错误。`, abortBatch: true }
  }
  return { text: `消息 50000，级别 16，状态 1，第 ${line} 行\n${raw}（教学模拟未映射此错误）`, abortBatch: false }
}

export function runBatch(text: string): BatchOutcome {
  const t0 = performance.now()
  const outcome: BatchOutcome = { results: [], messages: [], hasError: false, rowsReturned: 0, elapsedMs: 0 }
  if (!db) {
    outcome.messages.push({ kind: 'error', text: '引擎尚未就绪。' })
    outcome.hasError = true
    return outcome
  }
  for (const batch of splitBatches(text)) {
    const statements = splitStatements(batch.body, batch.line)
    for (const st of statements) {
      const tr = translateStatement(st.sql)
      if (!tr) continue
      outcome.messages.push(...tr.notes)
      if (tr.notes.some((n) => n.kind === 'error')) outcome.hasError = true
      if (!tr.sql) continue
      try {
        const stmt = db.prepare(tr.sql)
        const columns = stmt.getColumnNames()
        if (columns.length > 0) {
          const rows: (string | number | null)[][] = []
          while (stmt.step()) rows.push(stmt.get() as (string | number | null)[])
          stmt.free()
          outcome.results.push({ columns, rows })
          outcome.rowsReturned += rows.length
          outcome.messages.push({ kind: 'info', text: `(${rows.length} 行受影响)` })
        } else {
          stmt.run()
          stmt.free()
          const verb = verbOf(tr.sql)
          if (verb === 'INSERT' || verb === 'UPDATE' || verb === 'DELETE') {
            outcome.messages.push({ kind: 'info', text: `(${db.getRowsModified()} 行受影响)` })
          } else {
            outcome.messages.push({ kind: 'info', text: '命令已成功完成。' })
          }
        }
      } catch (err) {
        const mapped = mapError(String((err as Error).message ?? err), st.sql, st.line)
        outcome.messages.push({ kind: 'error', text: mapped.text })
        outcome.hasError = true
        if (mapped.abortBatch) break
      }
    }
  }
  outcome.elapsedMs = performance.now() - t0
  outcome.messages.push({ kind: 'info', text: `\n完成时间: ${new Date().toLocaleString('zh-CN', { hour12: false })}` })
  return outcome
}

export function listTables(): TableInfo[] {
  if (!db) return []
  const res = db.exec(`SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
  if (!res.length) return []
  return res[0].values.map(([name, ddl]) => {
    const info = db!.exec(`PRAGMA table_info("${String(name)}")`)
    const columns = (info[0]?.values ?? []).map((v) => ({
      name: String(v[1]),
      type: String(v[2] || 'TEXT').toLowerCase().replace('integer', 'int').replace('text', 'nvarchar(50)'),
      notnull: Number(v[3]) === 1,
      pk: Number(v[5]) > 0,
    }))
    const constraints = [...String(ddl).matchAll(/CONSTRAINT\s+(\w+)/gi)].map((m) => m[1])
    return { name: String(name), columns, constraints }
  })
}

export function queryProducts(): { id: string; name: string; coop: string; price: number; stock: number }[] {
  if (!db) return []
  try {
    const res = db.exec(
      `SELECT p.ProductID, p.Name, IFNULL(c.Name, p.CoopID), p.Price, p.Stock FROM Product p LEFT JOIN Cooperative c ON c.CoopID = p.CoopID ORDER BY p.ProductID`,
    )
    return (res[0]?.values ?? []).map((v) => ({
      id: String(v[0]),
      name: String(v[1]),
      coop: String(v[2]),
      price: Number(v[3]),
      stock: Number(v[4]),
    }))
  } catch {
    return []
  }
}
