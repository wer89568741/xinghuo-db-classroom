-- ============================================================================
-- 【AG10 安全加固标准头】课次：E15 | 脚本：02-简单查询连接子查询与反例实算.sql
-- 发放对象：【仅教师演示（严禁放入学生包）】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E15_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E15 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E15 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E15';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E15 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E15_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E15_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E15 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E15_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- ============================================================================
-- E15《简单查询、连接、子查询与统计》：K081–K097 全覆盖实算与反例脚本
-- ============================================================================
-- 【验证口径】：沙盒实算（先加载 lab/01-七表2026-10试运行起点.sql 后在离线 SQLite 沙盒执行）
-- 【教师专用讲评脚本】：不放入 student/ 目录；SQL Server 专属 TOP / SELECT INTO 见 lab/03。
-- ============================================================================

-- [Q01 · K081/K082/K085] SELECT 基本结构、列别名、计算列与 ORDER BY 排序
SELECT
    OrderID,
    ProductID,
    Quantity,
    UnitPrice,
    Quantity * UnitPrice AS LineAmount
FROM OrderItem
ORDER BY LineAmount DESC, OrderID ASC;

-- [Q02 · K084] DISTINCT 去重：核查 2026-10 订单有哪些离散状态（预期 2 行：已支付、已取消）
SELECT DISTINCT Status
FROM Orders
ORDER BY Status;

-- [Q03A · K083 反例] 三值逻辑陷阱：WHERE Remark = NULL（预期返回 0 行！）
SELECT OrderID, Status, Remark
FROM Orders
WHERE Remark = NULL;

-- [Q03B · K083 修正] 正确判空：WHERE Remark IS NULL（预期返回 1 行：O1502）
SELECT OrderID, Status, Remark
FROM Orders
WHERE Remark IS NULL;

-- [Q04 · K086] 聚合函数对比：COUNT(*) vs COUNT(Remark)（预期 3 vs 2，验证聚合忽略 NULL）
SELECT
    COUNT(*)      AS TotalOrders,
    COUNT(Remark) AS NonNullRemarkOrders
FROM Orders;

-- [Q05A · K087/K088 反例] WHERE 行级过滤误砍 80 元明细（预期 COOP_A=100, COOP_B=120，少了 80 元！）
SELECT
    p.CoopID,
    SUM(oi.Quantity * oi.UnitPrice) AS WrongCoopTotal
FROM Orders o
INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
INNER JOIN Product p    ON oi.ProductID = p.ProductID
WHERE o.Status = '已支付'
  AND oi.Quantity * oi.UnitPrice >= 100
GROUP BY p.CoopID
ORDER BY p.CoopID;

-- [Q05B · K087/K088 修正] GROUP BY + HAVING 组级过滤（预期仅返回 COOP_B = 200.0，完整保留 80 元明细）
SELECT
    p.CoopID,
    SUM(oi.Quantity * oi.UnitPrice) AS PaidCoopTotal
FROM Orders o
INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
INNER JOIN Product p    ON oi.ProductID = p.ProductID
WHERE o.Status = '已支付'
GROUP BY p.CoopID
HAVING SUM(oi.Quantity * oi.UnitPrice) >= 150
ORDER BY p.CoopID;

-- [Q06 · K089] 内连接（运营口径：仅已成交合作社，预期 2 行：COOP_A=100, COOP_B=200，社均 150.0）
WITH PaidByCoop AS (
    SELECT
        c.CoopID,
        c.CoopName,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Cooperative c
    INNER JOIN Product p    ON c.CoopID = p.CoopID
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o     ON oi.OrderID = o.OrderID
    WHERE o.Status = '已支付'
    GROUP BY c.CoopID, c.CoopName
)
SELECT COUNT(*) AS SoldCoopCount, SUM(PaidSales) AS TotalPaid, AVG(PaidSales) AS SoldCoopAvg
FROM PaidByCoop;

-- [Q07A · K090 反例] LEFT JOIN 后在 WHERE 筛选右表状态导致退化（预期仍只返回 2 行，COOP_C 消失！）
SELECT
    c.CoopID,
    c.CoopName,
    SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
FROM Cooperative c
LEFT JOIN Product p    ON c.CoopID = p.CoopID
LEFT JOIN OrderItem oi ON p.ProductID = oi.ProductID
LEFT JOIN Orders o     ON oi.OrderID = o.OrderID
WHERE o.Status = '已支付'
GROUP BY c.CoopID, c.CoopName
ORDER BY c.CoopID;

-- [Q07B · K090 修正] 正确 LEFT JOIN（先聚合已支付派生表再左连接）+ COALESCE 补零（预期 3 行：100/200/0，均 100.0）
WITH PaidAgg AS (
    SELECT
        p.CoopID,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p    ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付'
    GROUP BY p.CoopID
)
SELECT
    c.CoopID,
    c.CoopName,
    COALESCE(pa.PaidSales, 0.0) AS PaidSales
FROM Cooperative c
LEFT JOIN PaidAgg pa ON c.CoopID = pa.CoopID
ORDER BY c.CoopID;

