-- 第24课 | 湘农鲜达 | 四表练习 | 两库对比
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
ORDER BY 1;

SELECT a.ProductID, a.ProductName,
 a.Price AS [原库售价], a.Stock AS [原库库存],
 b.Price AS [完整售价], b.Stock AS [完整库存]
FROM XiangNong_Lab.dbo.Product a
LEFT JOIN [XiangNong_Lab_Full].dbo.Product b ON a.ProductID=b.ProductID
ORDER BY a.ProductID;
