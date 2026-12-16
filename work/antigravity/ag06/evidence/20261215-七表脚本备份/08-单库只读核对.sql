-- 08　权限受限时，仅在教师明确授权的单个七表合成库或副本运行。无需访问其他数据库。
-- 每次先核对工具栏中的库名，记下本次亲自读取的库。若只获准查看配送视图，请勿运行此文件。
SET NOCOUNT ON;
IF NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N'E24.Source'
    AND CONVERT(sysname,value) LIKE N'XH24[_]%' AND DB_NAME() IN
    (CONVERT(sysname,value),CONVERT(sysname,value)+'_Full',CONVERT(sysname,value)+'_Diff',CONVERT(sysname,value)+'_Time'))
    THROW 51018,N'未识别到本课练习标记，请教师确认库名与只读权限。',1;
SELECT DB_NAME() AS 库名, (SELECT COUNT(*) FROM dbo.Orders) AS 订单,
       (SELECT COUNT(*) FROM dbo.OrderItem) AS 明细, SUM(Stock) AS 库存合计,
       (SELECT COUNT(*) FROM dbo.SettlementLog) AS 结算流水,
       SUM(CASE WHEN Price=1 THEN 1 ELSE 0 END) AS 一元商品
FROM dbo.Product;
SELECT ProductID, Name, Price, Stock FROM dbo.Product ORDER BY ProductID;

SELECT o.OrderID AS 订单号,i.ProductID AS 商品,i.Qty AS 数量,i.UnitPrice AS 成交价,
       i.Qty*i.UnitPrice AS 小计,p.CoopID AS 社号
FROM dbo.Orders o JOIN dbo.OrderItem i ON i.OrderID=o.OrderID
JOIN dbo.Product p ON p.ProductID=i.ProductID ORDER BY o.OrderID,i.ProductID;
SELECT OrderID AS 订单号,CoopID AS 社号,Amount AS 结算金额 FROM dbo.SettlementLog ORDER BY OrderID,CoopID;
