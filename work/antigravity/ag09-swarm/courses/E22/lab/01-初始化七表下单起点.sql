-- ============================================================================
-- 第 22 课《存储过程与触发器》（苏瑾的最终测试 · 工单 T08B）
-- 文件：01-初始化七表下单起点.sql
-- 验证口径：静态语法核对 / 尚待机房验证（严禁连接或触碰受保护五库）
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库 XiangNong_Stage5_E22Lab
-- 合成起点：P1 黔阳冰糖橙 = 40 箱 @ 59.00 元，P2 麻阳冰糖橙礼盒 = 60 箱 @ 39.00 元
-- ============================================================================

SET NOCOUNT ON;

IF DB_NAME() <> N'XiangNong_Stage5_E22Lab'
    THROW 52200, N'请先切换到个人独立练习库 XiangNong_Stage5_E22Lab 再执行，严禁操作 master 或受保护库！', 1;

IF @@TRANCOUNT <> 0
    THROW 52201, N'当前窗口存在未提交事务，请先 ROLLBACK 后重试。', 1;

-- 若先前演练遗留了数据库级 DDL 触发器，先安全卸载再初始化
IF EXISTS (SELECT 1 FROM sys.triggers WHERE parent_class = 0 AND name = N'trg_PreventSchemaDropDuringLivePrep')
    DROP TRIGGER trg_PreventSchemaDropDuringLivePrep ON DATABASE;

SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.usp_PlaceOrder', N'P') IS NOT NULL DROP PROCEDURE dbo.usp_PlaceOrder;
    IF OBJECT_ID(N'dbo.usp_PlaceOrder_BadDouble', N'P') IS NOT NULL DROP PROCEDURE dbo.usp_PlaceOrder_BadDouble;
    IF OBJECT_ID(N'dbo.SettlementLog', N'U') IS NOT NULL DROP TABLE dbo.SettlementLog;
    IF OBJECT_ID(N'dbo.OrderItem', N'U') IS NOT NULL DROP TABLE dbo.OrderItem;
    IF OBJECT_ID(N'dbo.Orders', N'U') IS NOT NULL DROP TABLE dbo.Orders;
    IF OBJECT_ID(N'dbo.Customer', N'U') IS NOT NULL DROP TABLE dbo.Customer;
    IF OBJECT_ID(N'dbo.Product', N'U') IS NOT NULL DROP TABLE dbo.Product;
    IF OBJECT_ID(N'dbo.Category', N'U') IS NOT NULL DROP TABLE dbo.Category;
    IF OBJECT_ID(N'dbo.Cooperative', N'U') IS NOT NULL DROP TABLE dbo.Cooperative;

    CREATE TABLE dbo.Cooperative (
        CoopID        VARCHAR(10)  NOT NULL PRIMARY KEY,
        CoopName      NVARCHAR(40) NOT NULL,
        County        NVARCHAR(20) NOT NULL,
        ContactPhone  VARCHAR(15)  NOT NULL
    );

    CREATE TABLE dbo.Category (
        CategoryID    VARCHAR(10)  NOT NULL PRIMARY KEY,
        CategoryName  NVARCHAR(20) NOT NULL UNIQUE
    );

    CREATE TABLE dbo.Product (
        ProductID     VARCHAR(10)   NOT NULL PRIMARY KEY,
        ProductName   NVARCHAR(50)  NOT NULL,
        CoopID        VARCHAR(10)   NOT NULL REFERENCES dbo.Cooperative(CoopID),
        CategoryID    VARCHAR(10)   NOT NULL REFERENCES dbo.Category(CategoryID),
        Origin        NVARCHAR(20)  NULL,
        Price         DECIMAL(10,2) NOT NULL CHECK (Price > 0),
        Stock         INT           NOT NULL CONSTRAINT CK_Product_Stock_NonNegative CHECK (Stock >= 0)
    );

    CREATE TABLE dbo.Customer (
        CustomerID    VARCHAR(10)  NOT NULL PRIMARY KEY,
        Name          NVARCHAR(20) NOT NULL,
        Phone         VARCHAR(15)  NOT NULL,
        Address       NVARCHAR(80) NOT NULL,
        City          NVARCHAR(20) NOT NULL
    );

    CREATE TABLE dbo.Orders (
        OrderID       VARCHAR(20)  NOT NULL PRIMARY KEY,
        CustomerID    VARCHAR(10)  NOT NULL REFERENCES dbo.Customer(CustomerID),
        OrderTime     DATETIME2(3) NOT NULL,
        Status        NVARCHAR(10) NOT NULL
                      CHECK (Status IN (N'待支付', N'已支付', N'已发货', N'已完成', N'已取消', N'已退款'))
    );

    CREATE TABLE dbo.OrderItem (
        OrderID       VARCHAR(20)   NOT NULL REFERENCES dbo.Orders(OrderID),
        ProductID     VARCHAR(10)   NOT NULL REFERENCES dbo.Product(ProductID),
        Quantity      INT           NOT NULL CHECK (Quantity > 0),
        UnitPrice     DECIMAL(10,2) NOT NULL CHECK (UnitPrice > 0),
        CONSTRAINT PK_OrderItem PRIMARY KEY (OrderID, ProductID)
    );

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

    INSERT INTO dbo.Cooperative (CoopID, CoopName, County, ContactPhone) VALUES
        ('COOP_A', N'桥头合作社', N'黔阳县', '0000-0000001'),
        ('COOP_B', N'青溪合作社', N'麻阳县', '0000-0000002'),
        ('COOP_C', N'山南合作社', N'通道县', '0000-0000003');

    INSERT INTO dbo.Category (CategoryID, CategoryName) VALUES
        ('CAT_CITRUS', N'柑橘鲜果'),
        ('CAT_FRUIT',  N'时令鲜果');

    -- 对齐 database/synthetic-datasets.json e22_proc_trigger_multi_row 标准初态
    INSERT INTO dbo.Product (ProductID, ProductName, CoopID, CategoryID, Origin, Price, Stock) VALUES
        ('P1', N'黔阳冰糖橙',     'COOP_A', 'CAT_CITRUS', N'黔阳', 59.00, 40),
        ('P2', N'麻阳冰糖橙礼盒', 'COOP_B', 'CAT_CITRUS', N'麻阳', 39.00, 60),
        ('P3', N'湘西高山猕猴桃', 'COOP_B', 'CAT_FRUIT',  N'湘西', 45.00, 25),
        ('P4', N'山南生态蜜柚',   'COOP_C', 'CAT_CITRUS', N'通道', 48.00, 30);

    INSERT INTO dbo.Customer (CustomerID, Name, Phone, Address, City) VALUES
        ('C1', N'陈明远（陈老师A）', '00000000001', N'长沙市岳麓区教学示例路1号', N'长沙市'),
        ('C2', N'陈志强（陈老师B）', '00000000002', N'长沙市开福区教学示例路2号', N'长沙市'),
        ('C3', N'李梅（合成客户）',  '00000000003', N'株洲市天元区教学示例路3号', N'株洲市');

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

SELECT ProductID, ProductName, CoopID, Price, Stock
FROM dbo.Product
ORDER BY ProductID;
