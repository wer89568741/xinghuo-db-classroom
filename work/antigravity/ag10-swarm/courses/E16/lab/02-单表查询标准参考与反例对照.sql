-- ============================================================================
-- 【AG10 安全加固标准头】课次：E16 | 脚本：02-单表查询标准参考与反例对照.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E16_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E16 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E16 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E16';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E16 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E16_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E16_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E16 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E16_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- =============================================================================
-- 【教师专用参考与反例脚本 · 严禁下发至 student/ 目录】
-- 课次：E16《实验四 · 简单查询》（XiangNong_Stage5_E16Lab）
-- 验证口径：【静态语法核对】【尚待机房验证】（等价 SQLite 实算闭环见 tests/verify-e16.mjs）
-- =============================================================================

USE [XiangNong_Stage5_E16Lab];
GO

-- [Q1] 2026 年 10 月已支付订单明细（预期 4 行，合计 300.00 元，自动排除 9 月 O1608）
SELECT OrderID, CoopID, OrderDate, OrderAmount, Status
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
ORDER BY OrderDate ASC, OrderID ASC;

-- [Q1-反例] 漏写日期范围：混入 2026-09-28 的 O1608(90 元)，总额虚增至 390.00 元（5 行）
SELECT OrderID, CoopID, OrderDate, OrderAmount
FROM dbo.Orders
WHERE Status = N'已支付'
ORDER BY OrderDate ASC, OrderID ASC;

-- [Q2] 2026 年 10 月异常/未成交订单定位（IN + 金额降序，预期 3 行：O1606=150, O1605=60, O1607=50）
SELECT OrderID, CoopID, OrderDate, OrderAmount, Status, DispatchNote
FROM dbo.Orders
WHERE OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
  AND Status IN (N'待支付', N'已取消', N'已退款')
ORDER BY OrderAmount DESC, OrderID ASC;

-- [Q3] 商品表价格闭区间 BETWEEN 40 AND 60（预期 4 行：P1=50, P3=40, P4=60, P5=50）
-- 对照开区间 Price > 40 AND Price < 60 仅返回 2 行（P1, P5）
SELECT ProductID, ProductName, CoopID, Price
FROM dbo.Product
WHERE Price BETWEEN 40.00 AND 60.00
ORDER BY Price ASC, ProductID ASC;

-- [Q4] 商品去重合作社（DISTINCT，预期 3 行：COOP_A, COOP_B, COOP_C）
SELECT DISTINCT CoopID
FROM dbo.Product
ORDER BY CoopID ASC;

-- [Q5] 高价商品前三名（SQL Server 专属 TOP 3；SQLite 沙盒等价语法为 LIMIT 3）
-- 预期 3 行：P2(80.00), P4(60.00), P1(50.00)（Price 相同按 ProductID 升序稳定排序）
SELECT TOP 3 ProductID, ProductName, Price, Stock
FROM dbo.Product
ORDER BY Price DESC, ProductID ASC;

-- [Q6-反例A] 空值误用等号：WHERE Origin = NULL 恒返回 0 行
SELECT ProductID, ProductName, Origin
FROM dbo.Product
WHERE Origin = NULL;

-- [Q6-修正A] 正确空值判别：WHERE Origin IS NULL 返回 2 行（P5, P6）
SELECT ProductID, ProductName, Origin
FROM dbo.Product
WHERE Origin IS NULL
ORDER BY ProductID ASC;

-- [Q7-反例B与对比] LIKE 通配符精度：'%橙%' 返回 4 款（含果干 P6），'%冰糖橙%' 精准返回 2 款（P1, P2）
SELECT ProductID, ProductName, CategoryID
FROM dbo.Product
WHERE ProductName LIKE N'%橙%'
ORDER BY ProductID ASC;

SELECT ProductID, ProductName, CategoryID
FROM dbo.Product
WHERE ProductName LIKE N'%冰糖橙%'
ORDER BY ProductID ASC;

-- [Q8-反例C] COUNT(*) vs COUNT(可空列) 计数差异
-- Product 预期：TotalRows=6, NonNullOrigin=4（差 2）
-- Orders  预期：TotalOrders=8, NonNullDispatch=6（差 2）
SELECT COUNT(*) AS TotalRows, COUNT(Origin) AS NonNullOrigin
FROM dbo.Product;

SELECT COUNT(*) AS TotalOrders, COUNT(DispatchNote) AS NonNullDispatch
FROM dbo.Orders;

-- [Q9-基础分组] 2026-10 已支付订单按合作社汇总（预期 2 行：COOP_A 2笔 100.00；COOP_B 2笔 200.00；COOP_C 不出现）
SELECT CoopID,
       COUNT(*)         AS PaidOrderCount,
       SUM(OrderAmount) AS PaidTotal
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
GROUP BY CoopID
ORDER BY CoopID ASC;

-- [Q10-反例D] 误将“整月满 100”写进 WHERE（分组前先删单行 < 100）
-- 预期仅 1 行：COOP_B 1笔 120.00（COOP_A 整组消失，COOP_B 丢失 80 元的 O1604）
SELECT CoopID,
       COUNT(*)         AS OrderCount,
       SUM(OrderAmount) AS TotalAmount
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
  AND OrderAmount >= 100.00
GROUP BY CoopID
ORDER BY CoopID ASC;

-- [Q10-修正D] 正确在 HAVING 筛整月合计 >= 100（预期 2 行：COOP_A=100.00, COOP_B=200.00）
SELECT CoopID,
       COUNT(*)         AS OrderCount,
       SUM(OrderAmount) AS TotalAmount
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
GROUP BY CoopID
HAVING SUM(OrderAmount) >= 100.00
ORDER BY CoopID ASC;

-- [Q10-边界对照] HAVING SUM(OrderAmount) > 100（预期仅 1 行：COOP_B=200.00）
SELECT CoopID,
       COUNT(*)         AS OrderCount,
       SUM(OrderAmount) AS TotalAmount
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderDate >= '2026-10-01'
  AND OrderDate <  '2026-11-01'
GROUP BY CoopID
HAVING SUM(OrderAmount) > 100.00
ORDER BY CoopID ASC;

-- [Q11-迁移练习] Product 表按合作社分组，筛出在售款数 >= 2 且均价 <= 65 的合作社
-- 预期 2 行：COOP_A（3款，均价 45.00，售罄 1 款）、COOP_B（2款，均价 60.00，售罄 0 款）
SELECT CoopID,
       COUNT(*)                                       AS ProductCount,
       CAST(AVG(Price) AS DECIMAL(10,2))              AS AvgPrice,
       SUM(CASE WHEN Stock = 0 THEN 1 ELSE 0 END)     AS SoldOutCount
FROM dbo.Product
GROUP BY CoopID
HAVING COUNT(*) >= 2 AND AVG(Price) <= 65.00
ORDER BY CoopID ASC;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
