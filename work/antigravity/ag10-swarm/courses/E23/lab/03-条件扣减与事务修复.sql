-- ============================================================================
-- 【AG10 安全加固标准头】课次：E23 | 脚本：03-条件扣减与事务修复.sql
-- 发放对象：【仅教师演示（严禁放入学生包）】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E23_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E23 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E23 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E23';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E23 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E23_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E23_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E23 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E23_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- ============================================================================
-- 第 23 课《事务与并发控制》（最后一箱冰糖橙 · 工单 T09）
-- 文件：03-条件扣减与事务修复.sql（教师演示与机房复测脚本，严禁放入 student/）
-- 验证口径：静态语法核对 / 尚待机房验证
-- 核心要点：将判断与扣减合并为一条原子条件 UPDATE，并紧随其后检查 @@ROWCOUNT
-- ============================================================================

-- ============================================================================
-- 准备复位（切回独立测试副本标准起点：P1 库存 = 1，清理测试抢购单）
-- ============================================================================
/*
-- [归属校验已由顶部四道防线统一接管，同时兼容 XiangNong_Stage5_E2*Lab 与 XN_E2*_*]

DELETE FROM dbo.SettlementLog WHERE OrderID IN ('O23002', 'O23003');
DELETE FROM dbo.OrderItem     WHERE OrderID IN ('O23002', 'O23003');
DELETE FROM dbo.Orders        WHERE OrderID IN ('O23002', 'O23003');
UPDATE dbo.Product SET Stock = 1 WHERE ProductID = 'P1';
*/

-- ============================================================================
-- 方案一（推荐）：显式事务 + 原子条件扣减 + @@ROWCOUNT 判定
-- 【窗口 A（会话 S1）】先执行到 COMMIT 之前停住；再在【窗口 B（会话 S2）】执行同一套逻辑观察等待
-- ============================================================================
/*
-- ===== 窗口 A（会话 S1：顾客 C1 抢购 1 箱 P1）=====
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @Qty INT = 1, @Affected INT = 0, @Notice NVARCHAR(40) = N'未发送';

BEGIN TRY
    BEGIN TRANSACTION;

    UPDATE dbo.Product
    SET Stock = Stock - @Qty
    WHERE ProductID = 'P1'
      AND Stock >= @Qty;

    -- 必须紧跟 UPDATE 立即捕获受影响行数
    SET @Affected = @@ROWCOUNT;

    IF @Affected = 1
    BEGIN
        INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
        VALUES ('O23002', 'C1', SYSDATETIME(), N'已支付');

        INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice)
        VALUES ('O23002', 'P1', @Qty, 59.00);

        INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt)
        VALUES ('O23002', 'COOP_A', N'成交', 59.00 * @Qty, SYSDATETIME());

        -- 演示锁等待时可在此处暂停（或用 WAITFOR DELAY '00:00:06'），再去窗口 B 执行！
        COMMIT TRANSACTION;
        SET @Notice = N'已发送：抢购成功（仅在 COMMIT 后）';
    END
    ELSE
    BEGIN
        ROLLBACK TRANSACTION;
        SET @Notice = N'已售罄：未生成订单';
    END

    SELECT N'会话 S1' AS 会话, @Affected AS RowCountAffected, @Notice AS 通知结果;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
*/

/*
-- ===== 窗口 B（会话 S2：顾客 C2 同秒抢购 1 箱 P1）=====
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @Qty INT = 1, @Affected INT = 0, @Notice NVARCHAR(40) = N'未发送';

BEGIN TRY
    BEGIN TRANSACTION;

    -- 当 S1 尚未提交时，此 UPDATE 会阻塞等待 S1 释放 P1 的排他锁；
    -- S1 提交后，SQL Server 重新读取最新已提交的 Stock = 0，WHERE Stock >= 1 不成立，@@ROWCOUNT = 0！
    UPDATE dbo.Product
    SET Stock = Stock - @Qty
    WHERE ProductID = 'P1'
      AND Stock >= @Qty;

    SET @Affected = @@ROWCOUNT;

    IF @Affected = 1
    BEGIN
        INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
        VALUES ('O23003', 'C2', SYSDATETIME(), N'已支付');

        INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice)
        VALUES ('O23003', 'P1', @Qty, 59.00);

        INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt)
        VALUES ('O23003', 'COOP_A', N'成交', 59.00 * @Qty, SYSDATETIME());

        COMMIT TRANSACTION;
        SET @Notice = N'已发送：抢购成功（仅在 COMMIT 后）';
    END
    ELSE
    BEGIN
        ROLLBACK TRANSACTION;
        SET @Notice = N'已售罄：未生成订单';
    END

    SELECT N'会话 S2' AS 会话, @Affected AS RowCountAffected, @Notice AS 通知结果;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
*/

-- ============================================================================
-- 方案二（对照）：先锁后读 WITH (UPDLOCK, ROWLOCK)
-- 适用场景：扣减库存前还需读取商品状态、限购标记等多列做复杂判断
-- ============================================================================
/*
BEGIN TRANSACTION;
DECLARE @CurrentStock INT;
SELECT @CurrentStock = Stock
FROM dbo.Product WITH (UPDLOCK, ROWLOCK)
WHERE ProductID = 'P1';

IF @CurrentStock >= 1
BEGIN
    UPDATE dbo.Product SET Stock = Stock - 1 WHERE ProductID = 'P1';
    -- 接着插入 Orders / OrderItem / SettlementLog
    COMMIT TRANSACTION;
END
ELSE
BEGIN
    ROLLBACK TRANSACTION;
END
*/

-- ============================================================================
-- 修复后三证核查查询（任一窗口执行）
-- ============================================================================
SELECT
    p.ProductID,
    p.Stock AS 剩余库存_预期0,
    (SELECT COUNT(*) FROM dbo.OrderItem oi
     JOIN dbo.Orders o ON o.OrderID = oi.OrderID
     WHERE oi.ProductID = 'P1' AND o.Status = N'已支付') AS 成功订单数_预期1,
    (SELECT COUNT(*) FROM dbo.SettlementLog sl
     JOIN dbo.OrderItem oi ON oi.OrderID = sl.OrderID
     WHERE oi.ProductID = 'P1' AND sl.LogType = N'成交') AS 成交结算流水数_预期1
FROM dbo.Product AS p
WHERE p.ProductID = 'P1';

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
