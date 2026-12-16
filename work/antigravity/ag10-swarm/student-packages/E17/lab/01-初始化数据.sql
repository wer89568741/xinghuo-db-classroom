-- ============================================================================
-- 课次与工单：E17《实验五 · 高级查询》（消失的第三家合作社）· 工单 T06
-- 脚本文件：01-初始化数据.sql（AG10-P0-001 安全加固定稿）
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：1) 已新建空个人练习库（如 XN_E17_<学号末四位> 或 XiangNong_Stage5_E17Lab）；
--           2) 当前会话无未提交事务且未开启隐式事务；
--           3) 目标库无任何已有用户表/视图，或尚未写入其他课次归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（符合 XN_* / XiangNong_Stage* / StudentLab_* 命名规范）
-- 预期结果：写入数据库归属标记 XN_LabLesson=E17；成功创建 Stage 5 七表与 dbo.vw_E17_MonthOrders 视图；
--           回查确认：3 家合作社、2 个分类、4 款商品、3 位合成顾客、3 笔订单、4 条明细、2 条结算日志；
--           2026-10 月报基线：COOP_A=100.00、COOP_B=200.00、COOP_C=0.00（仅 1 笔 60.00 已取消单）。
-- 停止条件：命中系统库（DB_ID<=4）、受保护五库（XiangNong_Lab*/XN24_01）、非白名单库名、
--           存在未提交/隐式事务、存在非本实验对象或归属不明、或本库已初始化时，
--           立即 RAISERROR + SET NOEXEC ON + RETURN 安全停止（绝不默认 DROP TABLE/DROP VIEW）。
-- 数据声明：全部为教学合成数据，零真实客户手机号与真实订单；山南合作社在 E23（2026-12）迎来首单，与本月报分属不同会计期间。
-- ============================================================================

SET NOCOUNT ON;
GO

-- 提示：机房首次运行前请在独立窗口创建并切换个人练习库（勿取消注释直接覆盖已有库）：
-- CREATE DATABASE XN_E17_0001;
-- GO
-- USE XN_E17_0001;
-- GO

-- ============================================================================
-- 【四道防线 · 个人练习库严格归属安全守卫（遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql）】
-- ============================================================================
DECLARE @ExpectedLesson NVARCHAR(20) = N'E17';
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
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E17 初始化脚本！请先新建并切换到个人练习库（如 XN_E17_学号末四位）。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

-- 防线 2：检查事务清洁状态
IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
BEGIN
    RAISERROR(N'【安全守卫拦截-02】当前窗口存在未提交事务或已开启隐式事务，请先 ROLLBACK 并关闭隐式事务后重试！', 16, 1);
    SET NOEXEC ON;
    RETURN;
END;

-- 防线 3：白名单个人练习库前缀校验（目标不明确一律安全停止）
IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

-- 防线 4：归属扩展属性与非空库检查（严禁默认 DROP TABLE / DROP VIEW 覆盖已有对象）
SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped = 0)
   OR EXISTS (SELECT 1 FROM sys.views WHERE is_ms_shipped = 0)
BEGIN
    IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
    BEGIN
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非 E17 实验对象或归属不明（登记归属：%s），严禁删表或覆盖，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 E17 初始化。为防止误删实验记录，默认禁止 DROP TABLE 重建；如需继续请直接运行 02~05 脚本，或新建干净个人练习库重跑。', 16, 1, @CurrentDB);
        SET NOEXEC ON;
        RETURN;
    END;
END;

IF @LabLesson IS NOT NULL AND @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-06】当前库（%s）已登记为其他课次（%s），非 E17 专属库，已安全停止！', 16, 1, @CurrentDB, @LabLesson);
    SET NOEXEC ON;
    RETURN;
END;

-- 通过全部防线：写入个人练习库归属标记
IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = N'E17';
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

-- ============================================================================
-- 创建 Stage 5 规范七表（在已验证的空个人练习库中一次建齐，无需 DROP）
-- ============================================================================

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
-- 写入 2026-10 合成测试数据（事务原子写入）
-- ============================================================================
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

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

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- 建立与课堂沙盒 db-e17.1 等价的当月按社订单汇总视图（采用 CREATE OR ALTER VIEW，不执行 DROP）
CREATE OR ALTER VIEW dbo.vw_E17_MonthOrders AS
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

-- 初始化快速回查：确认 3 家合作社、2 个分类、4 款商品、3 位顾客、3 笔订单、4 条明细、2 条结算日志
SELECT N'Cooperative'   AS TableName, COUNT(*) AS RowCountVal FROM dbo.Cooperative
UNION ALL
SELECT N'Category',                   COUNT(*) FROM dbo.Category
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
