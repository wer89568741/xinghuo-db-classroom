-- ============================================================================
-- 课次与工单：E18《数据库对象与查询优化：视图与索引》· 工单 T06（性能与视图治理）
-- 脚本文件：01-七表样本与运营视图.sql（AG10-P0-002 安全加固定稿）
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：1) 已新建空个人练习库（如 XN_E18_<学号末四位> 或 XiangNong_Stage5_E18Lab）；
--           2) 当前会话无未提交事务且未开启隐式事务；
--           3) 目标库无任何已有用户表/视图，且未标记为其他课次归属。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（符合 XN_* / XiangNong_Stage* / StudentLab_* 命名规范）
-- 预期结果：写入归属标记 XN_LabLesson=E18；创建与 Stage 5 完全一致的规范七表与 3 个运营视图；
--           回查 vw_CoopMonthlySales 输出 COOP_A=100.00、COOP_B=200.00、COOP_C=0.00；
--           回查 vw_CoopOrderMasked 仅暴露脱敏手机号 MaskedPhone（不暴露明文 Phone/Address）。
-- 停止条件：命中系统库（DB_ID<=4）、受保护五库（XiangNong_Lab*/XN24_01）、非白名单库名、
--           存在未提交/隐式事务、存在非本实验对象或归属不明、或本库已初始化时，
--           立即 RAISERROR + SET NOEXEC ON + RETURN 安全停止（绝不默认 DROP TABLE/DROP VIEW）。
-- 数据声明：全部为教学合成数据；表结构已与 Stage 5 规范七表（E14/E17/E22/E23）严格对齐，消除列宽漂移。
-- ============================================================================

SET NOCOUNT ON;
GO

-- 提示：机房首次运行前请在独立窗口创建并切换个人练习库：
-- CREATE DATABASE XN_E18_0001;
-- GO
-- USE XN_E18_0001;
-- GO

-- ============================================================================
-- 【四道防线 · 个人练习库严格归属安全守卫（遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql）】
-- ============================================================================
DECLARE @ExpectedLesson NVARCHAR(20) = N'E18';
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
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E18 初始化脚本！请先新建并切换到个人练习库（如 XN_E18_学号末四位）。', 16, 1, @CurrentDB);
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
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非 E18 实验对象或归属不明（登记归属：%s），严禁删表或覆盖，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 E18 初始化。默认禁止 DROP TABLE/DROP VIEW 暴力重建；如需继续请直接执行 02-索引创建与失效改写.sql，或新建干净个人练习库重跑。', 16, 1, @CurrentDB);
        SET NOEXEC ON;
        RETURN;
    END;
END;

IF @LabLesson IS NOT NULL AND @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-06】当前库（%s）已登记为其他课次（%s），非 E18 专属库，已安全停止！', 16, 1, @CurrentDB, @LabLesson);
    SET NOEXEC ON;
    RETURN;
END;

-- 通过全部防线：写入个人练习库归属标记
IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = N'E18';
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

-- ============================================================================
-- 1. Stage 5 规范七表结构（与 E14/E17/E22/E23 列名与数据类型严格统一，无 DROP）
-- ============================================================================
CREATE TABLE dbo.Cooperative (
    CoopID       VARCHAR(10)  NOT NULL PRIMARY KEY,
    CoopName     NVARCHAR(40) NOT NULL,
    County       NVARCHAR(20) NOT NULL,
    ContactPhone VARCHAR(15)  NOT NULL
);

CREATE TABLE dbo.Category (
    CategoryID   VARCHAR(10)  NOT NULL PRIMARY KEY,
    CategoryName NVARCHAR(20) NOT NULL UNIQUE
);

CREATE TABLE dbo.Product (
    ProductID   VARCHAR(10)    NOT NULL PRIMARY KEY,
    ProductName NVARCHAR(50)   NOT NULL,
    CoopID      VARCHAR(10)    NOT NULL CONSTRAINT FK_Product_Coop     FOREIGN KEY REFERENCES dbo.Cooperative(CoopID),
    CategoryID  VARCHAR(10)    NOT NULL CONSTRAINT FK_Product_Category FOREIGN KEY REFERENCES dbo.Category(CategoryID),
    Origin      NVARCHAR(20)   NULL,
    Price       DECIMAL(10, 2) NOT NULL CONSTRAINT CK_Product_Price    CHECK (Price > 0),
    Stock       INT            NOT NULL CONSTRAINT CK_Product_Stock    CHECK (Stock >= 0)
);

CREATE TABLE dbo.Customer (
    CustomerID VARCHAR(10)  NOT NULL PRIMARY KEY,
    Name       NVARCHAR(20) NOT NULL,
    Phone      VARCHAR(15)  NOT NULL,
    Address    NVARCHAR(80) NOT NULL,
    City       NVARCHAR(20) NOT NULL
);

CREATE TABLE dbo.Orders (
    OrderID    VARCHAR(20)  NOT NULL PRIMARY KEY,
    CustomerID VARCHAR(10)  NOT NULL CONSTRAINT FK_Orders_Customer FOREIGN KEY REFERENCES dbo.Customer(CustomerID),
    OrderTime  DATETIME2(3) NOT NULL,
    Status     NVARCHAR(10) NOT NULL CONSTRAINT CK_Orders_Status   CHECK (Status IN (N'待支付', N'已支付', N'已发货', N'已完成', N'已取消', N'已退款'))
);

