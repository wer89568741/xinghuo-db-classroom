-- 06　保留事故原库，核对三份还原副本。重点检查成交时的价格和现在的售价。
-- 选本轮原库，整页 F5。仅查业务数据，临时汇总放在当前连接的 tempdb 中。
-- 需要能读原库及全部指定副本。只有一个库的只读权限时，改用“08-单库只读核对”。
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

DECLARE @names TABLE (seq int PRIMARY KEY, db sysname);
INSERT @names VALUES (1,@root),(2,@root+N'_Full'),(3,@root+N'_Diff'),(4,@root+N'_Time');
IF EXISTS (SELECT 1 FROM @names n WHERE ISNULL(HAS_DBACCESS(n.db),0)<>1 OR NOT EXISTS
          (SELECT 1 FROM sys.databases d WHERE d.name=n.db AND d.state_desc='ONLINE'))
    THROW 51016, N'缺少指定副本、库尚未联机或无权读取。请刷新对象资源管理器。', 1;

-- 每个副本都要有同一个原库名和本轮标记。动态库名只来自上表，使用 QUOTENAME。
DECLARE @i int=1,@db sysname,@sql nvarchar(max);
IF OBJECT_ID('tempdb..#E24总') IS NOT NULL OR OBJECT_ID('tempdb..#E24货') IS NOT NULL
   OR OBJECT_ID('tempdb..#E24单') IS NOT NULL OR OBJECT_ID('tempdb..#E24账') IS NOT NULL
    THROW 51028,N'临时表重名，请另开查询窗口。',1;
BEGIN TRY
    CREATE TABLE #E24总 (序 int, 库名 sysname, 订单 int, 明细 int, 库存合计 int, 结算流水 int,
                          明细校验和 int, 结算校验和 int, 一元商品 int, 李四金额 decimal(12,2), 王五金额 decimal(12,2));
    CREATE TABLE #E24货 (序 int, 库名 sysname, 商品 varchar(4), 商品名 nvarchar(30), 社号 char(1), 售价 decimal(10,2), 库存 int);
    CREATE TABLE #E24单 (序 int, 库名 sysname, 订单号 varchar(6), 顾客 nvarchar(20), 商品 varchar(4), 商品名 nvarchar(30),
                          数量 int, 成交价 decimal(10,2), 小计 decimal(12,2), 社号 char(1), 合作社 nvarchar(30));
    CREATE TABLE #E24账 (序 int, 库名 sysname, 订单号 varchar(6), 社号 char(1), 明细金额 decimal(12,2), 流水金额 decimal(12,2), 结论 nvarchar(4));
    WHILE @i<=4
    BEGIN
        SELECT @db=db FROM @names WHERE seq=@i;
        SET @sql=N'USE '+QUOTENAME(@db)+N';
        IF DB_NAME()<>@db OR NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N''E24.Round'' AND CONVERT(nvarchar(36),value)=@round)
           OR NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N''E24.Source'' AND CONVERT(sysname,value)=@root)
            THROW 51017, N''副本与本轮练习库不匹配。'', 1;
        INSERT #E24总
        SELECT @i, DB_NAME(), (SELECT COUNT(*) FROM dbo.Orders), (SELECT COUNT(*) FROM dbo.OrderItem),
               (SELECT SUM(Stock) FROM dbo.Product), (SELECT COUNT(*) FROM dbo.SettlementLog),
               (SELECT CHECKSUM_AGG(CHECKSUM(OrderID,ProductID,Qty,UnitPrice)) FROM dbo.OrderItem),
               (SELECT CHECKSUM_AGG(CHECKSUM(LogID,OrderID,CoopID,Amount,LoggedAt)) FROM dbo.SettlementLog),
               (SELECT COUNT(*) FROM dbo.Product WHERE Price=1),
               (SELECT SUM(Qty*UnitPrice) FROM dbo.OrderItem WHERE OrderID=''O24051''),
               (SELECT SUM(Qty*UnitPrice) FROM dbo.OrderItem WHERE OrderID=''O24052'');
        INSERT #E24货 SELECT @i,DB_NAME(),ProductID,Name,CoopID,Price,Stock FROM dbo.Product;
        INSERT #E24单
        SELECT @i,DB_NAME(),o.OrderID,c.Name,p.ProductID,p.Name,i.Qty,i.UnitPrice,i.Qty*i.UnitPrice,p.CoopID,k.Name
        FROM dbo.Orders o JOIN dbo.Customer c ON c.CustomerID=o.CustomerID
        JOIN dbo.OrderItem i ON i.OrderID=o.OrderID JOIN dbo.Product p ON p.ProductID=i.ProductID
        JOIN dbo.Cooperative k ON k.CoopID=p.CoopID;
        WITH a AS (
            SELECT i.OrderID,p.CoopID,SUM(i.Qty*i.UnitPrice) AS amt
            FROM dbo.OrderItem i JOIN dbo.Product p ON p.ProductID=i.ProductID GROUP BY i.OrderID,p.CoopID
        ), b AS (SELECT OrderID,CoopID,SUM(Amount) AS amt FROM dbo.SettlementLog GROUP BY OrderID,CoopID)
        INSERT #E24账
        SELECT @i,DB_NAME(),COALESCE(a.OrderID,b.OrderID),COALESCE(a.CoopID,b.CoopID),a.amt,b.amt,
               CASE WHEN a.amt=b.amt THEN N''一致'' ELSE N''待查'' END
        FROM a FULL JOIN b ON a.OrderID=b.OrderID AND a.CoopID=b.CoopID;';
        EXEC sys.sp_executesql @sql,N'@i int, @db sysname, @round nvarchar(36), @root sysname',@i,@db,@round,@root;
        SET @i+=1;
    END;
    SELECT 库名,订单,明细,库存合计,结算流水,一元商品,李四金额,王五金额,明细校验和,结算校验和 FROM #E24总 ORDER BY 序;
    SELECT 库名,商品,商品名,社号,售价,库存 FROM #E24货 ORDER BY 序,商品;
    SELECT 库名,订单号,顾客,商品,商品名,数量,成交价,小计,社号,合作社 FROM #E24单 ORDER BY 序,订单号,商品;
    SELECT 库名,订单号,社号,明细金额,流水金额,结论 FROM #E24账 ORDER BY 序,订单号,社号;
    DROP TABLE #E24总,#E24货,#E24单,#E24账;
END TRY
BEGIN CATCH
    DROP TABLE IF EXISTS #E24总,#E24货,#E24单,#E24账;
    THROW;
END CATCH;
-- NULL 表示未查到该单的明细。逐行查看分社金额。校验和可能碰撞，不能单独作为验收依据。
