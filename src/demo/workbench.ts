import type { Database, SqlJsStatic, SqlValue } from 'sql.js'

type Cell = string | number | null
export type QueryReply = {
  database: string
  databases: string[]
  tables: { name: string; columns: string[] }[]
  storefront: { id: string; name: string; stock: number | null; origin: string | null }[] | null
  evidence: {
    counts: (number | null)[]
    orphans: number | null
    sample: boolean
    primaryKeys: boolean
    origin: boolean
    stockCheck: boolean | null
    foreignKey: boolean | null
  }
  results: { columns: string[]; rows: Cell[][] }[]
  messages: string[]
  error: boolean
}
type Attempt = Pick<QueryReply, 'error' | 'messages' | 'evidence'>
export type ReplayResult = { first: Attempt; second: Attempt }

export function emptyEvidence(): QueryReply['evidence'] {
  return { counts: [null, null, null], orphans: null, sample: false, primaryKeys: false, origin: false, stockCheck: null, foreignKey: null }
}

// 只接受课堂片段。保留字符串原文，避免把值中的 GO、分号、dbo. 或注释当成指令。
const token = /[ \t]+|\r?\n|--[^\r\n]*|\/\*[\s\S]*?\*\/|[nN]?'(?:''|[^'])*'|\[[\p{L}\d_ ]+\]|"[\p{L}\d_ ]+"|@@VERSION\b|[\p{L}_][\p{L}\d_]*|\d+(?:\.\d+)?|<>|!=|<=|>=|[(),.;=*+\-<>/%]/iuy
const identifier = /^[\p{L}_][\p{L}\d_]{0,62}$/u
const bare = (s: string) => /^[\["]/.test(s) ? s.slice(1, -1) : s

function statements(input: string) {
  if (typeof input !== 'string' || input.length > 12000 || input.includes('\0')) {
    throw new Error('请分段执行，每次不超过 12000 字。')
  }
  const out: string[][] = []
  let current: string[] = []
  let line: string[] = []
  function finish() {
    if (current.length) out.push(current)
    current = []
  }
  function endLine() {
    if (line.length === 1 && line[0].toUpperCase() === 'GO') finish()
    else for (const part of line) {
      if (part === ';') finish()
      else current.push(part)
    }
    line = []
  }
  token.lastIndex = 0
  while (token.lastIndex < input.length) {
    const item = token.exec(input)?.[0]
    if (!item || item === '/' && input[token.lastIndex] === '*') {
      throw new Error('有未闭合的引号、注释或不支持的符号。请检查 SQL。')
    }
    if (item.startsWith('--') || item.startsWith('/*') || /^[ \t]/.test(item)) continue
    if (item.endsWith('\n')) endLine()
    else line.push(item.replace(/^N'/i, "'"))
  }
  endLine()
  finish()
  if (out.length > 32) throw new Error('一次最多执行 32 条语句。')
  return out
}

function schema(db: Database): QueryReply['tables'] {
  const objects = db.exec("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name")
  return (objects[0]?.values ?? []).map(([name]) => ({
    name: String(name),
    columns: db.exec('SELECT name FROM pragma_table_info(?) ORDER BY cid', [name])[0].values.map(row => String(row[0])),
  }))
}

// 商家后台只读取当前库的实表。缺表、缺列、空表与原行未填值是不同的状态。
function storefront(db: Database, tables: QueryReply['tables']): QueryReply['storefront'] {
  const product = tables.find(t => t.name.toUpperCase() === 'PRODUCT')
  if (!product) return null
  const columns = product.columns.map(name => name.toUpperCase())
  if (!['PRODUCTID', 'PRODUCTNAME', 'STOCK'].every(key => columns.includes(key))) return null
  const origin = columns.includes('ORIGIN') ? 'Origin' : 'NULL'
  const data = db.exec(`SELECT ProductID, ProductName, Stock, ${origin} FROM main.Product ORDER BY ProductID LIMIT 20`)
  return (data[0]?.values ?? []).map(([id, name, stock, place]) => ({
    id: String(id ?? ''), name: String(name ?? ''),
    stock: typeof stock === 'number' && Number.isFinite(stock) ? stock : null,
    origin: place === null ? null : String(place),
  }))
}

// 每个对照从相同起点开始。只核验指定约束的错误，缺列、缺样例和其他失败均留待人工核查。
function probe(db: Database, sql: string, expected: RegExp) {
  db.run('SAVEPOINT verify_rule')
  try {
    db.run(sql)
    return db.getRowsModified() === 1 ? 'accepted' : null
  } catch (error) {
    return expected.test(String(error)) ? 'rejected' : null
  } finally {
    db.run('ROLLBACK TO verify_rule; RELEASE verify_rule')
  }
}

function evidence(db: Database, tables: QueryReply['tables']): QueryReply['evidence'] {
  const proof = emptyEvidence()
  function has(table: string, ...columns: string[]) {
    const entry = tables.find(t => t.name.toLowerCase() === table.toLowerCase())
    return entry && columns.every(column => entry.columns.some(c => c.toLowerCase() === column.toLowerCase()))
  }
  function count(sql: string) {
    return Number(db.exec(sql)[0].values[0][0])
  }
  proof.counts = ['Product', 'Customer', 'Orders'].map(name =>
    has(name) ? count('SELECT COUNT(*) FROM ' + name) : null)
  proof.primaryKeys = [['Product','ProductID'],['Customer','CustomerID'],['Orders','OrderID']].every(([name, key]) => {
    if (!has(name, key)) return false
    const names = db.exec('SELECT name FROM pragma_table_info(?) WHERE pk>0', [name])[0]?.values
    return names?.length === 1 && String(names[0][0]).toLowerCase() === key.toLowerCase()
  })
  const p1 = has('Product', 'ProductID') && count("SELECT COUNT(*) FROM Product WHERE ProductID='P1'") === 1
  if (p1 && has('Product', 'Origin')) {
    proof.origin = count("SELECT COUNT(*) FROM Product WHERE ProductID='P1' AND Origin='黔阳'") === 1
  }
  if (p1 && has('Product', 'Stock')) {
    const zero = probe(db, "UPDATE Product SET Stock=0 WHERE ProductID='P1'", /CHECK constraint failed/)
    const negative = probe(db, "UPDATE Product SET Stock=-5 WHERE ProductID='P1'", /CHECK constraint failed/)
    if (zero && negative) proof.stockCheck = zero === 'accepted' && negative === 'rejected'
  }
  if (!has('Customer', 'CustomerID') || !has('Orders', 'CustomerID')) return proof
  proof.orphans = count(`SELECT COUNT(*) FROM Orders
    WHERE CustomerID IS NULL OR CustomerID NOT IN (SELECT CustomerID FROM Customer WHERE CustomerID IS NOT NULL)`)
  if (!has('Orders', 'OrderID')) return proof
  if (proof.counts[0] === 1 && proof.counts[1] === 2 && proof.counts[2] === 4 &&
      has('Product', 'ProductID', 'ProductName', 'Stock')) {
    const customers = db.exec('SELECT CustomerID FROM Customer ORDER BY CustomerID')[0].values
    const orders = db.exec('SELECT OrderID,CustomerID FROM Orders ORDER BY OrderID')[0].values
    proof.sample = count("SELECT COUNT(*) FROM Product WHERE ProductID='P1' AND ProductName='黔阳冰糖橙' AND Stock=5") === 1
      && customers[0][0] === 'C1' && customers[1][0] === 'C2'
      && orders.every(([id, buyer], i) => id === i + 1 && buyer === (i % 2 ? 'C2' : 'C1'))
  }
  if (count("SELECT COUNT(*) FROM Customer WHERE CustomerID='C1'") === 1 &&
      !count("SELECT COUNT(*) FROM Customer WHERE CustomerID='C999'") &&
      !count('SELECT COUNT(*) FROM Orders WHERE OrderID=5')) {
    const insert = 'INSERT INTO Orders (OrderID,CustomerID) VALUES '
    const known = probe(db, insert + "(5,'C1')", /FOREIGN KEY constraint failed/)
    const missing = probe(db, insert + "(5,'C999')", /FOREIGN KEY constraint failed/)
    if (known === 'accepted' && missing) {
      const referencesCustomer = count(`SELECT COUNT(*) FROM pragma_foreign_key_list('Orders')
        WHERE lower("from")='customerid' AND lower("table")='customer'
        AND (lower("to")='customerid' OR "to" IS NULL)`)
      proof.foreignKey = missing === 'rejected' && referencesCustomer > 0
    }
  }
  return proof
}

// 只保留教学所需语句和函数。限定输入与输出大小，耗时过长由宿主终止整个 Worker。
const forbidden = /^(?:ATTACH|DETACH|PRAGMA|PRAGMA_.*|SQLITE_.*|VACUUM|DROP|TRUNCATE|DELETE|REPLACE|RENAME|CONFLICT|RETURNING|WITH|TRIGGER|VIRTUAL|GENERATED|CASCADE|LOAD_EXTENSION|OPENROWSET|OPENDATASOURCE|EXEC|EXECUTE)$/i
const allowedCall = /^(?:SELECT|FROM|AS|IN|EXISTS|VALUES|WHERE|ON|AND|OR|NOT|CHECK|DEFAULT|KEY|UNIQUE|COUNT|MIN|MAX|SUM|AVG|ABS|ROUND|COALESCE|NULLIF|CAST|DB_NAME|N?VARCHAR|N?CHAR|DECIMAL|NUMERIC)$/i

function withoutDbo(parts: string[]) {
  return parts.filter((word, index) =>
    !(bare(word).toUpperCase() === 'DBO' && parts[index + 1] === '.') &&
    !(word === '.' && index > 0 && bare(parts[index - 1]).toUpperCase() === 'DBO'))
}

// 仅识别三种 SQL Server 单语句条件。条件和目标必须指向同一张表或同一列。
function conditional(db: Database, parts: string[], tables: QueryReply['tables']) {
  if (parts[0]?.toUpperCase() !== 'IF') return parts
  const close = parts.indexOf(')')
  const guard = parts.slice(0, close + 1).map(t => t.toUpperCase())
  const action = parts.slice(close + 1)
  const prefix = action.slice(0, 4).join(' ').toUpperCase()
  const invalid = new Error('请核对 IF 条件及后续语句。沙盒支持 OBJECT_ID 建表、COL_LENGTH 加列、NOT EXISTS 插入。')
  if (guard[1] === 'NOT') {
    // IF NOT EXISTS (SELECT 1 FROM 表名 [WHERE 列名 = 常量]) INSERT INTO 表名 …
    if (!/^IF NOT EXISTS \( SELECT (?:1|\*) FROM$/.test(guard.slice(0, 7).join(' ')) ||
        !identifier.test(bare(guard[7] ?? '')) || !prefix.startsWith('INSERT INTO ') ||
        bare(guard[7]) !== bare(action[2] ?? '').toUpperCase()) throw invalid
    let query = 'SELECT 1 FROM ' + parts[7]
    const args: (number | string)[] = []
    if (close === 12 && guard[8] === 'WHERE' && identifier.test(bare(guard[9])) && guard[10] === '=') {
      const value = parts[11]
      if (value.startsWith("'")) args.push(value.slice(1, -1).replaceAll("''", "'"))
      else if (/^\d+$/.test(value)) args.push(Number(value))
      else throw invalid
      query += ' WHERE ' + parts[9] + ' = ?'
    } else if (close !== 8) throw invalid
    return db.exec(query + ' LIMIT 1', args).length ? null : action
  }
  if (guard[2] !== '(' || !guard[3]?.startsWith("'") || !prefix.startsWith('IS NULL ')) throw invalid
  const name = bare(guard[3].slice(1, -1).replace(/^(?:DBO|\[DBO\])\./, ''))
  if (!identifier.test(name) || name !== bare(action[4] ?? '').toUpperCase()) throw invalid
  const table = tables.find(t => t.name.toUpperCase() === name)
  if (guard[1] === 'OBJECT_ID' && prefix === 'IS NULL CREATE TABLE' &&
      (close === 4 || close === 6 && guard[4] === ',' && guard[5] === "'U'")) {
    return table ? null : action.slice(2)
  }
  if (guard[1] === 'COL_LENGTH' && prefix === 'IS NULL ALTER TABLE' && close === 6 &&
      guard[4] === ',' && guard[5].startsWith("'") && action[5]?.toUpperCase() === 'ADD') {
    const column = bare(guard[5].slice(1, -1))
    if (!identifier.test(column) || column !== bare(action[6] ?? '').toUpperCase()) throw invalid
    return table?.columns.some(c => c.toUpperCase() === column) ? null : action.slice(2)
  }
  throw invalid
}

function translate(tokens: string[], reply: QueryReply, version: string) {
  const upper = tokens.map(t => t.toUpperCase())
  const [verb, second] = upper
  const create = verb === 'CREATE' && second === 'TABLE'
  const alter = verb === 'ALTER' && second === 'TABLE' && upper[3] === 'ADD'
  const insert = verb === 'INSERT' && second === 'INTO' && upper.includes('VALUES')
  const update = verb === 'UPDATE' && upper[2] === 'SET'
  const select = verb === 'SELECT'
  if (!(select || create || insert || update || alter)) {
    throw new Error('练习库支持建表、加列、插入、按条件更新和查询。请勿删除对象或执行外部指令。')
  }
  if (!select && reply.database === 'master') throw new Error('master 为只读系统库。请先用 USE 切换到个人练习库。')
  const target = update ? 1 : 2
  if (!select && (!identifier.test(bare(tokens[target] ?? '')) || tokens[target + 1] === '.')) {
    throw new Error('请在当前练习库使用简单表名，可加 dbo. 前缀。')
  }
  if (update && !upper.includes('WHERE')) throw new Error('更新前请用 WHERE 指定要修改的记录。')
  if ((!select && upper.includes('SELECT')) || (select && upper.includes('INTO'))) {
    throw new Error('请将写入与查询分成两条语句。')
  }
  if (create && reply.tables.length >= 16) throw new Error('每个练习库最多 16 张表。')
  if (upper.includes('@@VERSION') || upper.includes('DB_NAME')) {
    if (!select) throw new Error('请单独查询版本和当前库名。')
    reply.messages.push('版本与当前库名为教学模拟，未连接 SQL Server。')
  }
  for (const [i, word] of tokens.entries()) {
    const name = bare(word)
    if (forbidden.test(name)) throw new Error('此操作不在课堂沙盒允许的范围内。')
    if (tokens[i + 1] === '(' && !allowedCall.test(word) && !['TABLE', 'INTO', 'REFERENCES'].includes(upper[i - 1])
      && !['(', ',', '=', '+', '-', '*', '/'].includes(word)) {
      throw new Error('暂不支持该函数或语法，请使用基础 SQL 片段。')
    }
    if (upper[i] === 'REFERENCES') {
      const parent = bare(tokens[i + 1] ?? '')
      if (!reply.tables.some(t => t.name.toUpperCase() === parent.toUpperCase())) {
        throw new Error('外键引用的表 ' + parent + ' 尚未创建。请先建被引用的表。')
      }
    }
    if (upper[i] === '@@VERSION') tokens[i] = "'" + version + "'"
  }
  // 在这一小组类型上保留整数及文本约束。长度、排序规则仍按 SQLite 处理。
  if (create || alter) {
    for (let i = 0; i < tokens.length; i++) {
      if (/^N?(?:VAR)?CHAR$/.test(upper[i]) && upper[i + 1] === '(' && /^\d+$/.test(upper[i + 2]) && upper[i + 3] === ')') {
        tokens[i] = 'TEXT'
        tokens[i + 1] = tokens[i + 2] = tokens[i + 3] = ''
      }
    }
    if (create) tokens.push('STRICT')
  }
  return { sql: tokens.join(' '), select, change: insert || update }
}

function cell(value: SqlValue): Cell {
  if (value instanceof Uint8Array) return '[' + value.length + ' 字节]'
  return typeof value === 'string' && value.length > 180 ? value.slice(0, 180) + '…' : value
}

export function createWorkbench(SQL: SqlJsStatic) {
  const databases = new Map<string, Database>()
  function add(name: string) {
    const db = new SQL.Database()
    db.run('PRAGMA foreign_keys=ON; PRAGMA max_page_count=128;')
    if (name === 'master') db.run('PRAGMA query_only=ON')
    db.create_function('DB_NAME', () => name)
    databases.set(name, db)
    return db
  }
  let database = 'master'
  let db = add(database)
  const version = '教学模拟 · SQLite ' + db.exec('SELECT sqlite_version()')[0].values[0][0]

  function run(input: string, review = false): QueryReply {
    const reply: QueryReply = {
      database, databases: [], tables: schema(db), storefront: null, evidence: emptyEvidence(), results: [], messages: [], error: false,
    }
    let number = 0
    try {
      const batch = statements(input)
      if (review && !batch.length) throw new Error('请先写入需要复跑的表和数据脚本。')
      if (review && batch.some(parts => parts[0].toUpperCase() === 'USE' ||
        parts.slice(0, 2).join(' ').toUpperCase() === 'CREATE DATABASE')) {
        throw new Error('复跑已选定 XN_Review 空库。请移除 CREATE DATABASE 和 USE 后重试。')
      }
      if (!batch.length) reply.messages.push('SQLite 内存沙盒已就绪。建库与切库为教学模拟。')
      for (const parts of batch) {
        number++
        const use = parts[0].toUpperCase() === 'USE'
        const create = parts.slice(0, 2).join(' ').toUpperCase() === 'CREATE DATABASE'
        if (use || create) {
          const name = bare(parts.at(-1)!)
          if (parts.length !== (use ? 2 : 3) || !identifier.test(name)) throw new Error('请填写简单的练习库名，并用分号或单行 GO 分隔语句。')
          const existing = [...databases.keys()].find(key => key.toUpperCase() === name.toUpperCase())
          if (use) {
            if (!existing) throw new Error('找不到练习库 ' + name + '。请先建库。')
            database = reply.database = existing
            db = databases.get(database)!
            reply.tables = schema(db)
            reply.messages.push('教学模拟 · 当前库已切换到 ' + database + '。')
          } else {
            if (/^(master|tempdb|model|msdb)$/i.test(name)) throw new Error('不能使用系统库名。请换用个人练习库名。')
            if (existing) throw new Error('练习库 ' + existing + ' 已存在。请用 USE 切换或另建一个空库。')
            if (databases.size >= 9) throw new Error('本次最多创建 8 个个人练习库。')
            add(name)
            reply.messages.push('教学模拟 · 已创建空库 ' + name + '，当前仍在 ' + database + '。')
          }
          continue
        }
        const action = conditional(db, withoutDbo(parts), reply.tables)
        if (!action) {
          reply.messages.push('第 ' + number + ' 条 IF 条件不成立，跳过该语句。')
          continue
        }
        const { sql, select, change } = translate(action, reply, version)
        if (!select) {
          db.run(sql)
          if (change) reply.messages.push('影响了 ' + db.getRowsModified() + ' 行。')
          else {
            reply.tables = schema(db)
            reply.messages.push('表结构已更新。')
          }
          continue
        }
        const statement = db.prepare(sql)
        try {
          const columns = statement.getColumnNames().map(name => name === "'" + version + "'" ? '@@VERSION'
            : /^db_name\s*\(\s*\)$/i.test(name) ? 'DB_NAME()' : name.slice(0, 80))
          const rows: Cell[][] = []
          let clipped = columns.length > 12
          while (statement.step()) {
            if (rows.length === 40) { clipped = true; break }
            rows.push(statement.get().slice(0, 12).map(cell))
          }
          reply.results.push({ columns: columns.slice(0, 12), rows })
          reply.messages.push(clipped ? '结果已截取，最多显示 40 行、12 列。' : '返回 ' + rows.length + ' 行。')
        } finally { statement.free() }
      }
    } catch (error) {
      reply.error = true
      const message = error instanceof Error ? error.message.slice(0, 280) : '执行失败。'
      reply.messages.push((number ? '第 ' + number + ' 条语句出错。' : '') + message)
      if (number > 0) reply.messages.push('后续语句已停止，先前成功的操作仍保留。请单独回查。')
    }
    reply.databases = [...databases.keys()]
    reply.storefront = storefront(db, reply.tables)
    reply.evidence = evidence(db, reply.tables)
    return reply
  }

  // 独立实例与主窗口同名库也不共享数据。两次执行只更换起点，不改动用户脚本。
  function replay(input: string): ReplayResult {
    const review = createWorkbench(SQL)
    try {
      review.run('CREATE DATABASE XN_Review; USE XN_Review;')
      function attempt(): Attempt {
        const { error, messages, evidence } = review.run(input, true)
        return { error, messages, evidence }
      }
      return { first: attempt(), second: attempt() }
    } finally {
      review.close()
    }
  }
  return { run, replay, close() { for (const entry of databases.values()) entry.close() } }
}
