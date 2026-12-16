-- ============================================================================
-- 【AG10 安全加固标准头】课次：E14 | 脚本：01-七表定稿与回连校验.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：1) 已新建空个人练习库（如 XN_E14_<学号末四位> 或 XiangNong_Stage*）；2) 无未提交事务与隐式事务；3) 目标库无已有用户表/视图。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：写入归属扩展属性 XN_LabLesson=E14，成功建立本课实验基线表与合成数据，严禁默认 DROP TABLE/DROP DATABASE。
-- 停止条件：命中系统库(DB_ID<=4)、受保护五库(XiangNong_Lab*/XN24_01)、非白名单库名、未提交事务、已有非本实验对象/归属不明或重复初始化时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 初始化脚本严格归属守卫（严禁默认 DROP TABLE / DROP DATABASE）】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E14';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E14 初始化脚本！恢复方法：请先在 SSMS 执行 USE XN_E14_<学号末四位>;（若尚未建库请先 CREATE DATABASE XN_E14_<学号末四位>;）后再重试。', 16, 1, @CurrentDB);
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
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E14_<学号末四位>;。', 16, 1, @CurrentDB);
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
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非 E14 实验对象或归属不明（登记归属：%s），严禁删表或覆盖，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 E14 初始化。默认禁止 DROP TABLE 暴力重建；如需重跑，请直接运行后续实操脚本或新建干净个人练习库。', 16, 1, @CurrentDB);
        SET NOEXEC ON;
        RETURN;
    END;
END;

IF @LabLesson IS NOT NULL AND @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-06】当前库（%s）已登记为其他课次（%s），非 E14 专属库，已安全停止！', 16, 1, @CurrentDB, @LabLesson);
    SET NOEXEC ON;
    RETURN;
END;

IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = N'E14';
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

/* ============================================================================
 * E14《模式分解 · 拆散容易，拼回来呢》完整七表定稿与无损回连校验脚本（SQL Server T-SQL）
 * 验证口径：【静态语法核对】+【尚待机房验证】
 * 安全红线：仅允许在独立练习库 XiangNong_Stage4_E14Lab 执行！
 *           严禁连接或修改受保护的五座教学实例库（XiangNong_Lab* / XN24_01）！
 * 隐私声明：全部数据为脱敏合成教学样例。
 * ============================================================================ */

IF DB_ID(N'XiangNong_Stage4_E14Lab') IS NULL
BEGIN
    CREATE DATABASE XiangNong_Stage4_E14Lab;
END
GO

USE XiangNong_Stage4_E14Lab;
GO

/* 按外键依赖逆序清理旧测试表，确保重复执行幂等 */
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
GO

/* 1. 合作社表（守住 CoopID -> CoopName, County, ContactPhone） */
CREATE TABLE dbo.Cooperative (
    CoopID       VARCHAR(10)  NOT NULL PRIMARY KEY,
    CoopName     NVARCHAR(40) NOT NULL,
    County       NVARCHAR(20) NOT NULL,
    ContactPhone VARCHAR(15)  NOT NULL
);

/* 2. 商品分类表（守住 CategoryID -> CategoryName） */
CREATE TABLE dbo.Category (
    CategoryID   VARCHAR(10)  NOT NULL PRIMARY KEY,
    CategoryName NVARCHAR(20) NOT NULL UNIQUE
);

/* 3. 商品表（守住 ProductID -> ProductName, CoopID, CategoryID, Origin, Price, Stock） */
CREATE TABLE dbo.Product (
    ProductID   VARCHAR(10)    NOT NULL PRIMARY KEY,
    ProductName NVARCHAR(50)   NOT NULL,
    CoopID      VARCHAR(10)    NOT NULL CONSTRAINT FK_Product_Coop     FOREIGN KEY REFERENCES dbo.Cooperative(CoopID),
    CategoryID  VARCHAR(10)    NOT NULL CONSTRAINT FK_Product_Category FOREIGN KEY REFERENCES dbo.Category(CategoryID),
    Origin      NVARCHAR(20)   NULL,
    Price       DECIMAL(10, 2) NOT NULL CONSTRAINT CK_Product_Price    CHECK (Price > 0),
    Stock       INT            NOT NULL CONSTRAINT CK_Product_Stock    CHECK (Stock >= 0)
);

