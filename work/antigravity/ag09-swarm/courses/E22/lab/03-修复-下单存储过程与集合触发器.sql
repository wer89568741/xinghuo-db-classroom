-- ============================================================================
-- 第 22 课《存储过程与触发器》（苏瑾的最终测试 · 工单 T08B）
-- 文件：03-修复-下单存储过程与集合触发器.sql（教师演示与核验脚本，严禁放入 student/）
-- 验证口径：静态语法核对 / 尚待机房验证
-- 职责单一原则：
--   1) 存储过程 usp_PlaceOrder：唯一负责库存校验与单次扣减，带 OUTPUT 状态回传
--   2) 触发器 trg_OrderItem_AuditSettlement：仅按 inserted 集合聚合写入 SettlementLog
-- ============================================================================

SET NOCOUNT ON;

IF DB_NAME() <> N'XiangNong_Stage5_E22Lab'
    THROW 52220, N'请切换到独立练习库 XiangNong_Stage5_E22Lab 再执行！', 1;
GO

-- 确保清理旧反例触发器
DROP TRIGGER IF EXISTS dbo.trg_Bad_DoubleDeduct;
DROP TRIGGER IF EXISTS dbo.trg_Bad_ScalarInserted;
GO

-- ============================================================================
-- 一、集合语义 AFTER INSERT 触发器（K135、K137、K138）
-- 严禁再次扣减 Product.Stock；支持单行、多行及同一合作社多款商品汇总
-- ============================================================================
CREATE OR ALTER TRIGGER dbo.trg_OrderItem_AuditSettlement
ON dbo.OrderItem
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    -- 防护：0 行插入直接退出
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    -- 按 (OrderID, CoopID) 集合聚合写入分社结算日志（支持多行插入与跨社订单）
    MERGE dbo.SettlementLog AS target
    USING (
        SELECT
            i.OrderID,
            p.CoopID,
            SUM(i.Quantity * i.UnitPrice) AS CoopAmount
        FROM inserted AS i
        JOIN dbo.Product AS p ON p.ProductID = i.ProductID
        GROUP BY i.OrderID, p.CoopID
    ) AS src
      ON target.OrderID = src.OrderID
     AND target.CoopID  = src.CoopID
     AND target.LogType = N'成交'
    WHEN MATCHED THEN
        UPDATE SET
            target.Amount   = target.Amount + src.CoopAmount,
            target.LoggedAt = SYSDATETIME()
    WHEN NOT MATCHED THEN
        INSERT (OrderID, CoopID, LogType, Amount, LoggedAt)
        VALUES (src.OrderID, src.CoopID, N'成交', src.CoopAmount, SYSDATETIME());
END;
GO

-- ============================================================================
-- 二、带输入参数、默认参数、OUTPUT 参数与错误处理的下单存储过程（K130–K133）
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_PlaceOrder
    @OrderID     VARCHAR(20),
    @CustomerID  VARCHAR(10),
    @ProductID   VARCHAR(10),
    @Qty         INT = 1,
    @ResultCode  INT OUTPUT,            -- 0=成功, -1=数量非法, -2=库存不足或商品不存在, -9=系统异常
    @OrderAmount DECIMAL(10,2) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @ResultCode = -9;
    SET @OrderAmount = 0.00;

    IF @Qty IS NULL OR @Qty <= 0
    BEGIN
        SET @ResultCode = -1;
        RETURN -1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @UnitPrice DECIMAL(10,2);
        SELECT @UnitPrice = Price
        FROM dbo.Product
        WHERE ProductID = @ProductID;

        -- 唯一库存扣减出口（带库存充足条件检查）
        UPDATE dbo.Product
        SET Stock = Stock - @Qty
        WHERE ProductID = @ProductID
          AND Stock >= @Qty;

        IF @@ROWCOUNT <> 1 OR @UnitPrice IS NULL
        BEGIN
            ROLLBACK TRANSACTION;
            SET @ResultCode = -2;
            RETURN -2;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID = @OrderID)
        BEGIN
            INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
            VALUES (@OrderID, @CustomerID, SYSDATETIME(), N'已支付');
        END

        -- 插入明细将自动触发 trg_OrderItem_AuditSettlement 写入结算流水（不会双扣库存）
        INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice)
        VALUES (@OrderID, @ProductID, @Qty, @UnitPrice);

        SET @OrderAmount = @Qty * @UnitPrice;
        SET @ResultCode = 0;

        COMMIT TRANSACTION;
        RETURN 0;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        SET @ResultCode = -9;
        THROW;
    END CATCH
