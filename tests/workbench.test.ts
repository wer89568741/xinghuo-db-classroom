import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import initSqlJs from 'sql.js'
import { createWorkbench } from '../src/demo/workbench.ts'

const SQL = await initSqlJs()
function workspace(t: TestContext) {
  const session = createWorkbench(SQL)
  t.after(session.close)
  return session.run
}

test('首课查询区分引擎版本、当前库与教学模拟标识', t => {
  const run = workspace(t)
  const empty = run('')
  assert.equal(empty.database, 'master')
  assert.deepEqual(empty.databases, ['master'])
  assert.deepEqual(empty.tables, [])
  assert.deepEqual(empty.results, [])
  const version = run('select @@version; SELECT DB_NAME() AS [当前库];')
  assert.equal(version.error, false)
  assert.match(String(version.results[0].rows[0][0]), /教学模拟.*SQLite/)
  assert.deepEqual(version.results[1], { columns: ['当前库'], rows: [['master']] })
  assert.match(version.messages.join(' '), /未连接 SQL Server/)
})

test('建库不会隐式切换，系统库只读，切换失败不继续写入', t => {
  const run = workspace(t)
  const created = run('CREATE DATABASE XN_Lab_A;')
  assert.equal(created.database, 'master')
  assert.deepEqual(created.databases, ['master', 'XN_Lab_A'])
  for (const sql of ['CREATE DATABASE model', 'CREATE DATABASE XN_Lab_a', 'CREATE TABLE Item (n INT)']) {
    assert.equal(run(sql).error, true, sql)
  }
  const active = run('use [xn_lab_a]\r\n go -- 切换完毕\r\n SELECT DB_NAME()')
  assert.deepEqual(active.results[0].rows, [['XN_Lab_A']])
  const mismatch = run('USE Missing; CREATE TABLE Wrong (n INT)')
  assert.equal(mismatch.error, true)
  assert.equal(mismatch.database, 'XN_Lab_A')
  assert.deepEqual(mismatch.tables, [])
  assert.equal(run('USE master; CREATE TABLE Wrong (n INT)').error, true)
})

test('批次分隔、字符串、注释和空查询均保留含义', t => {
  const run = workspace(t)
  const data = run(`CREATE DATABASE [示例]
GO
USE 示例
go
/* GO; DROP */
CREATE TABLE [dbo].[Note] (ID INT PRIMARY KEY, Msg NVARCHAR(80));
INSERT INTO Note VALUES (1, N'纸条;dbo. ''双引号'' -- 注释
GO
@@VERSION');
SELECT * FROM Note WHERE ID=2;
SELECT Msg FROM Note;`)
  assert.equal(data.error, false, data.messages.join(' '))
  assert.deepEqual(data.results[0], { columns: ['ID', 'Msg'], rows: [] })
  assert.deepEqual(data.results[1].rows, [["纸条;dbo. '双引号' -- 注释\nGO\n@@VERSION"]])
  assert.deepEqual(data.tables, [{ name: 'Note', columns: ['ID', 'Msg'] }])
})

test('加列与写值分步执行，负数及非整数被拦下，售罄值可以写入', t => {
  const run = workspace(t)
  const stock = 'SELECT Stock, Origin FROM Goods WHERE Code = 1'
  assert.equal(run(`CREATE DATABASE A; USE A;
    CREATE TABLE dbo.Goods (Code INT PRIMARY KEY, Stock INT NOT NULL CHECK (Stock >= 0));
    INSERT INTO Goods VALUES (1,5);
    ALTER TABLE dbo.Goods ADD Origin NVARCHAR(10) NULL`).error, false)
  assert.deepEqual(run(stock).results[0].rows, [[5, null]])
  const failed = run(`UPDATE Goods SET Origin=N'黔阳' WHERE Code=1;
    UPDATE Goods SET Stock=-5 WHERE Code=1;
    UPDATE Goods SET Stock=8 WHERE Code=1`)
  assert.equal(failed.error, true)
  assert.match(failed.messages.join(' '), /第 2 条.*CHECK/)
  assert.equal(run('UPDATE Goods SET Stock=1.2 WHERE Code=1').error, true)
  assert.deepEqual(run(stock).results[0].rows, [[5, '黔阳']])
  assert.deepEqual(run('UPDATE Goods SET Stock=0 WHERE Code=1; ' + stock).results[0].rows, [[0, '黔阳']])
})

