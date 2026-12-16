-- ============================================================================
-- E13《范式与候选码》：1NF 宽表异常 → 2NF 中间态 → 3NF 六表核心对照脚本
-- ============================================================================
-- 【验证口径声明】：
--   1. 本脚本同时提供标准 SQL/SQLite 离线沙盒可运行语法（【沙盒实算】）与
--      SQL Server 类型注解（【静态语法核对】/【尚待机房验证】）。
--   2. 严禁在本轮连接真实 SQL Server 或操作受保护数据库。
--   3. 全部数据为湘农鲜达合成样例（虚拟座机 0745-0000001..21，虚拟手机 00000000001..03）。
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 第一阶段：1NF 原始宽表 RawOrderSheet（满足原子性，但存在部分依赖与传递依赖）
-- ----------------------------------------------------------------------------
-- SQL Server 机房对应数据类型参考：VARCHAR/NVARCHAR/DECIMAL(10,2)/INT
CREATE TABLE RawOrderSheet (
    OrderID        TEXT NOT NULL,
    ProductID      TEXT NOT NULL,
    OrderTime      TEXT NOT NULL,
    CustomerID     TEXT NOT NULL,
    CustomerName   TEXT NOT NULL,
    CustomerPhone  TEXT NOT NULL,
    ProductName    TEXT NOT NULL,
    CategoryID     TEXT NOT NULL,
    CategoryName   TEXT NOT NULL,
    CoopID         TEXT NOT NULL,
    CoopName       TEXT NOT NULL,
    CoopPhone      TEXT NOT NULL,
    Quantity       INTEGER NOT NULL CHECK (Quantity > 0),
    UnitPrice      REAL NOT NULL CHECK (UnitPrice > 0),
    PRIMARY KEY (OrderID, ProductID)
);

INSERT INTO RawOrderSheet VALUES
('O1301','P1','2026-10-08 10:00','C1','陈明远','00000000001','黔阳冰糖橙','FR','鲜果','COOP_A','桥头合作社','0745-0000001',2,55),
('O1301','P2','2026-10-08 10:00','C1','陈明远','00000000001','麻阳冰糖橙礼盒','FR','鲜果','COOP_B','青溪合作社','0745-0000011',1,39),
('O1302','P1','2026-10-08 14:20','C2','陈志强','00000000002','黔阳冰糖橙','FR','鲜果','COOP_A','桥头合作社','0745-0000001',1,59),
('O1303','P1','2026-10-09 09:15','C3','李梅','00000000003','黔阳冰糖橙','FR','鲜果','COOP_A','桥头合作社','0745-0000002',3,59),
('O1304','P1','2026-10-09 11:30','C1','陈明远','00000000001','黔阳冰糖橙','FR','鲜果','COOP_A','桥头合作社','0745-0000002',1,59),
('O1305','P1','2026-10-09 16:45','C2','陈志强','00000000002','黔阳冰糖橙','FR','鲜果','COOP_A','桥头合作社','0745-0000003',2,59),
('O1306','P1','2026-10-10 08:30','C3','李梅','00000000003','黔阳冰糖橙','FR','鲜果','COOP_A','桥头合作社','0745-0000003',1,59),
('O1307','P1','2026-10-10 10:10','C1','陈明远','00000000001','黔阳冰糖橙','FR','鲜果','COOP_A','桥头合作社','0745-0000001',4,55),
('O1308','P1','2026-10-10 15:00','C1','陈明远','00000000001','黔阳冰糖橙','FR','鲜果','COOP_A','桥头合作社','0745-0000002',2,55),
('O1308','P4','2026-10-10 15:00','C1','陈明远','00000000001','山南生态蜜柚','FR','鲜果','COOP_C','山南合作社','0745-0000021',1,68);

-- 1NF 宽表异常诊断查询（预期：COOP_A 行数=8，冲突号码数=3；C1 行数=6；O1301 总额=149）
SELECT
    COUNT(*) AS CoopA_WideRows,
    COUNT(DISTINCT CoopPhone) AS CoopA_DistinctPhones
FROM RawOrderSheet
WHERE CoopID = 'COOP_A';

SELECT COUNT(*) AS C1_WideRows
FROM RawOrderSheet
WHERE CustomerID = 'C1';

SELECT SUM(Quantity * UnitPrice) AS O1301_HistoricalTotal
FROM RawOrderSheet
WHERE OrderID = 'O1301';

-- 反例验证 A（插入异常）：尝试登记新合作社 COOP_D（无订单无商品），因主码 NOT NULL 必报错
-- INSERT INTO RawOrderSheet (OrderID, ProductID, CoopID, CoopName, CoopPhone)
-- VALUES (NULL, NULL, 'COOP_D', '桃源合作社', '0745-0000031');

-- ----------------------------------------------------------------------------
-- 第二阶段：2NF 中间态（消除部分依赖，但仍残留传递依赖）
-- ----------------------------------------------------------------------------
CREATE TABLE OrderWithCustomer_2NF (
    OrderID        TEXT PRIMARY KEY,
    OrderTime      TEXT NOT NULL,
    CustomerID     TEXT NOT NULL,
    CustomerName   TEXT NOT NULL,
    CustomerPhone  TEXT NOT NULL
);

CREATE TABLE ProductWithCoop_2NF (
    ProductID      TEXT PRIMARY KEY,
    ProductName    TEXT NOT NULL,
    CategoryID     TEXT NOT NULL,
    CategoryName   TEXT NOT NULL,
    CoopID         TEXT NOT NULL,
    CoopName       TEXT NOT NULL,
    CoopPhone      TEXT NOT NULL
);

