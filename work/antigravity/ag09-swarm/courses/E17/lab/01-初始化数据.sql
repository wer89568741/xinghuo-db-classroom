-- ============================================================================
-- 课次：E17《实验五 · 高级查询》（消失的第三家合作社）· 工单 T06
-- 文件：01-初始化数据.sql
-- 适用阶段：Stage 5 七表核心结构（聚焦合作社月报相关表）+ 教学两表投影视图
-- 验证口径标注：【静态语法核对】【尚待机房验证】（严禁在未授权共享库直接执行；请在个人练习库运行）
-- 说明：本脚本采用全部合成数据，模拟 2026 年 10 月（2026-10）三家签约合作社月报现场：
--       COOP_A（桥头合作社）有效成交 100.00 元；
--       COOP_B（青溪合作社）有效成交 200.00 元（一单两品：80 + 120）；
--       COOP_C（山南合作社）仅有 1 笔 60.00 元已取消单，当月有效成交 0.00 元。
--       注：山南合作社在 E23（2026-12 直播期）迎来首笔有效订单，与本月报分属不同会计期间。
-- ============================================================================

-- 提示：机房实操时请先在个人练习库（如 XN_E17_<学号末四位> 或 XiangNong_Stage5_E17Lab）中执行，
--       严禁指向系统库或任何受保护演示库。
-- CREATE DATABASE XiangNong_Stage5_E17Lab;
-- GO
-- USE XiangNong_Stage5_E17Lab;
-- GO

