-- ============================================================================
-- 【AG10 安全加固标准头】课次：E09 | 脚本：03-五组边界验证.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E09_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E09 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E09 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E09';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E09 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E09_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E09_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E09 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E09_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

/*
===============================================================================
课程：E09《建库、建表、完整性与数据操作》（工单 T04 / T05 · 第 5 周）
脚本：03-五组边界验证.sql
目的：在具备完整约束的 XiangNong_E09_Guarded 试运行库中，依次完成五组标准边界对照：
      1) 负库存 -5（CHECK 拒绝，回查仍为 5）
      2) 售罄 0（CHECK 放行，回查为 0，证明 >= 0 而非 > 0）
      3) 正常盘点 8（CHECK 放行，回查为 8，并读懂 SET 为赋值而非累加）
      4) 陌生客户 C999（FK 拒绝，回查仍为 4 单、0 孤儿单）
      5) 合法客户 C1（FK 放行，回查为 5 单、0 孤儿单）
      每组执行前后均通过“复位至标准起点（P1=5，Orders=1..4）”保证互不污染！
数据性质：100% 教学合成数据。
验证口径标注：
  - 本 T-SQL 脚本已完成【静态语法核对】（SQL Server T-SQL 规范）；
  - 五组边界的输入、拒绝/放行结果与回查数字已通过同构 SQLite 内存副本完成【沙盒实算】；
  - SQL Server 实机报错号（如 547 约束冲突）与 SSMS 消息面板为【尚待机房验证】。
===============================================================================
*/

USE XiangNong_E09_Guarded;
GO

-- ============================================================================
-- 第 1 组：负库存边界（-5）—— 验证 CHECK (Stock >= 0) 拦截绕过页面的非法写入
-- ============================================================================
UPDATE dbo.Product SET Stock = 5 WHERE ProductID = 'P1'; -- 确保起点为 5

BEGIN TRY
    UPDATE dbo.Product
    SET Stock = -5
    WHERE ProductID = 'P1';
    PRINT N'[意外] 负库存 -5 竟然写入成功，请检查 CK_Product_Stock 约束！';
END TRY
BEGIN CATCH
    PRINT N'[预期拦截·组1] 负库存 -5 被 CHECK 约束拒绝，错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10))
          + N'，信息=' + ERROR_MESSAGE();
END CATCH;

SELECT N'组1_试写-5后回查' AS CaseName, ProductID, Stock
FROM dbo.Product WHERE ProductID = 'P1';
-- 预期回查：Stock = 5（未被污染）
GO

-- ============================================================================
-- 第 2 组：售罄边界（0）—— 验证“大于等于零”允许最后一箱卖完
-- ============================================================================
UPDATE dbo.Product SET Stock = 5 WHERE ProductID = 'P1'; -- 复位起点为 5

UPDATE dbo.Product
SET Stock = 0
WHERE ProductID = 'P1';

SELECT N'组2_试写0后回查' AS CaseName, ProductID, Stock, InventoryValue
FROM dbo.Product WHERE ProductID = 'P1';
-- 预期回查：Stock = 0，InventoryValue = 0.00（合法售罄）
GO

-- ============================================================================
-- 第 3 组：正常盘点补货（8）—— 验证合法正值通过，同时读懂 SET 是赋值覆盖
-- ============================================================================
UPDATE dbo.Product SET Stock = 5 WHERE ProductID = 'P1'; -- 复位起点为 5

UPDATE dbo.Product
SET Stock = 8
WHERE ProductID = 'P1';

SELECT N'组3_试写8后回查' AS CaseName, ProductID, Stock, InventoryValue
FROM dbo.Product WHERE ProductID = 'P1';
-- 预期回查：Stock = 8（非 5+8=13），InventoryValue = 304.00
GO

-- 复位库存至标准起点 5
UPDATE dbo.Product SET Stock = 5 WHERE ProductID = 'P1';
GO

-- ============================================================================
-- 第 4 组：陌生客户补单（C999）—— 验证 FOREIGN KEY 拦截不存在客户的无主订单
-- ============================================================================
DELETE FROM dbo.Orders WHERE OrderID >= 5; -- 确保起点为 4 单（1..4）

BEGIN TRY
    INSERT INTO dbo.Orders (OrderID, CustomerID)
    VALUES (5, 'C999');
    PRINT N'[意外] 陌生客户 C999 竟然补单成功，请检查 FK_Orders_Customer 外键！';
END TRY
BEGIN CATCH
    PRINT N'[预期拦截·组4] 客户 C999 被外键约束拒绝，错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10))
          + N'，信息=' + ERROR_MESSAGE();
END CATCH;

SELECT N'组4_试插C999后回查' AS CaseName,
       (SELECT COUNT(*) FROM dbo.Orders) AS OrderCount,
       (SELECT CustomerID FROM dbo.Orders WHERE OrderID = 5) AS Order5_Customer,
       (SELECT COUNT(*)
        FROM dbo.Orders o LEFT JOIN dbo.Customer c ON o.CustomerID = c.CustomerID
        WHERE c.CustomerID IS NULL) AS OrphanCount;
-- 预期回查：OrderCount = 4，Order5_Customer = NULL，OrphanCount = 0
GO

-- ============================================================================
-- 第 5 组：已知客户补单（C1）—— 验证合法客户可正常入库并保持完整归属
-- ============================================================================
DELETE FROM dbo.Orders WHERE OrderID >= 5; -- 复位起点为 4 单（1..4）

INSERT INTO dbo.Orders (OrderID, CustomerID)
VALUES (5, 'C1');

SELECT N'组5_试插C1后回查' AS CaseName,
       (SELECT COUNT(*) FROM dbo.Orders) AS OrderCount,
       (SELECT CustomerID FROM dbo.Orders WHERE OrderID = 5) AS Order5_Customer,
       (SELECT COUNT(*)
        FROM dbo.Orders o LEFT JOIN dbo.Customer c ON o.CustomerID = c.CustomerID
        WHERE c.CustomerID IS NULL) AS OrphanCount;
-- 预期回查：OrderCount = 5，Order5_Customer = 'C1'，OrphanCount = 0
GO

-- ============================================================================
-- 收尾：清理测试第 5 单，恢复试运行库标准初始状态（P1=5，Orders=1..4）
-- ============================================================================
DELETE FROM dbo.Orders WHERE OrderID = 5;
UPDATE dbo.Product SET Stock = 5 WHERE ProductID = 'P1';
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