-- [Q07C · K090 全社均值核算] 县助农办口径（分母=3，预期 AllSignedCount=3, TotalPaid=300.0, AllSignedAvg=100.0）
WITH PaidAgg AS (
    SELECT
        p.CoopID,
        SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p    ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付'
    GROUP BY p.CoopID
),
AllCoops AS (
    SELECT c.CoopID, COALESCE(pa.PaidSales, 0.0) AS PaidSales
    FROM Cooperative c
    LEFT JOIN PaidAgg pa ON c.CoopID = pa.CoopID
)
SELECT COUNT(*) AS AllSignedCount, SUM(PaidSales) AS TotalPaid, AVG(PaidSales) AS AllSignedAvg
FROM AllCoops;

-- [Q08 · K091] 右外连接（RIGHT JOIN 等价写法：预期同样返回 3 行 100/200/0）
WITH PaidAgg AS (
    SELECT p.CoopID, SUM(oi.Quantity * oi.UnitPrice) AS PaidSales
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p    ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付'
    GROUP BY p.CoopID
)
SELECT
    c.CoopID,
    c.CoopName,
    COALESCE(pa.PaidSales, 0.0) AS PaidSales
FROM PaidAgg pa
RIGHT JOIN Cooperative c ON pa.CoopID = c.CoopID
ORDER BY c.CoopID;

-- [Q09 · K092] 自连接（SELF JOIN）：同分类商品价差两两比对（P2:100 > P4:60 > P1:50 > P3:40，预期 6 对）
SELECT
    p1.ProductID   AS HigherProductID,
    p1.Price       AS HigherPrice,
    p2.ProductID   AS LowerProductID,
    p2.Price       AS LowerPrice,
    p1.Price - p2.Price AS PriceDiff
FROM Product p1
INNER JOIN Product p2
    ON p1.CategoryID = p2.CategoryID
   AND p1.Price > p2.Price
ORDER BY p1.Price DESC, p2.Price DESC;

-- [Q10A · K093] IN 子查询：查找 2026-10 有已支付成交的合作社（预期 2 行：COOP_A, COOP_B）
SELECT CoopID, CoopName
FROM Cooperative
WHERE CoopID IN (
    SELECT DISTINCT p.CoopID
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    INNER JOIN Product p    ON oi.ProductID = p.ProductID
    WHERE o.Status = '已支付'
)
ORDER BY CoopID;

-- [Q10B · K093 反例] NOT IN 遇 NULL 陷阱（预期返回 0 行！演示为何禁止直接用不带判空的 NOT IN）
SELECT CoopID, CoopName
FROM Cooperative
WHERE CoopID NOT IN ('COOP_A', 'COOP_B', NULL);

-- [Q11 · K094] NOT EXISTS 子查询：安全找回零成交签约社（预期 1 行：COOP_C，免疫 NULL 污染）
SELECT c.CoopID, c.CoopName
FROM Cooperative c
WHERE NOT EXISTS (
    SELECT 1
    FROM Product p
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o     ON oi.OrderID = o.OrderID
    WHERE p.CoopID = c.CoopID
      AND o.Status = '已支付'
)
ORDER BY c.CoopID;

-- [Q12 · K095] 比较运算符标量子查询：找出单笔金额高于已支付订单均额(150元)的订单（预期 1 行：O1502=200）
WITH PaidOrderTotals AS (
    SELECT o.OrderID, SUM(oi.Quantity * oi.UnitPrice) AS OrderTotal
    FROM Orders o
    INNER JOIN OrderItem oi ON o.OrderID = oi.OrderID
    WHERE o.Status = '已支付'
    GROUP BY o.OrderID
)
SELECT OrderID, OrderTotal
FROM PaidOrderTotals
WHERE OrderTotal > (SELECT AVG(OrderTotal) FROM PaidOrderTotals);

-- [Q13 · K096] 相关子查询：由外层 Cooperative 逐社驱动计算有效成交额（预期 3 行：100/200/0）
SELECT
    c.CoopID,
    c.CoopName,
    COALESCE((
        SELECT SUM(oi.Quantity * oi.UnitPrice)
        FROM Product p
        INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
        INNER JOIN Orders o     ON oi.OrderID = o.OrderID
        WHERE p.CoopID = c.CoopID
          AND o.Status = '已支付'
    ), 0.0) AS PaidSales
FROM Cooperative c
ORDER BY c.CoopID;

-- [Q14 · K097] UNION 并运算：合并“有成交合作社”与“零成交待回访社”形成完整 3 行县里通报清单
SELECT c.CoopID, c.CoopName, '有成交' AS ReportTag
FROM Cooperative c
WHERE EXISTS (
    SELECT 1
    FROM Product p
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o     ON oi.OrderID = o.OrderID
    WHERE p.CoopID = c.CoopID AND o.Status = '已支付'
)
UNION
SELECT c.CoopID, c.CoopName, '待回访（零成交）' AS ReportTag
FROM Cooperative c
WHERE NOT EXISTS (
    SELECT 1
    FROM Product p
    INNER JOIN OrderItem oi ON p.ProductID = oi.ProductID
    INNER JOIN Orders o     ON oi.OrderID = o.OrderID
    WHERE p.CoopID = c.CoopID AND o.Status = '已支付'
)
ORDER BY CoopID;

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
