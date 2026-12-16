-- ============================================================================
-- 【AG10 安全加固标准头】课次：E20 | 脚本：03-变量赋值差异与全局变量核对.sql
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
 * E20 · 工单 T08A（上）· 实验脚本 03：局部变量、SET/SELECT 赋值差异与全局变量核对
 * 对应知识点：K113（局部变量）、K114（全局变量）
 * 验证口径：静态语法核对 / 尚待机房验证（严禁冒充 SQL Server 实测）
 * ============================================================================ */

/* ----------------------------------------------------------------------------
 * 一、DECLARE 局部变量默认初值为 NULL（不是 0）
 * ---------------------------------------------------------------------------- */
DECLARE @UninitAmt DECIMAL(10,2);

SELECT
    @UninitAmt                             AS DefaultInitialValue, -- 预期: NULL
    COALESCE(@UninitAmt, 0.00)             AS SafeZeroDefault;     -- 预期: 0.00
GO

/* ----------------------------------------------------------------------------
 * 二、高危对比：查询返回 0 行时，SELECT 赋值保留旧值（串单事故） vs SET 赋为 NULL
 * ---------------------------------------------------------------------------- */
DECLARE @Orders TABLE (
    OrderID VARCHAR(10)   NOT NULL PRIMARY KEY,
    Amount  DECIMAL(10,2) NOT NULL
);

INSERT INTO @Orders (OrderID, Amount)
VALUES ('O2001', 200.00), ('O2002', 150.00);

-- 模拟两变量均保留着上一笔订单 O2001 的金额 200.00
DECLARE @AmtBySelect DECIMAL(10,2) = 200.00;
DECLARE @AmtBySet    DECIMAL(10,2) = 200.00;

-- 反例：用 SELECT 查不存在的订单 O9999（0 行）→ @AmtBySelect 依然保留旧值 200.00！
SELECT @AmtBySelect = Amount
FROM @Orders
WHERE OrderID = 'O9999';

DECLARE @RowCountAfterMiss INT = @@ROWCOUNT; -- 紧邻捕获，预期 = 0

-- 正例：用 SET 标量子查询查 O9999（0 行）→ @AmtBySet 明确变为 NULL，不会把上一单串过来
SET @AmtBySet = (
    SELECT Amount
    FROM @Orders
    WHERE OrderID = 'O9999'
);

SELECT
    @RowCountAfterMiss AS MissQueryRowCount,      -- 预期: 0
    @AmtBySelect       AS SelectKeepsStale200,    -- 预期: 200.00（串单隐患！）
    @AmtBySet          AS SetSafelyBecomesNull;   -- 预期: NULL

/* ----------------------------------------------------------------------------
 * 三、多行查询行为对比说明（静态提示，机房单独取消注释验证 Msg 512）
 *   - SELECT @v = Amount FROM @Orders;       -- 不报错，静默被最后一行覆盖（结果不确定）
 *   - SET @v = (SELECT Amount FROM @Orders); -- 触发 SQL Server Msg 512（子查询返回多值），立刻暴露缺陷！
 * ---------------------------------------------------------------------------- */

/* ----------------------------------------------------------------------------
 * 四、全局变量（只读系统函数）核对与 @@ROWCOUNT 立即捕获原则（K114）
 * ---------------------------------------------------------------------------- */
DECLARE @UpdatedRows INT;

UPDATE @Orders
SET Amount = Amount
WHERE OrderID = 'O2001';

-- 正确：在 UPDATE 后第一行立刻保存 @@ROWCOUNT；若中间插 PRINT 或 SET 其它语句，@@ROWCOUNT 会被重置！
SET @UpdatedRows = @@ROWCOUNT;

SELECT
    @UpdatedRows AS CapturedUpdateRowCount, -- 预期: 1
    @@ERROR      AS LastErrorCode,          -- 预期: 0
    @@TRANCOUNT  AS ActiveTranCount,        -- 预期: 0
    @@VERSION    AS SqlServerVersionInfo;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
