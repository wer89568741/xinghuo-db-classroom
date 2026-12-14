import type { SqlJsStatic, Database } from 'sql.js'
import {
  orders, coops, completeReport, products, stripNotes, workFailure, workVerb,
  type MonthOrder, type WorkshopId, type WorkshopResult,
} from './workshop.ts'

export type WorkJob = { lesson: WorkshopId; sql: string; prices: number[] }

// Keep the same reporting period, but change who sold, include two equal payments
// and a cancellation for A, and leave B without even a canceled order.
const alternateOrders: readonly MonthOrder[] = [
  { id: 1, coop: 'A', date: '2026-10-01', amount: 61, status: '已支付' },
  { id: 2, coop: 'A', date: '2026-10-08', amount: 61, status: '已支付' },
  { id: 3, coop: 'A', date: '2026-10-15', amount: 40, status: '已取消' },
  { id: 4, coop: 'C', date: '2026-10-31', amount: 207, status: '已支付' },
]

function seedMonth(db: Database, sample: readonly MonthOrder[]) {
  db.run(`PRAGMA foreign_keys = ON;
    CREATE TABLE Coop (ID TEXT PRIMARY KEY) STRICT;
    CREATE TABLE MonthOrders (
      OrderID INTEGER PRIMARY KEY, CoopID TEXT NOT NULL REFERENCES Coop(ID),
      OrderDate TEXT NOT NULL, Amount INTEGER NOT NULL, Status TEXT NOT NULL
    ) STRICT;`)
  for (const id of coops) db.run('INSERT INTO Coop VALUES (?)', [id])
  for (const order of sample) {
    db.run('INSERT INTO MonthOrders VALUES (?,?,?,?,?)', [order.id, order.coop, order.date, order.amount, order.status])
  }
  db.run('PRAGMA query_only=ON')
}

function readPrices(db: Database) {
  const rows = db.exec('SELECT ProductID,ProductName,Price FROM Product ORDER BY ProductID')[0]?.values ?? []
  if (rows.length !== products.length || rows.some(([id, name, price], i) =>
    id !== products[i].id || name !== products[i].name || typeof price !== 'number' || price < 0 || price > 1e9)) {
    throw new Error('本副本只允许修改三款商品的价格。')
  }
  return rows.map(row => Number(row[2]))
}

function execOne(SQL: SqlJsStatic, job: WorkJob, sample: readonly MonthOrder[]): WorkshopResult {
  const { lesson, sql } = job
  const verb = workVerb(sql)
  const query = verb === 'SELECT' || verb === 'WITH'
  if (sql.length > 4096 || sql.includes('\0')) return workFailure('unsupported', '请提交 4096 字以内的单条 SQL。')
  if (!query && !(lesson === 'price' && verb === 'UPDATE')) {
    return workFailure('unsupported', lesson === 'monthly' ? '月报为只读副本，请运行一条查询。' : '本题支持单条查询或 UPDATE。')
  }
  let db: Database
  try { db = new SQL.Database() }
  catch { return workFailure('failed', '无法创建课堂副本。') }
  const r: WorkshopResult = { ...workFailure('failed', ''), status: 'ok' }
  let ready = false
  try {
    if (lesson === 'price') {
      if (job.prices.length !== products.length || !job.prices.every(Number.isSafeInteger))
        return workFailure('failed', '商品价格起点缺失或无效，请复位。')
      db.run(`CREATE TABLE Product (
        ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL,
        Price INTEGER NOT NULL CHECK (Price BETWEEN 0 AND 1000000000)
      ) STRICT;`)
      products.forEach((item, i) => db.run('INSERT INTO Product VALUES (?,?,?)', [item.id, item.name, job.prices[i]]))
      r.before = readPrices(db)
      db.run(query ? 'PRAGMA query_only=ON' : 'BEGIN')
    } else {
      seedMonth(db, sample)
    }
    ready = true
    const iter = db.iterateStatements(sql)
    const stmt = iter.next().value
    if (!stmt) return workFailure('unsupported', '请先输入一条 SQL。')
    try {
      if (stripNotes(iter.getRemainingSQL())) return workFailure('unsupported', '请逐条运行 SQL。')
      const columns = stmt.getColumnNames()
      r.columns = columns.slice(0, 6).map(k => k.slice(0, 80))
      r.clipped = columns.length > 6 || columns.some(k => k.length > 80)
      while (stmt.step()) {
        if (r.rows.length >= 12) {
          r.clipped = true
          if (query) break
        } else r.rows.push(stmt.get().slice(0, 6).map(value => {
          if (value === null) return null
          const text = value instanceof Uint8Array ? '[' + value.length + ' 字节]' : String(value)
          if (text.length > 100) r.clipped = true
          return text.slice(0, 100)
        }))
      }
      if (!query) r.affected = db.getRowsModified()
    } finally { stmt.free() }
    if (lesson === 'price') r.after = readPrices(db)
    if (!query) db.run('COMMIT')
    return r
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (!ready) return workFailure('failed', '初始化副本失败，请复位。' + message)
    if (query && message === 'attempt to write a readonly database')
      return workFailure('unsupported', '本题 WITH 仅用于查询。' + message)
    const failed = workFailure('error', message)
    if (lesson === 'price' && r.before) {
      failed.before = r.before
      // UPDATE OR FAIL may have modified earlier rows. Read back only after rollback.
      if (!query) {
        try { db.run('ROLLBACK') } catch { /* OR ROLLBACK may have closed the transaction. */ }
      }
      try { failed.after = readPrices(db) }
      catch { failed.message = ('未取得价格回查。' + message).slice(0, 512) }
    }
    return failed
  } finally { db.close() }
}

export function runWorkshop(SQL: SqlJsStatic, job: WorkJob) {
  const result = execOne(SQL, job, orders)
  if (job.lesson === 'monthly' && completeReport(result)) {
    const alternate = execOne(SQL, job, alternateOrders)
    result.crossCheck = completeReport(alternate, alternateOrders) ? 'pass' : 'different'
  }
  return result
}
