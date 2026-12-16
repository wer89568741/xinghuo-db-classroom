-- ============================================================================
-- 【AG10 安全加固标准头】课次：E21 | 脚本：02-控制流漏BEGIN_END与CASE边界反例.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E21_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E21 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E21 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E21';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E21 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E21_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E21_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E21 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E21_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

/* ============================================================================
 * E21 · 工单 T08A（下）· 实验脚本 02：控制流漏 BEGIN...END 与 CASE 等号边界反例
 * 对应知识点：K126（BEGIN…END）、K127（IF…ELSE）、K128（CASE 表达式）
 * 验证口径：静态语法核对 / 尚待机房验证（严禁冒充 SQL Server 实测）
 * 业务背景：湘农鲜达实付 100.00 元订单退款边界核对（0.00 / 30.00 / 100.00 / 100.01 / NULL）
 * ============================================================================ */

/* ----------------------------------------------------------------------------
 * 实验 2A：IF...ELSE 缺少 BEGIN...END 的缩进陷阱对照
 * ---------------------------------------------------------------------------- */
IF OBJECT_ID('tempdb..#RefundAlertLog') IS NOT NULL
    DROP TABLE #RefundAlertLog;

CREATE TABLE #RefundAlertLog (
    LogSeq     INT IDENTITY(1,1) PRIMARY KEY,
    ModeLabel  NVARCHAR(20)  NOT NULL,
    OrderID    VARCHAR(20)   NOT NULL,
    RefundAmt  DECIMAL(10,2) NOT NULL,
    Reason     NVARCHAR(50)  NOT NULL
);

DECLARE @PaidAmount   DECIMAL(10,2) = 100.00;
DECLARE @RefundAmount DECIMAL(10,2) = 30.00; -- 正常部分退款，本不应触发超额告警！
DECLARE @StatusBuggy  NVARCHAR(20)  = N'部分退款';

-- 【反例】省略 BEGIN...END，第二行 INSERT 虽有缩进，但在语法上位于 IF 之外，会无条件执行！
IF @RefundAmount > @PaidAmount
    SET @StatusBuggy = N'超额拒绝';
    INSERT INTO #RefundAlertLog (ModeLabel, OrderID, RefundAmt, Reason)
    VALUES (N'反例_缺BEGIN_END', 'O2101', @RefundAmount, N'疑似超额退款（正常单被误写！）');

-- 【修复】显式使用 BEGIN...END 包裹全部条件内语句
DECLARE @StatusFixed NVARCHAR(20) = N'部分退款';

IF @RefundAmount > @PaidAmount
BEGIN
    SET @StatusFixed = N'超额拒绝';
    INSERT INTO #RefundAlertLog (ModeLabel, OrderID, RefundAmt, Reason)
    VALUES (N'修复_含BEGIN_END', 'O2101', @RefundAmount, N'真实超额拦截');
END
ELSE
BEGIN
    SET @StatusFixed = N'部分退款';
END

-- 回查对照：反例插入 1 行异常告警（事故），修复版插入 0 行（正确）
SELECT
    ModeLabel,
    OrderID,
    RefundAmt,
    Reason
FROM #RefundAlertLog;

SELECT
    SUM(CASE WHEN ModeLabel = N'反例_缺BEGIN_END' THEN 1 ELSE 0 END) AS BuggyAlertRows,
    SUM(CASE WHEN ModeLabel = N'修复_含BEGIN_END' THEN 1 ELSE 0 END) AS FixedAlertRows
FROM #RefundAlertLog;

DROP TABLE #RefundAlertLog;
GO

/* ----------------------------------------------------------------------------
 * 实验 2B：CASE 表达式漏掉等号边界（恰好退完 100.00 元）的五组对照
 * ---------------------------------------------------------------------------- */
DECLARE @TestCases TABLE (
    CaseID       VARCHAR(10)   NOT NULL,
    PaidAmount   DECIMAL(10,2) NULL,
    RefundAmount DECIMAL(10,2) NULL,
    ExpectedDesc NVARCHAR(20)  NOT NULL
);

INSERT INTO @TestCases (CaseID, PaidAmount, RefundAmount, ExpectedDesc)
VALUES
    ('R0',   100.00,   0.00, N'无效退款'),
    ('R1',   100.00,  30.00, N'部分退款'),
    ('R2',   100.00, 100.00, N'整单退款'),
    ('R3',   100.00, 100.01, N'超额拒绝'),
    ('R4',   100.00,   NULL, N'参数缺失');

SELECT
    CaseID,
    PaidAmount,
    RefundAmount,
    ExpectedDesc,
    -- 【苏瑾初版反例】：遗漏 RefundAmount = PaidAmount 与 NULL 拦截
    CASE
        WHEN RefundAmount <= 0          THEN N'无效退款'
        WHEN RefundAmount < PaidAmount  THEN N'部分退款'
        WHEN RefundAmount > PaidAmount  THEN N'超额拒绝'
        ELSE N'未知状态（漏测穿透）'
    END AS BuggyCaseResult,
    -- 【修复完整版】：先拦截 NULL，再完整闭合 <=0 / < / = / > 全部区间
    CASE
        WHEN PaidAmount IS NULL OR RefundAmount IS NULL THEN N'参数缺失'
        WHEN PaidAmount <= 0                            THEN N'原单金额异常'
        WHEN RefundAmount <= 0                          THEN N'无效退款'
        WHEN RefundAmount < PaidAmount                  THEN N'部分退款'
        WHEN RefundAmount = PaidAmount                  THEN N'整单退款'
        WHEN RefundAmount > PaidAmount                  THEN N'超额拒绝'
        ELSE N'未知状态'
    END AS FixedCaseResult
FROM @TestCases
ORDER BY CaseID;
GO

/* ----------------------------------------------------------------------------
 * 实验 2C（扩展稳健性）：TRY...CATCH 配合控制流拦截非法数值运算
 * ---------------------------------------------------------------------------- */
BEGIN TRY
    DECLARE @RawInput NVARCHAR(20) = N'100元';
    DECLARE @Parsed   DECIMAL(10,2) = TRY_CAST(@RawInput AS DECIMAL(10,2));

    IF @Parsed IS NULL
    BEGIN
        SELECT
            @RawInput AS RawInput,
            N'已通过 TRY_CAST 温和拦截非法金额文本，避免整批中断' AS SafeHandlingNote;
    END
END TRY
BEGIN CATCH
    SELECT
        ERROR_NUMBER()  AS ErrNo,
        ERROR_MESSAGE() AS ErrMsg;
END CATCH;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
