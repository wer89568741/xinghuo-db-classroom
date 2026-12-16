-- ============================================================================
-- 第 23 课《事务与并发控制》（最后一箱冰糖橙 · 工单 T09）
-- 文件：04-隔离级别对照演练.sql
-- 验证口径：静态语法核对 / 教学模拟对照 / 尚待机房验证
-- 起点设定：统一测试样本（P1 库存 = 5 箱，订单总数 = 4 单），与预览器完全同口径
-- ============================================================================

-- ============================================================================
-- 准备起点（在窗口 A 执行，重置隔离级别演练样本）
-- ============================================================================
/*
IF DB_NAME() <> N'XiangNong_Stage5_E23Lab'
    THROW 52320, N'请切换到独立练习库 XiangNong_Stage5_E23Lab！', 1;

UPDATE dbo.Product SET Stock = 5 WHERE ProductID = 'P1';
-- 确保 Orders 表中用于演示的新增测试单先清理干净
DELETE FROM dbo.Orders WHERE OrderID IN ('O23901', 'O23902');
SELECT (SELECT Stock FROM dbo.Product WHERE ProductID = 'P1') AS P1起始库存,
       (SELECT COUNT(*) FROM dbo.Orders) AS 当前订单总数;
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
-- 实验组 3：验证幻读（REPEATABLE READ vs SERIALIZABLE）
-- ============================================================================
/*
-- 【窗口 B】开启事务（先后分别尝试 REPEATABLE READ 与 SERIALIZABLE）：
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ; -- 第二轮换为 SERIALIZABLE
BEGIN TRANSACTION;
SELECT COUNT(*) AS B第1次数订单 FROM dbo.Orders WHERE OrderID >= 'O23000';

-- 【窗口 A】在相同范围内插入新订单并提交：
--   - 当窗口 B 为 REPEATABLE READ 时：窗口 A 插入成功，B 第 2 次计数多出 1 行（幻读！）
--   - 当窗口 B 为 SERIALIZABLE 时：窗口 B 持有范围锁，窗口 A 插入被阻塞直至 B 结束，B 两次计数一致！
INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
VALUES ('O23901', 'C1', SYSDATETIME(), N'已支付');

-- 【窗口 B】同一事务内第 2 次统计并结束：
SELECT COUNT(*) AS B第2次数订单 FROM dbo.Orders WHERE OrderID >= 'O23000';
COMMIT TRANSACTION;
*/

-- 演练结束务必复位隔离级别回默认档位
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
SELECT N'隔离级别已恢复默认 READ COMMITTED' AS 状态确认;
