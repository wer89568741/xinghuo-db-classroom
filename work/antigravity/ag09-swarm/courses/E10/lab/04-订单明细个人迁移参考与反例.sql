-- E10《实验二 · 创建和管理数据库与表》｜ 04-订单明细个人迁移参考与反例.sql
-- 【教师专用参考解 · 严禁放入 student/ 学生分发包】
-- 验证口径：【静态语法核对】【沙盒实算（逻辑等价 SQLite 内存版）】【尚待机房验证】
-- 用途：供教师在收卷/讲评时对照审核学生末尾 15 分钟的 OrderItem 独立迁移设计。

SET NOCOUNT ON;

IF DB_ID() <= 4
    THROW 51010, N'请先切换到个人练习库。', 1;

-- 1. 建订单明细表（复合主键防同单重复商品行；双外键守订单与商品存在性；CHECK 守购买量严格 > 0）
IF OBJECT_ID(N'dbo.OrderItem', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrderItem (
        OrderID   INT         NOT NULL,
        ProductID VARCHAR(10) NOT NULL,
        Quantity  INT         NOT NULL,
        CONSTRAINT PK_OrderItem PRIMARY KEY (OrderID, ProductID),
        CONSTRAINT FK_OrderItem_Orders  FOREIGN KEY (OrderID)   REFERENCES dbo.Orders (OrderID),
        CONSTRAINT FK_OrderItem_Product FOREIGN KEY (ProductID) REFERENCES dbo.Product (ProductID),
        CONSTRAINT CK_OrderItem_Qty_Positive CHECK (Quantity > 0)
    );
END;

-- 2. 合法对照写入：(OrderID=1, ProductID='P1', Quantity=2) 应成功
IF NOT EXISTS (SELECT 1 FROM dbo.OrderItem WHERE OrderID = 1 AND ProductID = 'P1')
    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity) VALUES (1, 'P1', 2);

-- 3. 反例一：购买数量为 0 -> 预期被 CK_OrderItem_Qty_Positive 拒绝（错误号 547）
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity) VALUES (2, 'P1', 0);
    ROLLBACK TRANSACTION;
    PRINT N'[异常] 购买数量为 0 竟然写入成功，请核查是否误写成 Quantity >= 0！';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    PRINT N'[预期拒绝 Quantity=0] 错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10)) + N' | ' + ERROR_MESSAGE();
END CATCH;

-- 4. 反例二：商品编号 P999 不存在 -> 预期被 FK_OrderItem_Product 拒绝（错误号 547）
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.OrderItem (OrderID, ProductID, Quantity) VALUES (2, 'P999', 1);
    ROLLBACK TRANSACTION;
    PRINT N'[异常] 不存在商品 P999 竟然写入成功，请核查外键约束！';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    PRINT N'[预期拒绝 P999] 错误号=' + CAST(ERROR_NUMBER() AS NVARCHAR(10)) + N' | ' + ERROR_MESSAGE();
END CATCH;

-- 5. 回查明细表（预期仅 1 条合法记录：(1, 'P1', 2)）
SELECT OrderID, ProductID, Quantity FROM dbo.OrderItem ORDER BY OrderID, ProductID;
