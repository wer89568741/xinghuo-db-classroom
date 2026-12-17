-- 第18课 | 湘农鲜达 | 学生待排查慢查询与七表起点样本（不含参考解）
-- 用途：配合学生实操任务书与记录单使用，仅提供七表合成起点数据与 3 条待排查慢查询。
-- 验证口径：静态语法核对 / 尚待机房验证（绝不触碰受保护五库，仅在个人练习库运行）
SET NOCOUNT ON;
GO

-- 1. 七表合成起点结构（Stage 5 规范列名）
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
    ProductID   varchar(10)   PRIMARY KEY,
    ProductName nvarchar(50)  NOT NULL,
    CoopID      varchar(10)   NOT NULL REFERENCES dbo.Cooperative(CoopID),
    CategoryID  varchar(10)   NOT NULL REFERENCES dbo.Category(CategoryID),
    Origin      nvarchar(30)  NOT NULL,
    Price       decimal(10,2) NOT NULL CHECK (Price > 0),
    Stock       int           NOT NULL CHECK (Stock >= 0)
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

INSERT INTO dbo.Cooperative VALUES
 ('COOP_A', N'桥头合作社', N'黔阳县', '0745-0000001'),
 ('COOP_B', N'青溪合作社', N'麻阳县', '0745-0000002'),
 ('COOP_C', N'山南合作社', N'通道县', '0745-0000003');

INSERT INTO dbo.Category VALUES ('CAT1', N'鲜果柑橘'), ('CAT2', N'高山果品'), ('CAT3', N'助农特产');

INSERT INTO dbo.Product VALUES
 ('P1', N'黔阳冰糖橙',    'COOP_A', 'CAT1', N'黔阳',  50.00, 40),
 ('P2', N'麻阳冰糖橙礼盒', 'COOP_B', 'CAT1', N'麻阳', 100.00, 30),
 ('P3', N'湘西高山猕猴桃', 'COOP_B', 'CAT2', N'湘西',  50.00, 25),
 ('P4', N'山南生态蜜柚',   'COOP_C', 'CAT3', N'通道',  45.00, 35);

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
 ('O1801', 'P1', 2,  50.00),
 ('O1802', 'P2', 1, 100.00),
 ('O1803', 'P3', 2,  50.00),
 ('O1804', 'P4', 1,  45.00),
 ('O1805', 'P4', 2,  45.00);
GO

-- 2. 待排查慢查询原稿（请按任务书设计视图、精准索引并改写以下查询）

-- 待排查 A：运营查询 2026-10 已支付订单（思考：为何对 OrderTime 套函数会破坏索引？）
SELECT OrderID, CustomerID, OrderTime, Status
FROM dbo.Orders
WHERE Status = N'已支付'
  AND YEAR(OrderTime) = 2026
  AND MONTH(OrderTime) = 10;

-- 待排查 B：按商品名模糊搜索（思考：前导通配符为何无法走 B+ 树前缀查找？）
SELECT ProductID, ProductName, Price, Stock
FROM dbo.Product
WHERE ProductName LIKE N'%冰糖橙';

-- 待排查 C：按单号精确检索（思考：OrderID 为 varchar 列，若传入整型常量会触发什么隐式代价？）
SELECT OrderID, CustomerID, OrderTime, Status
FROM dbo.Orders
WHERE OrderID = 'O1801';
GO
