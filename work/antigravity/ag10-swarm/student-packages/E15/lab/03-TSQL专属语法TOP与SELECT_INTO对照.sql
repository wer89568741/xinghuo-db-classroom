-- ============================================================================
-- 【AG10 安全加固标准头】课次：E15 | 脚本：03-TSQL专属语法TOP与SELECT_INTO对照.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E15_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E15 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E15 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E15';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E15 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E15_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E15_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E15 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E15_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- ============================================================================
-- E15《简单查询、连接、子查询与统计》：SQL Server 专属语法对照（K098 TOP / K099 SELECT INTO）
-- ============================================================================
-- 【验证口径】：静态语法核对 / 尚待机房验证
-- 【严正声明】：
--   1. 本脚本面向机房个人练习库（如 XiangNong_Stage5_QueryLab）中的 SQL Server / SSMS 环境；
--   2. 严禁在本轮连接真实 SQL Server，亦严禁把 SQLite 的 LIMIT / CREATE TABLE AS 冒充本脚本实测结果！
--   3. 严禁在受保护演示五库（XiangNong_Lab*、XN24_01）执行任何建表或快照写入语句。
-- ============================================================================

-- ----------------------------------------------------------------------------
-- [K098] TOP 限制行数：查询 2026-10 已支付销售额排名前 2 的合作社
-- ----------------------------------------------------------------------------
-- SQL Server 官方 T-SQL 写法（支持 TOP (n) 表达式及 WITH TIES）：
SELECT TOP (2)
    c.CoopID,
    c.CoopName,
    SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
FROM dbo.Cooperative AS c
INNER JOIN dbo.Product   AS p  ON c.CoopID = p.CoopID
INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
INNER JOIN dbo.Orders    AS o  ON oi.OrderID = o.OrderID
WHERE o.Status = N'已支付'
  AND o.OrderTime >= '2026-10-01'
  AND o.OrderTime <  '2026-11-01'
GROUP BY c.CoopID, c.CoopName
ORDER BY PaidSales DESC, c.CoopID ASC;
-- 预期返回 2 行：COOP_B (200.00)、COOP_A (100.00)
-- 【SQLite 离线沙盒等效语法提示（仅供对比，不等价于机房实测）】：末尾使用 LIMIT 2 替代 TOP (2)。

-- ----------------------------------------------------------------------------
-- [K099] SELECT ... INTO 生成新表：将 2026-10 全社口径月报固化为只读快照表
-- ----------------------------------------------------------------------------
-- 前置防重跑检查（幂等清理旧快照表，仅限个人练习库）：
IF OBJECT_ID(N'dbo.MonthlyReportSnapshot_202610', N'U') IS NOT NULL
    -- [AG10 安全加固] 如需重跑快照实验，请改用新快照表名或在确认归属后手动清理
    -- DROP TABLE dbo.MonthlyReportSnapshot_202610;

WITH PaidAgg AS (
    SELECT
        p.CoopID,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM dbo.Orders    AS o
    INNER JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
    INNER JOIN dbo.Product   AS p  ON oi.ProductID = p.ProductID
    WHERE o.Status = N'已支付'
      AND o.OrderTime >= '2026-10-01'
      AND o.OrderTime <  '2026-11-01'
    GROUP BY p.CoopID
)
SELECT
    c.CoopID,
    c.CoopName,
    c.County,
    CAST(COALESCE(pa.PaidSales, 0.00) AS DECIMAL(10, 2)) AS PaidSales,
    CASE WHEN pa.PaidSales IS NULL THEN N'待回访（零成交）' ELSE N'有成交' END AS ReportTag
INTO dbo.MonthlyReportSnapshot_202610
FROM dbo.Cooperative AS c
LEFT JOIN PaidAgg    AS pa ON c.CoopID = pa.CoopID;

-- 机房实测后需执行回查验证（预期 3 行：COOP_A=100.00, COOP_B=200.00, COOP_C=0.00）：
SELECT *
FROM dbo.MonthlyReportSnapshot_202610
ORDER BY CoopID;

-- 【边界提醒】：
--   1. SELECT INTO 自动新建目标表，若表已存在会报错（SQL Server 错误 2714），且不会自动复制原表主键/外键约束。
--   2. SQLite 离线沙盒无 SELECT INTO 语法，等效写法为 CREATE TABLE ... AS SELECT ...。

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
