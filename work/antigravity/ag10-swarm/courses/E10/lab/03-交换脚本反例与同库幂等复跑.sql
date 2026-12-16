-- ============================================================================
-- 【AG10 安全加固标准头】课次：E10 | 脚本：03-交换脚本反例与同库幂等复跑.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E10_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E10 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E10 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E10';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E10 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E10_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E10_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E10 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E10_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- E10《实验二 · 创建和管理数据库与表》｜ 03-交换脚本反例与同库幂等复跑.sql
-- 验证口径：【静态语法核对】【沙盒实算（逻辑等价 SQLite 内存版）】【尚待机房验证】
-- 说明：汇总同学互换盲跑时最常踩的三大坑（顺序错、漏改表、无幂等），并给出单文件 v2.0 幂等完整交付模板。

/* =====================================================================
 * 【反例一】先写订单、后写客户（Customer 为空时写入 Orders）
 * 预期结果：SQL Server 报 547（FOREIGN KEY constraint conflict），Orders 仍为 0 行。
 * 根因：子表外键引用的父表记录尚未就绪。
 *
 * 【反例二】原作者手工在自己窗口跑了 ALTER TABLE ADD Origin，却忘了写进交接脚本
 * 预期结果：同伴在空库首跑后 Product=1, Customer=2, Orders=4, Stock=5 全对，但根本查不到 Origin 列！
 * 根因：线上生效的结构变更未同步沉淀到版本化脚本中。
 *
 * 【反例三】无存在性守卫的建表/插数脚本在本人同库再按一次 F5
 * 预期结果：SQL Server 报 2714（对象名 'dbo.Product' 已存在）或 2627（违反 PRIMARY KEY 约束）。
 * 严禁解法：绝不可在脚本开头加 DROP DATABASE / DROP TABLE 粗暴清空已有数据！
 * ===================================================================== */

-- 【正确交付 v2.0】单文件可移植 + 同库幂等重跑完整脚本（新库首跑与同库再跑结果完全一致）
SET NOCOUNT ON;

IF DB_ID() <= 4
    THROW 51010, N'请先切换到个人练习库，严禁在系统库执行。', 1;

-- Step 1: 按父子依赖顺序幂等建表
IF OBJECT_ID(N'dbo.Product', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Product (
        ProductID   VARCHAR(10)  NOT NULL PRIMARY KEY,
        ProductName NVARCHAR(50) NOT NULL,
        Stock       INT          NOT NULL CONSTRAINT CK_Product_Stock_NonNegative CHECK (Stock >= 0)
    );
END;

IF OBJECT_ID(N'dbo.Customer', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Customer (
        CustomerID VARCHAR(10) NOT NULL PRIMARY KEY
    );
END;

IF OBJECT_ID(N'dbo.Orders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Orders (
        OrderID    INT         NOT NULL PRIMARY KEY,
        CustomerID VARCHAR(10) NOT NULL CONSTRAINT FK_Orders_Customer FOREIGN KEY REFERENCES dbo.Customer(CustomerID)
    );
END;

-- Step 2: 纳入无损改表步骤（新库自动补列，旧库重复执行自动跳过）
IF COL_LENGTH(N'dbo.Product', N'Origin') IS NULL
BEGIN
    ALTER TABLE dbo.Product ADD Origin NVARCHAR(20) NULL;
END;
GO

-- Step 3: 幂等写入 1/2/4 合法基线并回填 Origin='黔阳'（不覆盖已存在的业务数据）
SET NOCOUNT ON;
IF NOT EXISTS (SELECT 1 FROM dbo.Product WHERE ProductID = 'P1')
    INSERT INTO dbo.Product (ProductID, ProductName, Stock, Origin)
    VALUES ('P1', N'黔阳冰糖橙', 5, N'黔阳');
ELSE
    UPDATE dbo.Product SET Origin = N'黔阳' WHERE ProductID = 'P1' AND Origin IS NULL;

IF NOT EXISTS (SELECT 1 FROM dbo.Customer WHERE CustomerID = 'C1')
    INSERT INTO dbo.Customer (CustomerID) VALUES ('C1');
IF NOT EXISTS (SELECT 1 FROM dbo.Customer WHERE CustomerID = 'C2')
    INSERT INTO dbo.Customer (CustomerID) VALUES ('C2');

IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 1)
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (1, 'C1');
IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 2)
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (2, 'C2');
IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 3)
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (3, 'C1');
IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 4)
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (4, 'C2');

-- Step 4: 异库首跑与同库再跑统一回查（两次必须均为 1 / 2 / 4, P1库存=5, 产地=黔阳, 无主订单=0）
SELECT (SELECT COUNT(*) FROM dbo.Product)  AS [商品],
       (SELECT COUNT(*) FROM dbo.Customer) AS [客户],
       (SELECT COUNT(*) FROM dbo.Orders)   AS [订单],
       (SELECT Stock FROM dbo.Product WHERE ProductID = 'P1')  AS [P1库存],
       (SELECT Origin FROM dbo.Product WHERE ProductID = 'P1') AS [P1产地],
       (SELECT COUNT(*) FROM dbo.Orders o
         LEFT JOIN dbo.Customer c ON o.CustomerID = c.CustomerID
         WHERE c.CustomerID IS NULL)       AS [无主订单];

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