CREATE TABLE OrderItem_2NF (
    OrderID        TEXT NOT NULL REFERENCES OrderWithCustomer_2NF(OrderID),
    ProductID      TEXT NOT NULL REFERENCES ProductWithCoop_2NF(ProductID),
    Quantity       INTEGER NOT NULL CHECK (Quantity > 0),
    UnitPrice      REAL NOT NULL CHECK (UnitPrice > 0),
    PRIMARY KEY (OrderID, ProductID)
);

INSERT INTO OrderWithCustomer_2NF
SELECT DISTINCT OrderID, OrderTime, CustomerID, CustomerName, CustomerPhone
FROM RawOrderSheet;

-- 核查 2NF 残留传递依赖：C1 在 OrderWithCustomer_2NF 仍占 4 行（改电话仍改 4 处）
SELECT COUNT(*) AS C1_RowsIn2NF
FROM OrderWithCustomer_2NF
WHERE CustomerID = 'C1';

-- ----------------------------------------------------------------------------
-- 第三阶段：3NF 规范化六张核心业务表（斩断全部传递依赖，衔接 E14 七表定稿）
-- 注：财务结算日志 SettlementLog 由 E14 补充完整七表结构
-- ----------------------------------------------------------------------------
CREATE TABLE Cooperative_3NF (
    CoopID         TEXT PRIMARY KEY,
    CoopName       TEXT NOT NULL,
    CoopPhone      TEXT NOT NULL
);

CREATE TABLE Category_3NF (
    CategoryID     TEXT PRIMARY KEY,
    CategoryName   TEXT NOT NULL UNIQUE
);

CREATE TABLE Product_3NF (
    ProductID      TEXT PRIMARY KEY,
    ProductName    TEXT NOT NULL,
    CategoryID     TEXT NOT NULL REFERENCES Category_3NF(CategoryID),
    CoopID         TEXT NOT NULL REFERENCES Cooperative_3NF(CoopID),
    CurrentPrice   REAL NOT NULL CHECK (CurrentPrice > 0)
);

CREATE TABLE Customer_3NF (
    CustomerID     TEXT PRIMARY KEY,
    CustomerName   TEXT NOT NULL,
    CustomerPhone  TEXT NOT NULL
);

CREATE TABLE Orders_3NF (
    OrderID        TEXT PRIMARY KEY,
    OrderTime      TEXT NOT NULL,
    CustomerID     TEXT NOT NULL REFERENCES Customer_3NF(CustomerID)
);

CREATE TABLE OrderItem_3NF (
    OrderID        TEXT NOT NULL REFERENCES Orders_3NF(OrderID),
    ProductID      TEXT NOT NULL REFERENCES Product_3NF(ProductID),
    Quantity       INTEGER NOT NULL CHECK (Quantity > 0),
    UnitPrice      REAL NOT NULL CHECK (UnitPrice > 0),
    PRIMARY KEY (OrderID, ProductID)
);

-- 清洗冲突号码后灌入 3NF 标准基准（COOP_A 统一确认唯一有效号 0745-0000003）
INSERT INTO Cooperative_3NF VALUES
('COOP_A','桥头合作社','0745-0000003'),
('COOP_B','青溪合作社','0745-0000011'),
('COOP_C','山南合作社','0745-0000021');

INSERT INTO Category_3NF VALUES ('FR','鲜果');

INSERT INTO Product_3NF VALUES
('P1','黔阳冰糖橙','FR','COOP_A',59),
('P2','麻阳冰糖橙礼盒','FR','COOP_B',39),
('P4','山南生态蜜柚','FR','COOP_C',68);

INSERT INTO Customer_3NF VALUES
('C1','陈明远','00000000001'),
('C2','陈志强','00000000002'),
('C3','李梅','00000000003');

INSERT INTO Orders_3NF
SELECT DISTINCT OrderID, OrderTime, CustomerID FROM RawOrderSheet;

INSERT INTO OrderItem_3NF
SELECT OrderID, ProductID, Quantity, UnitPrice FROM RawOrderSheet;

-- 3NF 验收 1：修改 COOP_A 电话与 C1 电话均只影响 1 行
UPDATE Cooperative_3NF SET CoopPhone = '0745-0000003' WHERE CoopID = 'COOP_A';
UPDATE Customer_3NF    SET CustomerPhone = '00000000009' WHERE CustomerID = 'C1';

-- 3NF 验收 2：新签合作社 COOP_D（无商品无订单）直接插入成功（无插入异常）
INSERT INTO Cooperative_3NF VALUES ('COOP_D','桃源合作社','0745-0000031');

-- 3NF 验收 3：删除山南社唯一订单明细 (O1308, P4) 后，Cooperative_3NF 中 COOP_C 完整保留
DELETE FROM OrderItem_3NF WHERE OrderID = 'O1308' AND ProductID = 'P4';
SELECT * FROM Cooperative_3NF WHERE CoopID = 'COOP_C';

-- 3NF 验收 4：混合订单 O1301 历史成交价（149元）vs 误用商品现价（157元）差额对照
SELECT
    SUM(oi.Quantity * oi.UnitPrice)    AS O1301_HistoricalTotal,
    SUM(oi.Quantity * p.CurrentPrice)  AS O1301_WrongCurrentPriceTotal,
    SUM(oi.Quantity * p.CurrentPrice) - SUM(oi.Quantity * oi.UnitPrice) AS PriceGap
FROM OrderItem_3NF oi
JOIN Product_3NF p ON oi.ProductID = p.ProductID
WHERE oi.OrderID = 'O1301';
