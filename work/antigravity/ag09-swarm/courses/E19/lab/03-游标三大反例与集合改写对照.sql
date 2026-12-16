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
