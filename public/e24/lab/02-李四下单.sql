-- 第24课 | 湘农鲜达 | 四表练习 | 李四下单
-- 用 SSMS 打开。确认连接自己的本机实例，取消文字选区，整份执行（F5）。
-- 完整备份成功后执行。
-- 左上角选择原练习库 XiangNong_Lab。不要选 master 或任何还原库。
SET NOCOUNT ON;
IF DB_NAME() <> N'XiangNong_Lab' OR @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
    THROW 51000, N'请切换到 XiangNong_Lab 并在未打开事务的新查询窗口执行。', 1;
SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM sys.extended_properties
 WHERE class = 0 AND name = N'E24FourTables'
 AND CONVERT(nvarchar(50),value) = N'StudentLab_v1')
    THROW 51001, N'缺少本套脚本的练习标记。请勿在其他数据库操作。', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    IF (SELECT COUNT(*) FROM dbo.Orders) <> 3
       OR EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID='O24051')
       OR NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID='O24050')
        THROW 51004, N'订单状态不符。请查步骤，勿重复下单。', 1;
    INSERT INTO dbo.Orders VALUES ('O24051','C2',GETDATE(),N'待发货');
    INSERT INTO dbo.OrderItem VALUES ('O24051','P1',2,59), ('O24051','P3',1,88);
    UPDATE dbo.Product SET Stock=Stock-2
    WHERE ProductID='P1' AND Stock=40 AND Price=59;
    IF @@ROWCOUNT <> 1 THROW 51005, N'首件商品状态不符，取消整笔订单。', 1;
    UPDATE dbo.Product SET Stock=Stock-1
    WHERE ProductID='P3' AND Stock=20 AND Price=88;
    IF @@ROWCOUNT <> 1 THROW 51006, N'第二件商品状态不符，取消整笔订单。', 1;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
SELECT (SELECT COUNT(*) FROM dbo.Orders) AS 订单数量,
       (SELECT COUNT(*) FROM dbo.OrderItem) AS 明细数量,
       (SELECT SUM(Stock) FROM dbo.Product) AS 库存总数;
SELECT ProductID,ProductName,Price,Stock FROM dbo.Product ORDER BY ProductID;
SELECT OrderID,CustomerID,OrderTime,Status FROM dbo.Orders ORDER BY OrderID;
SELECT SUM(Quantity*UnitPrice) AS 本单金额 FROM dbo.OrderItem WHERE OrderID='O24051';
