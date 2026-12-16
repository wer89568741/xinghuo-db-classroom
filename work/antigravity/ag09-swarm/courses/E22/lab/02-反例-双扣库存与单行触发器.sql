-- ============================================================================
-- 第 22 课《存储过程与触发器》（苏瑾的最终测试 · 工单 T08B）
-- 文件：02-反例-双扣库存与单行触发器.sql（对齐 AP-11 典型缺陷）
-- 验证口径：静态语法核对 / 尚待机房验证
-- 特别提醒：本脚本专门用于复现两大错误，复现完务必清理坏触发器再进入修复！
-- ============================================================================

SET NOCOUNT ON;

IF DB_NAME() <> N'XiangNong_Stage5_E22Lab'
    THROW 52210, N'请切换到独立练习库 XiangNong_Stage5_E22Lab 再执行反例！', 1;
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
DROP TRIGGER IF EXISTS dbo.trg_Bad_DoubleDeduct;
DROP PROCEDURE IF EXISTS dbo.usp_PlaceOrder_BadDouble;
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
DROP TRIGGER IF EXISTS dbo.trg_Bad_ScalarInserted;
DELETE FROM dbo.OrderItem WHERE OrderID = 'O2201_BAD2';
DELETE FROM dbo.Orders    WHERE OrderID = 'O2201_BAD2';
UPDATE dbo.Product SET Stock = 40 WHERE ProductID = 'P1';
UPDATE dbo.Product SET Stock = 60 WHERE ProductID = 'P2';
GO
