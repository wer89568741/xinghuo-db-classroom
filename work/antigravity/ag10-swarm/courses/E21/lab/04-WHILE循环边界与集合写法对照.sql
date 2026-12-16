-- ============================================================================
-- 【AG10 安全加固标准头】课次：E21 | 脚本：04-WHILE循环边界与集合写法对照.sql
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
 * E21 · 工单 T08A（下）· 实验脚本 04：WHILE 循环防死循环护栏与集合写法对照
 * 对应知识点：K129（WHILE 循环）
 * 验证口径：静态语法核对 / 尚待机房验证（严禁冒充 SQL Server 实测）
 * 机房急救提示：若误写死循环导致查询长时间不返回，立即按 Alt+Break 或点 SSMS 红色停止按钮。
 * ============================================================================ */

/* ----------------------------------------------------------------------------
 * 准备 4 笔合成退款试算队列（与 E21 边界样例一致）
 * ---------------------------------------------------------------------------- */
DECLARE @RefundQueue TABLE (
    SeqNo        INT           NOT NULL PRIMARY KEY,
    OrderID      VARCHAR(20)   NOT NULL,
    CoopID       VARCHAR(10)   NOT NULL,
    PaidAmount   DECIMAL(10,2) NOT NULL,
    RefundAmount DECIMAL(10,2) NOT NULL,
    CheckResult  NVARCHAR(20)  NULL
);

INSERT INTO @RefundQueue (SeqNo, OrderID, CoopID, PaidAmount, RefundAmount)
VALUES
    (1, 'O2101', 'COOP_A', 100.00,   0.00),
    (2, 'O2102', 'COOP_A', 100.00,  30.00),
    (3, 'O2103', 'COOP_B', 100.00, 100.00),
    (4, 'O2104', 'COOP_B', 100.00, 100.01);

/* ----------------------------------------------------------------------------
 * 【反例警示（仅作静态阅读，严禁直接取消注释运行！）】
 * 常见死循环坑 1：忘记写 SET @idx = @idx + 1；
 * 常见死循环坑 2：在 CONTINUE 之前没有递增 @idx，命中 CONTINUE 后永远卡在同一行！
 *
 * DECLARE @badIdx INT = 1;
 * WHILE @badIdx <= 4
 * BEGIN
 *     IF @badIdx = 2
 *         CONTINUE; -- 危险：此处未先递增 @badIdx，瞬间进入死循环！
 *     SET @badIdx = @badIdx + 1;
 * END
 * ---------------------------------------------------------------------------- */

/* ----------------------------------------------------------------------------
 * 【规范 WHILE 写法】带步进变量 + 最大轮次防死循环护栏 + BREAK/CONTINUE 演示
 * ---------------------------------------------------------------------------- */
DECLARE @idx       INT = 1;
DECLARE @maxSeq    INT = (SELECT MAX(SeqNo) FROM @RefundQueue);
DECLARE @guardStep INT = 0;
DECLARE @maxGuard  INT = 100; -- 防死循环硬护栏
DECLARE @paid      DECIMAL(10,2); -- 必须声明在 WHILE 外部（T-SQL 局部变量属批处理作用域，循环内 DECLARE 不会重置）
DECLARE @refund    DECIMAL(10,2);

WHILE @idx <= @maxSeq AND @guardStep < @maxGuard
BEGIN
    SET @guardStep = @guardStep + 1;

    -- 防串行关键：T-SQL 中 SELECT @v = col 查出 0 行时会静默保留上一轮旧值，因此每轮必须先显式置 NULL！
    SET @paid   = NULL;
    SET @refund = NULL;

    SELECT @paid = PaidAmount, @refund = RefundAmount
    FROM @RefundQueue
    WHERE SeqNo = @idx;

    -- 双保险：结合 @@ROWCOUNT = 0 与 @paid IS NULL 精准跳过缺号，且先递增再 CONTINUE 杜绝死循环
    IF @@ROWCOUNT = 0 OR @paid IS NULL
    BEGIN
        SET @idx = @idx + 1;
        CONTINUE;
    END

    UPDATE @RefundQueue
    SET CheckResult = CASE
        WHEN @refund <= 0     THEN N'无效退款'
        WHEN @refund < @paid  THEN N'部分退款'
        WHEN @refund = @paid  THEN N'整单退款'
        ELSE N'超额拒绝'
    END
    WHERE SeqNo = @idx;

    SET @idx = @idx + 1;
END

SELECT
    SeqNo,
    OrderID,
    CoopID,
    PaidAmount,
    RefundAmount,
    CheckResult,
    @guardStep AS LoopIterations
FROM @RefundQueue
ORDER BY SeqNo;

/* ----------------------------------------------------------------------------
 * 【工程最佳实践对照】同样的分社有效退款汇总，用单条集合查询替代 WHILE 循环
 * 结论：只统计有效退款（部分退款 + 整单退款）时，COOP_A 合计 30.00，COOP_B 合计 100.00，
 *       无须逐行循环，语句更短、执行计划更优且零死循环风险。
 * ---------------------------------------------------------------------------- */
SELECT
    CoopID,
    COUNT(*)                                                                               AS RequestCount,
    SUM(CASE WHEN RefundAmount > 0 AND RefundAmount <= PaidAmount THEN RefundAmount ELSE 0.00 END) AS ApprovedRefundTotal,
    SUM(CASE WHEN RefundAmount > PaidAmount THEN 1 ELSE 0 END)                             AS RejectedOverLimitCount
FROM @RefundQueue
GROUP BY CoopID
ORDER BY CoopID;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
