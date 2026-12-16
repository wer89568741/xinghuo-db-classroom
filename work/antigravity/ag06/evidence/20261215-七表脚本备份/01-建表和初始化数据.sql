-- 01　先用“新建数据库”创建 00 建议的空库，属性 → 选项 → 恢复模式选“完整”。
-- 每次打开文件，先在查询工具栏选本轮原库。整页 F5。仅限本课独占的空库，样例均为虚构。
SET NOCOUNT ON;
IF @@TRANCOUNT <> 0 OR (2 & @@OPTIONS) = 2
    THROW 51001, N'请另开一个不含未提交事务、未启用隐式事务的查询窗口。', 1;
DECLARE @root sysname = DB_NAME();
IF LEFT(@root,6) NOT IN ('XH24_S','XH24_W','XH24_T') OR
   LEN(@root) <> CASE WHEN LEFT(@root,6)='XH24_T' THEN 18 ELSE 14 END OR
   SUBSTRING(@root,7,128) COLLATE Latin1_General_100_BIN2 LIKE '%[^0-9A-F]%'
    THROW 51002, N'请在工具栏选中本次获准的原练习库，勿选 master、其他库或还原副本。', 1;

IF NOT EXISTS (SELECT 1 FROM sys.databases WHERE database_id=DB_ID() AND recovery_model_desc='FULL'
               AND create_date >= DATEADD(hour,-6,GETDATE()) AND owner_sid=SUSER_SID())
    THROW 51004, N'需本人在本节课新建的空库和完整恢复模式。请先检查数据库属性。', 1;
IF EXISTS (SELECT 1 FROM sys.objects WHERE is_ms_shipped=0)
   OR EXISTS (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name IN (N'E24.Source',N'E24.Round'))
    THROW 51005, N'库非空或已经初始化，不重复写入。请用新建的独立空库。', 1;
SET XACT_ABORT ON;
DECLARE @round nvarchar(36)=CONVERT(nvarchar(36),NEWID());
BEGIN TRY
    BEGIN TRANSACTION;
    EXEC sys.sp_addextendedproperty @name=N'E24.Source', @value=@root;
    EXEC sys.sp_addextendedproperty @name=N'E24.Round', @value=@round;
    CREATE TABLE dbo.Cooperative (
        CoopID char(1) PRIMARY KEY, Name nvarchar(30) NOT NULL
    );
    CREATE TABLE dbo.Category (
        CategoryID char(2) PRIMARY KEY, Name nvarchar(20) NOT NULL
    );
    CREATE TABLE dbo.Product (
        ProductID varchar(4) PRIMARY KEY, Name nvarchar(30) NOT NULL,
        CoopID char(1) NOT NULL REFERENCES dbo.Cooperative(CoopID),
        CategoryID char(2) NOT NULL REFERENCES dbo.Category(CategoryID),
        Price decimal(10,2) NOT NULL CHECK (Price>0),
        Stock int NOT NULL CHECK (Stock>=0)
    );
    CREATE TABLE dbo.Customer (
        CustomerID varchar(4) PRIMARY KEY, Name nvarchar(20) NOT NULL,
        Phone varchar(11) NOT NULL, Address nvarchar(60) NOT NULL, City nvarchar(10) NOT NULL
    );
    CREATE TABLE dbo.Orders (
        OrderID varchar(6) PRIMARY KEY,
        CustomerID varchar(4) NOT NULL REFERENCES dbo.Customer(CustomerID),
        OrderTime datetime2(3) NOT NULL, Status nvarchar(10) NOT NULL
    );
    CREATE TABLE dbo.OrderItem (
        OrderID varchar(6) NOT NULL REFERENCES dbo.Orders(OrderID),
        ProductID varchar(4) NOT NULL REFERENCES dbo.Product(ProductID),
        Qty int NOT NULL CHECK (Qty>0), UnitPrice decimal(10,2) NOT NULL CHECK (UnitPrice>0),
        PRIMARY KEY (OrderID,ProductID)
    );
    CREATE TABLE dbo.SettlementLog (
        LogID int IDENTITY(1,1) PRIMARY KEY,
        OrderID varchar(6) NOT NULL REFERENCES dbo.Orders(OrderID),
        CoopID char(1) NOT NULL REFERENCES dbo.Cooperative(CoopID),
        Amount decimal(10,2) NOT NULL CHECK (Amount>0), LoggedAt datetime2(3) NOT NULL,
        UNIQUE (OrderID,CoopID)
    );

    -- 初始库存已经扣过下列历史单。湘西农品社 B 代销宁乡花猪肉，O24002 两行同社合记。
    INSERT dbo.Cooperative VALUES ('A',N'黔阳柑橘合作社'),('B',N'湘西农品合作社'),('C',N'安化茶业合作社');
    INSERT dbo.Category VALUES ('FR',N'鲜果'),('TE',N'茶叶'),('ME',N'生鲜肉品');
    INSERT dbo.Product VALUES
        ('P1',N'黔阳冰糖橙','A','FR',59,40), ('P2',N'湘西猕猴桃','B','FR',39,60),
        ('P3',N'安化黑茶','C','TE',88,20), ('P4',N'宁乡花猪肉','B','ME',68,35);
    INSERT dbo.Customer VALUES
        ('C1',N'张三','00000000001',N'样例路 1 号',N'长沙'),
        ('C2',N'李四','00000000002',N'样例路 2 号',N'株洲'),
        ('C3',N'王五','00000000003',N'样例路 3 号',N'湘潭');
    INSERT dbo.Orders VALUES
        ('O24001','C1','2026-12-14T09:12:00',N'已支付'),
        ('O24002','C3','2026-12-14T10:05:00',N'已支付'),
        ('O24003','C2','2026-12-14T13:40:00',N'已支付');
    INSERT dbo.OrderItem VALUES ('O24001','P1',2,59),('O24002','P2',1,39),
                                 ('O24002','P4',2,68),('O24003','P3',1,88);
    INSERT dbo.SettlementLog (OrderID,CoopID,Amount,LoggedAt) VALUES
        ('O24001','A',118,'2026-12-14T09:12:00'),
        ('O24002','B',175,'2026-12-14T10:05:00'),
        ('O24003','C',88,'2026-12-14T13:40:00');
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

SELECT N'Cooperative' AS 表名, COUNT(*) AS 行数 FROM dbo.Cooperative UNION ALL
SELECT N'Category', COUNT(*) FROM dbo.Category UNION ALL
SELECT N'Product', COUNT(*) FROM dbo.Product UNION ALL
SELECT N'Customer', COUNT(*) FROM dbo.Customer UNION ALL
SELECT N'Orders', COUNT(*) FROM dbo.Orders UNION ALL
SELECT N'OrderItem', COUNT(*) FROM dbo.OrderItem UNION ALL
SELECT N'SettlementLog', COUNT(*) FROM dbo.SettlementLog;
SELECT * FROM dbo.Customer ORDER BY CustomerID;
SELECT * FROM dbo.Orders ORDER BY OrderID;
SELECT * FROM dbo.OrderItem ORDER BY OrderID,ProductID;
SELECT * FROM dbo.SettlementLog ORDER BY LogID;
SELECT @root AS 原库, @round AS 本轮标记, DATABASEPROPERTYEX(@root,'Recovery') AS 恢复模式;
-- 留下本轮标记。接下来在对象资源管理器中右键原库，完成常规完整备份。
