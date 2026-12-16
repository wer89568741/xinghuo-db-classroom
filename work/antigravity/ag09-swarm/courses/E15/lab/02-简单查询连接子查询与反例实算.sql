-- ============================================================================
-- E15《简单查询、连接、子查询与统计》：K081–K097 全覆盖实算与反例脚本
-- ============================================================================
-- 【验证口径】：沙盒实算（先加载 lab/01-七表2026-10试运行起点.sql 后在离线 SQLite 沙盒执行）
-- 【教师专用讲评脚本】：不放入 student/ 目录；SQL Server 专属 TOP / SELECT INTO 见 lab/03。
-- ============================================================================

-- [Q01 · K081/K082/K085] SELECT 基本结构、列别名、计算列与 ORDER BY 排序
SELECT
    OrderID,
    ProductID,
    Quantity,
    UnitPrice,
    Quantity * UnitPrice AS LineAmount
FROM OrderItem
ORDER BY LineAmount DESC, OrderID ASC;

-- [Q02 · K084] DISTINCT 去重：核查 2026-10 订单有哪些离散状态（预期 2 行：已支付、已取消）
SELECT DISTINCT Status
FROM Orders
ORDER BY Status;

-- [Q03A · K083 反例] 三值逻辑陷阱：WHERE Remark = NULL（预期返回 0 行！）
SELECT OrderID, Status, Remark
FROM Orders
WHERE Remark = NULL;

-- [Q03B · K083 修正] 正确判空：WHERE Remark IS NULL（预期返回 1 行：O1502）
SELECT OrderID, Status, Remark
FROM Orders
WHERE Remark IS NULL;

-- [Q04 · K086] 聚合函数对比：COUNT(*) vs COUNT(Remark)（预期 3 vs 2，验证聚合忽略 NULL）
SELECT
    COUNT(*)      AS TotalOrders,
    COUNT(Remark) AS NonNullRemarkOrders
FROM Orders;

-- [Q05A · K087/K088 反例] WHERE 行级过滤误砍 80 元明细（预期 COOP_A=100, COOP_B=120，少了 80 元！）
SELECT
    p.CoopID,
    SUM(oi.Quantity * oi.UnitPrice) AS WrongCoopTotal
FROM Orders o
INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
INNER JOIN Product p    ON oi.ProductID = p.ProductID
WHERE o.Status = '已支付'
  AND oi.Quantity * oi.UnitPrice >= 100
GROUP BY p.CoopID
ORDER BY p.CoopID;

-- [Q05B · K087/K088 修正] GROUP BY + HAVING 组级过滤（预期仅返回 COOP_B = 200.0，完整保留 80 元明细）
SELECT
    p.CoopID,
    SUM(oi.Quantity * oi.UnitPrice) AS PaidCoopTotal
FROM Orders o
INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
INNER JOIN Product p    ON oi.ProductID = p.ProductID
WHERE o.Status = '已支付'
GROUP BY p.CoopID
HAVING SUM(oi.Quantity * oi.UnitPrice) >= 150
ORDER BY p.CoopID;

-- [Q06 · K089] 内连接（运营口径：仅已成交合作社，预期 2 行：COOP_A=100, COOP_B=200，社均 150.0）
WITH PaidByCoop AS (
    SELECT
        c.CoopID,
        c.CoopName,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Cooperative c
    INNER JOIN Product p    ON c.CoopID = p.CoopID
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o     ON oi.OrderID = o.OrderID
    WHERE o.Status = '已支付'
    GROUP BY c.CoopID, c.CoopName
)
SELECT COUNT(*) AS SoldCoopCount, SUM(PaidSales) AS TotalPaid, AVG(PaidSales) AS SoldCoopAvg
FROM PaidByCoop;

-- [Q07A · K090 反例] LEFT JOIN 后在 WHERE 筛选右表状态导致退化（预期仍只返回 2 行，COOP_C 消失！）
SELECT
    c.CoopID,
    c.CoopName,
    SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
FROM Cooperative c
LEFT JOIN Product p    ON c.CoopID = p.CoopID
LEFT JOIN OrderItem oi ON p.ProductID = oi.ProductID
LEFT JOIN Orders o     ON oi.OrderID = o.OrderID
WHERE o.Status = '已支付'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;

-- [Q07B · K090 修正] 正确 LEFT JOIN（先聚合已支付派生表再左连接）+ COALESCE 补零（预期 3 行：100/200/0，均 100.0）
WITH PaidAgg AS (
    SELECT
        p.CoopID,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p    ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付'
    GROUP BY p.CoopID
)
SELECT
    c.CoopID,
    c.CoopName,
    COALESCE(pa.PaidSales, 0.0) AS PaidSales
FROM Cooperative c
LEFT JOIN PaidAgg pa ON c.CoopID = pa.CoopID
ORDER BY c.CoopID;

