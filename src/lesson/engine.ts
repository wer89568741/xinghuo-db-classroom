import type { Database, SqlJsStatic, SqlValue } from 'sql.js'
import type { Case, Side } from './course.ts'
import type { Observation, Result } from './state.ts'

export type Job = { kind: Case['kind']; sql: string; sides: Side[] }
export type Reply = { side: Side; result: Result }

function errorMessage(e: unknown) {
  return (e instanceof Error ? e.message : String(e)).slice(0, 512)
}

export function incomplete(status: 'failed' | 'timeout' | 'canceled' | 'unsupported', message: string): Result {
  return { status, message: message.slice(0, 512), affected: null, actual: null, readError: '',
    columns: [], rows: [], clipped: false }
}

// Every run gets a new in-memory file. Only one rule differs between each pair.
function initialize(db: Database, kind: Job['kind'], side: Side) {
  const check = kind === 'order' || side === 'guarded'
  const foreignKey = kind === 'stock' || side === 'guarded'
  db.run(`PRAGMA foreign_keys = ON;
    CREATE TABLE Product (
      ProductID TEXT PRIMARY KEY NOT NULL, ProductName TEXT NOT NULL,
      Stock INTEGER NOT NULL ${check ? 'CONSTRAINT Stock_nonnegative CHECK (Stock >= 0)' : ''}
    ) STRICT;
    CREATE TABLE Customer (CustomerID TEXT PRIMARY KEY NOT NULL) STRICT;
    CREATE TABLE Orders (
      OrderID INTEGER PRIMARY KEY, CustomerID TEXT NOT NULL
      ${foreignKey ? 'REFERENCES Customer(CustomerID)' : ''}
    ) STRICT;
    INSERT INTO Product VALUES ('P1','黔阳冰糖橙',5);
    INSERT INTO Customer VALUES ('C1'),('C2');
    INSERT INTO Orders VALUES (1,'C1'),(2,'C2'),(3,'C1'),(4,'C2');`)
  const fkEnabled = db.exec('PRAGMA foreign_keys')[0]?.values[0][0] === 1
  const hasCustomerKey = !!db.exec('PRAGMA foreign_key_list(Orders)')[0]
  const checksOn = db.exec('PRAGMA ignore_check_constraints')[0]?.values[0][0] === 0
  const product = db.exec("SELECT sql FROM sqlite_master WHERE name='Product'")[0]?.values[0][0]
  if (!fkEnabled || !checksOn || hasCustomerKey !== foreignKey ||
      String(product).includes('Stock_nonnegative') !== check) {
    throw new Error('副本的约束设置不符，本次未执行。')
  }
  const start = inspect(db)
  if (start.stock !== 5 || start.orders !== 4 || start.orphanCount !== 0 || start.customer !== null ||
      start.customers.join(',') !== 'C1,C2') throw new Error('副本起点不符，请重试。')
}

function inspect(db: Database): Observation {
  const [[stock, orders, customer, orphanCount]] = db.exec(`SELECT
    (SELECT Stock FROM Product WHERE ProductID = 'P1'),
    (SELECT count(*) FROM Orders),
    (SELECT CustomerID FROM Orders WHERE OrderID = 5),
    (SELECT count(*) FROM Orders o LEFT JOIN Customer c
      ON o.CustomerID = c.CustomerID WHERE c.CustomerID IS NULL)`)[0].values
  const customers = db.exec('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 8')[0]
  return {
    stock: stock == null ? null : Number(stock),
    orders: Number(orders), customer: customer == null ? null : String(customer).slice(0, 100),
    orphanCount: Number(orphanCount),
    customers: customers?.values.map(v => String(v[0]).slice(0, 100)) ?? [],
  }
}

function displayValue(value: SqlValue) {
  if (value === null) return 'NULL'
  if (value instanceof Uint8Array) return `[${value.length} 字节]`
  return String(value).slice(0, 100)
}
function stripNotes(sql: string) {
  return sql.replace(/--[^\r\n]*|\/\*[\s\S]*?\*\//g, ' ').trim()
}

export function execute(SQL: SqlJsStatic, kind: Job['kind'], side: Side, sql: string): Result {
  if (sql.length > 4096 || sql.includes('\0')) return incomplete('unsupported', '请提交 4096 字以内的单条 SQL。')
  const verb = /^([a-z]+)\b/i.exec(stripNotes(sql))?.[1].toUpperCase()
  if (!verb || !['UPDATE', 'INSERT', 'SELECT', 'WITH'].includes(verb)) {
    return incomplete('unsupported', '本课副本支持单条 UPDATE、INSERT 或查询。请在机房验证 SQL Server 专用语句。')
  }
  let db: Database | undefined
  try {
    db = new SQL.Database()
    initialize(db, kind, side)
    const query = verb === 'SELECT' || verb === 'WITH'
    if (query) db.run('PRAGMA query_only = ON')
    const result: Result = { ...incomplete('failed', ''), status: 'ok' }
    try {
      const iterator = db.iterateStatements(sql)
      const step = iterator.next()
      if (!step.value) return incomplete('unsupported', '请先输入一条语句。')
      const statement = step.value
      try {
        if (stripNotes(iterator.getRemainingSQL())) return incomplete('unsupported', '一次只执行一条语句，请分开运行。')
        const columns = statement.getColumnNames()
        result.columns = columns.slice(0, 6).map(c => c.slice(0, 100))
        result.clipped = columns.length > 6
        while (statement.step()) {
          if (result.rows.length >= 8) {
            result.clipped = true
            if (query) break
          } else {
            result.rows.push(statement.get().slice(0, 6).map(displayValue))
          }
        }
        if (verb === 'UPDATE' || verb === 'INSERT') result.affected = db.getRowsModified()
      } finally { statement.free() }
    } catch (e) {
      if (query && errorMessage(e) === 'attempt to write a readonly database') {
        return incomplete('unsupported', '本课 WITH 只用于查询。修改数据请使用单条 UPDATE 或 INSERT。')
      }
      result.status = 'error'
      result.message = errorMessage(e)
    }
    // A failed write still needs a readback from this exact database.
    try { result.actual = inspect(db) }
    catch (e) { result.readError = errorMessage(e) }
    return result
  } catch (e) {
    return incomplete('failed', errorMessage(e))
  } finally { db?.close() }
}
