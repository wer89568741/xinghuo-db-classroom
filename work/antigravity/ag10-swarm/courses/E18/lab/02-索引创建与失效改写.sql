-- ============================================================================
-- 【AG10 安全加固标准头】课次：E18 | 脚本：02-索引创建与失效改写.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E18_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E18 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E18 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E18';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E18 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E18_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E18_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E18 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E18_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- 第18课 | 湘农鲜达 | 索引创建、删除与非 SARGable 慢查询改写（SQL Server T-SQL）
-- 验证口径：静态语法核对 / 尚待机房验证（机房请开启实际执行计划 Ctrl+M 与 SET STATISTICS IO ON）
SET NOCOUNT ON;
GO

-- 1. 创建前基线查询（2026-10 已支付订单，预期返回 O1801、O1802、O1803 共 3 行）
-- SET STATISTICS IO ON;
SELECT OrderID, CustomerID, OrderTime, Status
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderTime >= '2026-10-01'
  AND OrderTime <  '2026-11-01'
ORDER BY OrderTime;
GO

-- 2. 创建两个高价值非聚集索引 + 一个业务唯一索引（严禁全列盲目建索引）
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Orders_Status_OrderTime' AND object_id = OBJECT_ID(N'dbo.Orders'))
    -- [AG10 安全加固] 避免默认 DROP INDEX；重复创建请先检查 sys.indexes
    -- DROP INDEX IX_Orders_Status_OrderTime ON dbo.Orders;
CREATE NONCLUSTERED INDEX IX_Orders_Status_OrderTime
    ON dbo.Orders (Status, OrderTime)
    INCLUDE (CustomerID);
GO

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_OrderItem_ProductID' AND object_id = OBJECT_ID(N'dbo.OrderItem'))
    -- [AG10 安全加固] 避免默认 DROP INDEX；重复创建请先检查 sys.indexes
    -- DROP INDEX IX_OrderItem_ProductID ON dbo.OrderItem;
CREATE NONCLUSTERED INDEX IX_OrderItem_ProductID
    ON dbo.OrderItem (ProductID)
    INCLUDE (OrderID, Quantity, UnitPrice);
GO

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_Cooperative_CoopName' AND object_id = OBJECT_ID(N'dbo.Cooperative'))
    -- [AG10 安全加固] 避免默认 DROP INDEX；重复创建请先检查 sys.indexes
    -- DROP INDEX UQ_Cooperative_CoopName ON dbo.Cooperative;
CREATE UNIQUE NONCLUSTERED INDEX UQ_Cooperative_CoopName
    ON dbo.Cooperative (CoopName);
GO

-- 3. 建索引后同条件复查：结果集必须与步骤 1 完全一致
SELECT OrderID, CustomerID, OrderTime, Status
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderTime >= '2026-10-01'
  AND OrderTime <  '2026-11-01'
ORDER BY OrderTime;
GO

-- 4. 三类索引失效（非 SARGable）反例与合规改写对照

-- [反例 A] 对索引列套函数：退化全扫描
SELECT OrderID, CustomerID, OrderTime
FROM dbo.Orders
WHERE Status = N'已支付'
  AND YEAR(OrderTime) = 2026
  AND MONTH(OrderTime) = 10;

-- [正例 A] 半开区间范围改写（兼顾包含 10 月 31 日 21:45:00 的 O1803，绝不漏末日）
SELECT OrderID, CustomerID, OrderTime
FROM dbo.Orders
WHERE Status = N'已支付'
  AND OrderTime >= '2026-10-01'
  AND OrderTime <  '2026-11-01';

-- [反例 B] 前导通配符模糊匹配：破坏 B+ 树前缀定位
SELECT ProductID, ProductName, Price FROM dbo.Product WHERE ProductName LIKE N'%冰糖橙';

-- [正例 B] 前缀匹配或按分类精准筛选
SELECT ProductID, ProductName, Price FROM dbo.Product WHERE ProductName LIKE N'黔阳%';

-- [反例 C] 隐式类型转换（OrderID 为 varchar 却比较整型，非合法示范仅作对照）：
-- SELECT * FROM dbo.Orders WHERE OrderID = 1801;
-- [正例 C] 保持类型一致
SELECT OrderID, CustomerID, OrderTime, Status FROM dbo.Orders WHERE OrderID = 'O1801';
GO

-- 5. 安全清理冗余索引示例（DROP INDEX 不删除表内任何业务数据）
-- DROP INDEX IX_OrderItem_ProductID ON dbo.OrderItem;

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
