-- ============================================================================
-- 课次与工单：E23《事务与并发控制》（最后一箱冰糖橙 · 工单 T09）
-- 脚本文件：01-初始化七表并发起点.sql（AG10-P1-007 统一并发起点定稿）
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：1) 已新建空个人练习库（如 XN_E23_<学号末四位> 或 XiangNong_Stage5_E23Lab）；
--           2) 当前会话无未提交事务且未开启隐式事务；
--           3) 目标库无任何已有用户表/视图，且未标记为其他课次归属。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（符合 XN_* / XiangNong_Stage* / StudentLab_* 命名规范）
-- 预期结果：写入归属标记 XN_LabLesson=E23；创建 Stage 5 规范七表；
--           统一并发实验起点：P1 库存 = 5 箱，P2 库存 = 5 箱，起始订单 = 4 笔（O23001/O23011/O23012/O23013），
--           含 4 条明细与 4 条成交结算日志（确保 04 隔离级别幻读实验清晰观察 4 笔变 5 笔；
--           02/03 超卖专题可在各自准备段将 P1 临时调至 1 箱后再复位回 5 箱与 4 笔订单）。
-- 停止条件：命中系统库（DB_ID<=4）、受保护五库（XiangNong_Lab*/XN24_01）、非白名单库名、
--           存在未提交/隐式事务、存在非本实验对象或归属不明、或本库已初始化时，
--           立即 RAISERROR + SET NOEXEC ON + RETURN 安全停止（绝不默认 DROP TABLE）。
-- 数据声明：全部为教学合成数据，零真实客户手机号、零真实订单。
-- ============================================================================

SET NOCOUNT ON;
GO

-- 提示：机房首次运行前请在独立窗口创建并切换个人练习库：
-- CREATE DATABASE XN_E23_0001;
-- GO
-- USE XN_E23_0001;
-- GO

-- ============================================================================
-- 【四道防线 · 个人练习库严格归属安全守卫（遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql）】
-- ============================================================================
DECLARE @ExpectedLesson NVARCHAR(20) = N'E23';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

-- 防线 1：拦截系统库与受保护五库
IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E23 初始化脚本！恢复方法：请先在 SSMS 执行 USE XN_E23_<学号末四位>;（或先 CREATE DATABASE XN_E23_<学号末四位>;）后再重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

-- 防线 2：检查事务清洁状态
IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
BEGIN
    RAISERROR(N'【安全守卫拦截-02】当前窗口存在未提交事务或隐式事务，请先执行 ROLLBACK TRANSACTION; 并关闭隐式事务后重试！', 16, 1);
    SET NOEXEC ON;
    RETURN;
END;

-- 防线 3：白名单个人练习库前缀校验
IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E23_<学号末四位>; 切换至个人练习库。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

-- 防线 4：归属扩展属性与非空库检查（严禁默认 DROP TABLE 覆盖已有对象）
SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped = 0)
   OR EXISTS (SELECT 1 FROM sys.views WHERE is_ms_shipped = 0)
BEGIN
    IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
    BEGIN
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非 E23 实验对象或归属不明（登记归属：%s），严禁删表或覆盖，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 E23 初始化。默认禁止 DROP TABLE 重建；如需复位为 5 箱库存与 4 笔起始订单，请执行 04-隔离级别对照演练.sql 中的安全复位段。', 16, 1, @CurrentDB);
        SET NOEXEC ON;
        RETURN;
    END;
END;

IF @LabLesson IS NOT NULL AND @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-06】当前库（%s）已登记为其他课次（%s），非 E23 专属库，已安全停止！', 16, 1, @CurrentDB, @LabLesson);
    SET NOEXEC ON;
    RETURN;
END;

IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = N'E23';
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

-- ============================================================================
-- 创建 Stage 5 规范七表并写入统一并发起点（库存 5 箱、起始订单 4 笔）
-- ============================================================================
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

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

    -- 3. 商品（带库存非负 CHECK 约束）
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

    -- 初始化商品：统一并发起点 P1 库存 = 5 箱、P2 库存 = 5 箱（与预览器/04隔离级别演练完全同口径）
    INSERT INTO dbo.Product (ProductID, ProductName, CoopID, CategoryID, Origin, Price, Stock) VALUES
        ('P1', N'黔阳冰糖橙',     'COOP_A', 'CAT_CITRUS', N'黔阳', 59.00,  5),
        ('P2', N'麻阳冰糖橙礼盒', 'COOP_B', 'CAT_CITRUS', N'麻阳', 79.00,  5),
        ('P3', N'湘西高山猕猴桃', 'COOP_B', 'CAT_FRUIT',  N'湘西', 45.00, 12),
        ('P4', N'山南生态蜜柚',   'COOP_C', 'CAT_CITRUS', N'通道', 48.00, 20);

    -- 初始化合成顾客
    INSERT INTO dbo.Customer (CustomerID, Name, Phone, Address, City) VALUES
        ('C1', N'陈明远（陈老师A）', '00000000001', N'长沙市岳麓区教学示例路1号', N'长沙市'),
        ('C2', N'陈志强（陈老师B）', '00000000002', N'长沙市开福区教学示例路2号', N'长沙市'),
        ('C3', N'李梅（合成客户）',  '00000000003', N'株洲市天元区教学示例路3号', N'株洲市');

    -- 统一并发起始订单 = 4 笔（含 COOP_C 2026-12 直播期首单 O23001 + 3 笔预热已支付单，避开 O23002/O23003/O23901 测试号）
    INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES
        ('O23001', 'C3', '2026-12-15T19:28:10.000', N'已支付'),
        ('O23011', 'C1', '2026-12-15T19:29:00.000', N'已支付'),
        ('O23012', 'C2', '2026-12-15T19:29:20.000', N'已支付'),
        ('O23013', 'C3', '2026-12-15T19:29:45.000', N'已支付');

    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
        ('O23001', 'P4', 2, 48.00),
        ('O23011', 'P1', 1, 59.00),
        ('O23012', 'P2', 1, 79.00),
        ('O23013', 'P3', 2, 45.00);

    INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES
        ('O23001', 'COOP_C', N'成交', 96.00, '2026-12-15T19:28:10.500'),
        ('O23011', 'COOP_A', N'成交', 59.00, '2026-12-15T19:29:00.500'),
        ('O23012', 'COOP_B', N'成交', 79.00, '2026-12-15T19:29:20.500'),
        ('O23013', 'COOP_B', N'成交', 90.00, '2026-12-15T19:29:45.500');

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- 回查起点：确认 P1 库存 = 5 箱、P2 库存 = 5 箱、起始订单 = 4 笔（O23001/O23011/O23012/O23013）
SELECT (SELECT Stock FROM dbo.Product WHERE ProductID = 'P1') AS P1起始库存_预期5,
       (SELECT COUNT(*) FROM dbo.Orders)                      AS 起始订单总数_预期4,
       (SELECT COUNT(*) FROM dbo.OrderItem)                   AS 起始明细总数_预期4,
       (SELECT COUNT(*) FROM dbo.SettlementLog)               AS 起始结算日志数_预期4;

SELECT ProductID, ProductName, CoopID, Price, Stock
FROM dbo.Product
ORDER BY ProductID;

SELECT o.OrderID, o.CustomerID, c.CoopName, oi.ProductID, oi.Quantity, oi.UnitPrice, o.Status
FROM dbo.Orders AS o
JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
JOIN dbo.Product AS p ON oi.ProductID = p.ProductID
JOIN dbo.Cooperative AS c ON p.CoopID = c.CoopID
ORDER BY o.OrderID;
GO

SET NOEXEC OFF;
GO
