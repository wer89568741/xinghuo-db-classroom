'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const crypto = require('node:crypto');

const vendor = path.join(__dirname, '../vendor/sql-wasm-inline.js');
const source = path.join(__dirname, '../js/lab-engine.js');
globalThis.initSqlJs = require(vendor);
require(source);

const stock = "UPDATE Product SET Stock = -5 WHERE ProductID = 'P1';";
const order = "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999');";
let engine;
test.before(async () => { engine = await createLabEngine(); });
test.after(() => engine.close());

test('离线引擎文件通过 SHA-256 校验', () => {
  const digest = crypto.createHash('sha256').update(fs.readFileSync(vendor)).digest('hex');
  assert.equal(digest, 'b2e4d04078fbf750e1d8d4b5b1a6e8e704aa770b88ff2a9a424838ba4ae95259');
});

test('负库存实验只受 CHECK 影响，严格库拒绝时保留原值', () => {
  const open = engine.run('stock', false, stock);
  assert.deepEqual(open, {
    ok: true, before: 5, value: -5, changes: 1, orphanCount: 0, error: '',
    rows: [
      { ProductID: 'P1', ProductName: '黔阳冰糖橙', Stock: -5 },
      { ProductID: 'P2', ProductName: '炎陵黄桃', Stock: 8 }
    ]
  });
  const strict = engine.run('stock', true, stock);
  assert.match(strict.error, /CHECK constraint failed/);
  assert.deepEqual([strict.ok, strict.before, strict.value, strict.changes], [false, 5, 5, 0]);
  assert.deepEqual(strict.rows.map(r => r.Stock), [5, 8]);
});

test('库存总是回查 P1，另一个商品和未命中行不会改变它', () => {
  const result = engine.run('stock', true, 'update [Product]\nset Stock=0 where ProductID=\'P2\';');
  assert.equal(result.value, 5);
  assert.equal(result.changes, 1);
  assert.equal(result.rows[1].Stock, 0);
  const untouched = engine.run('stock', true, "UPDATE Product SET Stock=0 WHERE ProductID='P3';");
  assert.equal(untouched.ok, true);
  assert.equal(untouched.changes, 0);
  assert.equal(untouched.rows[1].Stock, 8);
});

test('孤儿订单显式保留在预览中，严格库拒绝且再次运行不沿用上次数据', () => {
  const open = engine.run('order', false, order);
  assert.deepEqual([open.ok, open.before, open.value, open.changes, open.orphanCount], [true, 4, 5, 1, 1]);
  assert.deepEqual(open.rows.at(-1), { OrderID: 5, CustomerID: 'C999', CustName: null });
  const strict = engine.run('order', true, order);
  assert.match(strict.error, /FOREIGN KEY constraint failed/);
  assert.deepEqual([strict.ok, strict.before, strict.value, strict.changes, strict.orphanCount], [false, 4, 4, 0, 0]);
  assert.deepEqual(strict.rows.map(r => r.OrderID), [1, 2, 3, 4]);
  assert.deepEqual(engine.run('order', false, order), open);
});

test('合法写入和库存等于零均可通过严格库', () => {
  const valid = engine.run('order', true, '-- 新订单\n INSERT /*示例*/ INTO\n"Orders" VALUES (5, \'C2\'); -- 完成');
  assert.equal(valid.ok, true, valid.error);
  assert.equal(valid.orphanCount, 0);
  assert.equal(valid.rows.at(-1).CustName, '顾客乙');
  const zero = engine.run('stock', true, "UPDATE `Product` SET Stock=Stock-5 WHERE ProductID='P1'");
  assert.deepEqual([zero.ok, zero.value], [true, 0]);
});

test('引号、中文和注释内的分号属于正确的单条语句', () => {
  const text = " /* ; */ UPDATE Product SET ProductName = '橙;''果''', Stock=3 WHERE ProductID='P1'; /* ; */";
  const result = engine.run('stock', true, text);
  assert.equal(result.ok, true, result.error);
  assert.equal(result.value, 3);
  assert.equal(result.rows[0].ProductName, "橙;'果'");
});

test('拒绝多条语句、错误场景与管理语句，保持初始状态', () => {
  for (const text of ['', 'SELECT 1', 'PRAGMA foreign_keys=OFF;', 'DROP TABLE Product', order,
    stock + ' PRAGMA user_version=1', stock + ' -- 注释\n' + stock, stock + '\0SELECT 2',
    stock + ' /*注释*/ DELETE FROM Product', "UPDATE Product SET Stock=';'; SELECT 1"]) {
    const r = engine.run('stock', false, text);
    assert.deepEqual([r.ok, r.value, r.changes], [false, 5, 0], text);
    assert.match(r.error, /一条 UPDATE Product/);
  }
  assert.equal(engine.run('order', false, stock).ok, false);
  assert.equal(engine.run('order', false, 'INSERT INTO Customer VALUES (\'C3\',\'示例\')').ok, false);
});

test('语法错误和主键冲突均返回 SQLite 错误，不污染下次实验', () => {
  assert.match(engine.run('stock', true, 'UPDATE Product SET Stock =').error, /incomplete input/);
  assert.match(engine.run('order', false, order.replace('(5,', '(4,')).error, /UNIQUE/);
  assert.equal(engine.run('order', false, order).ok, true);
});

test('经典脚本环境可加载，无需 require 或网络', async () => {
  const context = vm.createContext({ console, TextDecoder, TextEncoder, setTimeout, clearTimeout, performance, URL, atob, btoa });
  context.self = context;
  context.location = { href: 'file:///spark-studio/js/worker.js' };
  context.importScripts = (...files) => files.forEach(file => {
    vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: path.basename(file) });
  });
  context.importScripts(vendor, source);
  const lab = await context.createLabEngine();
  assert.equal(lab.run('stock', false, stock).value, -5);
  lab.close();
  assert.throws(() => lab.run('order', true, order), /已关闭/);
});
