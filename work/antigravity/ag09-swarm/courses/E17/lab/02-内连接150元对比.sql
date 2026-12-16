-- ============================================================================
-- 课次：E17《实验五 · 高级查询》（消失的第三家合作社）· 工单 T06
-- 文件：02-内连接150元对比.sql
-- 回顾知识点：K089（内连接 INNER JOIN）· 综合任务：K175
-- 验证口径标注：【静态语法核对】【沙盒实算（见 verify-e17.mjs）】【尚待机房验证】
-- 剧情对应：唐悦最初使用 INNER JOIN 制作 2026-10 月报，得到“社均成交 150 元”。
--           单看已成交两社（桥头 100 元、青溪 200 元）账目全对得上，但山南合作社（COOP_C）悄然消失。
-- ============================================================================

-- 1. 逐社明细查询（INNER JOIN 写法）
-- 预期返回仅 2 行：
--   COOP_A | 桥头合作社 | 100.00
--   COOP_B | 青溪合作社 | 200.00
-- COOP_C 因当月仅有一笔 Status = N'已取消' 的订单 O1703，被 WHERE 条件过滤，未进入结果集。
SELECT
    c.CoopID,
    c.CoopName,
    SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
FROM dbo.Cooperative AS c
INNER JOIN dbo.Product   AS p  ON c.CoopID    = p.CoopID
INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
INNER JOIN dbo.Orders    AS o  ON oi.OrderID  = o.OrderID
WHERE o.Status = N'已支付'
  AND o.OrderTime >= '2026-10-01'
  AND o.OrderTime <  '2026-11-01'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;
GO

-- 2. 基于上述 INNER JOIN 结果求“已成交合作社”社均成交额
-- 预期返回：
--   CoopCount = 2 | TotalPaidAmount = 300.00 | AvgPaidAmount = 150.00
-- 业务口径解读：
--   150.00 元在算术上没有错，它回答的是“本月有有效成交的合作社，平均每家卖了多少元？”（运营活跃社视角）；
--   但如果直接作为“县里全部签约合作社月报”上报，则会掩盖山南合作社（COOP_C）本月零成交的事实。
WITH PaidCoopSummary AS (
    SELECT
        c.CoopID,
        c.CoopName,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
    FROM dbo.Cooperative AS c
    INNER JOIN dbo.Product   AS p  ON c.CoopID    = p.CoopID
    INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
    INNER JOIN dbo.Orders    AS o  ON oi.OrderID  = o.OrderID
    WHERE o.Status = N'已支付'
      AND o.OrderTime >= '2026-10-01'
      AND o.OrderTime <  '2026-11-01'
    GROUP BY c.CoopID, c.CoopName
)
SELECT
    COUNT(*)                              AS CoopCount,
    SUM(PaidAmount)                       AS TotalPaidAmount,
    CAST(AVG(PaidAmount) AS DECIMAL(10,2)) AS AvgPaidAmount
FROM PaidCoopSummary;
GO
