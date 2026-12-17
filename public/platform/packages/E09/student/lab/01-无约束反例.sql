-- ============================================================================
-- 【AG10 安全加固标准头】课次：E09 | 脚本：01-无约束反例.sql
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
-- [AG10 安全加固] 已禁止自动切换 master 并删库；请先手动 CREATE DATABASE XN_E09_<学号> 并 USE 该库

-- 1. 若旧练习副本已存在则安全重建（仅操作本人独立练习库，严禁触碰共享库）（K071 / K073）
-- [AG10 安全加固] 已移除默认 DROP DATABASE 语句，改由顶部四道防线归属守卫保障空库初始化与防误删

-- 2. 创建无业务约束反例副本库（机房实测时按实际磁盘权限调整 FILENAME 路径）
-- [建库参考语法，首次建库时在独立窗口手动执行]: CREATE DATABASE XN_E09_<学号末四位>;

-- [切库提示]: 请在运行前确认左上角已选中你的个人练习库 XN_E09_<学号末四位>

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

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
