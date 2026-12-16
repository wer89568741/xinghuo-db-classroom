-- ============================================================================
-- 【AG10 安全加固标准头】课次：E12 | 脚本：02-无WHERE误改反例与回滚恢复.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E12_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E12 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E12 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E12';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E12 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E12_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E12_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E12 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E12_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- ============================================================================
-- E12 实验三 · 02-无WHERE误改反例与回滚恢复.sql
-- 验证口径标注：【沙盒实算】（SQLite 内存事务实算闭合） / 【尚待机房验证】（SSMS 原生反馈）
-- 目的：在显式事务保护下重现“漏写 WHERE 影响 3 行全变 1 元”，并演练 ROLLBACK 零损复原。
-- ============================================================================

-- 1. 开启显式事务（高风险改价/删数前的第一道安全绳）
BEGIN TRANSACTION;

-- 2. [反例语句] 遗漏 WHERE 条件直接改价
-- 预期影响行数：3 rows affected（而非计划的 1 行！）
UPDATE Product
SET Price = 1;

-- 3. 观察误改后的全表现场：三款商品全部变成 1 元 [1, 1, 1]
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

-- 4. 发现受影响行数(3)与目标(1)不符，立即执行回滚撤销全部改动！
ROLLBACK TRANSACTION;

-- 5. 回查确认：三款商品价格精确恢复到初始起点 [2, 3, 4]
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
