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
    DROP TABLE dbo.MonthlyReportSnapshot_202610;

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
