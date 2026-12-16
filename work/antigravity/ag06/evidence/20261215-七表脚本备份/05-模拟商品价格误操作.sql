-- 05　教师发令后才运行。此操作在本次七表原练习库真实提交四行合成商品改价。
-- 打开工具栏选原库，先抄好 04 返回的日期和时间，整页 F5。绝不能选还原副本或日常业务库。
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
DECLARE @safe varchar(19)=(SELECT CONVERT(varchar(19),value) FROM sys.extended_properties WHERE class=0 AND name=N'E24.Safe');
IF TRY_CONVERT(datetime,@safe,120) IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID='O24052' AND CustomerID='C3')
    THROW 51011, N'没有订单或恢复时间。请先完成 04。', 1;
IF EXISTS (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N'E24.Before')
    THROW 51012, N'本轮事故已经演示过，请保留现场。', 1;
IF DATEDIFF(second, CONVERT(datetime,@safe,120), GETDATE())<2 WAITFOR DELAY '00:00:02';
DECLARE @before varchar(23)=CONVERT(varchar(23),GETDATE(),121);
IF @before<=@safe THROW 51013, N'服务器时间异常，请暂停。', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    IF (SELECT COUNT(*) FROM dbo.Product WITH (UPDLOCK,HOLDLOCK))<>4
       OR (SELECT COUNT(*) FROM dbo.Orders)<>5 OR (SELECT COUNT(*) FROM dbo.OrderItem)<>8
       OR (SELECT SUM(Stock) FROM dbo.Product)<>148
       OR (SELECT SUM(Amount) FROM dbo.SettlementLog WHERE OrderID='O24052')<>185
        THROW 51014, N'演示数据不全，未改价。', 1;
    -- 用四个合成商品及原价限定范围，重现“售价全变成 1 元”的后果。成交价单独保留。
    UPDATE dbo.Product SET Price=1.00
    WHERE (ProductID='P1' AND Price=59) OR (ProductID='P2' AND Price=39)
       OR (ProductID='P3' AND Price=88) OR (ProductID='P4' AND Price=68);
    IF @@ROWCOUNT<>4 THROW 51015, N'四个原价不齐，已取消。', 1;
    EXEC sys.sp_addextendedproperty @name=N'E24.Before', @value=@before;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
SELECT @safe AS 请记下本机恢复时间,@before AS 改价前边界,CONVERT(varchar(23),GETDATE(),121) AS 改价已提交;
SELECT DB_NAME() AS 库名, (SELECT COUNT(*) FROM dbo.Orders) AS 订单,
       (SELECT COUNT(*) FROM dbo.OrderItem) AS 明细, SUM(Stock) AS 库存合计,
       (SELECT COUNT(*) FROM dbo.SettlementLog) AS 结算流水,
       SUM(CASE WHEN Price=1 THEN 1 ELSE 0 END) AS 一元商品
FROM dbo.Product;
SELECT ProductID, Name, Price, Stock FROM dbo.Product ORDER BY ProductID;

-- 保留事故库。现在进行第 2 次日志备份，稍后还原到全新的时点副本。
