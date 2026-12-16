/*
===============================================================================
课程：E09《建库、建表、完整性与数据操作》（工单 T04 / T05 · 第 5 周）
脚本：02-加约束建表.sql
目的：完整示范 SQL Server 建库（含数据文件/日志文件/文件组概念）、建三张试运行表
      并落地六大完整性约束（PK / FK / CHECK / UNIQUE / DEFAULT / NOT NULL）与计算列，
      另附 ALTER DATABASE 与 ALTER TABLE 的安全用法示例。
数据性质：100% 教学合成数据（与真实生产库及校内真实数据库完全隔离）。
验证口径标注：
  - 本 T-SQL 脚本已完成【静态语法核对】（SQL Server T-SQL 规范）；
  - 核心表结构与六类约束（不含 SQL Server 专属文件组/PERSISTED 语法）已通过同构 SQLite
    完成【沙盒实算】；
  - SQL Server 物理文件定义（.mdf/.ldf）、ALTER DATABASE、PERSISTED 计算列及完整报错码
    状态为【尚待机房验证】，绝不冒充 SQL Server正式实测。
===============================================================================
*/

USE master;
GO

-- 0. 清理旧的个人练习库（K070 / K073）
IF DB_ID(N'XiangNong_E09_Guarded') IS NOT NULL
BEGIN
    ALTER DATABASE XiangNong_E09_Guarded SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE XiangNong_E09_Guarded;
END
GO

/*
-- 1. 建库标准语法示例（K068 数据文件与日志文件 / K069 文件组 / K071 CREATE DATABASE）
--    说明：机房实测时将 <SQL_DATA_DIR> 替换为当前实例默认数据目录；无自定义目录权限时可直接用下方简化版。
CREATE DATABASE XiangNong_E09_Guarded
ON PRIMARY (
    NAME = N'XiangNong_E09_Data',
    FILENAME = N'<SQL_DATA_DIR>/XiangNong_E09_Guarded.mdf',
    SIZE = 16MB,
    MAXSIZE = 256MB,
    FILEGROWTH = 8MB
)
LOG ON (
    NAME = N'XiangNong_E09_Log',
    FILENAME = N'<SQL_DATA_DIR>/XiangNong_E09_Guarded_log.ldf',
    SIZE = 8MB,
    MAXSIZE = 128MB,
    FILEGROWTH = 8MB
);
GO
*/

-- 机房通用免路径建库（采用默认 PRIMARY 文件组与默认数据目录）（K071）
CREATE DATABASE XiangNong_E09_Guarded;
GO

-- 1.1 修改数据库示例（K072 ALTER DATABASE）：演示追加只读/扩展示例或修改恢复模式（教学参考，不破坏默认配置）
ALTER DATABASE XiangNong_E09_Guarded
SET RECOVERY SIMPLE;
GO

USE XiangNong_E09_Guarded;
GO

-- 2. 按“先父表、后子表”顺序建立三张试运行表（K074 / K075 / K157–K162）
--    父表 1：Product（商品表）
--    覆盖：PRIMARY KEY (K157)、NOT NULL (K162)、UNIQUE (K159)、DEFAULT (K161)、CHECK (K160)、计算列 (K075)
CREATE TABLE dbo.Product (
    ProductID      VARCHAR(16)    NOT NULL
        CONSTRAINT PK_Product PRIMARY KEY,
    ProductName    NVARCHAR(60)   NOT NULL
        CONSTRAINT UQ_Product_Name UNIQUE,
    UnitPrice      DECIMAL(10, 2) NOT NULL
        CONSTRAINT DF_Product_UnitPrice DEFAULT (38.00)
        CONSTRAINT CK_Product_UnitPrice CHECK (UnitPrice > 0),
    Stock          INT            NOT NULL
        CONSTRAINT DF_Product_Stock DEFAULT (0)
        CONSTRAINT CK_Product_Stock CHECK (Stock >= 0), -- 关键边界：允许 0（售罄），拒绝负数
    InventoryValue AS (CAST(Stock AS DECIMAL(10, 2)) * UnitPrice) -- 计算列示例（K075）：随库存与单价自动计算
);
GO