END;
GO

-- ============================================================================
-- 三、验证 1：调用存储过程并双向声明 OUTPUT 参数（测试有货 + 缺货拦截）
-- ============================================================================
DECLARE @Code INT, @Amt DECIMAL(10,2), @Ret INT;

-- 1) 缺货拦截用例（尝试买 999 箱 P1，预期 ResultCode = -2，库存不变）
EXEC @Ret = dbo.usp_PlaceOrder
    @OrderID     = 'O2200_FAIL',
    @CustomerID  = 'C1',
    @ProductID   = 'P1',
    @Qty         = 999,
    @ResultCode  = @Code OUTPUT,
    @OrderAmount = @Amt  OUTPUT;

SELECT N'缺货校验（预期 Code=-2, Amt=0.00）' AS 测试用例, @Ret AS ReturnVal, @Code AS ResultCode, @Amt AS OrderAmount;
GO

-- ============================================================================
-- 四、验证 2：多行混合订单 O2201（P1×2@59.00 + P2×3@39.00，初态 40/60）三方对账
-- ============================================================================
-- 先确保标准初态 P1=40、P2=60 且清理旧 O2201
DELETE FROM dbo.SettlementLog WHERE OrderID = 'O2201';
DELETE FROM dbo.OrderItem     WHERE OrderID = 'O2201';
DELETE FROM dbo.Orders        WHERE OrderID = 'O2201';
UPDATE dbo.Product SET Stock = 40 WHERE ProductID = 'P1';
UPDATE dbo.Product SET Stock = 60 WHERE ProductID = 'P2';

BEGIN TRANSACTION;
    -- 单一职责：仅此一处按集合扣减本批明细库存
    INSERT INTO dbo.Orders (OrderID, CustomerID, OrderTime, Status)
    VALUES ('O2201', 'C1', SYSDATETIME(), N'已支付');

    UPDATE dbo.Product SET Stock = Stock - 2 WHERE ProductID = 'P1' AND Stock >= 2;
    UPDATE dbo.Product SET Stock = Stock - 3 WHERE ProductID = 'P2' AND Stock >= 3;

    -- 单条 INSERT 同时写入两行明细，验证语句级触发器对多行 inserted 一次完整处理！
    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity, UnitPrice) VALUES
        ('O2201', 'P1', 2, 59.00),
        ('O2201', 'P2', 3, 39.00);
COMMIT TRANSACTION;

-- 三方对账回查（严格预期：P1=38, P2=57；OrderItem 合计 235.00；SettlementLog COOP_A=118.00, COOP_B=117.00, 合计 235.00）
SELECT ProductID, ProductName, Stock AS 修复后库存_预期38与57
FROM dbo.Product
WHERE ProductID IN ('P1', 'P2')
ORDER BY ProductID;

SELECT OrderID, ProductID, Quantity, UnitPrice, (Quantity * UnitPrice) AS 明细小计
FROM dbo.OrderItem
WHERE OrderID = 'O2201'
ORDER BY ProductID;

SELECT OrderID, CoopID, LogType, Amount AS 分社结算额_预期118与117
FROM dbo.SettlementLog
WHERE OrderID = 'O2201'
ORDER BY CoopID;

SELECT
    (SELECT SUM(Quantity * UnitPrice) FROM dbo.OrderItem WHERE OrderID = 'O2201') AS 订单明细总额_预期235,
    (SELECT SUM(Amount) FROM dbo.SettlementLog WHERE OrderID = 'O2201')           AS 结算日志总额_预期235;
GO

-- 对象管理命令演示（K133：查看存储过程定义；需要清理时用 DROP PROCEDURE IF EXISTS）
-- EXEC sp_helptext N'dbo.usp_PlaceOrder';
-- DROP PROCEDURE IF EXISTS dbo.usp_PlaceOrder;
