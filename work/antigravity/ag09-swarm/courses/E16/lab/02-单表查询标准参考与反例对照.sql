-- =============================================================================
-- 【教师专用参考与反例脚本 · 严禁下发至 student/ 目录】
-- 课次：E16《实验四 · 简单查询》（XiangNong_Stage5_E16Lab）
-- 验证口径：【静态语法核对】【尚待机房验证】（等价 SQLite 实算闭环见 tests/verify-e16.mjs）
-- =============================================================================

USE [XiangNong_Stage5_E16Lab];
GO

-- [Q1] 2026 年 10 月已支付订单明细（预期 4 行，合计 300.00 元，自动排除 9 月 O1608）
SELECT OrderID, CoopID, OrderDate, OrderAmount, Status
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
ORDER BY OrderDate ASC, OrderID ASC;

-- [Q1-反例] 漏写日期范围：混入 2026-09-28 的 O1608(90 元)，总额虚增至 390.00 元（5 行）
SELECT OrderID, CoopID, OrderDate, OrderAmount
FROM dbo.Orders
WHERE Status = N'已支付'
ORDER BY OrderDate ASC, OrderID ASC;

-- [Q2] 2026 年 10 月异常/未成交订单定位（IN + 金额降序，预期 3 行：O1606=150, O1605=60, O1607=50）
SELECT OrderID, CoopID, OrderDate, OrderAmount, Status, DispatchNote
FROM dbo.Orders
WHERE OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
  AND Status IN (N'待支付', N'已取消', N'已退款')
ORDER BY OrderAmount DESC, OrderID ASC;

-- [Q3] 商品表价格闭区间 BETWEEN 40 AND 60（预期 4 行：P1=50, P3=40, P4=60, P5=50）
-- 对照开区间 Price > 40 AND Price < 60 仅返回 2 行（P1, P5）
SELECT ProductID, ProductName, CoopID, Price
FROM dbo.Product
WHERE Price BETWEEN 40.00 AND 60.00
ORDER BY Price ASC, ProductID ASC;

-- [Q4] 商品去重合作社（DISTINCT，预期 3 行：COOP_A, COOP_B, COOP_C）
SELECT DISTINCT CoopID
FROM dbo.Product
ORDER BY CoopID ASC;

-- [Q5] 高价商品前三名（SQL Server 专属 TOP 3；SQLite 沙盒等价语法为 LIMIT 3）
-- 预期 3 行：P2(80.00), P4(60.00), P1(50.00)（Price 相同按 ProductID 升序稳定排序）
SELECT TOP 3 ProductID, ProductName, Price, Stock
FROM dbo.Product
ORDER BY Price DESC, ProductID ASC;

-- [Q6-反例A] 空值误用等号：WHERE Origin = NULL 恒返回 0 行
SELECT ProductID, ProductName, Origin
FROM dbo.Product
WHERE Origin = NULL;

-- [Q6-修正A] 正确空值判别：WHERE Origin IS NULL 返回 2 行（P5, P6）
SELECT ProductID, ProductName, Origin
FROM dbo.Product
WHERE Origin IS NULL
ORDER BY ProductID ASC;

-- [Q7-反例B与对比] LIKE 通配符精度：'%橙%' 返回 4 款（含果干 P6），'%冰糖橙%' 精准返回 2 款（P1, P2）
SELECT ProductID, ProductName, CategoryID
FROM dbo.Product
WHERE ProductName LIKE N'%橙%'
ORDER BY ProductID ASC;

SELECT ProductID, ProductName, CategoryID
FROM dbo.Product
WHERE ProductName LIKE N'%冰糖橙%'
ORDER BY ProductID ASC;

-- [Q8-反例C] COUNT(*) vs COUNT(可空列) 计数差异
-- Product 预期：TotalRows=6, NonNullOrigin=4（差 2）
-- Orders  预期：TotalOrders=8, NonNullDispatch=6（差 2）
SELECT COUNT(*) AS TotalRows, COUNT(Origin) AS NonNullOrigin
FROM dbo.Product;

SELECT COUNT(*) AS TotalOrders, COUNT(DispatchNote) AS NonNullDispatch
FROM dbo.Orders;

-- [Q9-基础分组] 2026-10 已支付订单按合作社汇总（预期 2 行：COOP_A 2笔 100.00；COOP_B 2笔 200.00；COOP_C 不出现）
SELECT CoopID,
       COUNT(*)         AS PaidOrderCount,
       SUM(OrderAmount) AS PaidTotal
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
GROUP BY CoopID
ORDER BY CoopID ASC;

-- [Q10-反例D] 误将“整月满 100”写进 WHERE（分组前先删单行 < 100）
-- 预期仅 1 行：COOP_B 1笔 120.00（COOP_A 整组消失，COOP_B 丢失 80 元的 O1604）
SELECT CoopID,
       COUNT(*)         AS OrderCount,
       SUM(OrderAmount) AS TotalAmount
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
  AND OrderAmount >= 100.00
GROUP BY CoopID
ORDER BY CoopID ASC;

-- [Q10-修正D] 正确在 HAVING 筛整月合计 >= 100（预期 2 行：COOP_A=100.00, COOP_B=200.00）
SELECT CoopID,
       COUNT(*)         AS OrderCount,
       SUM(OrderAmount) AS TotalAmount
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
GROUP BY CoopID
HAVING SUM(OrderAmount) >= 100.00
ORDER BY CoopID ASC;

-- [Q10-边界对照] HAVING SUM(OrderAmount) > 100（预期仅 1 行：COOP_B=200.00）
SELECT CoopID,
       COUNT(*)         AS OrderCount,
       SUM(OrderAmount) AS TotalAmount
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
GROUP BY CoopID
HAVING SUM(OrderAmount) > 100.00
ORDER BY CoopID ASC;

-- [Q11-迁移练习] Product 表按合作社分组，筛出在售款数 >= 2 且均价 <= 65 的合作社
-- 预期 2 行：COOP_A（3款，均价 45.00，售罄 1 款）、COOP_B（2款，均价 60.00，售罄 0 款）
SELECT CoopID,
       COUNT(*)                                       AS ProductCount,
       CAST(AVG(Price) AS DECIMAL(10,2))              AS AvgPrice,
       SUM(CASE WHEN Stock = 0 THEN 1 ELSE 0 END)     AS SoldOutCount
FROM dbo.Product
GROUP BY CoopID
HAVING COUNT(*) >= 2 AND AVG(Price) <= 65.00
ORDER BY CoopID ASC;
GO
