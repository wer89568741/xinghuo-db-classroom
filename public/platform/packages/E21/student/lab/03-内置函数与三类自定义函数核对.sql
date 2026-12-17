-- ============================================================================
-- 【AG10 安全加固标准头】课次：E21 | 脚本：03-内置函数与三类自定义函数核对.sql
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
 * E21 · 工单 T08A（下）· 实验脚本 03：内置函数与三类自定义函数核对
 * 对应知识点：
 *   K119（字符串函数）、K120（日期时间函数）、K121（类型转换函数）
 *   K122（标量函数）、K123（内联表值函数）、K124（多语句表值函数）
 * 验证口径：静态语法核对 / 尚待机房验证（严禁冒充 SQL Server 实测）
 * 依赖结构：Stage 5 七表（dbo.Cooperative、dbo.Orders、dbo.SettlementLog 等）
 * ============================================================================ */

/* ----------------------------------------------------------------------------
 * 一、系统内置函数核对（K119 字符串 / K120 日期时间 / K121 类型转换）
 * ---------------------------------------------------------------------------- */
DECLARE @RawCoopCode  NVARCHAR(20) = N'  coop_a  ';
DECLARE @RawPhone     VARCHAR(15)  = '00000000001'; -- 合成占位号，非真实手机号
DECLARE @OrderTime    DATETIME2(3) = '2026-10-05 14:20:00';
DECLARE @CheckDate    DATE         = '2026-10-15';
DECLARE @RawAmountOk  NVARCHAR(20) = N'100.00';
DECLARE @RawAmountBad NVARCHAR(20) = N'100元';

SELECT
    -- K119 字符串函数：规范编号、提取前缀、手机号脱敏
    UPPER(LTRIM(RTRIM(@RawCoopCode)))                                AS NormalizedCoopID,
    LEFT(@RawPhone, 3) + '****' + RIGHT(@RawPhone, 4)                AS MaskedPhone,
    CHARINDEX('_', UPPER(LTRIM(RTRIM(@RawCoopCode))))                AS UnderscorePos,
    -- K120 日期时间函数：计算下单距今天数、判定 7 天售后窗口、构造月底日期
    DATEDIFF(DAY, CAST(@OrderTime AS DATE), @CheckDate)              AS DaysSinceOrder,
    CASE
        WHEN DATEDIFF(DAY, CAST(@OrderTime AS DATE), @CheckDate) <= 7
            THEN N'7天内可自助退款'
        ELSE N'超7天需人工复核'
    END                                                              AS AfterSaleWindow,
    DATEADD(MONTH, 1, CAST('2026-10-01' AS DATE))                    AS NextMonthStart,
    -- K121 类型转换函数：CAST/CONVERT 与防崩批处理的 TRY_CAST/TRY_CONVERT
    CONVERT(VARCHAR(10), @OrderTime, 23)                             AS OrderDateISO,
    TRY_CAST(@RawAmountOk  AS DECIMAL(10,2))                         AS SafeParsedOk,
    TRY_CAST(@RawAmountBad AS DECIMAL(10,2))                         AS SafeParsedBadReturnsNull;
GO

/* ----------------------------------------------------------------------------
 * 二、K122 标量函数：dbo.fn_CalcRefundStatus
 * 契约对齐 database/schema-evolution.json（stage5.E20_E21_tsqlObjects）
 * 注意：CREATE OR ALTER FUNCTION 必须是批处理中的第一条语句，前后用 GO 独立分隔。
 * ---------------------------------------------------------------------------- */
-- [AG10 安全加固] 已改为 CREATE OR ALTER FUNCTION，无需 DROP FUNCTION
GO

CREATE OR ALTER FUNCTION dbo.fn_CalcRefundStatus (
    @PaidAmount   DECIMAL(10,2),
    @RefundAmount DECIMAL(10,2)
)
RETURNS NVARCHAR(20)
WITH SCHEMABINDING
AS
BEGIN
    DECLARE @Result NVARCHAR(20);

    SET @Result = CASE
        WHEN @PaidAmount IS NULL OR @RefundAmount IS NULL THEN N'参数缺失'
        WHEN @PaidAmount <= 0                             THEN N'原单金额异常'
        WHEN @RefundAmount <= 0                           THEN N'无效退款'
        WHEN @RefundAmount < @PaidAmount                  THEN N'部分退款'
        WHEN @RefundAmount = @PaidAmount                  THEN N'整单退款'
        WHEN @RefundAmount > @PaidAmount                  THEN N'超额拒绝'
        ELSE N'未知状态'
    END;

    RETURN @Result;
END;
GO

-- 调用标量函数必须写两段式架构前缀 dbo.
SELECT
    v.CaseID,
    v.PaidAmount,
    v.RefundAmount,
    dbo.fn_CalcRefundStatus(v.PaidAmount, v.RefundAmount) AS RefundStatus
FROM (VALUES
    ('R0', 100.00,   0.00),
    ('R1', 100.00,  30.00),
    ('R2', 100.00, 100.00),
    ('R3', 100.00, 100.01),
    ('R4', 100.00,   NULL)
) AS v(CaseID, PaidAmount, RefundAmount);
GO

