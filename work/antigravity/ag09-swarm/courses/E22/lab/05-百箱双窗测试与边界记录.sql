-- ============================================================================
-- 第 22 课《存储过程与触发器》（苏瑾的最终测试 · 工单 T08B）
-- 文件：05-百箱双窗测试与边界记录.sql（衔接 E23 R22 伏笔）
-- 验证口径：静态语法核对 / 教学模拟对照 / 尚待机房验证
-- 核心目的：展示“起始库存 100 箱双窗口通过”无法证明“库存仅剩 1 箱时并发安全”
-- ============================================================================

SET NOCOUNT ON;

IF DB_NAME() <> N'XiangNong_Stage5_E22Lab'
    THROW 52240, N'请切换到独立练习库 XiangNong_Stage5_E22Lab 再执行！', 1;

-- 1. 按苏瑾测试单右上角条件设置：起始库存 100 箱
DELETE FROM dbo.SettlementLog WHERE OrderID IN ('O2298', 'O2299');
DELETE FROM dbo.OrderItem     WHERE OrderID IN ('O2298', 'O2299');
DELETE FROM dbo.Orders        WHERE OrderID IN ('O2298', 'O2299');
UPDATE dbo.Product SET Stock = 100 WHERE ProductID = 'P1';

-- 2. 模拟两窗口分别调用 usp_PlaceOrder 各买 1 箱
DECLARE @c1 INT, @a1 DECIMAL(10,2), @c2 INT, @a2 DECIMAL(10,2);

EXEC dbo.usp_PlaceOrder 'O2298', 'C1', 'P1', 1, @c1 OUTPUT, @a1 OUTPUT;
EXEC dbo.usp_PlaceOrder 'O2299', 'C2', 'P1', 1, @c2 OUTPUT, @a2 OUTPUT;

SELECT
    @c1 AS 窗口1结果码_预期0,
    @c2 AS 窗口2结果码_预期0,
    (SELECT Stock FROM dbo.Product WHERE ProductID = 'P1') AS 剩余库存_预期98;

-- ============================================================================
-- 【反思停顿 · 衔接 E23 R22】
-- 起始库存 100 箱时，两笔订单各扣 1 箱剩 98 箱，完全没有触碰到“最后 1 箱”并发争抢边界！
-- 如果本班此刻主动提出“把起点改成 1 箱测双会话并发”，请写入交接风险清单：
-- 下节课 E23 将直接走【彩排提前拦截路线】，绝不为提前发现隐患的班级捏造正式事故！
-- ============================================================================
