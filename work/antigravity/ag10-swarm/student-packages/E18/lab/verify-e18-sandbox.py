#!/usr/bin/env python3
"""
第 18 课离线沙盒自算脚本（SQLite 内存库）
验证口径：沙盒实算（仅验证七表视图数据闭环、脱敏字段、基表实时联动及建索引/范围改写前后返回行 100% 等价；
绝不冒充 SQL Server 实测，也不代表大样本 STATISTICS IO 逻辑读）。
"""

import json
import sqlite3


def main() -> None:
    conn = sqlite3.connect(":memory:")
    conn.execute("PRAGMA foreign_keys = ON;")
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE Cooperative (
            CoopID TEXT PRIMARY KEY, CoopName TEXT NOT NULL, County TEXT NOT NULL, ContactPhone TEXT NOT NULL
        );
        CREATE TABLE Category (
            CategoryID TEXT PRIMARY KEY, CategoryName TEXT NOT NULL
        );
        CREATE TABLE Product (
            ProductID TEXT PRIMARY KEY, ProductName TEXT NOT NULL,
            CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID),
            CategoryID TEXT NOT NULL REFERENCES Category(CategoryID),
            Origin TEXT NOT NULL, Price REAL NOT NULL CHECK(Price > 0), Stock INTEGER NOT NULL CHECK(Stock >= 0)
        );
        CREATE TABLE Customer (
            CustomerID TEXT PRIMARY KEY, Name TEXT NOT NULL, Phone TEXT NOT NULL, Address TEXT NOT NULL, City TEXT NOT NULL
        );
        CREATE TABLE Orders (
            OrderID TEXT PRIMARY KEY, CustomerID TEXT NOT NULL REFERENCES Customer(CustomerID),
            OrderTime TEXT NOT NULL, Status TEXT NOT NULL
        );
        CREATE TABLE OrderItem (
            OrderID TEXT NOT NULL REFERENCES Orders(OrderID),
            ProductID TEXT NOT NULL REFERENCES Product(ProductID),
            Quantity INTEGER NOT NULL CHECK(Quantity > 0),
            UnitPrice REAL NOT NULL CHECK(UnitPrice > 0),
            PRIMARY KEY (OrderID, ProductID)
        );
        CREATE TABLE SettlementLog (
            LogID INTEGER PRIMARY KEY AUTOINCREMENT,
            OrderID TEXT NOT NULL REFERENCES Orders(OrderID),
            CoopID TEXT NOT NULL REFERENCES Cooperative(CoopID),
            LogType TEXT NOT NULL, Amount REAL NOT NULL, LoggedAt TEXT NOT NULL
        );

        INSERT INTO Cooperative VALUES
          ('COOP_A','桥头合作社','黔阳县','0745-0000001'),
          ('COOP_B','青溪合作社','麻阳县','0745-0000002'),
          ('COOP_C','山南合作社','通道县','0745-0000003');
        INSERT INTO Category VALUES ('CAT1','鲜果柑橘'),('CAT2','高山果品'),('CAT3','助农特产');
        INSERT INTO Product VALUES
          ('P1','黔阳冰糖橙','COOP_A','CAT1','黔阳',50.0,40),
          ('P2','麻阳冰糖橙礼盒','COOP_B','CAT1','麻阳',100.0,30),
          ('P3','湘西高山猕猴桃','COOP_B','CAT2','湘西',50.0,25),
          ('P4','山南生态蜜柚','COOP_C','CAT3','通道',45.0,35);
        INSERT INTO Customer VALUES
          ('C1','陈明远','00000000001','长沙市合成测试路1号','长沙市'),
          ('C2','陈志强','00000000002','株洲市合成测试路2号','株洲市'),
          ('C3','李梅','00000000003','湘潭市合成测试路3号','湘潭市');
        INSERT INTO Orders VALUES
          ('O1801','C1','2026-10-05 10:15:00','已支付'),
          ('O1802','C2','2026-10-12 14:20:00','已支付'),
          ('O1803','C3','2026-10-31 21:45:00','已支付'),
          ('O1804','C1','2026-10-18 09:30:00','已取消'),
          ('O1805','C2','2026-11-01 08:00:00','已支付');
        INSERT INTO OrderItem VALUES
          ('O1801','P1',2,50.0),
          ('O1802','P2',1,100.0),
          ('O1803','P3',2,50.0),
          ('O1804','P4',1,45.0),
          ('O1805','P4',2,45.0);

        CREATE VIEW vw_CoopMonthlySales AS
        SELECT c.CoopID, c.CoopName, c.County,
               COALESCE(SUM(CASE
                   WHEN o.Status = '已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
                   THEN oi.Quantity * oi.UnitPrice ELSE 0 END), 0) AS PaidAmount
        FROM Cooperative c
        LEFT JOIN Product p ON p.CoopID = c.CoopID
        LEFT JOIN OrderItem oi ON oi.ProductID = p.ProductID
        LEFT JOIN Orders o ON o.OrderID = oi.OrderID
        GROUP BY c.CoopID, c.CoopName, c.County;

        CREATE VIEW vw_CoopOrderMasked AS
        SELECT o.OrderID, o.OrderTime, o.Status, p.CoopID, p.ProductID, p.ProductName,
               oi.Quantity, oi.UnitPrice, oi.Quantity * oi.UnitPrice AS LineAmount,
               cu.City, substr(cu.Phone,1,3) || '****' || substr(cu.Phone,-4) AS MaskedPhone
        FROM Orders o
        JOIN OrderItem oi ON oi.OrderID = o.OrderID
        JOIN Product p ON p.ProductID = oi.ProductID
        JOIN Customer cu ON cu.CustomerID = o.CustomerID;
        """
    )

    # 1. 月报视图精确验证
    monthly = dict(cur.execute("SELECT CoopID, PaidAmount FROM vw_CoopMonthlySales ORDER BY CoopID").fetchall())
    assert monthly == {"COOP_A": 100.0, "COOP_B": 200.0, "COOP_C": 0.0}, f"月报视图不符: {monthly}"

    # 2. 脱敏视图验证：零明文手机，全部含 ****
    masked_phones = [r[0] for r in cur.execute("SELECT MaskedPhone FROM vw_CoopOrderMasked").fetchall()]
    assert len(masked_phones) == 5 and all("****" in p for p in masked_phones), f"脱敏异常: {masked_phones}"

    # 3. 视图实时同步基表验证（插入测试单后回滚）
    cur.execute("INSERT INTO Orders VALUES ('O1899','C1','2026-10-20 12:00:00','已支付')")
    cur.execute("INSERT INTO OrderItem VALUES ('O1899','P4',2,45.0)")
    monthly_after_insert = dict(cur.execute("SELECT CoopID, PaidAmount FROM vw_CoopMonthlySales").fetchall())
    assert monthly_after_insert["COOP_C"] == 90.0, "视图未实时反映基表新增数据"
    conn.rollback()
    # 重新建完提交前的基线数据已被 rollback 需重建? SQLite executescript auto-commits!
    monthly_restored = dict(cur.execute("SELECT CoopID, PaidAmount FROM vw_CoopMonthlySales").fetchall())
    assert monthly_restored == {"COOP_A": 100.0, "COOP_B": 200.0, "COOP_C": 0.0}, "回滚后基线不符"

    # 4. 建索引前后 & SARGable 改写前后返回行 100% 等价验证
    q_range = """
        SELECT o.OrderID, o.CustomerID, o.OrderTime, SUM(oi.Quantity * oi.UnitPrice) AS Amt
        FROM Orders o JOIN OrderItem oi ON oi.OrderID = o.OrderID
        WHERE o.Status = '已支付' AND o.OrderTime >= '2026-10-01' AND o.OrderTime < '2026-11-01'
        GROUP BY o.OrderID, o.CustomerID, o.OrderTime ORDER BY o.OrderID
    """
    q_func = """
        SELECT o.OrderID, o.CustomerID, o.OrderTime, SUM(oi.Quantity * oi.UnitPrice) AS Amt
        FROM Orders o JOIN OrderItem oi ON oi.OrderID = o.OrderID
        WHERE o.Status = '已支付' AND strftime('%Y', o.OrderTime) = '2026' AND strftime('%m', o.OrderTime) = '10'
        GROUP BY o.OrderID, o.CustomerID, o.OrderTime ORDER BY o.OrderID
    """
    before_idx = cur.execute(q_range).fetchall()
    func_rows = cur.execute(q_func).fetchall()
    assert before_idx == func_rows, "函数条件与半开区间返回行不一致"
    assert [r[0] for r in before_idx] == ["O1801", "O1802", "O1803"], f"订单集合不符: {before_idx}"
    assert sum(r[3] for r in before_idx) == 300.0, "2026-10 已支付总额应为 300 元"

    # 检验 BETWEEN '2026-10-01' AND '2026-10-31' 陷阱：会漏掉 10-31 21:45 的 O1803！
    bad_between = cur.execute(
        "SELECT OrderID FROM Orders WHERE Status='已支付' AND OrderTime BETWEEN '2026-10-01' AND '2026-10-31'"
    ).fetchall()
    assert [r[0] for r in bad_between] == ["O1801", "O1802"], "BETWEEN 末日时间陷阱验证失败"

    cur.execute("CREATE INDEX IX_Orders_Status_OrderTime ON Orders(Status, OrderTime, CustomerID)")
    cur.execute("CREATE INDEX IX_OrderItem_ProductID ON OrderItem(ProductID, OrderID, Quantity, UnitPrice)")
    cur.execute("CREATE UNIQUE INDEX UQ_Cooperative_CoopName ON Cooperative(CoopName)")

    after_idx = cur.execute(q_range).fetchall()
    assert after_idx == before_idx, "建索引前后返回行必须完全一致"

    plan_range = [r[3] for r in cur.execute("EXPLAIN QUERY PLAN " + q_range).fetchall()]
    plan_func = [r[3] for r in cur.execute("EXPLAIN QUERY PLAN " + q_func).fetchall()]

    report = {
        "verificationLabel": "沙盒实算",
        "disclaimer": "仅在离线 SQLite 沙盒复算结果集等价与基本访问路径，绝不冒充 SQL Server 实测",
        "monthlyView": monthly,
        "octoberPaidOrderIds": [r[0] for r in after_idx],
        "octoberPaidTotal": sum(r[3] for r in after_idx),
        "betweenTrapDroppedO1803": True,
        "planRangeSqlite": plan_range,
        "planFuncSqlite": plan_func,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