/* ----------------------------------------------------------------------------
 * 三、K123 内联表值函数（iTVF）：dbo.tvf_CoopPeriodSummary
 * 契约对齐 database/schema-evolution.json（stage5.E20_E21_tsqlObjects）
 * 特点：RETURNS TABLE + 单条 RETURN (SELECT ...)，无 BEGIN...END；
 *       优化器可直接内联展开，适合报表汇总；使用 LEFT JOIN + COALESCE 保留 COOP_C。
 * ---------------------------------------------------------------------------- */
-- [AG10 安全加固] 已改为 CREATE OR ALTER FUNCTION，无需 DROP FUNCTION
GO

CREATE OR ALTER FUNCTION dbo.tvf_CoopPeriodSummary (
    @StartDate DATE,
    @EndDate   DATE
)
RETURNS TABLE
AS
RETURN (
    SELECT
        c.CoopID,
        c.CoopName,
        COALESCE(SUM(CASE WHEN sl.LogType = N'成交'     THEN sl.Amount ELSE 0.00 END), 0.00) AS GrossAmount,
        COALESCE(SUM(CASE WHEN sl.LogType = N'退款冲回' THEN ABS(sl.Amount) ELSE 0.00 END), 0.00) AS RefundAmount,
        COALESCE(SUM(
            CASE
                WHEN sl.LogType = N'成交'     THEN sl.Amount
                WHEN sl.LogType = N'退款冲回' THEN -ABS(sl.Amount)
                ELSE 0.00
            END
        ), 0.00) AS NetSettlementAmount
    FROM dbo.Cooperative AS c
    LEFT JOIN dbo.SettlementLog AS sl
        ON sl.CoopID = c.CoopID
       AND sl.LoggedAt >= CAST(@StartDate AS DATETIME2(3))
       AND sl.LoggedAt <  DATEADD(DAY, 1, CAST(@EndDate AS DATETIME2(3)))
    GROUP BY c.CoopID, c.CoopName
);
GO

-- 调用示例（尚待机房七表环境实测）：
-- SELECT * FROM dbo.tvf_CoopPeriodSummary('2026-10-01', '2026-10-31') ORDER BY CoopID;
-- 预期 2026-10 样例保留全部 3 家合作社：COOP_A=100.00、COOP_B=200.00、COOP_C=0.00。
GO

/* ----------------------------------------------------------------------------
 * 四、K124 多语句表值函数（mTVF）：dbo.mstvf_RefundAuditDetail
 * 特点：显式定义 RETURNS @Result TABLE (...)，在 BEGIN...END 内分步写入与更新标注。
 * 适用说明：仅在单条 SELECT 难以表达多步规则标注时选用；普通统计报表优先选用 iTVF。
 * ---------------------------------------------------------------------------- */
-- [AG10 安全加固] 已改为 CREATE OR ALTER FUNCTION，无需 DROP FUNCTION
GO

CREATE OR ALTER FUNCTION dbo.mstvf_RefundAuditDetail (
    @CoopID   VARCHAR(10),
    @AsOfDate DATE
)
RETURNS @Result TABLE (
    OrderID        VARCHAR(20)   NOT NULL,
    CoopID         VARCHAR(10)   NOT NULL,
    GrossAmount    DECIMAL(10,2) NOT NULL,
    RefundAmount   DECIMAL(10,2) NOT NULL,
    RefundStatus   NVARCHAR(20)  NOT NULL,
    DaysFromOrder  INT           NOT NULL,
    AuditFlag      NVARCHAR(30)  NOT NULL
)
AS
BEGIN
    -- 步骤 1：汇总指定合作社各订单成交额与退款冲回额写入表变量
    INSERT INTO @Result (OrderID, CoopID, GrossAmount, RefundAmount, RefundStatus, DaysFromOrder, AuditFlag)
    SELECT
        sl.OrderID,
        sl.CoopID,
        COALESCE(SUM(CASE WHEN sl.LogType = N'成交'     THEN sl.Amount ELSE 0.00 END), 0.00) AS GrossAmount,
        COALESCE(SUM(CASE WHEN sl.LogType = N'退款冲回' THEN ABS(sl.Amount) ELSE 0.00 END), 0.00) AS RefundAmount,
        N'待判定'                                                                            AS RefundStatus,
        DATEDIFF(DAY, MIN(CAST(sl.LoggedAt AS DATE)), @AsOfDate)                             AS DaysFromOrder,
        N'正常'                                                                              AS AuditFlag
    FROM dbo.SettlementLog AS sl
    WHERE sl.CoopID = @CoopID
    GROUP BY sl.OrderID, sl.CoopID;

    -- 步骤 2：统一调用标量函数补全退款状态
    UPDATE @Result
    SET RefundStatus = dbo.fn_CalcRefundStatus(GrossAmount, RefundAmount);

    -- 步骤 3：标记超额异常或超过 7 天售后窗口的高风险单据
    UPDATE @Result
    SET AuditFlag = CASE
        WHEN RefundStatus = N'超额拒绝'           THEN N'高危：超额冲回需立即核查'
        WHEN RefundAmount > 0 AND DaysFromOrder > 7 THEN N'关注：超7天售后人工复核'
        ELSE N'正常'
    END;

    RETURN;
END;
GO

-- 调用示例（尚待机房七表环境实测）：
-- SELECT * FROM dbo.mstvf_RefundAuditDetail('COOP_A', '2026-10-15');
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
