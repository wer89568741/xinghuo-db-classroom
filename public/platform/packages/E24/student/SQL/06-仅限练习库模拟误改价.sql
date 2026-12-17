-- 第24课 | 湘农鲜达 | 四表练习 | 仅限练习库模拟误改价
-- 用 SSMS 打开。确认连接自己的本机实例，取消文字选区，整份执行（F5）。
-- 注意：本脚本会提交四行售价变更。必须先记下 05 输出的恢复时间。
-- 只在自己的四表练习库运行一次。若未记下时间，先返回手册第 9 页。
-- 左上角选择原练习库 XiangNong_Lab。不要选 master 或任何还原库。
SET NOCOUNT ON;
IF DB_NAME() <> N'XiangNong_Lab' OR @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
    THROW 51000, N'请切换到 XiangNong_Lab 并在未打开事务的新查询窗口执行。', 1;
SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM sys.extended_properties
 WHERE class = 0 AND name = N'E24FourTables'
 AND CONVERT(nvarchar(50),value) = N'StudentLab_v1')
    THROW 51001, N'缺少本套脚本的练习标记。请勿在其他数据库操作。', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID='O24052' AND CustomerID='C3')
     OR (SELECT COUNT(*) FROM dbo.Orders)<>5 OR (SELECT COUNT(*) FROM dbo.Product)<>4
        THROW 51007, N'请核对练习进度。应先完成王五下单。', 1;
    UPDATE dbo.Product SET Price=1.00
    WHERE (ProductID='P1' AND Stock=38 AND Price=59)
       OR (ProductID='P2' AND Stock=57 AND Price=39)
       OR (ProductID='P3' AND Stock=19 AND Price=88)
       OR (ProductID='P4' AND Stock=34 AND Price=68);
    IF @@ROWCOUNT <> 4 THROW 51008, N'练习数据不符，已取消改价。', 1;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
SELECT * FROM dbo.Product ORDER BY ProductID;
SELECT GETDATE() AS 事故发生后的查询时间;
