-- ============================================================================
-- 【AG10 安全加固标准头】课次：E23 | 脚本：02-双会话丢失修改复现.sql
-- 发放对象：【学生+教师】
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
-- 文件：02-双会话丢失修改复现.sql（反例脚本：先读后改导致超卖）
-- 验证口径：静态语法核对 / 教学模拟对照 / 尚待机房验证
-- 执行方式：在 SSMS 打开【窗口 A（会话 S1）】与【窗口 B（会话 S2）】，
--           均切换到 XiangNong_Stage5_E23Lab，按步骤编号 1→6 交错执行。
-- ============================================================================

-- ============================================================================
-- 准备复位（在窗口 A 执行，确保独立副本起点：P1 库存 = 1，无 P1 抢购单）
-- ============================================================================
/*
DELETE FROM dbo.SettlementLog WHERE OrderID IN ('O23002', 'O23003');
DELETE FROM dbo.OrderItem     WHERE OrderID IN ('O23002', 'O23003');
DELETE FROM dbo.Orders        WHERE OrderID IN ('O23002', 'O23003');
UPDATE dbo.Product SET Stock = 1 WHERE ProductID = 'P1';
SELECT ProductID, Stock FROM dbo.Product WHERE ProductID = 'P1';
*/

-- ============================================================================
-- 【步骤 1 · 窗口 A（会话 S1）】开启事务并先读取库存（预期读到 Stock = 1）
-- ============================================================================
/*
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
BEGIN TRANSACTION;
DECLARE @StockA INT;
SELECT @StockA = Stock FROM dbo.Product WHERE ProductID = 'P1';
SELECT N'会话 S1 读到的库存' AS 步骤说明, @StockA AS StockRead;
-- 注意：此时先不执行 UPDATE，转去窗口 B 执行步骤 2！
*/

-- ============================================================================
-- 【步骤 2 · 窗口 B（会话 S2）】同样先读取库存（READ COMMITTED 下读完即放 S 锁，也读到 1！）
-- ============================================================================
/*
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
BEGIN TRANSACTION;
DECLARE @StockB INT;
SELECT @StockB = Stock FROM dbo.Product WHERE ProductID = 'P1';
SELECT N'会话 S2 读到的库存' AS 步骤说明, @StockB AS StockRead;
-- 此时 S1、S2 各自拿到了旧快照 Stock = 1！转回窗口 A 执行步骤 3。
*/

-- ============================================================================
-- 【步骤 3 · 窗口 A（会话 S1）】按旧读数计算 1 - 1 = 0 写回并插单（先不提交）
-- ============================================================================
/*
UPDATE dbo.Product SET Stock = 0 WHERE ProductID = 'P1'; -- 模拟应用层 SET Stock = @StockA - 1
INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
VALUES ('O23002', 'C1', SYSDATETIME(), N'已支付');
INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice)
VALUES ('O23002', 'P1', 1, 59.00);
-- 此时 S1 持有 P1 排他锁（X 锁），尚未 COMMIT。转去窗口 B 执行步骤 4。
*/

-- ============================================================================
-- 【步骤 4 · 窗口 B（会话 S2）】按旧读数 1 - 1 = 0 尝试更新（观察被 S1 阻塞等待！）
-- ============================================================================
/*
UPDATE dbo.Product SET Stock = 0 WHERE ProductID = 'P1'; -- 此时窗口 B 将进入等待状态
INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
VALUES ('O23003', 'C2', SYSDATETIME(), N'已支付');
INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice)
VALUES ('O23003', 'P1', 1, 59.00);
COMMIT TRANSACTION;
-- 窗口 B 处于等待态，请立刻切回窗口 A 执行步骤 5！
*/

-- ============================================================================
-- 【步骤 5 · 窗口 A（会话 S1）】提交事务释放 X 锁（S2 随即解除等待并覆写 0 后提交）
-- ============================================================================
/*
COMMIT TRANSACTION;
SELECT N'会话 S1 已提交，向 C1 发出成功通知' AS 通知模拟;
*/

-- ============================================================================
-- 【步骤 6 · 三证回查（任一窗口执行）】观察“丢失修改”导致的超卖证据
-- ============================================================================
SELECT ProductID, ProductName, Stock AS 当前库存余额
FROM dbo.Product
WHERE ProductID = 'P1';

SELECT o.OrderID, o.CustomerID, oi.ProductID, oi.Quantity, o.Status, o.OrderTime
FROM dbo.Orders AS o
JOIN dbo.OrderItem AS oi ON o.OrderID = oi.OrderID
WHERE oi.ProductID = 'P1'
ORDER BY o.OrderID;

-- 预期反例结果：
--   1) P1 当前库存余额 = 0（未违反 CHECK (Stock >= 0) 约束，数据库无报错）
--   2) P1 成功订单数   = 2（O23002 归 C1，O23003 归 C2）
--   3) 结论：1 箱货卖出了 2 单，属于典型的“丢失修改（Lost Update）”，超卖 1 箱！

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
