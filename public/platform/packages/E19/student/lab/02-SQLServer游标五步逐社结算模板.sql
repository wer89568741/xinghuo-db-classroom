-- ============================================================================
-- 【AG10 安全加固标准头】课次：E19 | 脚本：02-SQLServer游标五步逐社结算模板.sql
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

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
