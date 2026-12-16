/* ============================================================================
 * E21 学生审查附件 · 苏瑾初版退款校验脚本 v1（仅含待排查问题片段，不含修复实现）
 * 说明：请先阅读并完成预测记录，再找出其中的 GO 作用域、IF 语句块与 CASE 等号漏测项。
 * 验证口径：静态阅读 / 教学模拟（真实机房 SSMS 执行请仅使用个人练习库）
 * ============================================================================ */

-- 片段 1：折扣净基数与退款试算（请检查中间 GO 对变量作用域的影响）
DECLARE @discountRate DECIMAL(5,2) = 0.10;
DECLARE @paidAmount   DECIMAL(10,2) = 100.00;

SELECT @paidAmount AS PaidAmount, @discountRate AS DiscountRate;
GO

DECLARE @refundAmount DECIMAL(10,2) = 100.00;

SELECT @paidAmount * (1 - @discountRate) AS NetBase, @refundAmount AS RefundAmount;
GO

-- 片段 2：退款状态 CASE 与超额告警日志（请用 0.00 / 30.00 / 100.00 / 100.01 / NULL 逐一核对）
DECLARE @PaidAmount   DECIMAL(10,2) = 100.00;
DECLARE @RefundAmount DECIMAL(10,2) = 30.00;
DECLARE @Status       NVARCHAR(20);

SET @Status = CASE
    WHEN @RefundAmount <= 0          THEN N'无效退款'
    WHEN @RefundAmount < @PaidAmount THEN N'部分退款'
    WHEN @RefundAmount > @PaidAmount THEN N'超额拒绝'
    ELSE N'未知状态'
END;

IF @RefundAmount > @PaidAmount
    SET @Status = N'超额拒绝';
    INSERT INTO #RefundAlertLog (OrderID, RefundAmt, Reason)
    VALUES ('O2101', @RefundAmount, N'疑似超额退款');
GO