-- 【数据库防误删安全守卫】拦截系统库（master/tempdb/model/msdb，DB_ID() <= 4）与受保护五库
IF DB_ID() <= 4
   OR DB_NAME() IN (N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff', N'XiangNong_Lab_Time', N'XN24_01')
BEGIN
    RAISERROR(N'【安全守卫拦截】严禁在系统库或受保护演示库（XiangNong_Lab* / XN24_01）中执行 E17 初始化脚本，请先切换至个人练习库！', 16, 1);
    SET NOEXEC ON;
END;
GO

-- 为保证个人练习库可重复运行，按外键依赖逆序清理旧对象
IF OBJECT_ID(N'dbo.vw_E17_MonthOrders', N'V') IS NOT NULL DROP VIEW dbo.vw_E17_MonthOrders;
IF OBJECT_ID(N'dbo.SettlementLog', N'U') IS NOT NULL DROP TABLE dbo.SettlementLog;
IF OBJECT_ID(N'dbo.OrderItem', N'U') IS NOT NULL DROP TABLE dbo.OrderItem;
IF OBJECT_ID(N'dbo.Orders', N'U') IS NOT NULL DROP TABLE dbo.Orders;
IF OBJECT_ID(N'dbo.Product', N'U') IS NOT NULL DROP TABLE dbo.Product;
IF OBJECT_ID(N'dbo.Customer', N'U') IS NOT NULL DROP TABLE dbo.Customer;
IF OBJECT_ID(N'dbo.Category', N'U') IS NOT NULL DROP TABLE dbo.Category;
IF OBJECT_ID(N'dbo.Cooperative', N'U') IS NOT NULL DROP TABLE dbo.Cooperative;
GO

-- 1. 合作社表（三家签约合作社全集）
CREATE TABLE dbo.Cooperative (
    CoopID       VARCHAR(10)  NOT NULL PRIMARY KEY,
    CoopName     NVARCHAR(40) NOT NULL,
    County       NVARCHAR(20) NOT NULL,
    ContactPhone VARCHAR(15)  NOT NULL
);

-- 2. 商品分类表
CREATE TABLE dbo.Category (
    CategoryID   VARCHAR(10)  NOT NULL PRIMARY KEY,
    CategoryName NVARCHAR(20) NOT NULL UNIQUE
);

-- 3. 商品表
CREATE TABLE dbo.Product (
    ProductID   VARCHAR(10)    NOT NULL PRIMARY KEY,
    ProductName NVARCHAR(50)   NOT NULL,
    CoopID      VARCHAR(10)    NOT NULL CONSTRAINT FK_Product_Coop     FOREIGN KEY REFERENCES dbo.Cooperative(CoopID),
    CategoryID  VARCHAR(10)    NOT NULL CONSTRAINT FK_Product_Category FOREIGN KEY REFERENCES dbo.Category(CategoryID),
    Origin      NVARCHAR(20)   NULL,
    Price       DECIMAL(10, 2) NOT NULL CONSTRAINT CK_Product_Price    CHECK (Price > 0),
    Stock       INT            NOT NULL CONSTRAINT CK_Product_Stock    CHECK (Stock >= 0)
);

-- 4. 顾客表（合成脱敏顾客）
CREATE TABLE dbo.Customer (
    CustomerID VARCHAR(10)  NOT NULL PRIMARY KEY,
    Name       NVARCHAR(20) NOT NULL,
    Phone      VARCHAR(15)  NOT NULL,
    Address    NVARCHAR(80) NOT NULL,
    City       NVARCHAR(20) NOT NULL
);

-- 5. 订单表
CREATE TABLE dbo.Orders (
    OrderID    VARCHAR(20)  NOT NULL PRIMARY KEY,
    CustomerID VARCHAR(10)  NOT NULL CONSTRAINT FK_Orders_Customer FOREIGN KEY REFERENCES dbo.Customer(CustomerID),
    OrderTime  DATETIME2(3) NOT NULL,
    Status     NVARCHAR(10) NOT NULL CONSTRAINT CK_Orders_Status   CHECK (Status IN (N'待支付', N'已支付', N'已发货', N'已完成', N'已取消', N'已退款'))
);

-- 6. 订单明细表（复合主键，冻结历史成交单价 UnitPrice）
CREATE TABLE dbo.OrderItem (
    OrderID   VARCHAR(20)    NOT NULL CONSTRAINT FK_OrderItem_Orders  FOREIGN KEY REFERENCES dbo.Orders(OrderID),
    ProductID VARCHAR(10)    NOT NULL CONSTRAINT FK_OrderItem_Product FOREIGN KEY REFERENCES dbo.Product(ProductID),
    Quantity  INT            NOT NULL CONSTRAINT CK_OrderItem_Qty     CHECK (Quantity > 0),
    UnitPrice DECIMAL(10, 2) NOT NULL CONSTRAINT CK_OrderItem_Price   CHECK (UnitPrice > 0),
    CONSTRAINT PK_OrderItem PRIMARY KEY (OrderID, ProductID)
);

-- 7. 结算日志表（仅有效成交产生结算流水，已取消单无成交结算记录）
CREATE TABLE dbo.SettlementLog (
    LogID    INT IDENTITY(1, 1) NOT NULL PRIMARY KEY,
    OrderID  VARCHAR(20)        NOT NULL CONSTRAINT FK_Settlement_Orders FOREIGN KEY REFERENCES dbo.Orders(OrderID),
    CoopID   VARCHAR(10)        NOT NULL CONSTRAINT FK_Settlement_Coop   FOREIGN KEY REFERENCES dbo.Cooperative(CoopID),
    LogType  NVARCHAR(10)       NOT NULL CONSTRAINT DF_Settlement_Type   DEFAULT N'成交'
                                         CONSTRAINT CK_Settlement_Type   CHECK (LogType IN (N'成交', N'退款冲回')),
    Amount   DECIMAL(10, 2)     NOT NULL,
    LoggedAt DATETIME2(3)       NOT NULL,
    CONSTRAINT UQ_Settlement_OrderCoopType UNIQUE (OrderID, CoopID, LogType)
);
GO

-- ============================================================================
-- 写入 2026-10 合成测试数据
-- ============================================================================

INSERT INTO dbo.Cooperative (CoopID, CoopName, County, ContactPhone) VALUES
    ('COOP_A', N'桥头合作社', N'黔阳县', '0745-5550101'),
    ('COOP_B', N'青溪合作社', N'麻阳县', '0745-5550102'),
    ('COOP_C', N'山南合作社', N'通道县', '0745-5550103');

INSERT INTO dbo.Category (CategoryID, CategoryName) VALUES
    ('CAT_01', N'柑橘与柚类'),
    ('CAT_02', N'高山鲜果类');

INSERT INTO dbo.Product (ProductID, ProductName, CoopID, CategoryID, Origin, Price, Stock) VALUES
    ('P1', N'黔阳冰糖橙',     'COOP_A', 'CAT_01', N'黔阳', 50.00, 20),
    ('P2', N'麻阳冰糖橙礼盒', 'COOP_B', 'CAT_01', N'麻阳', 80.00, 15),
    ('P3', N'湘西高山猕猴桃', 'COOP_B', 'CAT_02', N'湘西', 40.00, 30),
    ('P4', N'山南生态蜜柚',   'COOP_C', 'CAT_01', N'通道', 30.00, 25);

INSERT INTO dbo.Customer (CustomerID, Name, Phone, Address, City) VALUES
    ('C1', N'陈明远（陈老师A）', '0731-85550001', N'长沙市岳麓区麓山路101号（合成样例）', N'长沙市'),
    ('C2', N'陈志强（陈老师B）', '0731-85550002', N'长沙市开福区湘江路202号（合成样例）', N'长沙市'),
    ('C3', N'李梅（合成客户）',  '0731-85550003', N'株洲市天元区滨江路303号（合成样例）', N'株洲市');

INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES
    ('O1701', 'C1', '2026-10-05 09:30:00', N'已支付'),
    ('O1702', 'C2', '2026-10-12 14:15:00', N'已支付'),
    ('O1703', 'C3', '2026-10-19 16:40:00', N'已取消');

INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
    ('O1701', 'P1', 2, 50.00),   -- COOP_A 有效成交：2 * 50 = 100.00 元
    ('O1702', 'P2', 1, 80.00),   -- COOP_B 明细1：1 * 80 = 80.00 元
    ('O1702', 'P3', 3, 40.00),   -- COOP_B 明细2：3 * 40 = 120.00 元（合计 200.00 元）
    ('O1703', 'P4', 2, 30.00);   -- COOP_C 已取消单：2 * 30 = 60.00 元（非有效成交）

INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES
    ('O1701', 'COOP_A', N'成交', 100.00, '2026-10-05 09:35:00'),
    ('O1702', 'COOP_B', N'成交', 200.00, '2026-10-12 14:20:00');
GO

-- 可选：建立与课堂沙盒 db-e17.1 等价的当月按社订单汇总视图，便于两表与多表写法对照
CREATE VIEW dbo.vw_E17_MonthOrders AS
SELECT
    o.OrderID,
    p.CoopID,
    CONVERT(CHAR(10), o.OrderTime, 120) AS OrderDate,
    SUM(oi.Quantity * oi.UnitPrice)     AS Amount,
    o.Status
FROM dbo.Orders AS o
INNER JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
INNER JOIN dbo.Product   AS p  ON oi.ProductID = p.ProductID
WHERE o.OrderTime >= '2026-10-01'
  AND o.OrderTime <  '2026-11-01'
GROUP BY o.OrderID, p.CoopID, CONVERT(CHAR(10), o.OrderTime, 120), o.Status;
GO

-- 初始化快速回查：确认 3 家合作社、4 款商品、3 笔订单、4 条明细、2 条结算日志
SELECT N'Cooperative'   AS TableName, COUNT(*) AS RowCountVal FROM dbo.Cooperative
UNION ALL
SELECT N'Product',                    COUNT(*) FROM dbo.Product
UNION ALL
SELECT N'Customer',                   COUNT(*) FROM dbo.Customer
UNION ALL
SELECT N'Orders',                     COUNT(*) FROM dbo.Orders
UNION ALL
SELECT N'OrderItem',                  COUNT(*) FROM dbo.OrderItem
UNION ALL
SELECT N'SettlementLog',              COUNT(*) FROM dbo.SettlementLog;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