test('外键要先建被引用表，拒绝找不到客户的记录，同一库可独立回查', t => {
  const run = workspace(t)
  run('CREATE DATABASE A; USE A')
  const create = 'CREATE TABLE Sale (ID INT PRIMARY KEY, Buyer VARCHAR(10) REFERENCES dbo.Customer(ID))'
  assert.match(run(create).messages.join(' '), /被引用的表/)
  assert.equal(run('CREATE TABLE Customer (ID VARCHAR(10) PRIMARY KEY);' + create).error, false)
  assert.equal(run("INSERT INTO Sale VALUES (7,'C1')").error, true)
  assert.equal(run("INSERT INTO Customer VALUES ('C1'); INSERT INTO Sale VALUES (7,'C1')").error, false)
  assert.match(run("INSERT INTO Sale VALUES (8,'C999')").messages.join(' '), /FOREIGN KEY/)
  assert.deepEqual(run('SELECT COUNT(*) FROM Sale s JOIN Customer c ON c.ID=s.Buyer').results[0].rows, [[1]])
})

test('练习库和工作线程互相隔离，同库重跑不会静默清表', t => {
  const run = workspace(t)
  const other = workspace(t)
  const sample = 'CREATE TABLE Marker (ID INT PRIMARY KEY); INSERT INTO Marker VALUES (1), (2)'
  assert.equal(run('CREATE DATABASE A; USE A;' + sample).error, false)
  assert.deepEqual(run('CREATE DATABASE B; USE B').tables, [])
  assert.equal(run(sample).error, false)
  assert.equal(run('INSERT INTO Marker VALUES (3)').error, false)
  assert.equal(run(sample).error, true)
  assert.deepEqual(run('SELECT COUNT(*) FROM Marker').results[0].rows, [[3]])
  assert.deepEqual(run('USE A;SELECT COUNT(*) FROM Marker').results[0].rows, [[2]])
  assert.equal(other('USE A').error, true)
  assert.deepEqual(other('CREATE DATABASE A; USE A').tables, [])
})

test('商家后台读取当前库真实商品，区分缺列、空表、空值与失败后的原库存', t => {
  const run = workspace(t)
  assert.equal(run('').storefront, null)
  const partial = run(`CREATE DATABASE Demo; USE Demo;
    CREATE TABLE dbo.product (ProductID INT PRIMARY KEY, ProductName NVARCHAR(20))`)
  assert.equal(partial.storefront, null)
  assert.deepEqual(run('ALTER TABLE Product ADD Stock INT CHECK(Stock>=0)').storefront, [])
  const item = { id: '1', name: '梨', stock: 7, origin: null }
  assert.deepEqual(run("INSERT INTO Product VALUES (1,N'梨',7)").storefront, [item])
  const bad = run('UPDATE Product SET Stock=-2 WHERE ProductID=1')
  assert.equal(bad.error, true)
  assert.deepEqual(bad.storefront, [item])
  assert.deepEqual(run('ALTER TABLE Product ADD Origin NVARCHAR(20)').storefront, [item])
  const updated = run("UPDATE product SET stock=0, origin=N'湖南' WHERE ProductID=1")
  assert.deepEqual(updated.storefront, [{ ...item, stock: 0, origin: '湖南' }])
  assert.equal(run('CREATE DATABASE Empty; USE Empty').storefront, null)
  assert.deepEqual(run('USE Demo').storefront, updated.storefront)
  const more = Array.from({ length: 24 }, (_, n) => "(" + (n + 2) + ",N'桃',NULL,NULL)").join(',')
  const list = run('INSERT INTO Product VALUES ' + more).storefront!
  assert.equal(list.length, 20)
  assert.deepEqual(list.at(-1), { id: '20', name: '桃', stock: null, origin: null })
})

