-- ============================================================================
-- 【AG10 安全加固标准头】课次：E19 | 脚本：01-跨社退货样例与集合对账.sql
-- 发放对象：【学生+教师】
-- 验证口径：【沙盒实算（SQLite 内存库）】【静态语法核对】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：在全新空白 SQLite :memory: 离线内存沙盒中运行（不连接任何真实 SQL Server）。
-- 适用环境：离线教学沙盒（SQLite 3 / Node node:sqlite / Python sqlite3 :memory:）；移植 SQL Server 时须套用 database/SQL_SAFE_GUARD_TEMPLATE.sql。
-- 预期结果：成功创建当课合成示例表并输出预期对账结果，零 DROP TABLE、零真实业务数据。
-- 停止条件：严禁在真实 SQL Server 或已有业务库中直接运行本 SQLite 沙盒脚本。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
-- E19《游标》｜ 01-跨社退货样例与集合对账.sql
-- 验证口径：【沙盒实算（ANSI SQL / SQLite 内存可运行）】【静态语法核对】【尚待机房验证】
-- 说明：构建 Stage 5 精简结算子集（合作社、商品、订单、订单明细、退货冲回），
--       用标准集合查询核对 O1901（毛额 157、退货 39、COOP_A 118、COOP_B 0、净额 118）
--       与两单三社汇总池（毛额 304、退货 39、COOP_A 177、COOP_B 0、COOP_C 88、净额 265）。

-- 1. 核心样例结构（遵循 Stage 5 七表口径，仅保留本课所需列）
CREATE TABLE Cooperative (
    CoopID   VARCHAR(10) PRIMARY KEY,
    CoopName VARCHAR(40) NOT NULL
);

CREATE TABLE Product (
    ProductID   VARCHAR(10) PRIMARY KEY,
    ProductName VARCHAR(50) NOT NULL,
    CoopID      VARCHAR(10) NOT NULL REFERENCES Cooperative(CoopID),
    Price       DECIMAL(10,2) NOT NULL CHECK (Price > 0)
);

CREATE TABLE Orders (
    OrderID    VARCHAR(20) PRIMARY KEY,
    CustomerID VARCHAR(10) NOT NULL,
    OrderTime  VARCHAR(30) NOT NULL,
    Status     VARCHAR(10) NOT NULL
);

CREATE TABLE OrderItem (
    OrderID   VARCHAR(20) NOT NULL REFERENCES Orders(OrderID),
    ProductID VARCHAR(10) NOT NULL REFERENCES Product(ProductID),
    Quantity  INT NOT NULL CHECK (Quantity > 0),
    UnitPrice DECIMAL(10,2) NOT NULL CHECK (UnitPrice > 0),
    PRIMARY KEY (OrderID, ProductID)
);

CREATE TABLE RefundLog (
    RefundID     VARCHAR(20) PRIMARY KEY,
    OrderID      VARCHAR(20) NOT NULL REFERENCES Orders(OrderID),
    ProductID    VARCHAR(10) NOT NULL REFERENCES Product(ProductID),
    RefundQty    INT NOT NULL CHECK (RefundQty > 0),
    RefundAmount DECIMAL(10,2) NOT NULL CHECK (RefundAmount > 0)
);

-- 2. 合成业务数据（零真实隐私）
INSERT INTO Cooperative VALUES
    ('COOP_A', '桥头合作社'),
    ('COOP_B', '青溪合作社'),
    ('COOP_C', '山南合作社');

INSERT INTO Product VALUES
    ('P1', '黔阳冰糖橙', 'COOP_A', 59.00),
    ('P2', '湘西猕猴桃', 'COOP_B', 39.00),
    ('P3', '安化黑茶',   'COOP_C', 88.00);

INSERT INTO Orders VALUES
    ('O1901', 'C2', '2026-11-05 15:00:00', '已支付'),
    ('O1902', 'C1', '2026-11-05 16:20:00', '已支付');

INSERT INTO OrderItem VALUES
    ('O1901', 'P1', 2, 59.00),
    ('O1901', 'P2', 1, 39.00),
    ('O1902', 'P1', 1, 59.00),
    ('O1902', 'P3', 1, 88.00);

-- O1901 发生单品退货：退回 P2（归 COOP_B）1 件 39.00 元
INSERT INTO RefundLog VALUES
    ('RF1901', 'O1901', 'P2', 1, 39.00);

-- 3. 集合查询 A：核对跨社单 O1901（先按订单明细预聚合退货，防止同一明细多次部分退货引起毛额扇出重复累加）
SELECT p.CoopID,
       SUM(i.Quantity * i.UnitPrice)                                  AS GrossAmount,
       COALESCE(SUM(r.ItemRefund), 0)                                 AS RefundAmount,
       SUM(i.Quantity * i.UnitPrice) - COALESCE(SUM(r.ItemRefund), 0) AS NetAmount
FROM OrderItem i
JOIN Product p ON p.ProductID = i.ProductID
LEFT JOIN (
    SELECT OrderID, ProductID, SUM(RefundAmount) AS ItemRefund
    FROM RefundLog
    GROUP BY OrderID, ProductID
) r ON r.OrderID = i.OrderID AND r.ProductID = i.ProductID
WHERE i.OrderID = 'O1901'
GROUP BY p.CoopID
ORDER BY p.CoopID;

-- 4. 集合查询 B：全签约社两单汇总池（请自行执行后对照工作纸核平各社毛额、退货与净额）
SELECT c.CoopID,
       c.CoopName,
       COALESCE(g.GrossAmount, 0)                      AS GrossAmount,
       COALESCE(rf.RefundAmount, 0)                    AS RefundAmount,
       COALESCE(g.GrossAmount, 0) - COALESCE(rf.RefundAmount, 0) AS NetAmount
FROM Cooperative c
LEFT JOIN (
    SELECT p.CoopID, SUM(i.Quantity * i.UnitPrice) AS GrossAmount
    FROM OrderItem i
    JOIN Product p ON p.ProductID = i.ProductID
    GROUP BY p.CoopID
) g ON g.CoopID = c.CoopID
LEFT JOIN (
    SELECT p.CoopID, SUM(r.RefundAmount) AS RefundAmount
    FROM RefundLog r
    JOIN Product p ON p.ProductID = r.ProductID
    GROUP BY p.CoopID
) rf ON rf.CoopID = c.CoopID
ORDER BY c.CoopID;
