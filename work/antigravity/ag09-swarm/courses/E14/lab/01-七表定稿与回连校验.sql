/* ============================================================================
 * E14《模式分解 · 拆散容易，拼回来呢》完整七表定稿与无损回连校验脚本（SQL Server T-SQL）
 * 验证口径：【静态语法核对】+【尚待机房验证】
 * 安全红线：仅允许在独立练习库 XiangNong_Stage4_E14Lab 执行！
 *           严禁连接或修改受保护的五座教学实例库（XiangNong_Lab* / XN24_01）！
 * 隐私声明：全部数据为脱敏合成教学样例。
 * ============================================================================ */

IF DB_ID(N'XiangNong_Stage4_E14Lab') IS NULL
BEGIN
    CREATE DATABASE XiangNong_Stage4_E14Lab;
END
GO

USE XiangNong_Stage4_E14Lab;
GO

/* 按外键依赖逆序清理旧测试表，确保重复执行幂等 */
IF OBJECT_ID(N'dbo.SettlementLog', N'U') IS NOT NULL DROP TABLE dbo.SettlementLog;
IF OBJECT_ID(N'dbo.OrderItem', N'U')     IS NOT NULL DROP TABLE dbo.OrderItem;
IF OBJECT_ID(N'dbo.Orders', N'U')        IS NOT NULL DROP TABLE dbo.Orders;
IF OBJECT_ID(N'dbo.Product', N'U')       IS NOT NULL DROP TABLE dbo.Product;
IF OBJECT_ID(N'dbo.Customer', N'U')      IS NOT NULL DROP TABLE dbo.Customer;
IF OBJECT_ID(N'dbo.Category', N'U')      IS NOT NULL DROP TABLE dbo.Category;
IF OBJECT_ID(N'dbo.Cooperative', N'U')   IS NOT NULL DROP TABLE dbo.Cooperative;
GO

/* 1. 合作社表（守住 CoopID -> CoopName, County, ContactPhone） */
CREATE TABLE dbo.Cooperative (
    CoopID       VARCHAR(10)  NOT NULL PRIMARY KEY,
    CoopName     NVARCHAR(40) NOT NULL,
    County       NVARCHAR(20) NOT NULL,
    ContactPhone VARCHAR(15)  NOT NULL
);

/* 2. 商品分类表（守住 CategoryID -> CategoryName） */
CREATE TABLE dbo.Category (
    CategoryID   VARCHAR(10)  NOT NULL PRIMARY KEY,
    CategoryName NVARCHAR(20) NOT NULL UNIQUE
);

/* 3. 商品表（守住 ProductID -> ProductName, CoopID, CategoryID, Origin, Price, Stock） */
CREATE TABLE dbo.Product (
    ProductID   VARCHAR(10)    NOT NULL PRIMARY KEY,
    ProductName NVARCHAR(50)   NOT NULL,
    CoopID      VARCHAR(10)    NOT NULL CONSTRAINT FK_Product_Coop     FOREIGN KEY REFERENCES dbo.Cooperative(CoopID),
    CategoryID  VARCHAR(10)    NOT NULL CONSTRAINT FK_Product_Category FOREIGN KEY REFERENCES dbo.Category(CategoryID),
    Origin      NVARCHAR(20)   NULL,
    Price       DECIMAL(10, 2) NOT NULL CONSTRAINT CK_Product_Price    CHECK (Price > 0),
    Stock       INT            NOT NULL CONSTRAINT CK_Product_Stock    CHECK (Stock >= 0)
);

/* 4. 顾客表（守住 CustomerID -> Name, Phone, Address, City） */
CREATE TABLE dbo.Customer (
    CustomerID VARCHAR(10)  NOT NULL PRIMARY KEY,
    Name       NVARCHAR(20) NOT NULL,
    Phone      VARCHAR(15)  NOT NULL,
    Address    NVARCHAR(80) NOT NULL,
    City       NVARCHAR(20) NOT NULL
);

/* 5. 订单表（守住 OrderID -> CustomerID, OrderTime, Status） */
CREATE TABLE dbo.Orders (
    OrderID    VARCHAR(20)  NOT NULL PRIMARY KEY,
    CustomerID VARCHAR(10)  NOT NULL CONSTRAINT FK_Orders_Customer FOREIGN KEY REFERENCES dbo.Customer(CustomerID),
    OrderTime  DATETIME2(3) NOT NULL,
    Status     NVARCHAR(10) NOT NULL CONSTRAINT CK_Orders_Status
               CHECK (Status IN (N'待支付', N'已支付', N'已发货', N'已完成', N'已取消', N'已退款'))
);

/* 6. 订单明细表（守住原宽表候选码 (OrderID, ProductID) -> Quantity, UnitPrice） */
CREATE TABLE dbo.OrderItem (
    OrderID   VARCHAR(20)    NOT NULL CONSTRAINT FK_OrderItem_Orders  FOREIGN KEY REFERENCES dbo.Orders(OrderID),
    ProductID VARCHAR(10)    NOT NULL CONSTRAINT FK_OrderItem_Product FOREIGN KEY REFERENCES dbo.Product(ProductID),
    Quantity  INT            NOT NULL CONSTRAINT CK_OrderItem_Qty     CHECK (Quantity > 0),
    UnitPrice DECIMAL(10, 2) NOT NULL CONSTRAINT CK_OrderItem_Price   CHECK (UnitPrice > 0),
    CONSTRAINT PK_OrderItem PRIMARY KEY (OrderID, ProductID)
);

