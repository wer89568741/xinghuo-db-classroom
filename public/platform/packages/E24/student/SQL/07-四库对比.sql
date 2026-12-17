-- 第24课 | 湘农鲜达 | 四表练习 | 四库对比
-- 用 SSMS 打开。确认连接自己的本机实例，取消文字选区，整份执行（F5）。
-- 只读对比。先确认左侧指定的数据库都已经联机。
USE master;
SELECT N'XiangNong_Lab' AS 数据库,
 (SELECT COUNT(*) FROM [XiangNong_Lab].dbo.Orders) AS 订单数量,
 (SELECT COUNT(*) FROM [XiangNong_Lab].dbo.OrderItem) AS 明细数量,
 (SELECT SUM(Stock) FROM [XiangNong_Lab].dbo.Product) AS 库存总数
UNION ALL
SELECT N'XiangNong_Lab_Full' AS 数据库,
 (SELECT COUNT(*) FROM [XiangNong_Lab_Full].dbo.Orders) AS 订单数量,
 (SELECT COUNT(*) FROM [XiangNong_Lab_Full].dbo.OrderItem) AS 明细数量,
 (SELECT SUM(Stock) FROM [XiangNong_Lab_Full].dbo.Product) AS 库存总数
UNION ALL
SELECT N'XiangNong_Lab_Diff' AS 数据库,
 (SELECT COUNT(*) FROM [XiangNong_Lab_Diff].dbo.Orders) AS 订单数量,
 (SELECT COUNT(*) FROM [XiangNong_Lab_Diff].dbo.OrderItem) AS 明细数量,
 (SELECT SUM(Stock) FROM [XiangNong_Lab_Diff].dbo.Product) AS 库存总数
UNION ALL
SELECT N'XiangNong_Lab_Time' AS 数据库,
 (SELECT COUNT(*) FROM [XiangNong_Lab_Time].dbo.Orders) AS 订单数量,
 (SELECT COUNT(*) FROM [XiangNong_Lab_Time].dbo.OrderItem) AS 明细数量,
 (SELECT SUM(Stock) FROM [XiangNong_Lab_Time].dbo.Product) AS 库存总数
ORDER BY 1;

SELECT N'XiangNong_Lab' AS 数据库,
 COUNT(CASE WHEN OrderID='O24051' THEN 1 END) AS 李四订单,
 COUNT(CASE WHEN OrderID='O24052' THEN 1 END) AS 王五订单
FROM [XiangNong_Lab].dbo.Orders
UNION ALL
SELECT N'XiangNong_Lab_Full' AS 数据库,
 COUNT(CASE WHEN OrderID='O24051' THEN 1 END) AS 李四订单,
 COUNT(CASE WHEN OrderID='O24052' THEN 1 END) AS 王五订单
FROM [XiangNong_Lab_Full].dbo.Orders
UNION ALL
SELECT N'XiangNong_Lab_Diff' AS 数据库,
 COUNT(CASE WHEN OrderID='O24051' THEN 1 END) AS 李四订单,
 COUNT(CASE WHEN OrderID='O24052' THEN 1 END) AS 王五订单
FROM [XiangNong_Lab_Diff].dbo.Orders
UNION ALL
SELECT N'XiangNong_Lab_Time' AS 数据库,
 COUNT(CASE WHEN OrderID='O24051' THEN 1 END) AS 李四订单,
 COUNT(CASE WHEN OrderID='O24052' THEN 1 END) AS 王五订单
FROM [XiangNong_Lab_Time].dbo.Orders
ORDER BY 1;

SELECT a.ProductID, a.ProductName,
 a.Price AS [原库售价], a.Stock AS [原库库存],
 b.Price AS [完整售价], b.Stock AS [完整库存],
 c.Price AS [完整加差异售价], c.Stock AS [完整加差异库存],
 d.Price AS [时间点售价], d.Stock AS [时间点库存]
FROM XiangNong_Lab.dbo.Product a
LEFT JOIN [XiangNong_Lab_Full].dbo.Product b ON a.ProductID=b.ProductID
LEFT JOIN [XiangNong_Lab_Diff].dbo.Product c ON a.ProductID=c.ProductID
LEFT JOIN [XiangNong_Lab_Time].dbo.Product d ON a.ProductID=d.ProductID
ORDER BY a.ProductID;

SELECT o.OrderID AS 订单编号, c.Name AS 顾客姓名, o.OrderTime AS 下单时间,
 p.ProductName AS 商品名称, i.Quantity AS 购买数量, i.UnitPrice AS 成交单价,
 i.UnitPrice*i.Quantity AS 商品金额, o.Status AS 订单状态
FROM [XiangNong_Lab_Time].dbo.Orders o
JOIN [XiangNong_Lab_Time].dbo.Customer c ON o.CustomerID=c.CustomerID
JOIN [XiangNong_Lab_Time].dbo.OrderItem i ON o.OrderID=i.OrderID
JOIN [XiangNong_Lab_Time].dbo.Product p ON p.ProductID=i.ProductID
WHERE o.OrderID='O24052' ORDER BY i.ProductID;
SELECT OrderID AS 订单编号,SUM(Quantity*UnitPrice) AS 订单总金额
FROM [XiangNong_Lab_Time].dbo.OrderItem WHERE OrderID='O24052' GROUP BY OrderID;
