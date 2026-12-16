-- ============================================================================
-- 【AG10 安全加固标准头】课次：E23 | 脚本：05-死锁双会话复现与修复.sql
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
-- 文件：05-死锁双会话复现与修复.sql（独立实验组，严禁放入 student/）
-- 验证口径：静态语法核对 / 尚待机房验证
-- 特别提醒：本实验使用独立初态（P1=5 箱、P2=5 箱），不得污染前半节超卖原现场！
-- ============================================================================

-- ============================================================================
-- 准备独立初态（在窗口 A 执行）
-- ============================================================================
/*
-- [归属校验已由顶部四道防线统一接管，同时兼容 XiangNong_Stage5_E2*Lab 与 XN_E2*_*]

UPDATE dbo.Product SET Stock = 5 WHERE ProductID IN ('P1', 'P2');
SELECT ProductID, ProductName, Stock FROM dbo.Product WHERE ProductID IN ('P1', 'P2') ORDER BY ProductID;
*/

-- ============================================================================
-- 第一部分：反例复现——相反顺序加锁触发 SQL Server 1205 死锁
-- ============================================================================
/*
-- 【步骤 1 · 窗口 A（会话 S1）】先锁 P1（不提交）
BEGIN TRANSACTION;
UPDATE dbo.Product SET Stock = Stock - 1 WHERE ProductID = 'P1';
-- 此时 S1 持有 P1 排他锁（X 锁）。转去窗口 B 执行步骤 2！

-- 【步骤 2 · 窗口 B（会话 S2）】先锁 P2（不提交）
BEGIN TRANSACTION;
UPDATE dbo.Product SET Stock = Stock - 1 WHERE ProductID = 'P2';
-- 此时 S2 持有 P2 排他锁（X 锁）。转回窗口 A 执行步骤 3！

-- 【步骤 3 · 窗口 A（会话 S1）】请求更新 P2（进入阻塞，等待 S2 释放 P2）
UPDATE dbo.Product SET Stock = Stock - 1 WHERE ProductID = 'P2';
-- 窗口 A 正在等待，立即转去窗口 B 执行步骤 4！

-- 【步骤 4 · 窗口 B（会话 S2）】请求更新 P1（构成循环等待，触发死锁！）
UPDATE dbo.Product SET Stock = Stock - 1 WHERE ProductID = 'P1';

-- 预期现象（SQL Server 真实机房实测）：
--   几秒内 SQL Server 死锁检测器自动介入，选择一个回滚代价更低的会话作为牺牲者，
--   返回错误 1205（“事务(进程 ID ...)与另一个进程被死锁在 锁 资源上，并且已被选作死锁牺牲品。请重新运行该事务。”）
--   并自动回滚牺牲者事务；另一会话解除阻塞，请在该会话执行 COMMIT TRANSACTION 完成提交。
*/

-- ============================================================================
-- 第二部分：根治修复——所有事务统一按 ProductID 升序（先 P1 后 P2）加锁
-- ============================================================================
/*
-- 先复位独立初态至 P1=5、P2=5，再在两窗口同时以统一升序执行：

-- 【窗口 A（会话 S1：统一升序 P1 -> P2）】
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE dbo.Product SET Stock = Stock - 1 WHERE ProductID = 'P1' AND Stock >= 1;
    -- 可在此停顿 3 秒再去窗口 B 启动，观察窗口 B 在 P1 处正常排队而非死锁
    UPDATE dbo.Product SET Stock = Stock - 1 WHERE ProductID = 'P2' AND Stock >= 1;
    COMMIT TRANSACTION;
    SELECT N'会话 S1 按升序加锁提交成功' AS 结果;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- 【窗口 B（会话 S2：同样严格按升序 P1 -> P2）】
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE dbo.Product SET Stock = Stock - 1 WHERE ProductID = 'P1' AND Stock >= 1;
    UPDATE dbo.Product SET Stock = Stock - 1 WHERE ProductID = 'P2' AND Stock >= 1;
    COMMIT TRANSACTION;
    SELECT N'会话 S2 排队等待后按升序提交成功，零死锁' AS 结果;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
*/

-- ============================================================================
-- 回查结果与测试副本安全复位
-- ============================================================================
SELECT ProductID, ProductName, Stock
FROM dbo.Product
WHERE ProductID IN ('P1', 'P2')
ORDER BY ProductID;
-- 预期：若 S1、S2 均按升序各扣 1 箱，最终 P1 = 3 箱、P2 = 3 箱，全程无 1205 死锁。

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