/* 4. 顾客表（守住 CustomerID -> Name, Phone, Address, City） */
CREATE TABLE dbo.Customer (
    CustomerID VARCHAR(10)  NOT NULL PRIMARY KEY,
    Name       NVARCHAR(20) NOT NULL,
    Phone      VARCHAR(15)  NOT NULL,
    Address    NVARCHAR(80) NOT NULL,
    City       NVARCHAR(20) NOT NULL
);

/* 5. 订单表（守住 OrderID -> CustomerID, OrderTime, Status） */
CREATE TABLE dbo.Orders (
    OrderID    VARCHAR(20)  NOT NULL PRIMARY KEY,
    CustomerID VARCHAR(10)  NOT NULL CONSTRAINT FK_Orders_Customer FOREIGN KEY REFERENCES dbo.Customer(CustomerID),
    OrderTime  DATETIME2(3) NOT NULL,
    Status     NVARCHAR(10) NOT NULL CONSTRAINT CK_Orders_Status
               CHECK (Status IN (N'待支付', N'已支付', N'已发货', N'已完成', N'已取消', N'已退款'))
);

/* 6. 订单明细表（守住原宽表候选码 (OrderID, ProductID) -> Quantity, UnitPrice） */
CREATE TABLE dbo.OrderItem (
    OrderID   VARCHAR(20)    NOT NULL CONSTRAINT FK_OrderItem_Orders  FOREIGN KEY REFERENCES dbo.Orders(OrderID),
    ProductID VARCHAR(10)    NOT NULL CONSTRAINT FK_OrderItem_Product FOREIGN KEY REFERENCES dbo.Product(ProductID),
    Quantity  INT            NOT NULL CONSTRAINT CK_OrderItem_Qty     CHECK (Quantity > 0),
    UnitPrice DECIMAL(10, 2) NOT NULL CONSTRAINT CK_OrderItem_Price   CHECK (UnitPrice > 0),
    CONSTRAINT PK_OrderItem PRIMARY KEY (OrderID, ProductID)
);

/* 7. 结算日志表（分社对账凭据，与 O1401 历史成交总额 149.00 元严格闭环） */
CREATE TABLE dbo.SettlementLog (
    LogID    INT IDENTITY(1, 1) NOT NULL PRIMARY KEY,
    OrderID  VARCHAR(20)        NOT NULL CONSTRAINT FK_Settlement_Orders FOREIGN KEY REFERENCES dbo.Orders(OrderID),
    CoopID   VARCHAR(10)        NOT NULL CONSTRAINT FK_Settlement_Coop   FOREIGN KEY REFERENCES dbo.Cooperative(CoopID),
    LogType  NVARCHAR(10)       NOT NULL CONSTRAINT DF_Settlement_Type   DEFAULT N'成交'
             CONSTRAINT CK_Settlement_Type CHECK (LogType IN (N'成交', N'退款冲回')),
    Amount   DECIMAL(10, 2)     NOT NULL,
    LoggedAt DATETIME2(3)       NOT NULL,
    CONSTRAINT UQ_Settlement_Order_Coop_Type UNIQUE (OrderID, CoopID, LogType)
);
GO

/* 写入脱敏合成校验样本 */
INSERT INTO dbo.Cooperative (CoopID, CoopName, County, ContactPhone) VALUES
    ('COOP_A', N'桥头合作社', N'黔阳县', '0745-0000001'),
    ('COOP_B', N'青溪合作社', N'麻阳县', '0745-0000002'),
    ('COOP_C', N'山南合作社', N'通道县', '0745-0000003');

