-- E10《实验二 · 创建和管理数据库与表》｜ 01-从空库建三表与合法基线.sql
-- 验证口径：【静态语法核对】【沙盒实算（逻辑等价 SQLite 内存版）】【尚待机房验证】
-- 适用范围：仅在本人获准的空白个人练习库中执行。严禁在 master 或任何保护库执行。
-- 依赖顺序：Product（独立）→ Customer（父表）→ Orders（子表，外键引用 Customer）。

SET NOCOUNT ON;

IF DB_ID() <= 4
    THROW 51010, N'禁止在系统库建表，请先切换到个人练习库。', 1;

-- 1. 建商品表（允许库存为 0 代表售罄，拒绝负数）
IF OBJECT_ID(N'dbo.Product', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Product (
        ProductID   VARCHAR(10)  NOT NULL,
        ProductName NVARCHAR(50) NOT NULL,
        Stock       INT          NOT NULL,
        CONSTRAINT PK_Product PRIMARY KEY (ProductID),
        CONSTRAINT CK_Product_Stock_NonNegative CHECK (Stock >= 0)
    );
END;

-- 2. 建客户父表（必须在 Orders 之前创建）
IF OBJECT_ID(N'dbo.Customer', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Customer (
        CustomerID VARCHAR(10) NOT NULL,
        CONSTRAINT PK_Customer PRIMARY KEY (CustomerID)
    );
END;

-- 3. 建订单子表（外键引用 dbo.Customer）
IF OBJECT_ID(N'dbo.Orders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Orders (
        OrderID    INT         NOT NULL,
        CustomerID VARCHAR(10) NOT NULL,
        CONSTRAINT PK_Orders PRIMARY KEY (OrderID),
        CONSTRAINT FK_Orders_Customer FOREIGN KEY (CustomerID)
            REFERENCES dbo.Customer (CustomerID)
    );
END;

-- 4. 幂等写入合法基线样本：商品 1 行、客户 2 行、订单 4 行（先父表后子表）
IF NOT EXISTS (SELECT 1 FROM dbo.Product WHERE ProductID = 'P1')
    INSERT INTO dbo.Product (ProductID, ProductName, Stock)
    VALUES ('P1', N'黔阳冰糖橙', 5);

IF NOT EXISTS (SELECT 1 FROM dbo.Customer WHERE CustomerID = 'C1')
    INSERT INTO dbo.Customer (CustomerID) VALUES ('C1');
IF NOT EXISTS (SELECT 1 FROM dbo.Customer WHERE CustomerID = 'C2')
    INSERT INTO dbo.Customer (CustomerID) VALUES ('C2');

IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 1)
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (1, 'C1');
IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 2)
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (2, 'C2');
IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 3)
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (3, 'C1');
IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 4)
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (4, 'C2');

-- 5. 回查基线（预期：商品=1, 客户=2, 订单=4, 无主订单=0, P1库存=5）
SELECT (SELECT COUNT(*) FROM dbo.Product)  AS [商品行数],
       (SELECT COUNT(*) FROM dbo.Customer) AS [客户行数],
       (SELECT COUNT(*) FROM dbo.Orders)   AS [订单行数],
       (SELECT COUNT(*) FROM dbo.Orders o
         LEFT JOIN dbo.Customer c ON o.CustomerID = c.CustomerID
         WHERE c.CustomerID IS NULL)       AS [无主订单数];

SELECT ProductID, ProductName, Stock FROM dbo.Product ORDER BY ProductID;
