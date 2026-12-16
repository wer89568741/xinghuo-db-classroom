-- ============================================================================
-- 【AG10 安全加固标准头】课次：E16 | 脚本：01-初始化七表与E16单表样本.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：1) 已新建空个人练习库（如 XN_E16_<学号末四位> 或 XiangNong_Stage*）；2) 无未提交事务与隐式事务；3) 目标库无已有用户表/视图。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：写入归属扩展属性 XN_LabLesson=E16，成功建立本课实验基线表与合成数据，严禁默认 DROP TABLE/DROP DATABASE。
-- 停止条件：命中系统库(DB_ID<=4)、受保护五库(XiangNong_Lab*/XN24_01)、非白名单库名、未提交事务、已有非本实验对象/归属不明或重复初始化时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 初始化脚本严格归属守卫（严禁默认 DROP TABLE / DROP DATABASE）】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E16';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E16 初始化脚本！恢复方法：请先在 SSMS 执行 USE XN_E16_<学号末四位>;（若尚未建库请先 CREATE DATABASE XN_E16_<学号末四位>;）后再重试。', 16, 1, @CurrentDB);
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
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E16_<学号末四位>;。', 16, 1, @CurrentDB);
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
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非 E16 实验对象或归属不明（登记归属：%s），严禁删表或覆盖，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 E16 初始化。默认禁止 DROP TABLE 暴力重建；如需重跑，请直接运行后续实操脚本或新建干净个人练习库。', 16, 1, @CurrentDB);
        SET NOEXEC ON;
        RETURN;
    END;
END;

IF @LabLesson IS NOT NULL AND @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-06】当前库（%s）已登记为其他课次（%s），非 E16 专属库，已安全停止！', 16, 1, @CurrentDB, @LabLesson);
    SET NOEXEC ON;
    RETURN;
END;

IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = N'E16';
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

-- =============================================================================
-- 星火数科 · 湘农鲜达（AG09）第 16 课《实验四 · 简单查询》独立机房练习库初始化脚本
-- 目标练习库：XiangNong_Stage5_E16Lab（独立练习库，严禁连接或触碰受保护五库）
-- 验证口径：【静态语法核对】【尚待机房验证】（离线算术与 SQLite 方言等价实算见 tests/verify-e16.mjs）
-- 重复执行策略：支持在独立练习库内先清理子表再重建并写入标准基线（3 社、6 商品、8 订单）
-- =============================================================================

-- [建库参考语法，首次建库时手动执行]: CREATE DATABASE XN_E16_<学号末四位>;

-- [切库提示]: 请先在个人练习库（如 XN_E16_<学号末四位> 或 XiangNong_Stage5_E16Lab）中执行

-- 按外键依赖逆序清理旧练习表，保证可重复执行
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
-- [AG10 安全加固] 已移除默认暴力 DROP 语句（由顶部四道防线防误删与防覆盖）
GO

-- 1. 合作社表（签约全集 3 家）
CREATE TABLE dbo.Cooperative (
    CoopID        VARCHAR(10)   NOT NULL PRIMARY KEY,
    CoopName      NVARCHAR(40)  NOT NULL,
    County        NVARCHAR(20)  NOT NULL,
    ContactPhone  VARCHAR(15)   NOT NULL
);

-- 2. 商品分类表
CREATE TABLE dbo.Category (
    CategoryID    VARCHAR(10)   NOT NULL PRIMARY KEY,
    CategoryName  NVARCHAR(20)  NOT NULL UNIQUE
);

-- 3. 商品表（6 款合成商品，其中 P5、P6 的 Origin 为 NULL，P6 库存为 0）
CREATE TABLE dbo.Product (
    ProductID     VARCHAR(10)    NOT NULL PRIMARY KEY,
    ProductName   NVARCHAR(50)   NOT NULL,
    CoopID        VARCHAR(10)    NOT NULL REFERENCES dbo.Cooperative(CoopID),
    CategoryID    VARCHAR(10)    NOT NULL REFERENCES dbo.Category(CategoryID),
    Origin        NVARCHAR(20)   NULL,
    Price         DECIMAL(10,2)  NOT NULL CONSTRAINT CK_E16_Product_Price CHECK (Price > 0),
    Stock         INT            NOT NULL CONSTRAINT CK_E16_Product_Stock CHECK (Stock >= 0)
);

-- 4. 顾客表（合成脱敏顾客）
CREATE TABLE dbo.Customer (
    CustomerID    VARCHAR(10)   NOT NULL PRIMARY KEY,
    CustomerName  NVARCHAR(20)  NOT NULL,
    Phone         VARCHAR(15)   NOT NULL,
    City          NVARCHAR(20)  NOT NULL
);

-- 5. 订单表（8 笔合成订单：含 10 月已支付 4 笔、10 月异常 3 笔、9 月跨月 1 笔；O1604/O1606 备注为 NULL）
CREATE TABLE dbo.Orders (
    OrderID       VARCHAR(20)    NOT NULL PRIMARY KEY,
    CustomerID    VARCHAR(10)    NOT NULL REFERENCES dbo.Customer(CustomerID),
    CoopID        VARCHAR(10)    NOT NULL REFERENCES dbo.Cooperative(CoopID),
    OrderDate     DATE           NOT NULL,
    OrderAmount   DECIMAL(10,2)  NOT NULL CONSTRAINT CK_E16_Orders_Amount CHECK (OrderAmount > 0),
    Status        NVARCHAR(10)   NOT NULL CONSTRAINT CK_E16_Orders_Status CHECK (Status IN (N'待支付', N'已支付', N'已取消', N'已退款')),
    DispatchNote  NVARCHAR(60)   NULL
);

