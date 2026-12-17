-- ============================================================================
-- 【AG10 安全加固标准头】课次：E10 | 脚本：02-保留数据增产地列与边界验算.sql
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

-- E10《实验二 · 创建和管理数据库与表》｜ 02-保留数据增产地列与边界验算.sql
-- 验证口径：【静态语法核对】【沙盒实算（逻辑等价 SQLite 内存版）】【尚待机房验证】
-- 目标：不删表、不丢旧记录，增加 Origin 列并回填 N'黔阳'；随后在必回滚事务内复验 -5/0/8 与 C999/C1 边界。

SET NOCOUNT ON;

IF DB_ID() <= 4
    THROW 51010, N'禁止在系统库操作，请先切换到个人练习库。', 1;

-- 一、改前快照（预期：1/2/4 行，P1=5）
SELECT N'改前' AS [阶段],
       (SELECT COUNT(*) FROM dbo.Product)  AS [商品],
       (SELECT COUNT(*) FROM dbo.Customer) AS [客户],
       (SELECT COUNT(*) FROM dbo.Orders)   AS [订单],
       Stock AS [P1库存]
FROM dbo.Product WHERE ProductID = 'P1';

-- 二、保留旧数据增加产地列（可空，避免已有行因无默认值而失败）
IF COL_LENGTH(N'dbo.Product', N'Origin') IS NULL
BEGIN
    ALTER TABLE dbo.Product ADD Origin NVARCHAR(20) NULL;
END;
GO

-- 观察：刚加列尚未回填时，已有记录的 Origin 为 NULL
SELECT N'仅加列未回填' AS [阶段], ProductID, ProductName, Stock, Origin
FROM dbo.Product WHERE ProductID = 'P1';

-- 三、定向回填 P1 产地（仅更新 Origin IS NULL 的目标行，保护人工已改过的值）
UPDATE dbo.Product
SET Origin = N'黔阳'
WHERE ProductID = 'P1' AND Origin IS NULL;

-- 四、改后快照（预期：1/2/4 行，P1库存=5，Origin='黔阳'）
SELECT N'改后' AS [阶段],
       (SELECT COUNT(*) FROM dbo.Product)  AS [商品],
       (SELECT COUNT(*) FROM dbo.Customer) AS [客户],
       (SELECT COUNT(*) FROM dbo.Orders)   AS [订单],
       Stock AS [P1库存],
       Origin AS [产地]
FROM dbo.Product WHERE ProductID = 'P1';

-- 五、边界复验（全部包裹在 ROLLBACK 事务内，确保测试完毕后库仍干净停留在 P1=5、订单=4）
-- 5.1 负库存 -5 应被 CHECK 拒绝（错误号 547）
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE dbo.Product SET Stock = -5 WHERE ProductID = 'P1';
    ROLLBACK TRANSACTION;
    PRINT N'[异常] 负库存 -5 竟然写入成功，请检查 CK_Product_Stock_NonNegative！';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    PRINT N'[预期拒绝 -5] 错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10)) + N' | ' + ERROR_MESSAGE();
END CATCH;

-- 5.2 合法边界 0 与 8 均应成功（演练完毕回滚恢复 5）
BEGIN TRANSACTION;
UPDATE dbo.Product SET Stock = 0 WHERE ProductID = 'P1';
SELECT N'测试售罄0' AS [用例], Stock FROM dbo.Product WHERE ProductID = 'P1';
UPDATE dbo.Product SET Stock = 8 WHERE ProductID = 'P1';
SELECT N'测试补货8' AS [用例], Stock FROM dbo.Product WHERE ProductID = 'P1';
ROLLBACK TRANSACTION;

-- 5.3 陌生客户 C999 应被外键拒绝（错误号 547）；已知客户 C1 合法（回滚恢复 4 单）
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (5, 'C999');
    ROLLBACK TRANSACTION;
    PRINT N'[异常] 陌生客户 C999 竟然写入成功，请检查 FK_Orders_Customer！';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    PRINT N'[预期拒绝 C999] 错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10)) + N' | ' + ERROR_MESSAGE();
END CATCH;

BEGIN TRANSACTION;
INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (5, 'C1');
SELECT N'测试合法C1' AS [用例], COUNT(*) AS [订单总数] FROM dbo.Orders;
ROLLBACK TRANSACTION;

-- 六、最终核对基线未受污染
SELECT (SELECT COUNT(*) FROM dbo.Product)  AS [商品],
       (SELECT COUNT(*) FROM dbo.Customer) AS [客户],
       (SELECT COUNT(*) FROM dbo.Orders)   AS [订单],
       (SELECT Stock FROM dbo.Product WHERE ProductID = 'P1')  AS [P1库存],
       (SELECT Origin FROM dbo.Product WHERE ProductID = 'P1') AS [P1产地];

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