test('回信证据区分缺表、空表、缺字段、无主订单与无法探测的规则', t => {
  const run = workspace(t)
  const blank = {
    counts: [null, null, null], sample: false, primaryKeys: false, origin: false, orphans: null,
    stockCheck: null, foreignKey: null,
  }
  assert.deepEqual(run('').evidence, blank)
  const partial = run(`CREATE DATABASE Partial; USE Partial;
    CREATE TABLE Product (ProductID TEXT);
    CREATE TABLE Orders (CustomerID TEXT);
    INSERT INTO Product VALUES ('P1')`)
  assert.deepEqual(partial.evidence, { ...blank, counts: [1, null, 0] })
  const incomplete = run(`CREATE TABLE Customer (CustomerID TEXT);
    INSERT INTO Orders VALUES (NULL),('C1'),('C999'); INSERT INTO Customer VALUES ('C1')`)
  assert.deepEqual(incomplete.evidence, { ...blank, counts: [1, 1, 3], orphans: 2 })
  assert.deepEqual(run('USE master').evidence, blank)
})

test('库存探测同时验证负值拒绝和售罄合法，未设置检查及误拦 0 均不通过', t => {
  const run = workspace(t)
  for (const [i, constraint] of ['', 'CHECK(Stock>0)', 'CHECK(Stock>=0)'].entries()) {
    const reply = run(`CREATE DATABASE Stock${i}; USE Stock${i};
      CREATE TABLE Product (ProductID TEXT, Stock INT ${constraint});
      INSERT INTO Product VALUES ('P1',8)`)
    assert.equal(reply.evidence.stockCheck, i === 2)
    assert.deepEqual(run('SELECT Stock FROM Product').results[0].rows, [[8]])
  }
})

test('订单探测不会把其他失败当成外键拦截，也不会新增第 5 单', t => {
  const run = workspace(t)
  const reply = run(`CREATE DATABASE Unchecked; USE Unchecked;
    CREATE TABLE Customer (CustomerID TEXT); INSERT INTO Customer VALUES ('C1');
    CREATE TABLE Orders (OrderID INT, CustomerID TEXT)`)
  assert.equal(reply.evidence.foreignKey, false)
  assert.deepEqual(run('SELECT COUNT(*) FROM Orders').results[0].rows, [[0]])
  assert.equal(run("INSERT INTO Orders VALUES (5,'C1')").evidence.foreignKey, null)
  const missing = run(`CREATE DATABASE Extra; USE Extra;
    CREATE TABLE Customer (CustomerID TEXT); INSERT INTO Customer VALUES ('C1');
    CREATE TABLE Orders (OrderID INT, CustomerID TEXT, Detail TEXT NOT NULL)`)
  assert.equal(missing.error, false)
  assert.equal(missing.evidence.foreignKey, null)
})

test('回信逐条核对给定样例与产地，两种约束探测后保留本人数据', t => {
  const run = workspace(t)
  // 测试用 SQLite 最小结构，分别验证数据匹配与约束，不生成机房交付脚本。
  run('CREATE DATABASE Evidence; USE Evidence; CREATE TABLE Product (ProductID TEXT, ProductName TEXT, Stock INT CHECK(Stock>=0), Origin TEXT)')
  run("INSERT INTO Product VALUES ('P1','黔阳冰糖橙',5,NULL)")
  run("CREATE TABLE Customer (CustomerID TEXT UNIQUE); INSERT INTO Customer VALUES ('C2'),('C1')")
  run('CREATE TABLE Orders (OrderID INT, CustomerID TEXT REFERENCES Customer(CustomerID))')
  const mixed = run("INSERT INTO Orders VALUES (4,'C2'),(3,'C2'),(1,'C1'),(2,'C2')")
  assert.deepEqual(mixed.evidence, {
    counts: [1, 2, 4], sample: false, primaryKeys: false, origin: false, orphans: 0, stockCheck: true, foreignKey: true,
  })
  const revised = run("UPDATE Orders SET CustomerID='C1' WHERE OrderID=3; UPDATE Product SET Origin=N'黔阳' WHERE ProductID='P1'")
  assert.deepEqual(revised.evidence, { ...mixed.evidence, sample: true, origin: true })
  assert.deepEqual(run('SELECT Stock FROM Product; SELECT COUNT(*) FROM Orders').results.map(x => x.rows), [[[5]], [[4]]])
  assert.deepEqual(run("UPDATE Product SET Stock=-5 WHERE ProductID='P1'").evidence, revised.evidence)
  assert.equal(run("UPDATE Product SET Stock=0 WHERE ProductID='P1'").evidence.sample, false)
  assert.deepEqual(run('SELECT Stock FROM Product').results[0].rows, [[0]])
  assert.equal(run("INSERT INTO Customer VALUES ('C999')").evidence.foreignKey, null)
})

