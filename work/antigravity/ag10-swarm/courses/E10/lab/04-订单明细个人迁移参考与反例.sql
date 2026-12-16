-- ============================================================================
-- 【AG10 安全加固标准头】课次：E10 | 脚本：04-订单明细个人迁移参考与反例.sql
-- 发放对象：【仅教师演示（严禁放入学生包）】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E10_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E10 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E10 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E10';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E10 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E10_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E10_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E10 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E10_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- E10《实验二 · 创建和管理数据库与表》｜ 04-订单明细个人迁移参考与反例.sql
-- 【教师专用参考解 · 严禁放入 student/ 学生分发包】
-- 验证口径：【静态语法核对】【沙盒实算（逻辑等价 SQLite 内存版）】【尚待机房验证】
-- 用途：供教师在收卷/讲评时对照审核学生末尾 15 分钟的 OrderItem 独立迁移设计。

SET NOCOUNT ON;

IF DB_ID() <= 4
    THROW 51010, N'请先切换到个人练习库。', 1;

-- 1. 建订单明细表（复合主键防同单重复商品行；双外键守订单与商品存在性；CHECK 守购买量严格 > 0）
IF OBJECT_ID(N'dbo.OrderItem', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrderItem (
        OrderID   INT         NOT NULL,
        ProductID VARCHAR(10) NOT NULL,
        Quantity  INT         NOT NULL,
        CONSTRAINT PK_OrderItem PRIMARY KEY (OrderID, ProductID),
        CONSTRAINT FK_OrderItem_Orders  FOREIGN KEY (OrderID)   REFERENCES dbo.Orders (OrderID),
        CONSTRAINT FK_OrderItem_Product FOREIGN KEY (ProductID) REFERENCES dbo.Product (ProductID),
        CONSTRAINT CK_OrderItem_Qty_Positive CHECK (Quantity > 0)
    );
END;

-- 2. 合法对照写入：(OrderID=1, ProductID='P1', Quantity=2) 应成功
IF NOT EXISTS (SELECT 1 FROM dbo.OrderItem WHERE OrderID = 1 AND ProductID = 'P1')
    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity) VALUES (1, 'P1', 2);

-- 3. 反例一：购买数量为 0 -> 预期被 CK_OrderItem_Qty_Positive 拒绝（错误号 547）
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity) VALUES (2, 'P1', 0);
    ROLLBACK TRANSACTION;
    PRINT N'[异常] 购买数量为 0 竟然写入成功，请核查是否误写成 Quantity >= 0！';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    PRINT N'[预期拒绝 Quantity=0] 错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10)) + N' | ' + ERROR_MESSAGE();
END CATCH;

-- 4. 反例二：商品编号 P999 不存在 -> 预期被 FK_OrderItem_Product 拒绝（错误号 547）
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity) VALUES (2, 'P999', 1);
    ROLLBACK TRANSACTION;
    PRINT N'[异常] 不存在商品 P999 竟然写入成功，请核查外键约束！';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    PRINT N'[预期拒绝 P999] 错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10)) + N' | ' + ERROR_MESSAGE();
END CATCH;

-- 5. 回查明细表（预期仅 1 条合法记录：(1, 'P1', 2)）
SELECT OrderID, ProductID, Quantity FROM dbo.OrderItem ORDER BY OrderID, ProductID;

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
