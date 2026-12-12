// 先加载 vendor/sql-wasm-inline.js。主线程和经典 Worker 均无需模块加载器。
(function (root) {
  'use strict';

  function seed(db, stock, strict) {
    db.run('PRAGMA foreign_keys = ON');
    if (stock) {
      db.run(`
        CREATE TABLE Product (
          ProductID TEXT PRIMARY KEY, ProductName TEXT,
          Stock INTEGER NOT NULL ${strict ? 'CHECK (Stock >= 0)' : ''}
        );
        INSERT INTO Product VALUES ('P1', '黔阳冰糖橙', 5), ('P2', '炎陵黄桃', 8);
      `);
    } else {
      db.run(`
        CREATE TABLE Customer (CustomerID TEXT PRIMARY KEY, CustName TEXT);
        CREATE TABLE Orders (
          OrderID INTEGER PRIMARY KEY, CustomerID TEXT NOT NULL
          ${strict ? ', FOREIGN KEY (CustomerID) REFERENCES Customer(CustomerID)' : ''}
        );
        INSERT INTO Customer VALUES ('C1', '顾客甲'), ('C2', '顾客乙');
        INSERT INTO Orders VALUES (1, 'C1'), (2, 'C2'), (3, 'C1'), (4, 'C2');
      `);
    }
  }

  function snapshot(db, stock) {
    const query = stock
      ? 'SELECT ProductID, ProductName, Stock FROM Product ORDER BY ProductID'
      : `SELECT o.OrderID, o.CustomerID, c.CustName
         FROM Orders AS o LEFT JOIN Customer AS c ON c.CustomerID = o.CustomerID
         ORDER BY o.OrderID`;
    const rows = [];
    db.each(query, row => rows.push(row));
    const p1 = stock && rows.find(row => row.ProductID === 'P1');
    if (stock && (!p1 || typeof p1.Stock !== 'number')) {
      throw new Error('请保留 P1 商品，并将库存设为数值。');
    }
    return {
      value: stock ? p1.Stock : rows.length,
      orphanCount: stock ? 0 : rows.filter(row => row.CustName === null).length,
      rows
    };
  }

  // SQLite 自行识别语句边界。仅跳过关键字之间、语句前后的空白和注释。
  function skipTrivia(text) {
    return text.replace(/^(?:\s|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)+/u, '');
  }

  function execute(db, stock, sql) {
    const rule = stock ? 'UPDATE Product' : 'INSERT INTO Orders';
    const hint = '本实验只允许一条 ' + rule + ' 语句。';
    if (typeof sql !== 'string' || sql.includes('\0')) throw new Error(hint);
    let rest = skipTrivia(sql);
    const keywords = stock ? ['UPDATE'] : ['INSERT', 'INTO'];
    for (const word of keywords) {
      if (rest.slice(0, word.length).toUpperCase() !== word) throw new Error(hint);
      rest = skipTrivia(rest.slice(word.length));
    }
    const name = stock ? 'Product' : 'Orders';
    const target = /^(?:([a-z0-9_$]+)|"([a-z0-9_$]+)"|\[([a-z0-9_$]+)\]|`([a-z0-9_$]+)`|'([a-z0-9_$]+)')/i.exec(rest);
    if (!target || target.slice(1).find(Boolean).toLowerCase() !== name.toLowerCase()) {
      throw new Error(hint);
    }
    const statement = db.prepare(sql);
    try {
      // getSQL 返回 SQLite 解析的第一条语句，字符串内部的分号不会被误判。
      const tail = sql.slice(statement.getSQL().length);
      if (skipTrivia(tail)) throw new Error(hint);
      statement.run();
      return db.getRowsModified();
    } finally {
      statement.free();
    }
  }

  root.createLabEngine = async function createLabEngine() {
    const SQL = await root.initSqlJs();
    let closed = false;
    return {
      run(scenario, strict, sql) {
        if (closed) throw new Error('实验引擎已关闭。');
        if (scenario !== 'stock' && scenario !== 'order') throw new Error('未知实验场景。');
        if (typeof strict !== 'boolean') throw new TypeError('strict 必须是布尔值。');
        const stock = scenario === 'stock';
        const db = new SQL.Database();
        try {
          seed(db, stock, strict);
          const initial = snapshot(db, stock);
          const before = initial.value;
          try {
            const changes = execute(db, stock, sql);
            return { ok: true, before, changes, error: '', ...snapshot(db, stock) };
          } catch (err) {
            return { ok: false, before, changes: 0, error: err.message || String(err), ...initial };
          }
        } finally {
          db.close();
        }
      },
      close() { closed = true; }
    };
  };
})(globalThis);
