-- ============================================================================
-- 课次与工单：E23《事务与并发控制》（最后一箱冰糖橙 · 工单 T09）
-- 脚本文件：04-隔离级别对照演练.sql（AG10-P1-007 统一并发起点与重置定稿）
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【教学模拟对照】【尚待机房验证】
-- 执行前提：1) 已在个人练习库（XN_E23_* / XiangNong_Stage5_E23Lab）运行 01-初始化七表并发起点.sql；
--           2) 已打开两个 SSMS 查询窗口（窗口 A 与窗口 B），均切换至同一个人练习库。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库
-- 预期结果：复位后严格保证 P1 库存 = 5 箱、起始订单 = 4 笔（O23001/O23011/O23012/O23013）；
--           实验组 1：READ UNCOMMITTED 读到未提交 4（脏读），READ COMMITTED 阻塞并最终读回 5；
--           实验组 2：READ COMMITTED 两次读到 5→4（不可重复读），REPEATABLE READ 保持 5→5；
--           实验组 3：REPEATABLE READ 两次计数 4 笔变 5 笔（幻读，插入 O23901），SERIALIZABLE 保持 4→4。
-- 停止条件：命中系统库、保护五库、非白名单库名或归属标记非 E23 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止。
-- ============================================================================

SET NOCOUNT ON;
GO

-- ============================================================================
-- 【四道防线 · 个人练习库归属校验】
-- ============================================================================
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
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E23 隔离级别演练！请先执行 USE XN_E23_<学号末四位>; 切换至个人练习库。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀，归属不明，已安全停止！请先执行 USE XN_E23_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E23 归属校验（登记归属：%s），请先在空个人练习库运行 01-初始化七表并发起点.sql！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- ============================================================================
-- 准备起点 / 安全复位（在窗口 A 取消注释执行：严格恢复为 P1 库存 = 5 箱、起始订单 = 4 笔）
-- 说明：仅按外键子→父顺序清理测试单并补齐 4 笔基线单，绝不使用 DROP TABLE！
-- ============================================================================
/*
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    -- 1. 清理非基线测试订单（含超卖测试单 O23002/O23003 与幻读测试单 O23901/O23902 等）
    DELETE FROM dbo.SettlementLog WHERE OrderID NOT IN ('O23001', 'O23011', 'O23012', 'O23013');
    DELETE FROM dbo.OrderItem     WHERE OrderID NOT IN ('O23001', 'O23011', 'O23012', 'O23013');
    DELETE FROM dbo.Orders        WHERE OrderID NOT IN ('O23001', 'O23011', 'O23012', 'O23013');

    -- 2. 补齐缺失的 4 笔基线起始订单（保证幂等恢复为精确 4 笔）
    IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 'O23001')
    BEGIN
        INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES ('O23001', 'C3', '2026-12-15T19:28:10.000', N'已支付');
        INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES ('O23001', 'P4', 2, 48.00);
        INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES ('O23001', 'COOP_C', N'成交', 96.00, '2026-12-15T19:28:10.500');
    END;
    IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 'O23011')
    BEGIN
        INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES ('O23011', 'C1', '2026-12-15T19:29:00.000', N'已支付');
        INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES ('O23011', 'P1', 1, 59.00);
        INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES ('O23011', 'COOP_A', N'成交', 59.00, '2026-12-15T19:29:00.500');
    END;
    IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 'O23012')
    BEGIN
        INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES ('O23012', 'C2', '2026-12-15T19:29:20.000', N'已支付');
        INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES ('O23012', 'P2', 1, 79.00);
        INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES ('O23012', 'COOP_B', N'成交', 79.00, '2026-12-15T19:29:20.500');
    END;
    IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = 'O23013')
    BEGIN
        INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status) VALUES ('O23013', 'C3', '2026-12-15T19:29:45.000', N'已支付');
        INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES ('O23013', 'P3', 2, 45.00);
        INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES ('O23013', 'COOP_B', N'成交', 90.00, '2026-12-15T19:29:45.500');
    END;

    -- 3. 恢复 P1 与 P2 库存为 5 箱
    UPDATE dbo.Product SET Stock = 5 WHERE ProductID IN ('P1', 'P2');

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

SELECT (SELECT Stock FROM dbo.Product WHERE ProductID = 'P1')                   AS P1起始库存_预期5,
       (SELECT COUNT(*) FROM dbo.Orders)                                        AS 当前订单总数_预期4,
       (SELECT COUNT(*) FROM dbo.Orders WHERE OrderID >= 'O23000')              AS 范围订单总数_预期4;
*/

