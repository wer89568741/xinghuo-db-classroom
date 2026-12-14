import type { Database, SqlJsStatic } from 'sql.js'
import { cases } from '../lesson/course.ts'
import { execute } from '../lesson/engine.ts'

export type Trial = 'build' | 'alter' | 'negative' | 'zero' | 'owner' | 'peer'
type Readback = {
  columns: string[]
  rows: (string | number | null)[][]
  message: string
  ok: boolean
}

// 只运行固定的 SQLite 课堂样例。机房脚本、实例与 SQL Server 结果须独立核验。
function checkRule(SQL: SqlJsStatic, trial: 'negative' | 'zero' | 'owner', guarded: boolean): Readback {
  const item = cases.find(c => c.id === (trial === 'owner' ? 'unknown' : trial))!
  const result = execute(SQL, item.kind, guarded ? 'guarded' : 'plain', item.sql)
  const { actual, status, message } = result
  const rejected = guarded && trial !== 'zero'
  const reason = trial === 'owner' ? /FOREIGN KEY/ : /CHECK.*Stock_nonnegative/
  if (!actual || (rejected ? status !== 'error' || !reason.test(message) : status !== 'ok' || result.affected !== 1)) {
    throw new Error('沙盒执行异常，请重新核对。')
  }
  if (trial === 'owner') return {
    columns: ['订单数', '第 5 单客户', '无主订单'],
    rows: [[actual.orders, actual.customer ?? '未写入', actual.orphanCount]],
    message: guarded ? '客户表没有 C999，外键拒绝了第 5 单。' : '第 5 单写进去了，但找不到客户。',
    ok: actual.orders === 4 && actual.customer === null && actual.orphanCount === 0,
  }
  return {
    columns: ['商品', '原库存', '尝试写入', '回查库存'],
    rows: [['P1', 5, Number(item.input), actual.stock]],
    message: trial === 'zero' ? '售罄可以记 0。再试负数，才能区分这两份表。'
      : guarded ? '库存检查拒绝了负数，原有 5 箱还在。' : '负数写入成功，库存已失真。',
    ok: actual.stock === (trial === 'zero' ? 0 : 5),
  }
}

// 复跑时按主键跳过已有样例，不清空原库。只改变订单写入时机。
function seed(db: Database, customersFirst: boolean) {
  db.run(`PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS Product (
      ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL, Stock INTEGER NOT NULL CHECK (Stock >= 0)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS Customer (CustomerID TEXT PRIMARY KEY) STRICT;
    CREATE TABLE IF NOT EXISTS Orders (
      OrderID INTEGER PRIMARY KEY, CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID)
    ) STRICT;
    INSERT INTO Product (ProductID, ProductName, Stock) VALUES ('P1', '黔阳冰糖橙', 5)
      ON CONFLICT(ProductID) DO NOTHING;`)
  if (customersFirst) db.run("INSERT INTO Customer VALUES ('C1'),('C2') ON CONFLICT(CustomerID) DO NOTHING")
  try {
    db.run(`INSERT INTO Orders VALUES (1,'C1'),(2,'C2'),(3,'C1'),(4,'C2') ON CONFLICT(OrderID) DO NOTHING`)
  } catch (error) {
    if (customersFirst || !String(error).includes('FOREIGN KEY')) throw error
    return false
  }
  return true
}

function hasOrigin(db: Database) {
  return !!db.exec("SELECT 1 FROM pragma_table_info('Product') WHERE name = 'Origin'").length
}

function alter(db: Database, fill: boolean) {
  if (!hasOrigin(db)) db.run('ALTER TABLE Product ADD Origin TEXT')
  if (fill) db.run("UPDATE Product SET Origin = '黔阳' WHERE ProductID = 'P1' AND Origin IS NULL")
}

function counts(db: Database) {
  return db.exec(`SELECT (SELECT COUNT(*) FROM Product), (SELECT COUNT(*) FROM Customer),
    (SELECT COUNT(*) FROM Orders)`)[0].values[0].map(Number)
}

function matchesBaseline([products, customers, orders]: number[]) {
  return products === 1 && customers === 2 && orders === 4
}

function snapshot(db: Database, step: string) {
  const [stock, origin] = db.exec(`SELECT Stock, ${hasOrigin(db) ? 'Origin' : "'缺列'"}
    FROM Product WHERE ProductID = 'P1' AND ProductName = '黔阳冰糖橙'`)[0].values[0]
  const totals = counts(db)
  return {
    row: [step, totals.join(' / '), Number(stock), origin === null ? null : String(origin)],
    intact: matchesBaseline(totals) && stock === 5,
    filled: origin === '黔阳',
  }
}

function replay(db: Database, includeChange: boolean, step: string) {
  seed(db, true)
  if (includeChange) alter(db, true)
  return snapshot(db, step)
}

export function runTrial(SQL: SqlJsStatic, trial: Trial, correct: boolean): Readback {
  if (trial === 'negative' || trial === 'zero' || trial === 'owner') return checkRule(SQL, trial, correct)
  const db = new SQL.Database()
  try {
    if (trial === 'build') {
      const inserted = seed(db, correct)
      const row = counts(db)
      return {
        columns: ['商品', '客户', '订单'], rows: [row],
        message: inserted ? '四张订单都能找到客户。' : '客户还没写入，外键拒绝了这批订单。',
        ok: inserted && matchesBaseline(row),
      }
    }
    const columns = ['步骤', '商品 / 客户 / 订单', 'P1 库存', '产地']
    if (trial === 'peer') {
      const first = replay(db, correct, '异库首跑')
      const second = replay(db, correct, '同库再跑')
      const ok = [first, second].every(run => run.intact && run.filled)
      return {
        columns, rows: [first.row, second.row], ok,
        message: ok ? '两次都查到黔阳，记录没有重复。' : '两次行数都对，却缺了产地列。请补回改表步骤。',
      }
    }
    seed(db, true)
    const before = snapshot(db, '改前')
    alter(db, correct)
    const after = snapshot(db, '改后')
    const ok = before.intact && after.intact && after.filled
    return {
      columns, rows: [before.row, after.row], ok,
      message: ok ? '产地已填，原有库存和行数不变。' : '列已加好，原记录的产地仍是 NULL。',
    }
  } finally {
    db.close()
  }
}
