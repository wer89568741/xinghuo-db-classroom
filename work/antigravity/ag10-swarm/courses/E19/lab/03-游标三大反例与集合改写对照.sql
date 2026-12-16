-- ============================================================================
-- 【AG10 安全加固标准头】课次：E19 | 脚本：03-游标三大反例与集合改写对照.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E19_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E19 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E19 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E19';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E19 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E19_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E19_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E19 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E19_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- E19《游标》｜ 03-游标三大反例与集合改写对照.sql
-- 【教师讲评与审查参考 · 严禁放入 student/ 学生分发包】
-- 验证口径：【静态语法核对】【教学模拟】【尚待机房验证】

/* =====================================================================
 * 【反例一】循环体末尾漏写 FETCH NEXT —— 无限死循环！
 * ---------------------------------------------------------------------
 * DECLARE @cid VARCHAR(10);
 * DECLARE cur_loop CURSOR LOCAL FAST_FORWARD FOR SELECT CoopID FROM dbo.Cooperative;
 * OPEN cur_loop;
 * FETCH NEXT FROM cur_loop INTO @cid;
 * WHILE @@FETCH_STATUS = 0
 * BEGIN
 *     PRINT @cid;
 *     -- 缺陷：未再次执行 FETCH NEXT，@@FETCH_STATUS 永远为 0！
 * END;
 * CLOSE cur_loop; DEALLOCATE cur_loop;
 *
 * 【教学恢复】在 SSMS 立刻点击红色“取消执行查询”（Alt+Break），补上循环尾 FETCH NEXT。
 * ===================================================================== */

/* =====================================================================
 * 【反例二】声明默认全局游标且漏写 CLOSE / DEALLOCATE —— 二次执行报 16915！
 * ---------------------------------------------------------------------
 * DECLARE cur_leak CURSOR FOR SELECT CoopID FROM dbo.Cooperative; -- 缺 LOCAL
 * OPEN cur_leak;
 * -- ...中途 RETURN 或忘记 CLOSE / DEALLOCATE...
 * -- 同会话再次执行时 SQL Server 报错：
 * -- Msg 16915, Level 16: 名为 'cur_leak' 的游标已存在。
 *
 * 【教学恢复】
 * IF CURSOR_STATUS('global', 'cur_leak') >= 0 CLOSE cur_leak;
 * IF CURSOR_STATUS('global', 'cur_leak') >= -1 DEALLOCATE cur_leak;
 * 并在所有新脚本中强制加 LOCAL FAST_FORWARD 与 TRY/CATCH 释放。
 * ===================================================================== */

/* =====================================================================
 * 【反例三】滥用游标做批量状态更新（RBAR：Row-By-Agonizing-Row）
 * ---------------------------------------------------------------------
 * -- 错误写法（10 万张订单循环执行 10 万次单行 UPDATE）：
 * DECLARE @oid VARCHAR(20);
 * DECLARE cur_bad_upd CURSOR LOCAL FAST_FORWARD FOR
 *     SELECT OrderID FROM dbo.Orders WHERE Status = N'已支付';
 * OPEN cur_bad_upd;
 * FETCH NEXT FROM cur_bad_upd INTO @oid;
 * WHILE @@FETCH_STATUS = 0
 * BEGIN
 *     UPDATE dbo.Orders SET Status = N'已结算' WHERE OrderID = @oid;
 *     FETCH NEXT FROM cur_bad_upd INTO @oid;
 * END;
 * CLOSE cur_bad_upd; DEALLOCATE cur_bad_upd;
 *
 * -- 【正确架构改写】单条集合 UPDATE，一次扫描、极简锁占用、数量级提速：
 * UPDATE dbo.Orders
 * SET Status = N'已结算'
 * WHERE Status = N'已支付';
 * ===================================================================== */

-- 【合理使用游标的边界示意】按社逐家调用独立存储过程并做单社级异常隔离（集合语句无法直接逐行 CALL）
/*
DECLARE @cid VARCHAR(10);
DECLARE cur_dispatch CURSOR LOCAL FAST_FORWARD FOR
    SELECT CoopID FROM dbo.Cooperative ORDER BY CoopID;
OPEN cur_dispatch;
FETCH NEXT FROM cur_dispatch INTO @cid;
WHILE @@FETCH_STATUS = 0
BEGIN
    BEGIN TRY
        -- EXEC dbo.usp_ExportSingleCoopReceipt @CoopID = @cid;
        PRINT N'已逐社派发回执任务：' + @cid;
    END TRY
    BEGIN CATCH
        PRINT N'单社异常隔离（不中断其余合作社）：' + @cid + N' | ' + ERROR_MESSAGE();
    END CATCH;
    FETCH NEXT FROM cur_dispatch INTO @cid;
END;
CLOSE cur_dispatch;
DEALLOCATE cur_dispatch;
*/

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
