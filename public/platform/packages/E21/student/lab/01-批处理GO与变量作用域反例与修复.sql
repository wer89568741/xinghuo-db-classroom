-- ============================================================================
-- 【AG10 安全加固标准头】课次：E21 | 脚本：01-批处理GO与变量作用域反例与修复.sql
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
 * E21 · 工单 T08A（下）· 实验脚本 01：批处理 GO 与局部变量作用域反例与修复
 * 对应知识点：K125（批处理与 GO）
 * 验证口径：静态语法核对 / 尚待机房验证（严禁把 SQLite 或前端模拟冒充 SQL Server 实测）
 * 安全声明：仅可在个人练习库运行，严禁连接或修改受保护业务库。
 * ============================================================================ */

/* ----------------------------------------------------------------------------
 * 【反例部分】苏瑾初版脚本隐患：在 DECLARE 与计算语句之间误插 GO
 * 说明：GO 不是 T-SQL 关键字，而是 SSMS / sqlcmd 客户端批处理分隔符。
 * 预期结果（尚待机房 SSMS 实测）：
 *   - 批次 1 执行成功，输出 PaidAmount = 100.00, DiscountRate = 0.10
 *   - 批次 2 编译失败，抛出 SQL Server 错误 Msg 137：
 *     "Must declare the scalar variable "@paidAmount"."
 *     "Must declare the scalar variable "@discountRate"."
 * ---------------------------------------------------------------------------- */

-- [批次 1]
DECLARE @discountRate DECIMAL(5,2) = 0.10;
DECLARE @paidAmount   DECIMAL(10,2) = 100.00;

SELECT
    @paidAmount   AS PaidAmount,
    @discountRate AS DiscountRate,
    N'批次1完成，GO之后这两个局部变量即刻销毁' AS BatchNote;
GO

-- [批次 2：故意复现跨 GO 失效反例，在机房单独运行时预期触发 Msg 137]
/*
DECLARE @refundAmount DECIMAL(10,2) = 100.00;

SELECT
    @paidAmount * (1 - @discountRate) AS NetBase,
    @refundAmount                     AS RefundAmount;
GO
*/

/* ----------------------------------------------------------------------------
 * 【修复方案 A】移除多余 GO，将变量声明与后续计算合并在同一批处理内
 * 预期结果（静态核对）：
 *   PaidAmount = 100.00, DiscountRate = 0.10, NetBase = 90.00, RefundAmount = 100.00
 * ---------------------------------------------------------------------------- */
DECLARE @discountRate DECIMAL(5,2) = 0.10;
DECLARE @paidAmount   DECIMAL(10,2) = 100.00;
DECLARE @refundAmount DECIMAL(10,2) = 100.00;

SELECT
    @paidAmount                                       AS PaidAmount,
    @discountRate                                     AS DiscountRate,
    CAST(@paidAmount * (1.00 - @discountRate) AS DECIMAL(10,2)) AS NetBase,
    @refundAmount                                     AS RefundAmount,
    N'同批次执行成功，局部变量作用域闭合'             AS BatchNote;
GO

/* ----------------------------------------------------------------------------
 * 【修复方案 B】若业务上确需跨批次传递中间数据，改用会话级临时表 #BatchContext
 * 说明：局部临时表 #Temp 作用域属于当前会话连接，可跨越 GO，在会话断开或 DROP 后释放。
 * ---------------------------------------------------------------------------- */
IF OBJECT_ID('tempdb..#BatchContext') IS NOT NULL
    DROP TABLE #BatchContext;

CREATE TABLE #BatchContext (
    OrderID      VARCHAR(20)   NOT NULL PRIMARY KEY,
    PaidAmount   DECIMAL(10,2) NOT NULL,
    DiscountRate DECIMAL(5,2)  NOT NULL
);

INSERT INTO #BatchContext (OrderID, PaidAmount, DiscountRate)
VALUES ('O2101', 100.00, 0.10);
GO

-- [新批次 2：通过临时表安全读取前一批次的中间参数]
DECLARE @refundAmount DECIMAL(10,2) = 100.00;

SELECT
    OrderID,
    PaidAmount,
    DiscountRate,
    CAST(PaidAmount * (1.00 - DiscountRate) AS DECIMAL(10,2)) AS NetBase,
    @refundAmount                                             AS RefundAmount,
    N'跨GO通过临时表传递成功'                                 AS BatchNote
FROM #BatchContext
WHERE OrderID = 'O2101';

DROP TABLE #BatchContext;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
