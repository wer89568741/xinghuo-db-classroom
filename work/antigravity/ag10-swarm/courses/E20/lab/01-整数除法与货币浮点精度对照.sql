-- ============================================================================
-- 【AG10 安全加固标准头】课次：E20 | 脚本：01-整数除法与货币浮点精度对照.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E20_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E20 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E20 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E20';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E20 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E20_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E20_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E20 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E20_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

/* ============================================================================
 * E20 · 工单 T08A（上）· 实验脚本 01：整数除法截断、FLOAT 浮点误差与 0.01 元尾差对照
 * 对应知识点：K111（数据类型）、K112（常量）、K115（算术运算符）、K118（表达式）
 * 验证口径：静态语法核对 / 尚待机房验证（严禁把 SQLite 或前端模拟冒充 SQL Server 实测）
 * 安全声明：全部使用局部声明与表变量，不修改任何持久数据库表。
 * ============================================================================ */

/* ----------------------------------------------------------------------------
 * 一、谜案 B：整数除法截断（60/100=0、1/3=0） vs DECIMAL 定点小数修复
 * ---------------------------------------------------------------------------- */
DECLARE @PaidInt  INT = 60;
DECLARE @OrigInt  INT = 100;

SELECT
    @PaidInt / @OrigInt                                            AS IntDivRatio_BuggyZero,      -- 预期: 0（向零截断）
    1 / 3                                                          AS OneThirdInt_BuggyZero,      -- 预期: 0
    CAST(@PaidInt AS DECIMAL(10,4)) / @OrigInt                     AS DecimalRatio_Exact,         -- 预期: 0.6000
    CAST(60.0 / 100 AS DECIMAL(10,4))                              AS DecimalLiteralRatio_Exact,  -- 预期: 0.6000
    CAST(@PaidInt * 100.0 / @OrigInt AS DECIMAL(10,2))             AS PaidPercent_Exact;          -- 预期: 60.00
GO

/* ----------------------------------------------------------------------------
 * 二、隐蔽陷阱：二进制浮点 FLOAT 精度误差 vs DECIMAL 精确货币
 * 说明：IEEE-754 二进制浮点无法精确表示 0.1 与 0.2，累加对账会产生尾数漂移。
 * ---------------------------------------------------------------------------- */
DECLARE @fSum FLOAT = CAST(0.1 AS FLOAT) + CAST(0.2 AS FLOAT);
DECLARE @dSum DECIMAL(10,2) = CAST(0.10 AS DECIMAL(10,2)) + CAST(0.20 AS DECIMAL(10,2));

SELECT
    @fSum                                                          AS FloatSumApprox,
    CASE WHEN @fSum = CAST(0.3 AS FLOAT) THEN N'相等' ELSE N'不严格相等（存在浮点误差）' END AS FloatCheck,
    @dSum                                                          AS DecimalSumExact,
    CASE WHEN @dSum = 0.30 THEN N'严格相等' ELSE N'不相等' END       AS DecimalCheck;
GO

/* ----------------------------------------------------------------------------
 * 三、谜案 A：10.00 元优惠平分 3 份的 9.99 元尾差拆解与三种业务备选方案
 * ---------------------------------------------------------------------------- */
DECLARE @CouponTotal DECIMAL(10,2) = 10.00;
DECLARE @Shares      INT           = 3;

DECLARE @RawShare     DECIMAL(10,6) = @CouponTotal / CAST(@Shares AS DECIMAL(10,6)); -- 3.333333
DECLARE @RoundedShare DECIMAL(10,2) = ROUND(@CouponTotal / @Shares, 2);              -- 3.33
DECLARE @RoundedSum   DECIMAL(10,2) = @RoundedShare * @Shares;                       -- 9.99
DECLARE @PennyDiff    DECIMAL(10,2) = @CouponTotal - @RoundedSum;                    -- 0.01

SELECT
    @CouponTotal  AS CouponTotal,
    @Shares       AS Shares,
    @RawShare     AS RawExactShare,
    @RoundedShare AS RoundedEachShare,
    @RoundedSum   AS SumOfRoundedShares,
    @PennyDiff    AS PennyRemainder;

-- 三套可供业务方签字确认的尾差闭合试算方案（均精准闭合为 10.00 元）
DECLARE @SplitPlan TABLE (
    ShareNo         INT           NOT NULL PRIMARY KEY,
    CoopID          VARCHAR(10)   NOT NULL,
    NaiveRounded    DECIMAL(10,2) NOT NULL,
    PlanA_FirstGets DECIMAL(10,2) NOT NULL,
    PlanB_LastGets  DECIMAL(10,2) NOT NULL
);

INSERT INTO @SplitPlan (ShareNo, CoopID, NaiveRounded, PlanA_FirstGets, PlanB_LastGets)
VALUES
    (1, 'COOP_A', @RoundedShare, @RoundedShare + @PennyDiff, @RoundedShare),
    (2, 'COOP_B', @RoundedShare, @RoundedShare,              @RoundedShare),
    (3, 'COOP_C', @RoundedShare, @RoundedShare,              @RoundedShare + @PennyDiff);

SELECT
    ShareNo,
    CoopID,
    NaiveRounded,
    PlanA_FirstGets,
    PlanB_LastGets
FROM @SplitPlan
ORDER BY ShareNo;

SELECT
    SUM(NaiveRounded)    AS Total_Naive_Missing1Cent, -- 9.99
    SUM(PlanA_FirstGets) AS Total_PlanA_Closed,       -- 10.00
    SUM(PlanB_LastGets)  AS Total_PlanB_Closed        -- 10.00（方案 C 为各 3.33 + 平台单列补贴 0.01 = 10.00）
FROM @SplitPlan;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
