-- ============================================================================
-- 【AG10 安全加固标准头】课次：E09 | 脚本：04-错误反例与恢复.sql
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
脚本：04-错误反例与恢复.sql
目的：汇总 E09 课堂与机房最典型的 5 类高频错误反例及标准恢复方案：
      反例 A：把 CHECK 误写成 Stock > 0，导致“卖空最后一箱（0）”合法业务被误杀；
      反例 B：先建子表后建父表 / 先删父表后删子表（违反外键依赖顺序，K077 / K158）；
      反例 C：向已有负库存脏数据的表直接加 CHECK 约束失败，演示“先查脏数据→修正→再加约束”（K076）；
      反例 D：DELETE 删除已被订单引用的客户 C1 被外键拦截，演示正确处理顺序（K080 / K158）；
      反例 E：UPDATE/DELETE 读懂 WHERE 影响范围（预览先行 + 事务保护回滚，K079 / K080）。
数据性质：100% 教学合成数据。
验证口径标注：
  - 本 T-SQL 脚本已完成【静态语法核对】（SQL Server T-SQL 规范）；
  - 核心错误与修复逻辑已通过同构 SQLite 副本完成【沙盒实算】；
  - SQL Server 专属错误号（547/3726）与 TRY/CATCH 行为为【尚待机房验证】。
===============================================================================
*/

-- ============================================================================
-- 反例 A：CHECK (Stock > 0) 误杀“售罄=0”及修复
-- ============================================================================
USE XiangNong_E09_Guarded;
GO

-- 模拟误改约束为 Stock > 0
ALTER TABLE dbo.Product DROP CONSTRAINT CK_Product_Stock;
ALTER TABLE dbo.Product ADD CONSTRAINT CK_Product_Stock_Wrong CHECK (Stock > 0);
GO

BEGIN TRY
    -- 卖完最后一箱，库存归 0，却被过严的约束误杀！
    UPDATE dbo.Product SET Stock = 0 WHERE ProductID = 'P1';
END TRY
BEGIN CATCH
    PRINT N'[反例A·误杀合法售罄] 写成 Stock > 0 时，更新为 0 报错：' + ERROR_MESSAGE();
END CATCH;
GO

-- 修复方案 A：删掉错误约束，恢复正确的 Stock >= 0，并复测 0 合法通过、再复位回 5
ALTER TABLE dbo.Product DROP CONSTRAINT CK_Product_Stock_Wrong;
ALTER TABLE dbo.Product ADD CONSTRAINT CK_Product_Stock CHECK (Stock >= 0);
UPDATE dbo.Product SET Stock = 0 WHERE ProductID = 'P1';
SELECT N'修复A后_试写0' AS Stage, ProductID, Stock FROM dbo.Product WHERE ProductID = 'P1';
UPDATE dbo.Product SET Stock = 5 WHERE ProductID = 'P1'; -- 恢复起点 5
GO

-- ============================================================================
-- 反例 B：DROP TABLE 顺序错误（存在外键引用时直接删父表 Customer）（K077）
-- ============================================================================
BEGIN TRY
    -- [教学反例：仅在确认已切入个人练习库 XN_E09_* 后取消注释单句体验 3726 外键拦截]
    -- DROP TABLE dbo.Customer;
END TRY
BEGIN CATCH
    PRINT N'[反例B·删父表被拒] 存在 Orders 外键引用时不可直接 DROP Customer：' + ERROR_MESSAGE();
END CATCH;
-- 正确顺序（仅示意，不破坏当前库）：
--   若确实需要重建整组表，应先 DROP TABLE dbo.Orders; 再 DROP TABLE dbo.Customer; DROP TABLE dbo.Product;
GO

-- ============================================================================
-- 反例 C：给含脏数据（Stock = -5）的无约束副本直接补加 CHECK 失败及修复（K076）
-- ============================================================================
USE XiangNong_E09_Plain;
GO

-- 当前 XiangNong_E09_Plain 中 P1 的 Stock 在脚本 01 中已被写成 -5
BEGIN TRY
    ALTER TABLE dbo.Product
    ADD CONSTRAINT CK_Plain_Product_Stock CHECK (Stock >= 0);
END TRY
BEGIN CATCH
    PRINT N'[反例C·历史脏数据阻止加约束] 表中已有 Stock=-5，直接 ADD CONSTRAINT 失败：' + ERROR_MESSAGE();
END CATCH;
GO

-- 修复方案 C：第一步先查清违规记录；第二步核对仓单并修正为合法起点 5；第三步再补加 CHECK
SELECT N'修复C_步骤1_定位脏数据' AS Step, ProductID, ProductName, Stock
FROM dbo.Product
WHERE Stock < 0;

UPDATE dbo.Product
SET Stock = 5
WHERE ProductID = 'P1' AND Stock < 0;

ALTER TABLE dbo.Product
ADD CONSTRAINT CK_Plain_Product_Stock CHECK (Stock >= 0);

SELECT N'修复C_步骤3_补约束后回查' AS Step, ProductID, Stock
FROM dbo.Product WHERE ProductID = 'P1';
GO

-- 同样清理无约束副本中的孤儿订单 C999 后，才能成功补加外键约束
SELECT N'修复C_定位孤儿订单' AS Step, o.OrderID, o.CustomerID
FROM dbo.Orders o
LEFT JOIN dbo.Customer c ON o.CustomerID = c.CustomerID
WHERE c.CustomerID IS NULL;

DELETE FROM dbo.Orders
WHERE OrderID = 5 AND CustomerID = 'C999';

ALTER TABLE dbo.Orders
ADD CONSTRAINT FK_Plain_Orders_Customer FOREIGN KEY (CustomerID) REFERENCES dbo.Customer(CustomerID);
GO

-- ============================================================================
-- 反例 D：DELETE 被引用的客户 C1 被外键拦截（K080 / K158）
-- ============================================================================
USE XiangNong_E09_Guarded;
GO

BEGIN TRY
    DELETE FROM dbo.Customer WHERE CustomerID = 'C1';
END TRY
BEGIN CATCH
    PRINT N'[反例D·删在用客户被拒] C1 尚有关联订单，外键默认 NO ACTION 拒绝删除：' + ERROR_MESSAGE();
END CATCH;
-- 教学提示：真实业务中不随意物理删除有历史订单的客户，通常采用“停用标记”或先按规范处理子表记录。
GO

-- ============================================================================
-- 反例 E：读懂 UPDATE / DELETE 的 WHERE 范围（先 SELECT 验证命中行，再改动）（K079 / K080）
-- ============================================================================
-- 先查范围（确认只命中 1 行）：
SELECT N'改前先查范围' AS Step, ProductID, ProductName, Stock
FROM dbo.Product
WHERE ProductID = 'P1';

-- 使用显式事务演练后回滚，避免污染基线（预告 E12 数据操作安全习惯）：
BEGIN TRAN;
    UPDATE dbo.Product
    SET Stock = 8
    WHERE ProductID = 'P1';

    SELECT N'事务内查看影响行数与结果' AS Step, @@ROWCOUNT AS AffectedRows, ProductID, Stock
    FROM dbo.Product WHERE ProductID = 'P1';
ROLLBACK TRAN;

SELECT N'回滚后确认恢复基线5' AS Step, ProductID, Stock
FROM dbo.Product WHERE ProductID = 'P1';
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
