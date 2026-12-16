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
