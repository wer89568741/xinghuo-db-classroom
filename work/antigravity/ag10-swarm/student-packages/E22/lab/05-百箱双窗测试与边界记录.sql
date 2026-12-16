-- ============================================================================
-- 【AG10 安全加固标准头】课次：E22 | 脚本：05-百箱双窗测试与边界记录.sql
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
-- 文件：05-百箱双窗测试与边界记录.sql（衔接 E23 R22 伏笔）
-- 验证口径：静态语法核对 / 教学模拟对照 / 尚待机房验证
-- 核心目的：展示“起始库存 100 箱双窗口通过”无法证明“库存仅剩 1 箱时并发安全”
-- ============================================================================

SET NOCOUNT ON;

-- [归属校验已由顶部四道防线统一接管，同时兼容 XiangNong_Stage5_E2*Lab 与 XN_E2*_*]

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

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