test('拒绝越界指令、整表改写和设置变更，保留原始约束与内容', t => {
  const run = workspace(t)
  run('CREATE DATABASE A; USE A; CREATE TABLE Safe (N INT CHECK(N>0)); INSERT INTO Safe VALUES (1)')
  for (const sql of [
    'DrOp TABLE Safe', 'ALTER TABLE Safe DROP COLUMN N', 'DELETE FROM Safe', 'TRUNCATE TABLE Safe',
    'UPDATE Safe SET N=4', 'REPLACE INTO Safe VALUES (3)', 'pRAGMA ignore_check_constraints = ON',
    'SELECT 1; /* 只读 */ PRAGMA foreign_keys = OFF', "ATTACH DATABASE ':memory:' AS ext",
    "SELECT load_extension('extension')", "SELECT [readfile]('example')", 'SELECT printf(1)',
    'SELECT randomblob(32)', "SELECT * FROM pragma_table_info('Safe')", 'CREATE VIRTUAL TABLE Extra',
    'CREATE TABLE temp.Safe (N INT)', 'CREATE TABLE master.Wrong (N INT)',
    'UPDATE Safe SET N=0 WHERE N=1', 'SELECT 1\0', "SELECT '未闭合", 'SELECT 1 /* 未闭合',
  ]) assert.equal(run(sql).error, true, sql)
  assert.deepEqual(run('SELECT * FROM Safe').results[0].rows, [[1]])
})

test('限制输入长度、批次数、返回行列及常驻库数', t => {
  const run = workspace(t)
  assert.equal(run(' '.repeat(12001)).error, true)
  assert.equal(run('SELECT 1;'.repeat(33)).error, true)
  for (let i = 0; i < 8; i++) assert.equal(run('CREATE DATABASE Lab' + i).error, false)
  assert.equal(run('CREATE DATABASE TooMany').error, true)
  const values = Array.from({ length: 41 }, (_, i) => '(' + i + ')').join(',')
  const result = run('USE Lab0; CREATE TABLE Items (n INT); INSERT INTO Items VALUES ' + values +
    '; SELECT * FROM Items; SELECT 1,2,3,4,5,6,7,8,9,10,11,12,13; SELECT COUNT(*) FROM Items;')
  assert.equal(result.results[0].rows.length, 40)
  assert.equal(result.results[1].columns.length, 12)
  assert.deepEqual(result.results[2].rows, [[41]])
  assert.match(result.messages.join(' '), /已截取/)
})

test('回信逐表核实主键，复合键不能冒充单一编号', t => {
  const run = workspace(t)
  for (const [name, cols] of [['A','OrderID INT PRIMARY KEY'],['B','OrderID INT, Tag INT, PRIMARY KEY(OrderID,Tag)']]) {
    const info = run('CREATE DATABASE '+name+'; USE '+name+'; CREATE TABLE Product (ProductID TEXT PRIMARY KEY); CREATE TABLE Customer (CustomerID TEXT PRIMARY KEY); CREATE TABLE Orders ('+cols+');')
    assert.equal(info.error, false)
    assert.equal(info.evidence.primaryKeys, name === 'A')
  }
})

test('重复执行仅使用同一份新库，第二次可暴露重建冲突，原窗口同名库不受影响', t => {
  const work = createWorkbench(SQL)
  t.after(work.close)
  const original = work.run('CREATE DATABASE XN_Review; USE XN_Review; CREATE TABLE Product (Marker INT); INSERT INTO Product VALUES (42)')
  const review = work.replay('CREATE TABLE Product (Marker INT); INSERT INTO Product VALUES (1),(2)')
  assert.equal(review.first.error, false)
  assert.deepEqual(review.first.evidence.counts, [2, null, null])
  assert.equal(review.second.error, true)
  assert.match(review.second.messages.join(' '), /already exists/)
  assert.deepEqual(review.second.evidence.counts, [2, null, null])
  const after = work.run('SELECT Marker FROM Product')
  assert.equal(after.database, original.database)
  assert.deepEqual(after.databases, original.databases)
  assert.deepEqual(after.results[0].rows, [[42]])
})

