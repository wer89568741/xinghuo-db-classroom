-- ============================================================================
-- 【AG10 安全加固标准头】课次：E22 | 脚本：01-初始化七表下单起点.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：1) 已新建空个人练习库（如 XN_E22_<学号末四位> 或 XiangNong_Stage*）；2) 无未提交事务与隐式事务；3) 目标库无已有用户表/视图。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：写入归属扩展属性 XN_LabLesson=E22，成功建立本课实验基线表与合成数据，严禁默认 DROP TABLE/DROP DATABASE。
-- 停止条件：命中系统库(DB_ID<=4)、受保护五库(XiangNong_Lab*/XN24_01)、非白名单库名、未提交事务、已有非本实验对象/归属不明或重复初始化时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 初始化脚本严格归属守卫（严禁默认 DROP TABLE / DROP DATABASE）】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E22';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E22 初始化脚本！恢复方法：请先在 SSMS 执行 USE XN_E22_<学号末四位>;（若尚未建库请先 CREATE DATABASE XN_E22_<学号末四位>;）后再重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
BEGIN
    RAISERROR(N'【安全守卫拦截-02】检测到未提交事务或隐式事务，请先执行 ROLLBACK TRANSACTION; 后重试！', 16, 1);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E22_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped = 0)
   OR EXISTS (SELECT 1 FROM sys.views WHERE is_ms_shipped = 0)
BEGIN
    IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
    BEGIN
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非 E22 实验对象或归属不明（登记归属：%s），严禁删表或覆盖，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 E22 初始化。默认禁止 DROP TABLE 暴力重建；如需重跑，请直接运行后续实操脚本或新建干净个人练习库。', 16, 1, @CurrentDB);
        SET NOEXEC ON;
        RETURN;
    END;
END;

IF @LabLesson IS NOT NULL AND @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-06】当前库（%s）已登记为其他课次（%s），非 E22 专属库，已安全停止！', 16, 1, @CurrentDB, @LabLesson);
    SET NOEXEC ON;
    RETURN;
END;

IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = N'E22';
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

-- ============================================================================
-- 第 22 课《存储过程与触发器》（苏瑾的最终测试 · 工单 T08B）
-- 文件：01-初始化七表下单起点.sql
-- 验证口径：静态语法核对 / 尚待机房验证（严禁连接或触碰受保护五库）
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库 XiangNong_Stage5_E22Lab
-- 合成起点：P1 黔阳冰糖橙 = 40 箱 @ 59.00 元，P2 麻阳冰糖橙礼盒 = 60 箱 @ 39.00 元
-- ============================================================================

SET NOCOUNT ON;

-- [已由顶部四道防线归属守卫替代]

IF @@TRANCOUNT <> 0
    THROW 52201, N'当前窗口存在未提交事务，请先 ROLLBACK 后重试。', 1;

-- 若先前演练遗留了数据库级 DDL 触发器，先安全卸载再初始化
-- [AG10 安全加固] 已移除默认 DROP TRIGGER，改为在干净个人练习库初始化

SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）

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

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
