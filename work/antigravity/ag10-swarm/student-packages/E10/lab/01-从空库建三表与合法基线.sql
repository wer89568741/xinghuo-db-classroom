-- ============================================================================
-- 【AG10 安全加固标准头】课次：E10 | 脚本：01-从空库建三表与合法基线.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：1) 已新建空个人练习库（如 XN_E10_<学号末四位> 或 XiangNong_Stage*）；2) 无未提交事务与隐式事务；3) 目标库无已有用户表/视图。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：写入归属扩展属性 XN_LabLesson=E10，成功建立本课实验基线表与合成数据，严禁默认 DROP TABLE/DROP DATABASE。
-- 停止条件：命中系统库(DB_ID<=4)、受保护五库(XiangNong_Lab*/XN24_01)、非白名单库名、未提交事务、已有非本实验对象/归属不明或重复初始化时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 初始化脚本严格归属守卫（严禁默认 DROP TABLE / DROP DATABASE）】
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
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E10 初始化脚本！恢复方法：请先在 SSMS 执行 USE XN_E10_<学号末四位>;（若尚未建库请先 CREATE DATABASE XN_E10_<学号末四位>;）后再重试。', 16, 1, @CurrentDB);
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
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E10_<学号末四位>;。', 16, 1, @CurrentDB);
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
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非 E10 实验对象或归属不明（登记归属：%s），严禁删表或覆盖，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 E10 初始化。默认禁止 DROP TABLE 暴力重建；如需重跑，请直接运行后续实操脚本或新建干净个人练习库。', 16, 1, @CurrentDB);
        SET NOEXEC ON;
        RETURN;
    END;
END;

IF @LabLesson IS NOT NULL AND @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-06】当前库（%s）已登记为其他课次（%s），非 E10 专属库，已安全停止！', 16, 1, @CurrentDB, @LabLesson);
    SET NOEXEC ON;
    RETURN;
END;

IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = N'E10';
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

-- E10《实验二 · 创建和管理数据库与表》｜ 01-从空库建三表与合法基线.sql
-- 验证口径：【静态语法核对】【沙盒实算（逻辑等价 SQLite 内存版）】【尚待机房验证】
-- 适用范围：仅在本人获准的空白个人练习库中执行。严禁在 master 或任何保护库执行。
-- 依赖顺序：Product（独立）→ Customer（父表）→ Orders（子表，外键引用 Customer）。

SET NOCOUNT ON;

IF DB_ID() <= 4
    THROW 51010, N'禁止在系统库建表，请先切换到个人练习库。', 1;

-- 1. 建商品表（允许库存为 0 代表售罄，拒绝负数）
IF OBJECT_ID(N'dbo.Product', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Product (
        ProductID   VARCHAR(10)  NOT NULL,
        ProductName NVARCHAR(50) NOT NULL,
        Stock       INT          NOT NULL,
        CONSTRAINT PK_Product PRIMARY KEY (ProductID),
        CONSTRAINT CK_Product_Stock_NonNegative CHECK (Stock >= 0)
    );
END;

-- 2. 建客户父表（必须在 Orders 之前创建）
IF OBJECT_ID(N'dbo.Customer', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Customer (
        CustomerID VARCHAR(10) NOT NULL,
        CONSTRAINT PK_Customer PRIMARY KEY (CustomerID)
    );
END;

-- 3. 建订单子表（外键引用 dbo.Customer）
IF OBJECT_ID(N'dbo.Orders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Orders (
        OrderID    INT         NOT NULL,
        CustomerID VARCHAR(10) NOT NULL,
        CONSTRAINT PK_Orders PRIMARY KEY (OrderID),
        CONSTRAINT FK_Orders_Customer FOREIGN KEY (CustomerID)
            REFERENCES dbo.Customer (CustomerID)
    );
END;

-- 4. 幂等写入合法基线样本：商品 1 行、客户 2 行、订单 4 行（先父表后子表）
IF NOT EXISTS (SELECT 1 FROM dbo.Product WHERE ProductID = 'P1')
    INSERT INTO dbo.Product (ProductID, ProductName, Stock)
    VALUES ('P1', N'黔阳冰糖橙', 5);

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

-- 5. 回查基线（预期：商品=1, 客户=2, 订单=4, 无主订单=0, P1库存=5）
SELECT (SELECT COUNT(*) FROM dbo.Product)  AS [商品行数],
       (SELECT COUNT(*) FROM dbo.Customer) AS [客户行数],
       (SELECT COUNT(*) FROM dbo.Orders)   AS [订单行数],
       (SELECT COUNT(*) FROM dbo.Orders o
         LEFT JOIN dbo.Customer c ON o.CustomerID = c.CustomerID
         WHERE c.CustomerID IS NULL)       AS [无主订单数];

SELECT ProductID, ProductName, Stock FROM dbo.Product ORDER BY ProductID;

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
