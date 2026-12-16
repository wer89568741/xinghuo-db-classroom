/*
===============================================================================
课程：E09《建库、建表、完整性与数据操作》（工单 T04 / T05 · 第 5 周）
脚本：01-无约束反例.sql
目的：建立“缺少 CHECK 与外键约束”的试运行反例副本，复现苏瑾绕过前端页面
      直接写入负库存（-5）以及老周给陌生客户 C999 补单时的“脏数据入库”现象。
数据性质：100% 教学合成数据（与真实生产库及校内真实数据库完全隔离）。
验证口径标注：
  - 本 T-SQL 脚本已完成【静态语法核对】（SQL Server T-SQL 规范）；
  - 核心 DML 与约束对照逻辑已通过同构 SQLite 内存副本完成【沙盒实算】；
  - SQL Server 专属语句（CREATE DATABASE 文件定义、GO 批处理、NVARCHAR 等）
    当前状态为【尚待机房验证】，绝不冒充 SQL Server正式实测。
===============================================================================
*/

-- 0. 切换至 master，严禁在系统库（master/model/msdb/tempdb）中直接建业务表（K070）
USE master;
GO

-- 1. 若旧练习副本已存在则安全重建（仅操作本人独立练习库，严禁触碰共享库）（K071 / K073）
IF DB_ID(N'XiangNong_E09_Plain') IS NOT NULL
BEGIN
    ALTER DATABASE XiangNong_E09_Plain SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE XiangNong_E09_Plain;
END
GO

-- 2. 创建无业务约束反例副本库（机房实测时按实际磁盘权限调整 FILENAME 路径）
CREATE DATABASE XiangNong_E09_Plain;
GO

USE XiangNong_E09_Plain;
GO

-- 3. 建表：故意省略 Stock 的 CHECK 约束与 Orders.CustomerID 的 FOREIGN KEY 约束
--    仅保留最基本的主键与非空，以便单一变量对照（K074 / K157 / K162）
CREATE TABLE dbo.Product (
    ProductID   VARCHAR(16)   NOT NULL CONSTRAINT PK_Plain_Product PRIMARY KEY,
    ProductName NVARCHAR(60)  NOT NULL,
    Stock       INT           NOT NULL -- 反例点：未加 CHECK (Stock >= 0)
);
GO

CREATE TABLE dbo.Customer (
    CustomerID   VARCHAR(16)  NOT NULL CONSTRAINT PK_Plain_Customer PRIMARY KEY,
    CustomerName NVARCHAR(40) NOT NULL,
    Phone        VARCHAR(20)  NULL
);
GO

CREATE TABLE dbo.Orders (
    OrderID     INT           NOT NULL CONSTRAINT PK_Plain_Orders PRIMARY KEY,
    CustomerID  VARCHAR(16)   NOT NULL, -- 反例点：未加 FOREIGN KEY REFERENCES dbo.Customer
    OrderStatus NVARCHAR(16)  NOT NULL CONSTRAINT DF_Plain_Orders_Status DEFAULT (N'待确认')
);
GO

-- 4. 写入三表统一初始合成数据：Product 1 行（P1 库存 5）、Customer 2 行（C1/C2）、Orders 4 行（1..4）
INSERT INTO dbo.Product (ProductID, ProductName, Stock)
VALUES ('P1', N'黔阳冰糖橙', 5);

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

-- 5. 核对起始基线：P1=5，客户=2，订单=4，无主订单=0
SELECT N'起始基线' AS Stage,
       (SELECT Stock FROM dbo.Product WHERE ProductID = 'P1') AS P1_Stock,
       (SELECT COUNT(*) FROM dbo.Customer) AS CustomerCount,
       (SELECT COUNT(*) FROM dbo.Orders) AS OrderCount,
       (SELECT COUNT(*)
        FROM dbo.Orders o
        LEFT JOIN dbo.Customer c ON o.CustomerID = c.CustomerID
        WHERE c.CustomerID IS NULL) AS OrphanOrderCount;
GO

-- 6. 反例一：模拟苏瑾绕过前端页面，经仓库批量导入入口直接写入 -5 箱库存（K079 / K160）
--    预期现象：因为缺少 CHECK 约束，语句竟然执行成功（1 row affected），库存变成 -5！
UPDATE dbo.Product
SET Stock = -5
WHERE ProductID = 'P1';
GO

SELECT N'反例1_负库存入库后' AS Stage, ProductID, ProductName, Stock
FROM dbo.Product
WHERE ProductID = 'P1';
-- 预期回查：P1 | 黔阳冰糖橙 | -5（业务荒谬：仓库不可能搬出 -5 箱橙子）
GO

-- 7. 反例二：模拟老周给客户表里不存在的陌生客户 C999 补录第 5 单（K078 / K158）
--    预期现象：因为缺少外键约束，插入竟然执行成功（1 row affected），订单数变成 5，出现 1 条无主订单！
INSERT INTO dbo.Orders (OrderID, CustomerID)
VALUES (5, 'C999');
GO

SELECT N'反例2_无主订单入库后' AS Stage,
       o.OrderID,
       o.CustomerID,
       c.CustomerName,
       CASE WHEN c.CustomerID IS NULL THEN N'找不到对应客户（孤儿订单）' ELSE N'客户归属正常' END AS AuditResult
FROM dbo.Orders o
LEFT JOIN dbo.Customer c ON o.CustomerID = c.CustomerID
ORDER BY o.OrderID;
-- 预期回查：共 5 行，其中 OrderID = 5 的 CustomerID = 'C999'，CustomerName 为 NULL。
GO
