-- E10《实验二 · 创建和管理数据库与表》｜ 02-保留数据增产地列与边界验算.sql
-- 验证口径：【静态语法核对】【沙盒实算（逻辑等价 SQLite 内存版）】【尚待机房验证】
-- 目标：不删表、不丢旧记录，增加 Origin 列并回填 N'黔阳'；随后在必回滚事务内复验 -5/0/8 与 C999/C1 边界。

SET NOCOUNT ON;

IF DB_ID() <= 4
    THROW 51010, N'禁止在系统库操作，请先切换到个人练习库。', 1;

-- 一、改前快照（预期：1/2/4 行，P1=5）
SELECT N'改前' AS [阶段],
       (SELECT COUNT(*) FROM dbo.Product)  AS [商品],
       (SELECT COUNT(*) FROM dbo.Customer) AS [客户],
       (SELECT COUNT(*) FROM dbo.Orders)   AS [订单],
       Stock AS [P1库存]
FROM dbo.Product WHERE ProductID = 'P1';

-- 二、保留旧数据增加产地列（可空，避免已有行因无默认值而失败）
IF COL_LENGTH(N'dbo.Product', N'Origin') IS NULL
BEGIN
    ALTER TABLE dbo.Product ADD Origin NVARCHAR(20) NULL;
END;
GO

-- 观察：刚加列尚未回填时，已有记录的 Origin 为 NULL
SELECT N'仅加列未回填' AS [阶段], ProductID, ProductName, Stock, Origin
FROM dbo.Product WHERE ProductID = 'P1';

-- 三、定向回填 P1 产地（仅更新 Origin IS NULL 的目标行，保护人工已改过的值）
UPDATE dbo.Product
SET Origin = N'黔阳'
WHERE ProductID = 'P1' AND Origin IS NULL;

-- 四、改后快照（预期：1/2/4 行，P1库存=5，Origin='黔阳'）
SELECT N'改后' AS [阶段],
       (SELECT COUNT(*) FROM dbo.Product)  AS [商品],
       (SELECT COUNT(*) FROM dbo.Customer) AS [客户],
       (SELECT COUNT(*) FROM dbo.Orders)   AS [订单],
       Stock AS [P1库存],
       Origin AS [产地]
FROM dbo.Product WHERE ProductID = 'P1';

-- 五、边界复验（全部包裹在 ROLLBACK 事务内，确保测试完毕后库仍干净停留在 P1=5、订单=4）
-- 5.1 负库存 -5 应被 CHECK 拒绝（错误号 547）
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE dbo.Product SET Stock = -5 WHERE ProductID = 'P1';
    ROLLBACK TRANSACTION;
    PRINT N'[异常] 负库存 -5 竟然写入成功，请检查 CK_Product_Stock_NonNegative！';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    PRINT N'[预期拒绝 -5] 错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10)) + N' | ' + ERROR_MESSAGE();
END CATCH;

-- 5.2 合法边界 0 与 8 均应成功（演练完毕回滚恢复 5）
BEGIN TRANSACTION;
UPDATE dbo.Product SET Stock = 0 WHERE ProductID = 'P1';
SELECT N'测试售罄0' AS [用例], Stock FROM dbo.Product WHERE ProductID = 'P1';
UPDATE dbo.Product SET Stock = 8 WHERE ProductID = 'P1';
SELECT N'测试补货8' AS [用例], Stock FROM dbo.Product WHERE ProductID = 'P1';
ROLLBACK TRANSACTION;

-- 5.3 陌生客户 C999 应被外键拒绝（错误号 547）；已知客户 C1 合法（回滚恢复 4 单）
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (5, 'C999');
    ROLLBACK TRANSACTION;
    PRINT N'[异常] 陌生客户 C999 竟然写入成功，请检查 FK_Orders_Customer！';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    PRINT N'[预期拒绝 C999] 错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10)) + N' | ' + ERROR_MESSAGE();
END CATCH;

BEGIN TRANSACTION;
INSERT INTO dbo.Orders (OrderID, CustomerID) VALUES (5, 'C1');
SELECT N'测试合法C1' AS [用例], COUNT(*) AS [订单总数] FROM dbo.Orders;
ROLLBACK TRANSACTION;

-- 六、最终核对基线未受污染
SELECT (SELECT COUNT(*) FROM dbo.Product)  AS [商品],
       (SELECT COUNT(*) FROM dbo.Customer) AS [客户],
       (SELECT COUNT(*) FROM dbo.Orders)   AS [订单],
       (SELECT Stock FROM dbo.Product WHERE ProductID = 'P1')  AS [P1库存],
       (SELECT Origin FROM dbo.Product WHERE ProductID = 'P1') AS [P1产地];
