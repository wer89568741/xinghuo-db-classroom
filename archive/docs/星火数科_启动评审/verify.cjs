// 星火数科开工验证。运行环境为 Node.js + sql.js 1.17.0，所有读写均在独立内存库。
// 仅含实验所需字段。金额为整数元，数据为虚构样本，顺序重放不模拟锁调度。
const assert = require('node:assert/strict');
const init = require('sql.js');

async function main() {
  const SQL = await init();
  const rows = (db, query) => db.exec(query)[0]?.values ?? [];
  const scalar = (db, query) => rows(db, query)[0][0];
  const stock = db => scalar(db, "SELECT Stock FROM Product WHERE ProductID='P1'");
  const count = db => scalar(db, 'SELECT COUNT(*) FROM Orders');
  const enableFK = db => {
    db.run('PRAGMA foreign_keys=ON');
    assert.equal(scalar(db, 'PRAGMA foreign_keys'), 1);
    return db;
  };

  function seed({ check = true, fk = true } = {}) {
    const db = enableFK(new SQL.Database());
    db.run(`
      CREATE TABLE Coop(CoopID TEXT PRIMARY KEY NOT NULL);
      CREATE TABLE Customer(CustomerID TEXT PRIMARY KEY NOT NULL);
      CREATE TABLE Product(ProductID TEXT PRIMARY KEY NOT NULL, CoopID TEXT NOT NULL REFERENCES Coop,
        Stock INTEGER NOT NULL ${check ? 'CHECK(Stock>=0)' : ''}, UnitPrice INTEGER NOT NULL CHECK(UnitPrice>0));
      CREATE TABLE Orders(OrderID INTEGER PRIMARY KEY, CustomerID TEXT NOT NULL ${fk ? 'REFERENCES Customer' : ''},
        OrderStatus TEXT NOT NULL);
      CREATE TABLE OrderItem(OrderID INTEGER NOT NULL REFERENCES Orders, ProductID TEXT NOT NULL REFERENCES Product,
        Qty INTEGER NOT NULL CHECK(Qty>0), DealPrice INTEGER NOT NULL CHECK(DealPrice>0), PRIMARY KEY(OrderID,ProductID));
      INSERT INTO Coop VALUES ('A'), ('B'), ('C');
      INSERT INTO Customer VALUES ('C1'), ('C2');
      INSERT INTO Product VALUES ('P1','A',5,20),('P2','B',5,50),('P3','C',5,30);
      INSERT INTO Orders VALUES (1,'C1','paid'), (2,'C2','paid'), (3,'C1','paid'), (4,'C2','cancelled');
      INSERT INTO OrderItem VALUES (1,'P1',2,20), (2,'P1',3,20), (3,'P2',4,50), (4,'P3',1,30);
    `);
    return db;
  }

  const original = seed();
  console.log('SQLite', scalar(original, 'SELECT sqlite_version()'));
  const snapshot = original.export();
  original.close();
  const raw = new SQL.Database(snapshot);
  console.log('快照恢复后，显式初始化前 foreign_keys =', scalar(raw, 'PRAGMA foreign_keys'));
  raw.close();
  const reset = () => enableFK(new SQL.Database(snapshot));
  const badOrder = "INSERT INTO Orders VALUES (5,'C999','paid')";
  for (let i = 0; i < 3; i++) {
    const db = reset();
    assert.equal(stock(db), 5);
    for (const n of [-5, -3, 0, 8]) {
      const stmt = "UPDATE Product SET Stock=" + n + " WHERE ProductID='P1'";
      if (n < 0) assert.throws(() => db.run(stmt), /CHECK constraint failed/i);
      else db.run(stmt);
      assert.equal(stock(db), n < 0 ? 5 : n);
    }
    assert.throws(() => db.run(badOrder), /FOREIGN KEY constraint failed/i);
    assert.equal(count(db), 4);
    db.run("INSERT INTO Orders VALUES (5,'C1','paid')");
    assert.equal(count(db), 5);
    db.close();
  }
  const noCheck = seed({check:false});
  noCheck.run("UPDATE Product SET Stock=-5 WHERE ProductID='P1'");
  assert.equal(stock(noCheck), -5);
  assert.throws(() => noCheck.run(badOrder), /FOREIGN KEY constraint failed/i);
  noCheck.close();
  const noFk = seed({fk:false});
  noFk.run(badOrder);
  assert.equal(count(noFk), 5);
  assert.throws(() => noFk.run("UPDATE Product SET Stock=-5 WHERE ProductID='P1'"), /CHECK constraint failed/i);
  noFk.close();
  console.log('04 通过。库存与订单分别验证，连续恢复 3 次。');

  const d5 = reset();
  assert.throws(() => d5.run('DELETE FROM Orders'), /FOREIGN KEY constraint failed/i);
  assert.equal(count(d5), 4);
  d5.run('UPDATE Product SET UnitPrice=1');
  assert.equal(d5.getRowsModified(), 3);
  d5.close();
  console.log('05 通过。删除被外键拦截，全表改价影响 3 行。');

  const d6 = reset();
  const byCoop = join => `WITH Paid AS (
      SELECT p.CoopID, SUM(i.Qty*i.DealPrice) AS Amount
      FROM OrderItem i JOIN Orders o ON i.OrderID=o.OrderID JOIN Product p ON p.ProductID=i.ProductID
      WHERE o.OrderStatus='paid' GROUP BY p.CoopID
    ) SELECT c.CoopID, COALESCE(t.Amount,0) AS Amount
      FROM Coop c ${join} JOIN Paid t ON c.CoopID=t.CoopID`;
  for (const [join, avg] of [['INNER',150], ['LEFT',100]]) {
    const sums = rows(d6, byCoop(join) + ' ORDER BY c.CoopID');
    assert.deepEqual(sums, [['A',100],['B',200],['C',0]].slice(0,join==='INNER' ? 2 : 3));
    assert.equal(scalar(d6, 'SELECT AVG(Amount * 1.0) FROM (' + byCoop(join) + ')'), avg);
    console.log('06', join, sums, '社均成交额', avg);
  }
  d6.close();

  // 09 只验证业务不变量。用同一连接按指定顺序重放两份旧读数，不声称发生真实锁等待。
  for (const guarded of [false, true]) {
    const db = reset();
    db.run("UPDATE Product SET Stock=1 WHERE ProductID='P1'");
    const observed = [stock(db), stock(db)];
    for (const [index, seen] of observed.entries()) {
      db.run('BEGIN');
      db.run(guarded ? "UPDATE Product SET Stock=Stock-1 WHERE ProductID='P1' AND Stock>=1"
                     : "UPDATE Product SET Stock=" + (seen-1) + " WHERE ProductID='P1'");
      if (guarded && db.getRowsModified() !== 1) { db.run('ROLLBACK'); continue; }
      db.run("INSERT INTO Orders VALUES (?,?,'paid')", [5+index, 'C'+(index+1)]);
      db.run("INSERT INTO OrderItem VALUES (?,'P1',1,20)", [5+index]);
      db.run('COMMIT');
    }
    assert.equal(stock(db), 0);
    assert.equal(count(db)-4, guarded ? 1 : 2);
    console.log('09', guarded ? '条件扣减' : '旧值回写', '库存', stock(db), '新增订单', count(db)-4);
    db.close();
  }
}
main().catch(err => { console.error(err); process.exitCode=1; });
