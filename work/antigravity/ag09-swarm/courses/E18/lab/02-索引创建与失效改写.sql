-- 第18课 | 湘农鲜达 | 索引创建、删除与非 SARGable 慢查询改写（SQL Server T-SQL）
-- 验证口径：静态语法核对 / 尚待机房验证（机房请开启实际执行计划 Ctrl+M 与 SET STATISTICS IO ON）
SET NOCOUNT ON;
GO

-- 1. 创建前基线查询（2026-10 已支付订单，预期返回 O1801、O1802、O1803 共 3 行）
-- SET STATISTICS IO ON;
SELECT OrderID, CustomerID, OrderTime, Status
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderTime >= '2026-10-01'
  AND OrderTime <  '2026-11-01'
ORDER BY OrderTime;
GO

-- 2. 创建两个高价值非聚集索引 + 一个业务唯一索引（严禁全列盲目建索引）
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Orders_Status_OrderTime' AND object_id = OBJECT_ID(N'dbo.Orders'))
    DROP INDEX IX_Orders_Status_OrderTime ON dbo.Orders;
CREATE NONCLUSTERED INDEX IX_Orders_Status_OrderTime
    ON dbo.Orders (Status, OrderTime)
    INCLUDE (CustomerID);
GO

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_OrderItem_ProductID' AND object_id = OBJECT_ID(N'dbo.OrderItem'))
    DROP INDEX IX_OrderItem_ProductID ON dbo.OrderItem;
CREATE NONCLUSTERED INDEX IX_OrderItem_ProductID
    ON dbo.OrderItem (ProductID)
    INCLUDE (OrderID, Quantity, UnitPrice);
GO

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_Cooperative_CoopName' AND object_id = OBJECT_ID(N'dbo.Cooperative'))
    DROP INDEX UQ_Cooperative_CoopName ON dbo.Cooperative;
CREATE UNIQUE NONCLUSTERED INDEX UQ_Cooperative_CoopName
    ON dbo.Cooperative (CoopName);
GO

-- 3. 建索引后同条件复查：结果集必须与步骤 1 完全一致
SELECT OrderID, CustomerID, OrderTime, Status
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderTime >= '2026-10-01'
  AND OrderTime <  '2026-11-01'
ORDER BY OrderTime;
GO

-- 4. 三类索引失效（非 SARGable）反例与合规改写对照

-- [反例 A] 对索引列套函数：退化全扫描
SELECT OrderID, CustomerID, OrderTime
FROM dbo.Orders
WHERE Status = N'已支付'
  AND YEAR(OrderTime) = 2026
  AND MONTH(OrderTime) = 10;

-- [正例 A] 半开区间范围改写（兼顾包含 10 月 31 日 21:45:00 的 O1803，绝不漏末日）
SELECT OrderID, CustomerID, OrderTime
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderTime >= '2026-10-01'
  AND OrderTime <  '2026-11-01';

-- [反例 B] 前导通配符模糊匹配：破坏 B+ 树前缀定位
SELECT ProductID, ProductName, Price FROM dbo.Product WHERE ProductName LIKE N'%冰糖橙';

-- [正例 B] 前缀匹配或按分类精准筛选
SELECT ProductID, ProductName, Price FROM dbo.Product WHERE ProductName LIKE N'黔阳%';

-- [反例 C] 隐式类型转换（OrderID 为 varchar 却比较整型，非合法示范仅作对照）：
-- SELECT * FROM dbo.Orders WHERE OrderID = 1801;
-- [正例 C] 保持类型一致
SELECT OrderID, CustomerID, OrderTime, Status FROM dbo.Orders WHERE OrderID = 'O1801';
GO

-- 5. 安全清理冗余索引示例（DROP INDEX 不删除表内任何业务数据）
-- DROP INDEX IX_OrderItem_ProductID ON dbo.OrderItem;
