-- ============================================================================
-- 第 23 课《事务与并发控制》（最后一箱冰糖橙 · 工单 T09）
-- 文件：01-初始化七表并发起点.sql
-- 验证口径：静态语法核对 / 尚待机房验证（严禁连接或触碰本机受保护五库）
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库 XiangNong_Stage5_E23Lab
-- 数据声明：全部为教学合成数据，零真实客户手机号、零真实订单
-- ============================================================================

SET NOCOUNT ON;

-- 安全防线：仅允许在独立练习库 XiangNong_Stage5_E23Lab 执行，严禁误操作受保护库
IF DB_NAME() <> N'XiangNong_Stage5_E23Lab'
    THROW 52300, N'请先切换到个人独立练习库 XiangNong_Stage5_E23Lab 再执行，严禁在 master 或其他库运行！', 1;

IF @@TRANCOUNT <> 0
    THROW 52301, N'当前窗口存在未提交事务，请先执行 ROLLBACK TRANSACTION 后重试。', 1;

SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    -- 若重复初始化，按外键反向顺序清理练习表（仅限独立练习库）
    IF OBJECT_ID(N'dbo.SettlementLog', N'U') IS NOT NULL DROP TABLE dbo.SettlementLog;
    IF OBJECT_ID(N'dbo.OrderItem', N'U') IS NOT NULL DROP TABLE dbo.OrderItem;
    IF OBJECT_ID(N'dbo.Orders', N'U') IS NOT NULL DROP TABLE dbo.Orders;
    IF OBJECT_ID(N'dbo.Customer', N'U') IS NOT NULL DROP TABLE dbo.Customer;
    IF OBJECT_ID(N'dbo.Product', N'U') IS NOT NULL DROP TABLE dbo.Product;
    IF OBJECT_ID(N'dbo.Category', N'U') IS NOT NULL DROP TABLE dbo.Category;
    IF OBJECT_ID(N'dbo.Cooperative', N'U') IS NOT NULL DROP TABLE dbo.Cooperative;

    -- 1. 合作社（Stage 5 七表标准）
    CREATE TABLE dbo.Cooperative (
        CoopID        VARCHAR(10)  NOT NULL PRIMARY KEY,
        CoopName      NVARCHAR(40) NOT NULL,
        County        NVARCHAR(20) NOT NULL,
        ContactPhone  VARCHAR(15)  NOT NULL
    );

    -- 2. 商品分类
    CREATE TABLE dbo.Category (
        CategoryID    VARCHAR(10)  NOT NULL PRIMARY KEY,
        CategoryName  NVARCHAR(20) NOT NULL UNIQUE
    );

    -- 3. 商品（带库存非负 CHECK 约束：检验为何仅有非负约束仍挡不住先读后改超卖）
    CREATE TABLE dbo.Product (
        ProductID     VARCHAR(10)   NOT NULL PRIMARY KEY,
        ProductName   NVARCHAR(50)  NOT NULL,
        CoopID        VARCHAR(10)   NOT NULL REFERENCES dbo.Cooperative(CoopID),
        CategoryID    VARCHAR(10)   NOT NULL REFERENCES dbo.Category(CategoryID),
        Origin        NVARCHAR(20)  NULL,
        Price         DECIMAL(10,2) NOT NULL CHECK (Price > 0),
        Stock         INT           NOT NULL CONSTRAINT CK_Product_Stock_NonNegative CHECK (Stock >= 0)
    );

    -- 4. 顾客（合成编号与脱敏占位电话）
    CREATE TABLE dbo.Customer (
        CustomerID    VARCHAR(10)  NOT NULL PRIMARY KEY,
        Name          NVARCHAR(20) NOT NULL,
        Phone         VARCHAR(15)  NOT NULL,
        Address       NVARCHAR(80) NOT NULL,
        City          NVARCHAR(20) NOT NULL
    );

    -- 5. 订单
    CREATE TABLE dbo.Orders (
        OrderID       VARCHAR(20)  NOT NULL PRIMARY KEY,
        CustomerID    VARCHAR(10)  NOT NULL REFERENCES dbo.Customer(CustomerID),
        OrderTime     DATETIME2(3) NOT NULL,
        Status        NVARCHAR(10) NOT NULL
                      CHECK (Status IN (N'待支付', N'已支付', N'已发货', N'已完成', N'已取消', N'已退款'))
    );

    -- 6. 订单明细
    CREATE TABLE dbo.OrderItem (
        OrderID       VARCHAR(20)   NOT NULL REFERENCES dbo.Orders(OrderID),
        ProductID     VARCHAR(10)   NOT NULL REFERENCES dbo.Product(ProductID),
        Quantity      INT           NOT NULL CHECK (Quantity > 0),
        UnitPrice     DECIMAL(10,2) NOT NULL CHECK (UnitPrice > 0),
        CONSTRAINT PK_OrderItem PRIMARY KEY (OrderID, ProductID)
    );

    -- 7. 结算日志
    CREATE TABLE dbo.SettlementLog (
        LogID         INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        OrderID       VARCHAR(20)   NOT NULL REFERENCES dbo.Orders(OrderID),
        CoopID        VARCHAR(10)   NOT NULL REFERENCES dbo.Cooperative(CoopID),
        LogType       NVARCHAR(10)  NOT NULL DEFAULT N'成交'
                      CHECK (LogType IN (N'成交', N'退款冲回')),
        Amount        DECIMAL(10,2) NOT NULL,
        LoggedAt      DATETIME2(3)  NOT NULL,
        CONSTRAINT UQ_SettlementLog_OrderCoopType UNIQUE (OrderID, CoopID, LogType)
    );

    -- 初始化三家签约合作社（COOP_A / COOP_B / COOP_C）
    INSERT INTO dbo.Cooperative (CoopID, CoopName, County, ContactPhone) VALUES
        ('COOP_A', N'桥头合作社', N'黔阳县', '0000-0000001'),
        ('COOP_B', N'青溪合作社', N'麻阳县', '0000-0000002'),
        ('COOP_C', N'山南合作社', N'通道县', '0000-0000003');

    INSERT INTO dbo.Category (CategoryID, CategoryName) VALUES
        ('CAT_CITRUS', N'柑橘鲜果'),
        ('CAT_FRUIT',  N'时令鲜果');

    -- 初始化商品：P1 仅剩最后 1 箱用于超卖复现与修复；P2=5 箱用于独立死锁组；P4 为 C 社首单商品
    INSERT INTO dbo.Product (ProductID, ProductName, CoopID, CategoryID, Origin, Price, Stock) VALUES
        ('P1', N'黔阳冰糖橙',     'COOP_A', 'CAT_CITRUS', N'黔阳', 59.00,  1),
        ('P2', N'麻阳冰糖橙礼盒', 'COOP_B', 'CAT_CITRUS', N'麻阳', 79.00,  5),
        ('P3', N'湘西高山猕猴桃', 'COOP_B', 'CAT_FRUIT',  N'湘西', 45.00, 12),
        ('P4', N'山南生态蜜柚',   'COOP_C', 'CAT_CITRUS', N'通道', 48.00, 20);

    -- 初始化合成顾客（C1、C2 为争抢 P1 最后一箱的两位顾客；C3 购买了 COOP_C 首单）
    INSERT INTO dbo.Customer (CustomerID, Name, Phone, Address, City) VALUES
        ('C1', N'陈明远（陈老师A）', '00000000001', N'长沙市岳麓区教学示例路1号', N'长沙市'),
        ('C2', N'陈志强（陈老师B）', '00000000002', N'长沙市开福区教学示例路2号', N'长沙市'),
        ('C3', N'李梅（合成客户）',  '00000000003', N'株洲市天元区教学示例路3号', N'株洲市');

    -- 2026-12 直播期 COOP_C 首笔有效订单 O23001（与 E17 2026-10 历史月报零成交分属不同期间）
    INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES
        ('O23001', 'C3', '2026-12-15T19:28:10.000', N'已支付');

    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
        ('O23001', 'P4', 2, 48.00);

    INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES
        ('O23001', 'COOP_C', N'成交', 96.00, '2026-12-15T19:28:10.500');

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- 回查起点：确认 COOP_C 首单有效且 P1 库存正好为 1 箱
SELECT ProductID, ProductName, CoopID, Price, Stock
FROM dbo.Product
ORDER BY ProductID;

SELECT o.OrderID, o.CustomerID, c.CoopName, oi.ProductID, oi.Quantity, oi.UnitPrice, o.Status
FROM dbo.Orders AS o
JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
JOIN dbo.Product AS p ON oi.ProductID = p.ProductID
JOIN dbo.Cooperative AS c ON p.CoopID = c.CoopID
ORDER BY o.OrderID;
