-- ============================================================================
-- 【AG10 安全加固标准头】课次：E17 | 脚本：05-核对脚本.sql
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
-- 文件：05-核对脚本.sql
-- 用途：只读核验脚本（不修改任何业务表数据），用于课堂与机房自查全部关键数字闭合情况。
-- 验证口径标注：【静态语法核对】【沙盒实算（Python/SQLite 离线交叉复算见 verify-e17.mjs）】【尚待机房验证】
-- 方言差异提醒：
--   - SQL Server 使用 N'...' Unicode 前缀、DATETIME2(3)、GO 批分隔符与 ISNULL/COALESCE；
--   - 离线 SQLite/sql.js 沙盒无 GO 与 N'...' 前缀，使用 TEXT 存日期与 COALESCE 补零；
--   - 沙盒算术闭合不能替代机房 SQL Server 正式实测，请在实验记录中分栏注明运行环境。
-- ============================================================================

-- 核对项 1：原始签约合作社全集（应恰好为 3 家：COOP_A / COOP_B / COOP_C）
SELECT CoopID, CoopName, County
FROM dbo.Cooperative
ORDER BY CoopID;
GO

-- 核对项 2：2026-10 全部订单按状态与合作社核对（确认 COOP_C 有且仅有 1 笔 60.00 元已取消单）
SELECT
    o.OrderID,
    p.CoopID,
    c.CoopName,
    CONVERT(CHAR(10), o.OrderTime, 120) AS OrderDate,
    o.Status,
    SUM(oi.Quantity * oi.UnitPrice)     AS OrderAmount
FROM dbo.Orders AS o
INNER JOIN dbo.OrderItem   AS oi ON o.OrderID   = oi.OrderID
INNER JOIN dbo.Product     AS p  ON oi.ProductID = p.ProductID
INNER JOIN dbo.Cooperative AS c  ON p.CoopID    = c.CoopID
WHERE o.OrderTime >= '2026-10-01'
  AND o.OrderTime <  '2026-11-01'
GROUP BY o.OrderID, p.CoopID, c.CoopName, CONVERT(CHAR(10), o.OrderTime, 120), o.Status
ORDER BY o.OrderID;
GO

-- 核对项 3：结算日志与有效订单对账（应仅 2 条：COOP_A 100.00、COOP_B 200.00；COOP_C 无成交日志）
SELECT LogID, OrderID, CoopID, LogType, Amount
FROM dbo.SettlementLog
ORDER BY LogID;
GO

-- 核对项 4：一键核验三条核心结论（100 / 200 / 0、150 vs 100、零成交社 = COOP_C）
WITH MonthlyPaid AS (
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
FullReport AS (
    SELECT
        c.CoopID,
        COALESCE(m.PaidAmount, 0.00) AS PaidAmount
    FROM dbo.Cooperative AS c
    LEFT JOIN MonthlyPaid AS m ON c.CoopID = m.CoopID
)
SELECT
    CASE
        WHEN (SELECT COUNT(*) FROM FullReport) = 3
         AND (SELECT PaidAmount FROM FullReport WHERE CoopID = 'COOP_A') = 100.00
         AND (SELECT PaidAmount FROM FullReport WHERE CoopID = 'COOP_B') = 200.00
         AND (SELECT PaidAmount FROM FullReport WHERE CoopID = 'COOP_C') = 0.00
         AND (SELECT AVG(PaidAmount) FROM FullReport WHERE PaidAmount > 0) = 150.00
         AND (SELECT AVG(PaidAmount) FROM FullReport) = 100.00
        THEN N'PASS：三社 100/200/0 元与双口径均值 150/100 元全部闭合'
        ELSE N'FAIL：存在金额、分母或补零偏差，请回查明细'
    END AS CheckVerdict;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
