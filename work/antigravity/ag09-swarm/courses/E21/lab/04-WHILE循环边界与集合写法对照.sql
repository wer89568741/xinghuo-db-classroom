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
