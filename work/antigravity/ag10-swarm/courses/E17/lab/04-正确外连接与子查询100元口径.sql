-- ============================================================================
-- 【AG10 安全加固标准头】课次：E17 | 脚本：04-正确外连接与子查询100元口径.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E17_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E17 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E17 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E17';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E17 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E17_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E17_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E17 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E17_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- ============================================================================
-- 课次：E17《实验五 · 高级查询》（消失的第三家合作社）· 工单 T06
-- 文件：04-正确外连接与子查询100元口径.sql
-- 覆盖知识点：K175（多表与子查询综合练习），回顾 K089（内连接）、K090（左外连接）与子查询（EXISTS/标量子查询）
-- 验证口径标注：【静态语法核对】【沙盒实算（见 verify-e17.mjs）】【尚待机房验证】
-- 目标结果：
--   1. 三家签约合作社全量明细：COOP_A = 100.00、COOP_B = 200.00、COOP_C = 0.00；
--   2. 双口径并行核对：已成交社均值 = 150.00（分母=2），全部签约社均值 = 100.00（分母=3）；
--   3. 单独输出本月零成交回访名单：COOP_C（山南合作社），并核实其存在 1 笔 60.00 元已取消单。
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 【正确写法 A · 推荐用于多表规范化结构】CTE / 派生表先筛当月已支付明细，再 LEFT JOIN + COALESCE
-- ----------------------------------------------------------------------------
-- 优势：彻底规避多表链式 LEFT JOIN 中“订单已置 NULL 但明细仍被 SUM”的陷阱，逻辑清晰可维护。
-- 方言提示：COALESCE 为 ANSI SQL 标准（SQL Server 与 SQLite 均支持）；SQL Server 亦可使用 ISNULL(..., 0.00)。
WITH MonthlyPaidByCoop AS (
    SELECT
        p.CoopID,
        COUNT(DISTINCT o.OrderID)       AS PaidOrderCount,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
    FROM dbo.Orders    AS o
    INNER JOIN dbo.OrderItem AS oi ON o.OrderID   = oi.OrderID
    INNER JOIN dbo.Product   AS p  ON oi.ProductID = p.ProductID
    WHERE o.Status = N'已支付'
      AND o.OrderTime >= '2026-10-01'
      AND o.OrderTime <  '2026-11-01'
    GROUP BY p.CoopID
)
SELECT
    c.CoopID,
    c.CoopName,
    c.County,
    COALESCE(m.PaidOrderCount, 0)    AS PaidOrderCount,
    COALESCE(m.PaidAmount, 0.00)     AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN MonthlyPaidByCoop AS m
    ON c.CoopID = m.CoopID
ORDER BY c.CoopID;
GO

-- ----------------------------------------------------------------------------
-- 【正确写法 B · 对应两表视图/课堂沙盒 db-e17.1】右表过滤放 ON 子句 + COALESCE 补零
-- ----------------------------------------------------------------------------
SELECT
    c.CoopID,
    c.CoopName,
    COALESCE(SUM(o.Amount), 0.00) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN dbo.vw_E17_MonthOrders AS o
    ON c.CoopID = o.CoopID
   AND o.Status = N'已支付'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;
GO

-- ----------------------------------------------------------------------------
-- 【正确写法 C · 相关子查询等价实现】用标量子查询按社核算有效成交额
-- ----------------------------------------------------------------------------
SELECT
    c.CoopID,
    c.CoopName,
    COALESCE((
        SELECT SUM(oi.Quantity * oi.UnitPrice)
        FROM dbo.Product   AS p
        INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
        INNER JOIN dbo.Orders    AS o  ON oi.OrderID  = o.OrderID
        WHERE p.CoopID = c.CoopID
          AND o.Status = N'已支付'
          AND o.OrderTime >= '2026-10-01'
          AND o.OrderTime <  '2026-11-01'
    ), 0.00) AS PaidAmount
FROM dbo.Cooperative AS c
ORDER BY c.CoopID;
GO

-- ----------------------------------------------------------------------------
-- 【双口径同屏对照】一次输出 150.00 元（分母=2）与 100.00 元（分母=3），写清各自回答的问题
-- ----------------------------------------------------------------------------
WITH MonthlyPaidByCoop AS (
    SELECT
        p.CoopID,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
    FROM dbo.Orders    AS o
    INNER JOIN dbo.OrderItem AS oi ON o.OrderID   = oi.OrderID
    INNER JOIN dbo.Product   AS p  ON oi.ProductID = p.ProductID
    WHERE o.Status = N'已支付'
      AND o.OrderTime >= '2026-10-01'
      AND o.OrderTime <  '2026-11-01'
    GROUP BY p.CoopID
),
AllCoopMonthly AS (
    SELECT
        c.CoopID,
        c.CoopName,
        COALESCE(m.PaidAmount, 0.00) AS PaidAmount
    FROM dbo.Cooperative AS c
    LEFT JOIN MonthlyPaidByCoop AS m ON c.CoopID = m.CoopID
)
SELECT
    SUM(PaidAmount)                                                            AS TotalPaidAmount,
    SUM(CASE WHEN PaidAmount > 0 THEN 1 ELSE 0 END)                            AS PaidCoopDenominator,
    CAST(SUM(PaidAmount) / NULLIF(SUM(CASE WHEN PaidAmount > 0 THEN 1 ELSE 0 END), 0) AS DECIMAL(10,2))
                                                                               AS AvgOverPaidCoops_150,
    COUNT(*)                                                                   AS AllSignedCoopDenominator,
    CAST(AVG(PaidAmount) AS DECIMAL(10,2))                                     AS AvgOverAllSignedCoops_100,
    SUM(CASE WHEN PaidAmount = 0 THEN 1 ELSE 0 END)                            AS ZeroSalesCoopCount
FROM AllCoopMonthly;
GO

-- ----------------------------------------------------------------------------
-- 【零成交回访名单 · NOT EXISTS 子查询】呼应 E06 差集与 E07 取消单反例
-- ----------------------------------------------------------------------------
-- 业务区分：
--   “本月无有效成交（NOT EXISTS 已支付单）” -> 返回 COOP_C（山南合作社）
--   “本月从未下过单（NOT EXISTS 任意状态订单）” -> 返回空集（因为 COOP_C 有取消单 O1703！）
SELECT
    c.CoopID,
    c.CoopName,
    c.County,
    c.ContactPhone,
    (
        SELECT COUNT(DISTINCT o2.OrderID)
        FROM dbo.Product   AS p2
        INNER JOIN dbo.OrderItem AS oi2 ON p2.ProductID = oi2.ProductID
        INNER JOIN dbo.Orders    AS o2  ON oi2.OrderID  = o2.OrderID
        WHERE p2.CoopID = c.CoopID
          AND o2.Status = N'已取消'
          AND o2.OrderTime >= '2026-10-01'
          AND o2.OrderTime <  '2026-11-01'
    ) AS CancelledOrderCount
FROM dbo.Cooperative AS c
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.Product   AS p
    INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
    INNER JOIN dbo.Orders    AS o  ON oi.OrderID  = o.OrderID
    WHERE p.CoopID = c.CoopID
      AND o.Status = N'已支付'
      AND o.OrderTime >= '2026-10-01'
      AND o.OrderTime <  '2026-11-01'
)
ORDER BY c.CoopID;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
