-- 02　确认已完成第 1 次常规完整备份。选本轮原库，整页 F5。
-- 李四订了 P1 × 2 和 P3 × 1。按下单时单价结算。只在本轮合成数据上运行一次。
SET NOCOUNT ON;
IF @@TRANCOUNT <> 0 OR (2 & @@OPTIONS) = 2
    THROW 51001, N'请另开一个不含未提交事务、未启用隐式事务的查询窗口。', 1;
DECLARE @root sysname = DB_NAME();
IF LEFT(@root,6) NOT IN ('XH24_S','XH24_W','XH24_T') OR
   LEN(@root) <> CASE WHEN LEFT(@root,6)='XH24_T' THEN 18 ELSE 14 END OR
   SUBSTRING(@root,7,128) COLLATE Latin1_General_100_BIN2 LIKE '%[^0-9A-F]%'
    THROW 51002, N'请在工具栏选中本次获准的原练习库，勿选 master、其他库或还原副本。', 1;
DECLARE @round nvarchar(36) = (SELECT CONVERT(nvarchar(36), value) FROM sys.extended_properties WHERE class=0 AND name=N'E24.Round');
IF TRY_CONVERT(uniqueidentifier,@round) IS NULL OR NOT EXISTS
    (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N'E24.Source' AND CONVERT(sysname,value)=@root)
    THROW 51003, N'没有找到本轮七表标记，请确认原练习库和 01 的运行结果。', 1;

SET XACT_ABORT ON;
DECLARE @now datetime2(3)=SYSDATETIME();
BEGIN TRY
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM dbo.Orders WITH (UPDLOCK,HOLDLOCK) WHERE OrderID='O24051')
        THROW 51006, N'O24051 已存在，不会重扣库存。请核对上次结果。', 1;
    IF (SELECT COUNT(*) FROM dbo.Orders)<>3 OR (SELECT COUNT(*) FROM dbo.OrderItem)<>4
       OR (SELECT SUM(Stock) FROM dbo.Product)<>155
       OR (SELECT COUNT(*) FROM dbo.SettlementLog)<>3
       OR NOT EXISTS (SELECT 1 FROM dbo.Customer WHERE CustomerID='C2' AND Name=N'李四')
        THROW 51007, N'业务起点不符，请先核对原库和前一笔业务。', 1;
    UPDATE dbo.Product SET Stock=Stock-2 WHERE ProductID='P1' AND Price=59 AND Stock>=2;
    IF @@ROWCOUNT<>1 THROW 51008, N'P1 库存或单价不符，整笔取消。', 1;
    UPDATE dbo.Product SET Stock=Stock-1 WHERE ProductID='P3' AND Price=88 AND Stock>=1;
    IF @@ROWCOUNT<>1 THROW 51009, N'P3 库存或单价不符，整笔取消。', 1;
    INSERT dbo.Orders VALUES ('O24051','C2',@now,N'已支付');
    INSERT dbo.OrderItem VALUES ('O24051','P1',2,59),('O24051','P3',1,88);
    -- 同一订单内每家合作社一笔流水。
    INSERT dbo.SettlementLog (OrderID,CoopID,Amount,LoggedAt)
    SELECT i.OrderID,p.CoopID,SUM(i.Qty*i.UnitPrice),@now
    FROM dbo.OrderItem i JOIN dbo.Product p ON p.ProductID=i.ProductID
    WHERE i.OrderID='O24051' GROUP BY i.OrderID,p.CoopID;
    IF @@ROWCOUNT<>2 OR (SELECT SUM(Amount) FROM dbo.SettlementLog WHERE OrderID='O24051')<>206
        THROW 51010, N'分社流水不符，整笔取消。', 1;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

SELECT DB_NAME() AS 库名, (SELECT COUNT(*) FROM dbo.Orders) AS 订单,
       (SELECT COUNT(*) FROM dbo.OrderItem) AS 明细, SUM(Stock) AS 库存合计,
       (SELECT COUNT(*) FROM dbo.SettlementLog) AS 结算流水,
       SUM(CASE WHEN Price=1 THEN 1 ELSE 0 END) AS 一元商品
FROM dbo.Product;
SELECT ProductID, Name, Price, Stock FROM dbo.Product ORDER BY ProductID;

SELECT i.OrderID AS 订单号,c.Name AS 顾客,i.ProductID AS 商品,i.Qty AS 数量,
       i.UnitPrice AS 成交价,i.Qty*i.UnitPrice AS 小计,p.CoopID AS 社号
FROM dbo.OrderItem i JOIN dbo.Orders o ON o.OrderID=i.OrderID
JOIN dbo.Customer c ON c.CustomerID=o.CustomerID JOIN dbo.Product p ON p.ProductID=i.ProductID
WHERE i.OrderID='O24051' ORDER BY i.ProductID;
SELECT OrderID AS 订单号,CoopID AS 社号,Amount AS 结算金额 FROM dbo.SettlementLog WHERE OrderID='O24051' ORDER BY CoopID;
