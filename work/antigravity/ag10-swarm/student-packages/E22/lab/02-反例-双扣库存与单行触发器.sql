-- ============================================================================
-- 【AG10 安全加固标准头】课次：E22 | 脚本：02-反例-双扣库存与单行触发器.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E22_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E22 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E22 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E22';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E22 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E22_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E22_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E22 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E22_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- ============================================================================
-- 第 22 课《存储过程与触发器》（苏瑾的最终测试 · 工单 T08B）
-- 文件：02-反例-双扣库存与单行触发器.sql（对齐 AP-11 典型缺陷）
-- 验证口径：静态语法核对 / 尚待机房验证
-- 特别提醒：本脚本专门用于复现两大错误，复现完务必清理坏触发器再进入修复！
-- ============================================================================

SET NOCOUNT ON;

-- [归属校验已由顶部四道防线统一接管，同时兼容 XiangNong_Stage5_E2*Lab 与 XN_E2*_*]
GO

-- ============================================================================
-- 反例 A：存储过程扣一次库存 + 触发器再“热心帮忙”扣一次库存（双扣：40/60 -> 36/54）
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_Bad_DoubleDeduct
ON dbo.OrderItem
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    -- 错误做法：触发器越界再次扣减库存！
    UPDATE p
    SET p.Stock = p.Stock - i.TotalQty
    FROM dbo.Product AS p
    JOIN (
        SELECT ProductID, SUM(Quantity) AS TotalQty
        FROM inserted
        GROUP BY ProductID
    ) AS i ON p.ProductID = i.ProductID;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_PlaceOrder_BadDouble
    @OrderID    VARCHAR(20),
    @CustomerID VARCHAR(10)
AS
BEGIN
    SET NOCOUNT ON;
    -- 过程本身已经执行了扣库存
    INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
    VALUES (@OrderID, @CustomerID, SYSDATETIME(), N'已支付');

    UPDATE dbo.Product SET Stock = Stock - 2 WHERE ProductID = 'P1';
    UPDATE dbo.Product SET Stock = Stock - 3 WHERE ProductID = 'P2';

    -- 写入订单明细时，意外触发 trg_Bad_DoubleDeduct 又扣了一次！
    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
        (@OrderID, 'P1', 2, 59.00),
        (@OrderID, 'P2', 3, 39.00);
END;
GO

-- 运行反例 A 并回查（预期看到 P1=36、P2=54，明显虚减一倍！）
EXEC dbo.usp_PlaceOrder_BadDouble @OrderID = 'O2201_BAD1', @CustomerID = 'C1';

SELECT N'反例A-双扣结果（预期错误值 P1=36, P2=54）' AS 检查项, ProductID, Stock
FROM dbo.Product
WHERE ProductID IN ('P1', 'P2')
ORDER BY ProductID;
GO

-- 清理反例 A 并复位库存至 P1=40、P2=60
-- [AG10 安全加固] 严禁默认 DROP 对象；已验证归属后按需手动清理或使用 CREATE OR ALTER
-- DROP TRIGGER IF EXISTS dbo.trg_Bad_DoubleDeduct;
-- [AG10 安全加固] 严禁默认 DROP 对象；已验证归属后按需手动清理或使用 CREATE OR ALTER
-- DROP PROCEDURE IF EXISTS dbo.usp_PlaceOrder_BadDouble;
DELETE FROM dbo.OrderItem WHERE OrderID = 'O2201_BAD1';
DELETE FROM dbo.Orders    WHERE OrderID = 'O2201_BAD1';
UPDATE dbo.Product SET Stock = 40 WHERE ProductID = 'P1';
UPDATE dbo.Product SET Stock = 60 WHERE ProductID = 'P2';
GO

-- ============================================================================
-- 反例 B：标量变量触发器（假设 inserted 只有一行）导致多行插入漏处理！
-- 重点对比：SQL Server 触发器为语句级（一次批量 INSERT 只触发 1 次）
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_Bad_ScalarInserted
ON dbo.OrderItem
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    -- 致命错误：用标量变量接可能包含多行的 inserted 表，只保留其中一行！
    DECLARE @pid VARCHAR(10), @qty INT;
    SELECT @pid = ProductID, @qty = Quantity FROM inserted;
    UPDATE dbo.Product SET Stock = Stock - @qty WHERE ProductID = @pid;
END;
GO

INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
VALUES ('O2201_BAD2', 'C1', SYSDATETIME(), N'已支付');

-- 一条语句同时插入 P1×2 与 P2×3 两行明细：
INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
    ('O2201_BAD2', 'P1', 2, 59.00),
    ('O2201_BAD2', 'P2', 3, 39.00);

SELECT N'反例B-标量触发器漏扣（仅扣其中一行：38/60 或 40/57）' AS 检查项, ProductID, Stock
FROM dbo.Product
WHERE ProductID IN ('P1', 'P2')
ORDER BY ProductID;
GO

-- 清理反例 B 并恢复标准初态 P1=40、P2=60
-- [AG10 安全加固] 严禁默认 DROP 对象；已验证归属后按需手动清理或使用 CREATE OR ALTER
-- DROP TRIGGER IF EXISTS dbo.trg_Bad_ScalarInserted;
DELETE FROM dbo.OrderItem WHERE OrderID = 'O2201_BAD2';
DELETE FROM dbo.Orders    WHERE OrderID = 'O2201_BAD2';
UPDATE dbo.Product SET Stock = 40 WHERE ProductID = 'P1';
UPDATE dbo.Product SET Stock = 60 WHERE ProductID = 'P2';
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
