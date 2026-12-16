-- 第18课 | 湘农鲜达 | 七表运营视图与更新限制（SQL Server T-SQL 规范脚本）
-- 验证口径：静态语法核对 / 尚待机房验证（本脚本不连接真实 SQL Server，仅用于个人练习库）
SET NOCOUNT ON;
GO

-- 1. 七表精简示例表结构（与 Stage 4/5 规范七表列名一致）
IF OBJECT_ID(N'dbo.vw_ActiveProduct', N'V') IS NOT NULL DROP VIEW dbo.vw_ActiveProduct;
IF OBJECT_ID(N'dbo.vw_CoopOrderMasked', N'V') IS NOT NULL DROP VIEW dbo.vw_CoopOrderMasked;
IF OBJECT_ID(N'dbo.vw_CoopMonthlySales', N'V') IS NOT NULL DROP VIEW dbo.vw_CoopMonthlySales;
IF OBJECT_ID(N'dbo.SettlementLog', N'U') IS NOT NULL DROP TABLE dbo.SettlementLog;
IF OBJECT_ID(N'dbo.OrderItem', N'U') IS NOT NULL DROP TABLE dbo.OrderItem;
IF OBJECT_ID(N'dbo.Orders', N'U') IS NOT NULL DROP TABLE dbo.Orders;
IF OBJECT_ID(N'dbo.Customer', N'U') IS NOT NULL DROP TABLE dbo.Customer;
IF OBJECT_ID(N'dbo.Product', N'U') IS NOT NULL DROP TABLE dbo.Product;
IF OBJECT_ID(N'dbo.Category', N'U') IS NOT NULL DROP TABLE dbo.Category;
IF OBJECT_ID(N'dbo.Cooperative', N'U') IS NOT NULL DROP TABLE dbo.Cooperative;
GO

CREATE TABLE dbo.Cooperative (
    CoopID       varchar(10)  PRIMARY KEY,
    CoopName     nvarchar(50) NOT NULL,
    County       nvarchar(30) NOT NULL,
    ContactPhone varchar(20)  NOT NULL
);

CREATE TABLE dbo.Category (
    CategoryID   varchar(10)  PRIMARY KEY,
    CategoryName nvarchar(30) NOT NULL
);

CREATE TABLE dbo.Product (
    ProductID   varchar(10)    PRIMARY KEY,
    ProductName nvarchar(50)   NOT NULL,
    CoopID      varchar(10)    NOT NULL REFERENCES dbo.Cooperative(CoopID),
    CategoryID  varchar(10)    NOT NULL REFERENCES dbo.Category(CategoryID),
    Origin      nvarchar(30)   NOT NULL,
    Price       decimal(10,2)  NOT NULL CHECK (Price > 0),
    Stock       int            NOT NULL CHECK (Stock >= 0)
);

CREATE TABLE dbo.Customer (
    CustomerID varchar(10)   PRIMARY KEY,
    Name       nvarchar(20)  NOT NULL,
    Phone      varchar(11)   NOT NULL,
    Address    nvarchar(100) NOT NULL,
    City       nvarchar(30)  NOT NULL
);

CREATE TABLE dbo.Orders (
    OrderID    varchar(20)  PRIMARY KEY,
    CustomerID varchar(10)  NOT NULL REFERENCES dbo.Customer(CustomerID),
    OrderTime  datetime2(3) NOT NULL,
    Status     nvarchar(20) NOT NULL
);

CREATE TABLE dbo.OrderItem (
    OrderID   varchar(20)   NOT NULL REFERENCES dbo.Orders(OrderID),
    ProductID varchar(10)   NOT NULL REFERENCES dbo.Product(ProductID),
    Quantity  int           NOT NULL CHECK (Quantity > 0),
    UnitPrice decimal(10,2) NOT NULL CHECK (UnitPrice > 0),
    PRIMARY KEY (OrderID, ProductID)
);

CREATE TABLE dbo.SettlementLog (
    LogID    int           IDENTITY(1,1) PRIMARY KEY,
    OrderID  varchar(20)   NOT NULL REFERENCES dbo.Orders(OrderID),
    CoopID   varchar(10)   NOT NULL REFERENCES dbo.Cooperative(CoopID),
    LogType  nvarchar(20)  NOT NULL,
    Amount   decimal(10,2) NOT NULL,
    LoggedAt datetime2(3)  NOT NULL DEFAULT SYSDATETIME()
);
GO

-- 2. 合成业务数据（2026-10 月报基线：COOP_A=100、COOP_B=200、COOP_C=0 仅取消单；另含 2026-11 跨月测试单）
INSERT INTO dbo.Cooperative VALUES
 ('COOP_A', N'桥头合作社', N'黔阳县', '0745-0000001'),
 ('COOP_B', N'青溪合作社', N'麻阳县', '0745-0000002'),
 ('COOP_C', N'山南合作社', N'通道县', '0745-0000003');

INSERT INTO dbo.Category VALUES
 ('CAT1', N'鲜果柑橘'),
 ('CAT2', N'高山果品'),
 ('CAT3', N'助农特产');

