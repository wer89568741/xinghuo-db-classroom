-- E19《游标》｜ 02-SQLServer游标五步逐社结算模板.sql
-- 验证口径：【静态语法核对】【教学模拟】【尚待机房验证】
-- 说明：本脚本为 SQL Server T-SQL 专有游标语法，SQLite 沙盒不可执行。
--       严禁在 master 或受保护库运行；仅在本人 Stage 5 个人练习库运行。

SET NOCOUNT ON;

DECLARE @CoopID      VARCHAR(10);
DECLARE @CoopName    NVARCHAR(40);
DECLARE @GrossAmount DECIMAL(10,2);
DECLARE @RefundAmt   DECIMAL(10,2);
DECLARE @NetAmount   DECIMAL(10,2);

-- 第一步：DECLARE（优先使用 LOCAL FAST_FORWARD，作用域限当前批处理且只进只读开销最低）
DECLARE cur_coop_settle CURSOR LOCAL FAST_FORWARD FOR
    SELECT CoopID, CoopName
    FROM dbo.Cooperative
    ORDER BY CoopID;

BEGIN TRY
    -- 第二步：OPEN（打开游标，指针停在首行之前）
    OPEN cur_coop_settle;

    -- 第三步（前半）：循环外首次 FETCH NEXT
    FETCH NEXT FROM cur_coop_settle INTO @CoopID, @CoopName;

    -- 第三步（循环）：仅当 @@FETCH_STATUS = 0 时处理当前合作社
    WHILE @@FETCH_STATUS = 0
    BEGIN
        SELECT @GrossAmount = COALESCE(SUM(i.Quantity * i.UnitPrice), 0.00)
        FROM dbo.OrderItem i
        JOIN dbo.Product p ON p.ProductID = i.ProductID
        WHERE p.CoopID = @CoopID;

        SELECT @RefundAmt = COALESCE(SUM(r.RefundAmount), 0.00)
        FROM dbo.RefundLog r
        JOIN dbo.Product p ON p.ProductID = r.ProductID
        WHERE p.CoopID = @CoopID;

        SET @NetAmount = @GrossAmount - @RefundAmt;

        -- 逐社打印对账摘要（实际生产若仅做汇总应改用集合 GROUP BY；此处用于演示逐社流程编排）
        PRINT N'[逐社结算] ' + @CoopID + N' (' + @CoopName + N')'
            + N' | 毛额=' + CONVERT(NVARCHAR(20), @GrossAmount)
            + N' | 退货=' + CONVERT(NVARCHAR(20), @RefundAmt)
            + N' | 净额=' + CONVERT(NVARCHAR(20), @NetAmount);

        -- 第三步（后半，严禁遗漏！）：循环末尾推进到下一行
        FETCH NEXT FROM cur_coop_settle INTO @CoopID, @CoopName;
    END;

    -- 第四步：CLOSE（关闭游标结果集并释放当前行锁）
    CLOSE cur_coop_settle;
    -- 第五步：DEALLOCATE（释放游标结构定义与内存）
    DEALLOCATE cur_coop_settle;
END TRY
BEGIN CATCH
    -- 异常兜底：用 CURSOR_STATUS 确认状态后安全关闭并释放，避免残留
    IF CURSOR_STATUS('local', 'cur_coop_settle') >= 0
        CLOSE cur_coop_settle;
    IF CURSOR_STATUS('local', 'cur_coop_settle') >= -1
        DEALLOCATE cur_coop_settle;
    THROW;
END CATCH;