-- [Q07C · K090 全社均值核算] 县助农办口径（分母=3，预期 AllSignedCount=3, TotalPaid=300.0, AllSignedAvg=100.0）
WITH PaidAgg AS (
    SELECT
        p.CoopID,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p    ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付'
    GROUP BY p.CoopID
),
AllCoops AS (
    SELECT c.CoopID, COALESCE(pa.PaidSales, 0.0) AS PaidSales
    FROM Cooperative c
    LEFT JOIN PaidAgg pa ON c.CoopID = pa.CoopID
)
SELECT COUNT(*) AS AllSignedCount, SUM(PaidSales) AS TotalPaid, AVG(PaidSales) AS AllSignedAvg
FROM AllCoops;

-- [Q08 · K091] 右外连接（RIGHT JOIN 等价写法：预期同样返回 3 行 100/200/0）
WITH PaidAgg AS (
    SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p    ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付'
    GROUP BY p.CoopID
)
SELECT
    c.CoopID,
    c.CoopName,
    COALESCE(pa.PaidSales, 0.0) AS PaidSales
FROM PaidAgg pa
RIGHT JOIN Cooperative c ON pa.CoopID = c.CoopID
ORDER BY c.CoopID;

-- [Q09 · K092] 自连接（SELF JOIN）：同分类商品价差两两比对（P2:100 > P4:60 > P1:50 > P3:40，预期 6 对）
SELECT
    p1.ProductID   AS HigherProductID,
    p1.Price       AS HigherPrice,
    p2.ProductID   AS LowerProductID,
    p2.Price       AS LowerPrice,
    p1.Price - p2.Price AS PriceDiff
FROM Product p1
INNER JOIN Product p2
    ON p1.CategoryID = p2.CategoryID
   AND p1.Price > p2.Price
ORDER BY p1.Price DESC, p2.Price DESC;

-- [Q10A · K093] IN 子查询：查找 2026-10 有已支付成交的合作社（预期 2 行：COOP_A, COOP_B）
SELECT CoopID, CoopName
FROM Cooperative
WHERE CoopID IN (
    SELECT DISTINCT p.CoopID
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p    ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付'
)
ORDER BY CoopID;

-- [Q10B · K093 反例] NOT IN 遇 NULL 陷阱（预期返回 0 行！演示为何禁止直接用不带判空的 NOT IN）
SELECT CoopID, CoopName
FROM Cooperative
WHERE CoopID NOT IN ('COOP_A', 'COOP_B', NULL);

-- [Q11 · K094] NOT EXISTS 子查询：安全找回零成交签约社（预期 1 行：COOP_C，免疫 NULL 污染）
SELECT c.CoopID, c.CoopName
FROM Cooperative c
WHERE NOT EXISTS (
    SELECT 1
    FROM Product p
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o     ON oi.OrderID = o.OrderID
    WHERE p.CoopID = c.CoopID
      AND o.Status = '已支付'
)
ORDER BY c.CoopID;

-- [Q12 · K095] 比较运算符标量子查询：找出单笔金额高于已支付订单均额(150元)的订单（预期 1 行：O1502=200）
WITH PaidOrderTotals AS (
    SELECT o.OrderID, SUM(oi.Quantity * oi.UnitPrice) AS OrderTotal
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    WHERE o.Status = '已支付'
    GROUP BY o.OrderID
)
SELECT OrderID, OrderTotal
FROM PaidOrderTotals
WHERE OrderTotal > (SELECT AVG(OrderTotal) FROM PaidOrderTotals);

-- [Q13 · K096] 相关子查询：由外层 Cooperative 逐社驱动计算有效成交额（预期 3 行：100/200/0）
SELECT
    c.CoopID,
    c.CoopName,
    COALESCE((
        SELECT SUM(oi.Quantity * oi.UnitPrice)
        FROM Product p
        INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
        INNER JOIN Orders o     ON oi.OrderID = o.OrderID
        WHERE p.CoopID = c.CoopID
          AND o.Status = '已支付'
    ), 0.0) AS PaidSales
FROM Cooperative c
ORDER BY c.CoopID;

-- [Q14 · K097] UNION 并运算：合并“有成交合作社”与“零成交待回访社”形成完整 3 行县里通报清单
SELECT c.CoopID, c.CoopName, '有成交' AS ReportTag
FROM Cooperative c
WHERE EXISTS (
    SELECT 1
    FROM Product p
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o     ON oi.OrderID = o.OrderID
    WHERE p.CoopID = c.CoopID AND o.Status = '已支付'
)
UNION
SELECT c.CoopID, c.CoopName, '待回访（零成交）' AS ReportTag
FROM Cooperative c
WHERE NOT EXISTS (
    SELECT 1
    FROM Product p
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o     ON oi.OrderID = o.OrderID
    WHERE p.CoopID = c.CoopID AND o.Status = '已支付'
)
ORDER BY CoopID;