CREATE TABLE dbo.OrderItem (
    OrderID   VARCHAR(20)    NOT NULL CONSTRAINT FK_OrderItem_Orders  FOREIGN KEY REFERENCES dbo.Orders(OrderID),
    ProductID VARCHAR(10)    NOT NULL CONSTRAINT FK_OrderItem_Product FOREIGN KEY REFERENCES dbo.Product(ProductID),
    Quantity  INT            NOT NULL CONSTRAINT CK_OrderItem_Qty     CHECK (Quantity > 0),
    UnitPrice DECIMAL(10, 2) NOT NULL CONSTRAINT CK_OrderItem_Price   CHECK (UnitPrice > 0),
    CONSTRAINT PK_OrderItem PRIMARY KEY (OrderID, ProductID)
);

CREATE TABLE dbo.SettlementLog (
    LogID    INT IDENTITY(1, 1) NOT NULL PRIMARY KEY,
    OrderID  VARCHAR(20)        NOT NULL CONSTRAINT FK_Settlement_Orders FOREIGN KEY REFERENCES dbo.Orders(OrderID),
    CoopID   VARCHAR(10)        NOT NULL CONSTRAINT FK_Settlement_Coop   FOREIGN KEY REFERENCES dbo.Cooperative(CoopID),
    LogType  NVARCHAR(10)       NOT NULL CONSTRAINT DF_Settlement_Type   DEFAULT N'成交'
                                         CONSTRAINT CK_Settlement_Type   CHECK (LogType IN (N'成交', N'退款冲回')),
    Amount   DECIMAL(10, 2)     NOT NULL,
    LoggedAt DATETIME2(3)       NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT UQ_Settlement_OrderCoopType UNIQUE (OrderID, CoopID, LogType)
);
GO

-- ============================================================================
-- 2. 合成业务数据（2026-10 月报基线：COOP_A=100、COOP_B=200、COOP_C=0 仅取消单；另含 2026-11 跨月测试单）
-- ============================================================================
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    INSERT INTO dbo.Cooperative (CoopID, CoopName, County, ContactPhone) VALUES
        ('COOP_A', N'桥头合作社', N'黔阳县', '0745-0000001'),
        ('COOP_B', N'青溪合作社', N'麻阳县', '0745-0000002'),
        ('COOP_C', N'山南合作社', N'通道县', '0745-0000003');

    INSERT INTO dbo.Category (CategoryID, CategoryName) VALUES
        ('CAT1', N'鲜果柑橘'),
        ('CAT2', N'高山果品'),
        ('CAT3', N'助农特产');

    INSERT INTO dbo.Product (ProductID, ProductName, CoopID, CategoryID, Origin, Price, Stock) VALUES
        ('P1', N'黔阳冰糖橙',     'COOP_A', 'CAT1', N'黔阳',  50.00, 40),
        ('P2', N'麻阳冰糖橙礼盒', 'COOP_B', 'CAT1', N'麻阳', 100.00, 30),
        ('P3', N'湘西高山猕猴桃', 'COOP_B', 'CAT2', N'湘西',  50.00, 25),
        ('P4', N'山南生态蜜柚',   'COOP_C', 'CAT3', N'通道',  45.00, 35);

    INSERT INTO dbo.Customer (CustomerID, Name, Phone, Address, City) VALUES
        ('C1', N'陈明远', '00000000001', N'长沙市合成测试路1号', N'长沙市'),
        ('C2', N'陈志强', '00000000002', N'株洲市合成测试路2号', N'株洲市'),
        ('C3', N'李梅',   '00000000003', N'湘潭市合成测试路3号', N'湘潭市');

    INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES
        ('O1801', 'C1', '2026-10-05T10:15:00', N'已支付'),
        ('O1802', 'C2', '2026-10-12T14:20:00', N'已支付'),
        ('O1803', 'C3', '2026-10-31T21:45:00', N'已支付'),
        ('O1804', 'C1', '2026-10-18T09:30:00', N'已取消'),
        ('O1805', 'C2', '2026-11-01T08:00:00', N'已支付');

    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
        ('O1801', 'P1', 2,  50.00), -- COOP_A: 100
        ('O1802', 'P2', 1, 100.00), -- COOP_B: 100
        ('O1803', 'P3', 2,  50.00), -- COOP_B: 100 (合计 200)
        ('O1804', 'P4', 1,  45.00), -- COOP_C: 取消单，不计入有效成交
        ('O1805', 'P4', 2,  45.00); -- 跨月 2026-11 测试单，用于检验日期边界

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- ============================================================================
-- 3. 运营视图创建（采用 CREATE OR ALTER VIEW，不执行 DROP VIEW）
-- ============================================================================

-- 视图一：运营三社月报聚合视图（只读；固化 2026-10 全部签约社口径）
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

-- 视图二：合作社脱敏对账视图（严禁暴露客户明文手机号和详细地址）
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

-- 视图三：受控单表在售商品视图（带 WITH CHECK OPTION 防止改价越界“消失”）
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

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