-- 6. 订单明细表（保持七表规范化完整结构，供后续 E17–E23 衔接）
CREATE TABLE dbo.OrderItem (
    OrderID       VARCHAR(20)    NOT NULL REFERENCES dbo.Orders(OrderID),
    ProductID     VARCHAR(10)    NOT NULL REFERENCES dbo.Product(ProductID),
    Quantity      INT            NOT NULL CONSTRAINT CK_E16_OrderItem_Qty CHECK (Quantity > 0),
    UnitPrice     DECIMAL(10,2)  NOT NULL CONSTRAINT CK_E16_OrderItem_Price CHECK (UnitPrice > 0),
    CONSTRAINT PK_E16_OrderItem PRIMARY KEY (OrderID, ProductID)
);

-- 7. 结算日志表（保持七表规范化完整结构）
CREATE TABLE dbo.SettlementLog (
    LogID         INT            IDENTITY(1,1) PRIMARY KEY,
    OrderID       VARCHAR(20)    NOT NULL REFERENCES dbo.Orders(OrderID),
    CoopID        VARCHAR(10)    NOT NULL REFERENCES dbo.Cooperative(CoopID),
    LogType       NVARCHAR(10)   NOT NULL,
    Amount        DECIMAL(10,2)  NOT NULL,
    LoggedAt      DATETIME2(0)   NOT NULL
);
GO

-- 初始化合成教学数据（脱敏虚拟电话与化名）
INSERT INTO dbo.Cooperative (CoopID, CoopName, County, ContactPhone) VALUES
('COOP_A', N'桥头合作社', N'黔阳县', '0745-0000001'),
('COOP_B', N'青溪合作社', N'麻阳县', '0745-0000002'),
('COOP_C', N'山南合作社', N'通道县', '0745-0000003');

INSERT INTO dbo.Category (CategoryID, CategoryName) VALUES
('FR', N'鲜果'),
('DR', N'果干');

INSERT INTO dbo.Product (ProductID, ProductName, CoopID, CategoryID, Origin, Price, Stock) VALUES
('P1', N'黔阳冰糖橙',     'COOP_A', 'FR', N'黔阳', 50.00, 40),
('P2', N'麻阳冰糖橙礼盒', 'COOP_B', 'FR', N'麻阳', 80.00, 25),
('P3', N'湘西高山猕猴桃', 'COOP_B', 'FR', N'永顺', 40.00, 60),
('P4', N'山南生态蜜柚',   'COOP_C', 'FR', N'通道', 60.00, 30),
('P5', N'黔阳脐橙尝鲜装', 'COOP_A', 'FR', NULL,    50.00, 15),
('P6', N'湘南红心橙干',   'COOP_A', 'DR', NULL,    35.00,  0);

INSERT INTO dbo.Customer (CustomerID, CustomerName, Phone, City) VALUES
('C1', N'陈明远', '00000000001', N'长沙市'),
('C2', N'陈志强', '00000000002', N'株洲市'),
('C3', N'李梅',   '00000000003', N'湘潭市');

INSERT INTO dbo.Orders (OrderID, CustomerID, CoopID, OrderDate, OrderAmount, Status, DispatchNote) VALUES
('O1601', 'C1', 'COOP_A', '2026-10-03',  60.00, N'已支付', N'已出库'),
('O1602', 'C2', 'COOP_A', '2026-10-08',  40.00, N'已支付', N'已出库'),
('O1603', 'C1', 'COOP_B', '2026-10-10', 120.00, N'已支付', N'已出库'),
('O1604', 'C3', 'COOP_B', '2026-10-14',  80.00, N'已支付', NULL),
('O1605', 'C2', 'COOP_C', '2026-10-19',  60.00, N'已取消', N'客户取消'),
('O1606', 'C3', 'COOP_A', '2026-10-21', 150.00, N'待支付', NULL),
('O1607', 'C1', 'COOP_B', '2026-10-25',  50.00, N'已退款', N'售后退回'),
('O1608', 'C2', 'COOP_A', '2026-09-28',  90.00, N'已支付', N'上月已结');

INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
('O1601', 'P1', 1, 60.00),
('O1602', 'P5', 1, 40.00),
('O1603', 'P3', 3, 40.00),
('O1604', 'P2', 1, 80.00),
('O1605', 'P4', 1, 60.00),
('O1606', 'P1', 3, 50.00),
('O1607', 'P3', 1, 50.00),
('O1608', 'P1', 2, 45.00);

INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES
('O1601', 'COOP_A', N'成交',  60.00, '2026-10-03 10:15:00'),
('O1602', 'COOP_A', N'成交',  40.00, '2026-10-08 14:20:00'),
('O1603', 'COOP_B', N'成交', 120.00, '2026-10-10 09:40:00'),
('O1604', 'COOP_B', N'成交',  80.00, '2026-10-14 16:05:00'),
('O1608', 'COOP_A', N'成交',  90.00, '2026-09-28 11:00:00');
GO

-- 初始化自检（确认 3 社 / 6 商品 / 8 订单）
SELECT
    (SELECT COUNT(*) FROM dbo.Cooperative) AS CoopCount,
    (SELECT COUNT(*) FROM dbo.Product)     AS ProductCount,
    (SELECT COUNT(*) FROM dbo.Orders)      AS OrderCount;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