INSERT INTO dbo.Product VALUES
 ('P1', N'黔阳冰糖橙',   'COOP_A', 'CAT1', N'黔阳', 50.00, 40),
 ('P2', N'麻阳冰糖橙礼盒', 'COOP_B', 'CAT1', N'麻阳', 100.00, 30),
 ('P3', N'湘西高山猕猴桃', 'COOP_B', 'CAT2', N'湘西', 50.00, 25),
 ('P4', N'山南生态蜜柚',  'COOP_C', 'CAT3', N'通道', 45.00, 35);

INSERT INTO dbo.Customer VALUES
 ('C1', N'陈明远', '00000000001', N'长沙市合成测试路1号', N'长沙市'),
 ('C2', N'陈志强', '00000000002', N'株洲市合成测试路2号', N'株洲市'),
 ('C3', N'李梅',   '00000000003', N'湘潭市合成测试路3号', N'湘潭市');

INSERT INTO dbo.Orders VALUES
 ('O1801', 'C1', '2026-10-05T10:15:00', N'已支付'),
 ('O1802', 'C2', '2026-10-12T14:20:00', N'已支付'),
 ('O1803', 'C3', '2026-10-31T21:45:00', N'已支付'),
 ('O1804', 'C1', '2026-10-18T09:30:00', N'已取消'),
 ('O1805', 'C2', '2026-11-01T08:00:00', N'已支付');

INSERT INTO dbo.OrderItem VALUES
 ('O1801', 'P1', 2,  50.00), -- COOP_A: 100
 ('O1802', 'P2', 1, 100.00), -- COOP_B: 100
 ('O1803', 'P3', 2,  50.00), -- COOP_B: 100 (合计 200)
 ('O1804', 'P4', 1,  45.00), -- COOP_C: 取消单，不计入有效成交
 ('O1805', 'P4', 2,  45.00); -- 跨月 2026-11 测试单，用于检验日期边界
GO

-- 3. 视图一：运营三社月报聚合视图（只读；固化 2026-10 全部签约社口径）
CREATE OR ALTER VIEW dbo.vw_CoopMonthlySales AS
SELECT
    c.CoopID,
    c.CoopName,
    c.County,
    COALESCE(SUM(CASE
        WHEN o.Status = N'已支付'
         AND o.OrderTime >= '2026-10-01'
         AND o.OrderTime <  '2026-11-01'
        THEN oi.Quantity * oi.UnitPrice
        ELSE 0
    END), 0) AS PaidAmount
FROM dbo.Cooperative c
LEFT JOIN dbo.Product p    ON p.CoopID = c.CoopID
LEFT JOIN dbo.OrderItem oi ON oi.ProductID = p.ProductID
LEFT JOIN dbo.Orders o     ON o.OrderID = oi.OrderID
GROUP BY c.CoopID, c.CoopName, c.County;
GO

-- 4. 视图二：合作社脱敏对账视图（严禁暴露客户明文手机号和详细地址）
CREATE OR ALTER VIEW dbo.vw_CoopOrderMasked AS
SELECT
    o.OrderID,
    o.OrderTime,
    o.Status,
    p.CoopID,
    p.ProductID,
    p.ProductName,
    oi.Quantity,
    oi.UnitPrice,
    oi.Quantity * oi.UnitPrice AS LineAmount,
    cu.City,
    LEFT(cu.Phone, 3) + N'****' + RIGHT(cu.Phone, 4) AS MaskedPhone
FROM dbo.Orders o
JOIN dbo.OrderItem oi ON oi.OrderID = o.OrderID
JOIN dbo.Product p    ON p.ProductID = oi.ProductID
JOIN dbo.Customer cu  ON cu.CustomerID = o.CustomerID;
GO

-- 5. 视图三：受控单表在售商品视图（带 WITH CHECK OPTION 防止改价越界“消失”）
CREATE OR ALTER VIEW dbo.vw_ActiveProduct AS
SELECT ProductID, ProductName, CoopID, CategoryID, Origin, Price, Stock
FROM dbo.Product
WHERE Price >= 10.00
WITH CHECK OPTION;
GO

-- 核对输出：预期 COOP_A=100, COOP_B=200, COOP_C=0
SELECT CoopID, CoopName, County, PaidAmount FROM dbo.vw_CoopMonthlySales ORDER BY CoopID;
SELECT OrderID, CoopID, ProductName, Quantity, LineAmount, City, MaskedPhone FROM dbo.vw_CoopOrderMasked ORDER BY OrderID, ProductID;
GO

-- 反例演示（在 SQL Server 机房个人练习库中可分段取消注释体验官方拦截）：
-- 反例 1（报 4406：派生列/聚合视图不可直接更新）：
-- UPDATE dbo.vw_CoopMonthlySales SET PaidAmount = 200 WHERE CoopID = 'COOP_C';
-- 反例 2（报 550：违反 WITH CHECK OPTION，拦截把价格改成 1 元导致行从视图消失）：
-- UPDATE dbo.vw_ActiveProduct SET Price = 1.00 WHERE ProductID = 'P1';