INSERT INTO dbo.Category (CategoryID, CategoryName) VALUES
    ('FR', N'鲜果'),
    ('TE', N'茶叶'),
    ('ME', N'生鲜肉品');

INSERT INTO dbo.Product (ProductID, ProductName, CoopID, CategoryID, Origin, Price, Stock) VALUES
    ('P1', N'黔阳冰糖橙', 'COOP_A', 'FR', N'黔阳', 59.00, 40),
    ('P2', N'湘西猕猴桃', 'COOP_B', 'FR', N'麻阳', 39.00, 60),
    ('P3', N'安化黑茶',   'COOP_C', 'TE', N'通道', 88.00, 20),
    ('P4', N'宁乡花猪肉', 'COOP_B', 'ME', N'麻阳', 68.00, 35);

INSERT INTO dbo.Customer (CustomerID, Name, Phone, Address, City) VALUES
    ('C1', N'陈明远', '00000000001', N'麓山路 18 号', N'长沙市'),
    ('C2', N'陈志强', '00000000002', N'芙蓉路 28 号', N'株洲市'),
    ('C3', N'李梅',   '00000000003', N'样例路 3 号',  N'湘潭市');

INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES
    ('O1401', 'C1', '2026-10-08T10:00:00', N'已支付'),
    ('O1402', 'C2', '2026-10-09T11:30:00', N'已支付');

INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
    ('O1401', 'P1', 2, 55.00),
    ('O1401', 'P2', 1, 39.00),
    ('O1402', 'P3', 1, 88.00);

INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES
    ('O1401', 'COOP_A', N'成交', 110.00, '2026-10-08T10:00:00'),
    ('O1401', 'COOP_B', N'成交',  39.00, '2026-10-08T10:00:00'),
    ('O1402', 'COOP_C', N'成交',  88.00, '2026-10-09T11:30:00');
GO

/* 回连检验 1：七表自然连接还原原始订单明细，对比历史成交价（149.00）与误用现价（157.00） */
SELECT
    o.OrderID,
    c.Name AS CustomerName,
    oi.ProductID,
    p.ProductName,
    cat.CategoryName,
    coop.CoopName,
    oi.Quantity,
    oi.UnitPrice                        AS HistoricalUnitPrice,
    p.Price                             AS CurrentCatalogPrice,
    oi.Quantity * oi.UnitPrice          AS HistoricalLineAmount,
    oi.Quantity * p.Price               AS WrongCurrentPriceLineAmount
FROM dbo.OrderItem AS oi
INNER JOIN dbo.Orders      AS o    ON o.OrderID = oi.OrderID
INNER JOIN dbo.Customer    AS c    ON c.CustomerID = o.CustomerID
INNER JOIN dbo.Product     AS p    ON p.ProductID = oi.ProductID
INNER JOIN dbo.Category    AS cat  ON cat.CategoryID = p.CategoryID
INNER JOIN dbo.Cooperative AS coop ON coop.CoopID = p.CoopID
ORDER BY o.OrderID, oi.ProductID;

/* 回连检验 2：核对 O1401 历史总额（149.00）与 SettlementLog 合计（149.00）一致 */
SELECT
    o.OrderID,
    SUM(oi.Quantity * oi.UnitPrice) AS HistoricalOrderTotal,
    SUM(oi.Quantity * p.Price)      AS WrongCurrentPriceTotal,
    (SELECT SUM(sl.Amount) FROM dbo.SettlementLog AS sl WHERE sl.OrderID = o.OrderID) AS SettlementLogTotal
FROM dbo.Orders AS o
INNER JOIN dbo.OrderItem AS oi ON oi.OrderID = o.OrderID
INNER JOIN dbo.Product   AS p  ON p.ProductID = oi.ProductID
GROUP BY o.OrderID
ORDER BY o.OrderID;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
