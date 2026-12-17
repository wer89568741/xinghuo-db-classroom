-- ============================================================================
-- 【AG10 安全加固标准头】课次：E17 | 脚本：02-内连接150元对比.sql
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
-- 文件：02-内连接150元对比.sql
-- 回顾知识点：K089（内连接 INNER JOIN）· 综合任务：K175
-- 验证口径标注：【静态语法核对】【沙盒实算（见 verify-e17.mjs）】【尚待机房验证】
-- 剧情对应：唐悦最初使用 INNER JOIN 制作 2026-10 月报，得到“社均成交 150 元”。
--           单看已成交两社（桥头 100 元、青溪 200 元）账目全对得上，但山南合作社（COOP_C）悄然消失。
-- ============================================================================

-- 1. 逐社明细查询（INNER JOIN 写法）
-- 预期返回仅 2 行：
--   COOP_A | 桥头合作社 | 100.00
--   COOP_B | 青溪合作社 | 200.00
-- COOP_C 因当月仅有一笔 Status = N'已取消' 的订单 O1703，被 WHERE 条件过滤，未进入结果集。
SELECT
    c.CoopID,
    c.CoopName,
    SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
FROM dbo.Cooperative AS c
INNER JOIN dbo.Product   AS p  ON c.CoopID    = p.CoopID
INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
INNER JOIN dbo.Orders    AS o  ON oi.OrderID  = o.OrderID
WHERE o.Status = N'已支付'
  AND o.OrderTime >= '2026-10-01'
  AND o.OrderTime <  '2026-11-01'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;
GO

-- 2. 基于上述 INNER JOIN 结果求“已成交合作社”社均成交额
-- 预期返回：
--   CoopCount = 2 | TotalPaidAmount = 300.00 | AvgPaidAmount = 150.00
-- 业务口径解读：
--   150.00 元在算术上没有错，它回答的是“本月有有效成交的合作社，平均每家卖了多少元？”（运营活跃社视角）；
--   但如果直接作为“县里全部签约合作社月报”上报，则会掩盖山南合作社（COOP_C）本月零成交的事实。
WITH PaidCoopSummary AS (
    SELECT
        c.CoopID,
        c.CoopName,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
    FROM dbo.Cooperative AS c
    INNER JOIN dbo.Product   AS p  ON c.CoopID    = p.CoopID
    INNER JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
    INNER JOIN dbo.Orders    AS o  ON oi.OrderID  = o.OrderID
    WHERE o.Status = N'已支付'
      AND o.OrderTime >= '2026-10-01'
      AND o.OrderTime <  '2026-11-01'
    GROUP BY c.CoopID, c.CoopName
)
SELECT
    COUNT(*)                              AS CoopCount,
    SUM(PaidAmount)                       AS TotalPaidAmount,
    CAST(AVG(PaidAmount) AS DECIMAL(10,2)) AS AvgPaidAmount
FROM PaidCoopSummary;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
