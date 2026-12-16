-- ============================================================================
-- 课次：E17《实验五 · 高级查询》（消失的第三家合作社）· 工单 T06
-- 文件：05-核对脚本.sql
-- 用途：只读核验脚本（不修改任何业务表数据），用于课堂与机房自查全部关键数字闭合情况。
-- 验证口径标注：【静态语法核对】【沙盒实算（Python/SQLite 离线交叉复算见 verify-e17.mjs）】【尚待机房验证】
-- 方言差异提醒：
--   - SQL Server 使用 N'...' Unicode 前缀、DATETIME2(3)、GO 批分隔符与 ISNULL/COALESCE；
--   - 离线 SQLite/sql.js 沙盒无 GO 与 N'...' 前缀，使用 TEXT 存日期与 COALESCE 补零；
--   - 沙盒算术闭合不能替代机房 SQL Server 正式实测，请在实验记录中分栏注明运行环境。
-- ============================================================================

-- 核对项 1：原始签约合作社全集（应恰好为 3 家：COOP_A / COOP_B / COOP_C）
SELECT CoopID, CoopName, County
FROM dbo.Cooperative
ORDER BY CoopID;
GO

-- 核对项 2：2026-10 全部订单按状态与合作社核对（确认 COOP_C 有且仅有 1 笔 60.00 元已取消单）
SELECT
    o.OrderID,
    p.CoopID,
    c.CoopName,
    CONVERT(CHAR(10), o.OrderTime, 120) AS OrderDate,
    o.Status,
    SUM(oi.Quantity * oi.UnitPrice)     AS OrderAmount
FROM dbo.Orders AS o
INNER JOIN dbo.OrderItem   AS oi ON o.OrderID   = oi.OrderID
INNER JOIN dbo.Product     AS p  ON oi.ProductID = p.ProductID
INNER JOIN dbo.Cooperative AS c  ON p.CoopID    = c.CoopID
WHERE o.OrderTime >= '2026-10-01'
  AND o.OrderTime <  '2026-11-01'
GROUP BY o.OrderID, p.CoopID, c.CoopName, CONVERT(CHAR(10), o.OrderTime, 120), o.Status
ORDER BY o.OrderID;
GO

-- 核对项 3：结算日志与有效订单对账（应仅 2 条：COOP_A 100.00、COOP_B 200.00；COOP_C 无成交日志）
SELECT LogID, OrderID, CoopID, LogType, Amount
FROM dbo.SettlementLog
ORDER BY LogID;
GO

-- 核对项 4：一键核验三条核心结论（100 / 200 / 0、150 vs 100、零成交社 = COOP_C）
WITH MonthlyPaid AS (
    SELECT
        p.CoopID,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
    FROM dbo.Orders    AS o
    INNER JOIN dbo.OrderItem AS oi ON o.OrderID   = oi.OrderID
    INNER JOIN dbo.Product   AS p  ON oi.ProductID = p.ProductID
    WHERE o.Status = N'已支付'
      AND o.OrderTime >= '2026-10-01'
      AND o.OrderTime <  '2026-11-01'
    GROUP BY p.CoopID
),
FullReport AS (
    SELECT
        c.CoopID,
        COALESCE(m.PaidAmount, 0.00) AS PaidAmount
    FROM dbo.Cooperative AS c
    LEFT JOIN MonthlyPaid AS m ON c.CoopID = m.CoopID
)
SELECT
    CASE
        WHEN (SELECT COUNT(*) FROM FullReport) = 3
         AND (SELECT PaidAmount FROM FullReport WHERE CoopID = 'COOP_A') = 100.00
         AND (SELECT PaidAmount FROM FullReport WHERE CoopID = 'COOP_B') = 200.00
         AND (SELECT PaidAmount FROM FullReport WHERE CoopID = 'COOP_C') = 0.00
         AND (SELECT AVG(PaidAmount) FROM FullReport WHERE PaidAmount > 0) = 150.00
         AND (SELECT AVG(PaidAmount) FROM FullReport) = 100.00
        THEN N'PASS：三社 100/200/0 元与双口径均值 150/100 元全部闭合'
        ELSE N'FAIL：存在金额、分母或补零偏差，请回查明细'
    END AS CheckVerdict;
GO
