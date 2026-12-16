-- ============================================================================
-- 【AG10 安全加固标准头】课次：E20 | 脚本：04-运算符优先级与NULL防护对照.sql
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
 * E20 · 工单 T08A（上）· 实验脚本 04：运算符优先级与 NULL 传染防护对照
 * 对应知识点：K115（算术与比较）、K116（逻辑运算符）、K117（优先级）、K118（表达式）
 * 验证口径：静态语法核对 / 尚待机房验证（严禁冒充 SQL Server 实测）
 * ============================================================================ */

/* ----------------------------------------------------------------------------
 * 一、NULL 参与算术运算与字符串拼接的传染反例与修复
 * ---------------------------------------------------------------------------- */
DECLARE @OrderTotal  DECIMAL(10,2) = 100.00;
DECLARE @CouponNull  DECIMAL(10,2) = NULL;      -- 未领券时数据库存 NULL
DECLARE @CoopPrefix  NVARCHAR(20)  = N'桥头合作社-';
DECLARE @RemarkNull  NVARCHAR(20)  = NULL;

SELECT
    -- 反例：NULL 直接传染导致净额与拼接串全部消失为 NULL
    @OrderTotal - @CouponNull                        AS NetPay_BuggyNull,
    @CoopPrefix + @RemarkNull                        AS Label_BuggyNull,
    -- 修复：算术用 COALESCE/ISNULL 补 0，字符串拼接用 COALESCE 补空串或 CONCAT
    @OrderTotal - COALESCE(@CouponNull, 0.00)        AS NetPay_Fixed100,
    @CoopPrefix + COALESCE(@RemarkNull, N'无备注')    AS Label_FixedCoalesce,
    CONCAT(@CoopPrefix, @RemarkNull)                 AS Label_FixedConcat;
GO

/* ----------------------------------------------------------------------------
 * 二、逻辑运算符优先级陷阱（NOT > AND > OR）：漏写括号误筛 20 元小额订单
 * 业务要求：筛选“状态为已支付或已完成，且订单金额 >= 100.00 元”的待结算订单
 * ---------------------------------------------------------------------------- */
DECLARE @BillOrders TABLE (
    OrderID VARCHAR(10)   NOT NULL PRIMARY KEY,
    Status  NVARCHAR(10)  NOT NULL,
    Amount  DECIMAL(10,2) NOT NULL
);

INSERT INTO @BillOrders (OrderID, Status, Amount)
VALUES
    ('O201', N'已支付',  20.00), -- 不满 100 元，不应入选！
    ('O202', N'已完成', 150.00), -- 满足条件，应入选
    ('O203', N'已完成',  40.00), -- 不满 100 元，不应入选
    ('O204', N'已取消', 300.00); -- 状态不符，不应入选

-- 【反例】漏写括号：SQL Server 先算 (Status = N'已完成' AND Amount >= 100)，再 OR Status = N'已支付'
-- 预期返回 2 行：误把 20.00 元的 O201 也放进了结果集！
SELECT
    N'反例_无括号' AS QueryMode,
    OrderID,
    Status,
    Amount
FROM @BillOrders
WHERE Status = N'已支付' OR Status = N'已完成' AND Amount >= 100.00;

-- 【修复】用圆括号显式固定 OR 分组：预期仅返回 1 行（O202，150.00 元）
SELECT
    N'修复_加括号' AS QueryMode,
    OrderID,
    Status,
    Amount
FROM @BillOrders
WHERE (Status = N'已支付' OR Status = N'已完成')
  AND Amount >= 100.00;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
