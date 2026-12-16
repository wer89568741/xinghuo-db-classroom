-- 第24课 | 湘农鲜达 | 四表练习 | 建表与初始化
-- 用 SSMS 打开。确认连接自己的本机实例，取消文字选区，整份执行（F5）。
-- 左上角选择原练习库 XiangNong_Lab。不要选 master 或任何还原库。
SET NOCOUNT ON;
IF DB_NAME() <> N'XiangNong_Lab' OR @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
    THROW 51000, N'请切换到 XiangNong_Lab 并在未打开事务的新查询窗口执行。', 1;
SET XACT_ABORT ON;
IF EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped = 0)
    THROW 51002, N'只在本次新建的空库运行一次。已有表时请停止。', 1;
IF CONVERT(nvarchar(60),DATABASEPROPERTYEX(DB_NAME(),'Recovery')) <> N'FULL'
    THROW 51003, N'请先在数据库属性的选项页将恢复模式设为完整。', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    EXEC sys.sp_addextendedproperty @name=N'E24FourTables', @value=N'StudentLab_v1';
    CREATE TABLE dbo.Product(
        ProductID varchar(10) PRIMARY KEY, ProductName nvarchar(50) NOT NULL,
        Price decimal(10,2) NOT NULL, Stock int NOT NULL CHECK(Stock>=0));
    CREATE TABLE dbo.Customer(
        CustomerID varchar(10) PRIMARY KEY, Name nvarchar(20) NOT NULL,
        Phone varchar(11), City nvarchar(50));
    CREATE TABLE dbo.Orders(
        OrderID varchar(20) PRIMARY KEY, CustomerID varchar(10) NOT NULL REFERENCES dbo.Customer(CustomerID),
        OrderTime datetime NOT NULL, Status nvarchar(20) NOT NULL);
    CREATE TABLE dbo.OrderItem(
        OrderID varchar(20) NOT NULL REFERENCES dbo.Orders(OrderID),
        ProductID varchar(10) NOT NULL REFERENCES dbo.Product(ProductID),
        Quantity int NOT NULL CHECK(Quantity>0), UnitPrice decimal(10,2) NOT NULL,
        PRIMARY KEY (OrderID,ProductID));
    INSERT INTO dbo.Product VALUES
     ('P1',N'黔阳冰糖橙',59,40), ('P2',N'湘西猕猴桃',39,60),
     ('P3',N'安化黑茶',88,20), ('P4',N'宁乡花猪肉',68,35);
    INSERT INTO dbo.Customer VALUES
     ('C1',N'张三','00000000001',N'长沙市'), ('C2',N'李四','00000000002',N'株洲市'),
     ('C3',N'王五','00000000003',N'湘潭市');
    -- 这四个库存数已经是三笔历史订单完成扣减后的余额。
    INSERT INTO dbo.Orders VALUES
     ('O24048','C1','2026-12-14T09:00:00',N'已完成'),
     ('O24049','C2','2026-12-14T10:30:00',N'已完成'),
     ('O24050','C3','2026-12-14T15:20:00',N'已发货');
    INSERT INTO dbo.OrderItem VALUES
     ('O24048','P1',2,59),('O24048','P2',1,39),
     ('O24049','P3',1,88),('O24050','P4',2,68);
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