--    父表 2：Customer（客户表）
--    覆盖：PRIMARY KEY (K157)、NOT NULL (K162)、UNIQUE (K159)
CREATE TABLE dbo.Customer (
    CustomerID   VARCHAR(16)  NOT NULL
        CONSTRAINT PK_Customer PRIMARY KEY,
    CustomerName NVARCHAR(40) NOT NULL,
    Phone        VARCHAR(20)  NULL
        CONSTRAINT UQ_Customer_Phone UNIQUE
);
GO

--    子表：Orders（订单表）
--    覆盖：PRIMARY KEY (K157)、FOREIGN KEY (K158)、DEFAULT (K161)、NOT NULL (K162)、CHECK (K160)
--    注意：除 OrderID 与 CustomerID 外，其余业务列设合理 DEFAULT，
--          确保课堂简洁语句 INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (5, 'C1'); 可直接执行。
CREATE TABLE dbo.Orders (
    OrderID     INT          NOT NULL
        CONSTRAINT PK_Orders PRIMARY KEY,
    CustomerID  VARCHAR(16)  NOT NULL
        CONSTRAINT FK_Orders_Customer FOREIGN KEY REFERENCES dbo.Customer(CustomerID),
    ProductID   VARCHAR(16)  NOT NULL
        CONSTRAINT DF_Orders_ProductID DEFAULT ('P1')
        CONSTRAINT FK_Orders_Product FOREIGN KEY REFERENCES dbo.Product(ProductID),
    Quantity    INT          NOT NULL
        CONSTRAINT DF_Orders_Quantity DEFAULT (1)
        CONSTRAINT CK_Orders_Quantity CHECK (Quantity > 0),
    OrderStatus NVARCHAR(16) NOT NULL
        CONSTRAINT DF_Orders_Status DEFAULT (N'待确认')
        CONSTRAINT CK_Orders_Status CHECK (OrderStatus IN (N'待确认', N'已支付', N'已取消'))
);
GO

-- 3. 写入三表统一初始合成数据（先父表 Product / Customer，再子表 Orders）（K078）
INSERT INTO dbo.Product (ProductID, ProductName, UnitPrice, Stock)
VALUES ('P1', N'黔阳冰糖橙', 38.00, 5);

-- 注：Phone 字段采用脱敏合成短码，严禁使用真实或类真实手机号格式
INSERT INTO dbo.Customer (CustomerID, CustomerName, Phone)
VALUES
    ('C1', N'陈明远（陈老师A）', 'TEL-C001'),
    ('C2', N'陈志强（陈老师B）', 'TEL-C002');

INSERT INTO dbo.Orders (OrderID, CustomerID)
VALUES
    (1, 'C1'),
    (2, 'C2'),
    (3, 'C1'),
    (4, 'C2');
GO

-- 4. ALTER TABLE 安全演进示例（K076）：在不丢失原有 P1=5 箱数据的前提下增加产地列（为 E10 铺垫）
ALTER TABLE dbo.Product
ADD Origin NVARCHAR(40) NOT NULL
    CONSTRAINT DF_Product_Origin DEFAULT (N'湖南黔阳');
GO

-- 5. 核查起始数据与计算列结果
SELECT ProductID, ProductName, UnitPrice, Stock, InventoryValue, Origin
FROM dbo.Product;

SELECT CustomerID, CustomerName, Phone
FROM dbo.Customer
ORDER BY CustomerID;

SELECT OrderID, CustomerID, ProductID, Quantity, OrderStatus
FROM dbo.Orders
ORDER BY OrderID;
-- 预期基线：Product 1 行（P1 库存 5，InventoryValue=190.00，Origin=湖南黔阳）；
--          Customer 2 行（C1、C2）；Orders 4 行（1..4 分别归属 C1、C2、C1、C2）。
GO
