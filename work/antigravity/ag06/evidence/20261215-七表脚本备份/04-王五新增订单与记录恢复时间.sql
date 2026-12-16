-- 04　先在原库完成第 1 份事务日志备份。选本轮原库，整页 F5。
-- 王五订了 P2 × 3 和 P4 × 1。按下单时单价结算。只在本轮合成数据上运行一次。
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
    IF EXISTS (SELECT 1 FROM dbo.Orders WITH (UPDLOCK,HOLDLOCK) WHERE OrderID='O24052')
        THROW 51006, N'O24052 已存在，不会重扣库存。请核对上次结果。', 1;
    IF (SELECT COUNT(*) FROM dbo.Orders)<>4 OR (SELECT COUNT(*) FROM dbo.OrderItem)<>6
       OR (SELECT SUM(Stock) FROM dbo.Product)<>152
       OR (SELECT COUNT(*) FROM dbo.SettlementLog)<>5
       OR NOT EXISTS (SELECT 1 FROM dbo.Customer WHERE CustomerID='C3' AND Name=N'王五')
       OR NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID='O24051')
        THROW 51007, N'业务起点不符，请先核对原库和前一笔业务。', 1;
    UPDATE dbo.Product SET Stock=Stock-3 WHERE ProductID='P2' AND Price=39 AND Stock>=3;
    IF @@ROWCOUNT<>1 THROW 51008, N'P2 库存或单价不符，整笔取消。', 1;
    UPDATE dbo.Product SET Stock=Stock-1 WHERE ProductID='P4' AND Price=68 AND Stock>=1;
    IF @@ROWCOUNT<>1 THROW 51009, N'P4 库存或单价不符，整笔取消。', 1;
    INSERT dbo.Orders VALUES ('O24052','C3',@now,N'已支付');
    INSERT dbo.OrderItem VALUES ('O24052','P2',3,39),('O24052','P4',1,68);
    -- 同一订单内每家合作社一笔流水。
    INSERT dbo.SettlementLog (OrderID,CoopID,Amount,LoggedAt)
    SELECT i.OrderID,p.CoopID,SUM(i.Qty*i.UnitPrice),@now
    FROM dbo.OrderItem i JOIN dbo.Product p ON p.ProductID=i.ProductID
    WHERE i.OrderID='O24052' GROUP BY i.OrderID,p.CoopID;
    IF @@ROWCOUNT<>1 OR (SELECT SUM(Amount) FROM dbo.SettlementLog WHERE OrderID='O24052')<>185
        THROW 51010, N'分社流水不符，整笔取消。', 1;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- 必须在订单提交之后取时。等过一秒再截到整秒，避免 SSMS 秒级时间落在提交之前。
WAITFOR DELAY '00:00:01.300';
DECLARE @safe varchar(19)=CONVERT(varchar(19),GETDATE(),120);
EXEC sys.sp_addextendedproperty @name=N'E24.Safe', @value=@safe;
SELECT @safe AS 请记下本机恢复时间, DB_NAME() AS 原库, CONVERT(varchar(23),@now,121) AS 订单写入时间;
-- 如只漏记时间，可在 05 的输出中找回。不要重复下单，也不要抄别人的时间。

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
WHERE i.OrderID='O24052' ORDER BY i.ProductID;
SELECT OrderID AS 订单号,CoopID AS 社号,Amount AS 结算金额 FROM dbo.SettlementLog WHERE OrderID='O24052' ORDER BY CoopID;
