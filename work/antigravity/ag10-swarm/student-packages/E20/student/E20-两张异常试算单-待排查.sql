/* ============================================================================
 * E20 学生审查附件 · 两张异常结算试算单（仅含待排查问题片段，不含修复实现）
 * 说明：请先阅读并在记录单写下执行前预测，再逐项拆解截断归零与 0.01 元尾差成因。
 * 验证口径：静态阅读 / 教学模拟（机房 SSMS 执行仅限个人练习库）
 * ============================================================================ */

-- 试算单 B（实付比例异常归零片段）
DECLARE @PaidInt INT = 60;
DECLARE @OrigInt INT = 100;

SELECT
    @PaidInt / @OrigInt AS PaidRatio_ToCheck,
    1 / 3               AS OneThird_ToCheck;
GO

-- 试算单 A（10.00 元优惠平分 3 份，逐行保留两位小数合计 9.99 元）
DECLARE @CouponTotal DECIMAL(10,2) = 10.00;
DECLARE @Shares      INT           = 3;

SELECT
    ROUND(@CouponTotal / @Shares, 2)           AS EachShare,
    ROUND(@CouponTotal / @Shares, 2) * @Shares AS SumOfThree;
GO

-- 隐蔽隐患 1：FLOAT 累加对比
DECLARE @f FLOAT = CAST(0.1 AS FLOAT) + CAST(0.2 AS FLOAT);
SELECT @f AS FloatSum, CASE WHEN @f = CAST(0.3 AS FLOAT) THEN N'相等' ELSE N'不相等' END AS FloatCmp;
GO

-- 隐蔽隐患 2：0 行 SELECT 赋值、NULL 传染与无括号 OR/AND（请预测运行结果）
DECLARE @OrderTotal DECIMAL(10,2) = 100.00;
DECLARE @CouponNull DECIMAL(10,2) = NULL;
SELECT @OrderTotal - @CouponNull AS NetPay_ToCheck, N'桥头合作社-' + CAST(NULL AS NVARCHAR(10)) AS Tag_ToCheck;
GO
