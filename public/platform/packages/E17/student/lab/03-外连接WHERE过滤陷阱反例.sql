-- ============================================================================
-- 【AG10 安全加固标准头】课次：E17 | 脚本：03-外连接WHERE过滤陷阱反例.sql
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
-- 文件：03-外连接WHERE过滤陷阱反例.sql
-- 回顾知识点：K090（左外连接 LEFT JOIN）· 综合任务：K175
-- 验证口径标注：【静态语法核对】【沙盒实算（见 verify-e17.mjs）】【尚待机房验证】
-- 核心教学反例：
--   反例 1：把 INNER JOIN 改成 LEFT JOIN，却仍把右表条件 WHERE o.Status = N'已支付' 留在 WHERE 子句，
--           导致左外连接被“静默退化”为内连接，结果依然只有 2 行（150 元）！
--   反例 2（多表进阶陷阱）：在 4 表链式 LEFT JOIN 中仅把 o.Status = N'已支付' 挪到最后一个 ON，
--           却直接 SUM(oi.Quantity * oi.UnitPrice)，导致 C 社已取消单的明细 60 元被错误计入！
--   反例 3（NULL 补零陷阱）：虽找回了 C 社这一行，但未用 COALESCE/ISNULL 补零，
--           COOP_C 的金额是 NULL，AVG(PaidAmount) 自动忽略 NULL，社均依然错误地输出 150 元！
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 【反例 1】LEFT JOIN + WHERE 右表过滤陷阱（唐悦改写后“屏幕仍然只有两行”的元凶）
-- ----------------------------------------------------------------------------
-- 逻辑执行顺序解析：
--   第 1 步 FROM / LEFT JOIN：保留三家合作社；COOP_C 匹配到 O1703（Status = N'已取消'）；
--           若某社连取消单都没有，其右表列 o.Status 为 NULL。
--   第 2 步 WHERE o.Status = N'已支付'：
--           对 COOP_C 判定 N'已取消' = N'已支付' -> FALSE（若为 NULL 则为 UNKNOWN），整行被淘汰！
-- 预期返回（依然只有 2 行，COOP_C 消失，社均 150.00 元）：
--   COOP_A | 桥头合作社 | 100.00
--   COOP_B | 青溪合作社 | 200.00
SELECT
    c.CoopID,
    c.CoopName,
    SUM(oi.Quantity * oi.UnitPrice) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN dbo.Product   AS p  ON c.CoopID    = p.CoopID
LEFT JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
LEFT JOIN dbo.Orders    AS o  ON oi.OrderID  = o.OrderID
WHERE o.Status = N'已支付'
  AND o.OrderTime >= '2026-10-01'
  AND o.OrderTime <  '2026-11-01'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;
GO

-- 同理，在课堂两表简化视图（对应 db-e17.1）上也会复现完全相同的 WHERE 陷阱：
SELECT
    c.CoopID,
    SUM(o.Amount) AS PaidAmount
FROM dbo.Cooperative AS c
LEFT JOIN dbo.vw_E17_MonthOrders AS o
    ON c.CoopID = o.CoopID
WHERE o.Status = N'已支付'
GROUP BY c.CoopID
ORDER BY c.CoopID;
GO

-- ----------------------------------------------------------------------------
-- 【反例 2】多表链式 LEFT JOIN 只改最后一层 ON，却直接 SUM(oi.*) 误算取消单 60 元
-- ----------------------------------------------------------------------------
-- 错因：OrderItem（oi）在连接 Orders（o）之前就已经把 O1703 的 2*30=60 拼上来了；
--       即使 o 因 Status <> N'已支付' 变成 NULL，oi 的列仍然非空！
-- 预期返回（错误把 COOP_C 的取消单 60.00 元算作有效成交！）：
--   COOP_A | 桥头合作社 | 100.00
--   COOP_B | 青溪合作社 | 200.00
--   COOP_C | 山南合作社 |  60.00  <-- 严重账目错误！
SELECT
    c.CoopID,
    c.CoopName,
    COALESCE(SUM(oi.Quantity * oi.UnitPrice), 0.00) AS WrongAmountWithCancelled
FROM dbo.Cooperative AS c
LEFT JOIN dbo.Product   AS p  ON c.CoopID    = p.CoopID
LEFT JOIN dbo.OrderItem AS oi ON p.ProductID = oi.ProductID
LEFT JOIN dbo.Orders    AS o  ON oi.OrderID  = o.OrderID
                             AND o.Status    = N'已支付'
                             AND o.OrderTime >= '2026-10-01'
                             AND o.OrderTime <  '2026-11-01'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;
GO

-- ----------------------------------------------------------------------------
-- 【反例 3】找到 3 行但忘记 COALESCE/ISNULL 补零，AVG 忽略 NULL 仍算出 150 元
-- ----------------------------------------------------------------------------
-- 预期返回：
--   RowCount = 3 | PaidCountNotNull = 2 | WrongAvgIgnoringNull = 150.00
WITH LeftJoinWithoutCoalesce AS (
    SELECT
        c.CoopID,
        c.CoopName,
        SUM(o.Amount) AS RawPaidAmount   -- COOP_C 此处为 NULL，而不是 0.00
    FROM dbo.Cooperative AS c
    LEFT JOIN dbo.vw_E17_MonthOrders AS o
        ON c.CoopID = o.CoopID
       AND o.Status = N'已支付'
    GROUP BY c.CoopID, c.CoopName
)
SELECT
    COUNT(*)                                  AS TotalRowsReturned,
    COUNT(RawPaidAmount)                      AS NonNullRowsCountedByAvg,
    CAST(AVG(RawPaidAmount) AS DECIMAL(10,2)) AS WrongAvgIgnoringNull
FROM LeftJoinWithoutCoalesce;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
