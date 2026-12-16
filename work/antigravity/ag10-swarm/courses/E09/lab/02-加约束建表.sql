-- ============================================================================
-- 【AG10 安全加固标准头】课次：E09 | 脚本：02-加约束建表.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：1) 已新建空个人练习库（如 XN_E09_<学号末四位> 或 XiangNong_Stage*）；2) 无未提交事务与隐式事务；3) 目标库无已有用户表/视图。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：写入归属扩展属性 XN_LabLesson=E09，成功建立本课实验基线表与合成数据，严禁默认 DROP TABLE/DROP DATABASE。
-- 停止条件：命中系统库(DB_ID<=4)、受保护五库(XiangNong_Lab*/XN24_01)、非白名单库名、未提交事务、已有非本实验对象/归属不明或重复初始化时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 初始化脚本严格归属守卫（严禁默认 DROP TABLE / DROP DATABASE）】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E09';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E09 初始化脚本！恢复方法：请先在 SSMS 执行 USE XN_E09_<学号末四位>;（若尚未建库请先 CREATE DATABASE XN_E09_<学号末四位>;）后再重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
BEGIN
    RAISERROR(N'【安全守卫拦截-02】检测到未提交事务或隐式事务，请先执行 ROLLBACK TRANSACTION; 后重试！', 16, 1);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E09_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped = 0)
   OR EXISTS (SELECT 1 FROM sys.views WHERE is_ms_shipped = 0)
BEGIN
    IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
    BEGIN
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非 E09 实验对象或归属不明（登记归属：%s），严禁删表或覆盖，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 E09 初始化。默认禁止 DROP TABLE 暴力重建；如需重跑，请直接运行后续实操脚本或新建干净个人练习库。', 16, 1, @CurrentDB);
        SET NOEXEC ON;
        RETURN;
    END;
END;

IF @LabLesson IS NOT NULL AND @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-06】当前库（%s）已登记为其他课次（%s），非 E09 专属库，已安全停止！', 16, 1, @CurrentDB, @LabLesson);
    SET NOEXEC ON;
    RETURN;
END;

IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = N'E09';
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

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

-- [AG10 安全加固] 已禁止自动切换 master 并删库；请先手动 CREATE DATABASE XN_E09_<学号> 并 USE 该库

-- 0. 清理旧的个人练习库（K070 / K073）
-- [AG10 安全加固] 已移除默认 DROP DATABASE 语句，改由顶部四道防线归属守卫保障空库初始化与防误删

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
-- [建库参考语法，首次建库时在独立窗口手动执行]: CREATE DATABASE XN_E09_<学号末四位>;

-- 1.1 修改数据库示例（K072 ALTER DATABASE）：演示追加只读/扩展示例或修改恢复模式（教学参考，不破坏默认配置）
ALTER DATABASE XiangNong_E09_Guarded
SET RECOVERY SIMPLE;
GO

-- [切库提示]: 请在运行前确认左上角已选中你的个人练习库 XN_E09_<学号末四位>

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

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