test('受限的三种 IF 支持空库首跑和原样再跑，命名、字段与样例不会被重复追加', t => {
  const work = createWorkbench(SQL)
  t.after(work.close)
  const sql = `IF OBJECT_ID(N'dbo.Product', N'U') IS NULL
      CREATE TABLE dbo.Product (ProductID VARCHAR(8), ProductName NVARCHAR(20), Stock INT);
    GO
    IF NOT EXISTS (SELECT 1 FROM [dbo].[Product])
      INSERT INTO dbo.Product VALUES ('P1',N'梨',3);
    IF COL_LENGTH('dbo.Product', N'Origin') IS NULL
      ALTER TABLE [dbo].Product ADD Origin NVARCHAR(20);
    UPDATE Product SET Origin = N'黔阳' WHERE ProductID = 'P1';
    SELECT * FROM Product;`
  const repeated = work.replay(sql)
  assert.equal(repeated.first.error, false, repeated.first.messages.join(' '))
  assert.equal(repeated.second.error, false, repeated.second.messages.join(' '))
  assert.equal(repeated.second.messages.filter(m => m.includes('跳过')).length, 3)
  assert.equal(repeated.first.evidence.origin, true)
  assert.deepEqual(repeated.first.evidence.counts, [1, null, null])
  assert.deepEqual(repeated.second.evidence, repeated.first.evidence)
  assert.deepEqual(work.run('').databases, ['master'])
  assert.deepEqual(work.replay(sql), repeated)
})

test('普通工作台支持按编号补样例，不允许条件与执行目标不一致', t => {
  const run = workspace(t)
  run('CREATE DATABASE Test; USE Test')
  const sql = `IF OBJECT_ID('dbo.Customer') IS NULL CREATE TABLE Customer (CustomerID TEXT);
    IF NOT EXISTS (SELECT 1 FROM dbo.Customer WHERE CustomerID=N'C1') INSERT INTO Customer VALUES ('C1');
    IF NOT EXISTS (SELECT * FROM Customer WHERE CustomerID='C2') INSERT INTO dbo.Customer VALUES ('C2');`
  assert.equal(run(sql).error, false)
  assert.deepEqual(run(sql).evidence.counts, [null, 2, null])
  for (const mismatch of [
    "IF OBJECT_ID('Customer') IS NULL CREATE TABLE Extra (ID INT)",
    "IF COL_LENGTH('Customer', 'X') IS NULL ALTER TABLE Customer ADD Y INT",
    "IF NOT EXISTS (SELECT 1 FROM Customer) INSERT INTO Other VALUES ('C2')",
    "IF NOT EXISTS (SELECT 1 FROM Customer WHERE 1=1) INSERT INTO Customer VALUES ('C3')",
    "IF NOT EXISTS (SELECT 1 FROM Customer) DELETE FROM Customer",
  ]) assert.equal(run(mismatch).error, true, mismatch)
  assert.deepEqual(run('SELECT * FROM Customer').results[0].rows, [['C1'], ['C2']])
})

test('拒绝空脚本、额外建库与切库，复跑失败不影响原窗口和预先存在的数据', t => {
  const work = createWorkbench(SQL)
  t.after(work.close)
  work.run('CREATE DATABASE A; USE A')
  for (const input of [
    ' -- 无语句', 'USE master;', 'USE XN_Review;', 'CREATE /* 注释 */ DATABASE Other;',
    'CREATE TABLE Product (ID INT);\nGO\nuse A;',
  ]) {
    const result = work.replay(input)
    for (const attempt of [result.first, result.second]) {
      assert.equal(attempt.error, true, input)
      assert.deepEqual(attempt.evidence.counts, [null, null, null])
    }
  }
  assert.equal(work.run('').database, 'A')
  assert.deepEqual(work.run('').tables, [])
})