/* 7. 结算日志表（分社对账凭据，与 O1401 历史成交总额 149.00 元严格闭环） */
CREATE TABLE dbo.SettlementLog (
    LogID    INT IDENTITY(1, 1) NOT NULL PRIMARY KEY,
    OrderID  VARCHAR(20)        NOT NULL CONSTRAINT FK_Settlement_Orders FOREIGN KEY REFERENCES dbo.Orders(OrderID),
    CoopID   VARCHAR(10)        NOT NULL CONSTRAINT FK_Settlement_Coop   FOREIGN KEY REFERENCES dbo.Cooperative(CoopID),
    LogType  NVARCHAR(10)       NOT NULL CONSTRAINT DF_Settlement_Type   DEFAULT N'成交'
             CONSTRAINT CK_Settlement_Type CHECK (LogType IN (N'成交', N'退款冲回')),
    Amount   DECIMAL(10, 2)     NOT NULL,
    LoggedAt DATETIME2(3)       NOT NULL,
    CONSTRAINT UQ_Settlement_Order_Coop_Type UNIQUE (OrderID, CoopID, LogType)
);
GO

/* 写入脱敏合成校验样本 */
INSERT INTO dbo.Cooperative (CoopID, CoopName, County, ContactPhone) VALUES
    ('COOP_A', N'桥头合作社', N'黔阳县', '0745-0000001'),
    ('COOP_B', N'青溪合作社', N'麻阳县', '0745-0000002'),
    ('COOP_C', N'山南合作社', N'通道县', '0745-0000003');

INSERT INTO dbo.Category (CategoryID, CategoryName) VALUES
    ('FR', N'鲜果'),
    ('TE', N'茶叶'),
    ('ME', N'生鲜肉品');

INSERT INTO dbo.Product (ProductID, ProductName, CoopID, CategoryID, Origin, Price, Stock) VALUES
    ('P1', N'黔阳冰糖橙', 'COOP_A', 'FR', N'黔阳', 59.00, 40),
    ('P2', N'湘西猕猴桃', 'COOP_B', 'FR', N'麻阳', 39.00, 60),
    ('P3', N'安化黑茶',   'COOP_C', 'TE', N'通道', 88.00, 20),
    ('P4', N'宁乡花猪肉', 'COOP_B', 'ME', N'麻阳', 68.00, 35);

INSERT INTO dbo.Customer (CustomerID, Name, Phone, Address, City) VALUES
    ('C1', N'陈明远', '00000000001', N'麓山路 18 号', N'长沙市'),
    ('C2', N'陈志强', '00000000002', N'芙蓉路 28 号', N'株洲市'),
    ('C3', N'李梅',   '00000000003', N'样例路 3 号',  N'湘潭市');

INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES
    ('O1401', 'C1', '2026-10-08T10:00:00', N'已支付'),
    ('O1402', 'C2', '2026-10-09T11:30:00', N'已支付');

INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
    ('O1401', 'P1', 2, 55.00),
    ('O1401', 'P2', 1, 39.00),
    ('O1402', 'P3', 1, 88.00);

INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES
    ('O1401', 'COOP_A', N'成交', 110.00, '2026-10-08T10:00:00'),
    ('O1401', 'COOP_B', N'成交',  39.00, '2026-10-08T10:00:00'),
    ('O1402', 'COOP_C', N'成交',  88.00, '2026-10-09T11:30:00');
GO

/* 回连检验 1：七表自然连接还原原始订单明细，对比历史成交价（149.00）与误用现价（157.00） */
SELECT
    o.OrderID,
    c.Name AS CustomerName,
    oi.ProductID,
    p.ProductName,
    cat.CategoryName,
    coop.CoopName,
    oi.Quantity,
    oi.UnitPrice                        AS HistoricalUnitPrice,
    p.Price                             AS CurrentCatalogPrice,
    oi.Quantity * oi.UnitPrice          AS HistoricalLineAmount,
    oi.Quantity * p.Price               AS WrongCurrentPriceLineAmount
FROM dbo.OrderItem AS oi
INNER JOIN dbo.Orders      AS o    ON o.OrderID = oi.OrderID
INNER JOIN dbo.Customer    AS c    ON c.CustomerID = o.CustomerID
INNER JOIN dbo.Product     AS p    ON p.ProductID = oi.ProductID
INNER JOIN dbo.Category    AS cat  ON cat.CategoryID = p.CategoryID
INNER JOIN dbo.Cooperative AS coop ON coop.CoopID = p.CoopID
ORDER BY o.OrderID, oi.ProductID;

/* 回连检验 2：核对 O1401 历史总额（149.00）与 SettlementLog 合计（149.00）一致 */
SELECT
    o.OrderID,
    SUM(oi.Quantity * oi.UnitPrice) AS HistoricalOrderTotal,
    SUM(oi.Quantity * p.Price)      AS WrongCurrentPriceTotal,
    (SELECT SUM(sl.Amount) FROM dbo.SettlementLog AS sl WHERE sl.OrderID = o.OrderID) AS SettlementLogTotal
FROM dbo.Orders AS o
INNER JOIN dbo.OrderItem AS oi ON oi.OrderID = o.OrderID
INNER JOIN dbo.Product   AS p  ON p.ProductID = oi.ProductID
GROUP BY o.OrderID
ORDER BY o.OrderID;
GO