-- ============================================================================
-- 实验组 1：验证脏读（READ UNCOMMITTED vs READ COMMITTED）
-- ============================================================================
/*
-- 【窗口 A（写事务）】改库存为 4 但暂不提交：
BEGIN TRANSACTION;
UPDATE dbo.Product SET Stock = 4 WHERE ProductID = 'P1';
-- 暂不执行 COMMIT 或 ROLLBACK！转去窗口 B 对比两档读取：

-- 【窗口 B（读事务 - 档位 1：READ UNCOMMITTED）】立刻读到未提交的 4（发生脏读！）
SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;
SELECT Stock AS 脏读结果_读到未提交4 FROM dbo.Product WHERE ProductID = 'P1';

-- 【窗口 B（读事务 - 档位 2：READ COMMITTED）】阻塞等待窗口 A 结束事务，杜绝脏读！
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
SELECT Stock AS 读已提交_等待A结束 FROM dbo.Product WHERE ProductID = 'P1';

-- 回到【窗口 A】执行 ROLLBACK TRANSACTION; 观察窗口 B 返回原值 5！
*/

-- ============================================================================
-- 实验组 2：验证不可重复读（READ COMMITTED vs REPEATABLE READ）
-- ============================================================================
/*
-- 【窗口 B】开启事务（先后分别尝试 READ COMMITTED 与 REPEATABLE READ）：
SET TRANSACTION ISOLATION LEVEL READ COMMITTED; -- 第二轮换为 REPEATABLE READ
BEGIN TRANSACTION;
SELECT Stock AS B第1次读库存 FROM dbo.Product WHERE ProductID = 'P1'; -- 读到 5

-- 【窗口 A】并发更新 P1 库存并提交：
--   - 当窗口 B 为 READ COMMITTED 时：窗口 A 立即成功提交（5 -> 4），B 第 2 次读变成 4（不可重复读！）
--   - 当窗口 B 为 REPEATABLE READ 时：窗口 A 被 B 持有的共享锁阻塞，直到 B 提交，B 第 2 次读仍为 5！
UPDATE dbo.Product SET Stock = 4 WHERE ProductID = 'P1';

-- 【窗口 B】同一事务内第 2 次读库存并结束：
SELECT Stock AS B第2次读库存 FROM dbo.Product WHERE ProductID = 'P1';
COMMIT TRANSACTION;
*/

-- ============================================================================
-- 实验组 3：验证幻读（REPEATABLE READ vs SERIALIZABLE：清晰观察 4 笔变 5 笔）
-- ============================================================================
/*
-- 【窗口 B】开启事务（先后分别尝试 REPEATABLE READ 与 SERIALIZABLE）：
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ; -- 第二轮换为 SERIALIZABLE
BEGIN TRANSACTION;
SELECT COUNT(*) AS B第1次数订单_预期4 FROM dbo.Orders WHERE OrderID >= 'O23000';

-- 【窗口 A】在相同范围内插入新订单 O23901 并提交：
--   - 当窗口 B 为 REPEATABLE READ 时：窗口 A 插入成功，B 第 2 次计数从 4 笔变为 5 笔（幻读！）
--   - 当窗口 B 为 SERIALIZABLE 时：窗口 B 持有范围锁，窗口 A 插入被阻塞直至 B 结束，B 两次计数均为 4 笔！
INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
VALUES ('O23901', 'C1', SYSDATETIME(), N'已支付');

-- 【窗口 B】同一事务内第 2 次统计并结束：
SELECT COUNT(*) AS B第2次数订单_幻读5或串行化4 FROM dbo.Orders WHERE OrderID >= 'O23000';
COMMIT TRANSACTION;
*/

-- 演练结束务必复位隔离级别回默认档位
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
SELECT N'隔离级别已恢复默认 READ COMMITTED' AS 状态确认,
       (SELECT Stock FROM dbo.Product WHERE ProductID = 'P1') AS P1当前库存,
       (SELECT COUNT(*) FROM dbo.Orders WHERE OrderID >= 'O23000') AS 当前范围订单数;
GO

SET NOEXEC OFF;
GO
