-- ============================================================================
-- 【AG10 安全加固标准头】课次：E12 | 脚本：03-增删改定向实操与回查验证.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E12_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E12 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E12 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E12';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E12 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E12_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E12_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E12 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E12_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- ============================================================================
-- E12 实验三 · 03-增删改定向实操与回查验证.sql
-- 验证口径标注：【沙盒实算】（见 tests/verify-e12.mjs） / 【尚待机房验证】（SSMS 实机执行）
-- 覆盖知识点：K079 (UPDATE)、K078 (INSERT)、K080 (DELETE)、K173 (综合实操)
-- ============================================================================

-- -------------------- Part A: K079 先查后改定向更新 P1 --------------------
-- A1. 先用与更新完全一致的 WHERE 条件做 SELECT，确认只命中 1 行且原价为 2
SELECT ProductID, ProductName, Price
FROM Product
WHERE ProductID = 'P1';

-- A2. 在事务内执行定向 UPDATE，确认受影响行数 = 1
BEGIN TRANSACTION;

UPDATE Product
SET Price = 1
WHERE ProductID = 'P1';

-- A3. 全表回查：预期 P1=1, P2=3, P3=4（证明其余两款未受波及）
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

COMMIT TRANSACTION;

-- -------------------- Part B: K078 显式列名 INSERT 新品 --------------------
-- B1. 按显式列名插入试卖新品 P4（预期影响 1 行，总行数 3 -> 4）
INSERT INTO Product (ProductID, ProductName, Price)
VALUES ('P4', N'山南生态蜜柚', 5);

SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

-- B2. [边界反例，机房逐条试跑并记录原始拦截信息]
-- 反例 1（重复主键冲突）：INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P1', N'重复橙子', 6);
-- 反例 2（违反 CHECK Price >= 0）：INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P5', N'非法负价', -2);

-- -------------------- Part C: K080 先查后删定向清理 P4 --------------------
-- C1. 先查确认仅锁定测试品 P4（返回 1 行）
SELECT ProductID, ProductName, Price
FROM Product
WHERE ProductID = 'P4';

-- C2. 按主键定向删除（预期影响 1 行，总行数 4 -> 3）
BEGIN TRANSACTION;

DELETE FROM Product
WHERE ProductID = 'P4';

-- C3. 全表回查确认回到洁净 3 行 [1, 3, 4]
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

COMMIT TRANSACTION;

-- -------------------- Part D: 无 WHERE 删除反例与回滚止损 --------------------
BEGIN TRANSACTION;

DELETE FROM Product; -- 预期影响 3 行（全表清空！）
SELECT COUNT(*) AS RemainingAfterUnsafeDelete FROM Product; -- 预期 0

ROLLBACK TRANSACTION; -- 立即救回全表！

SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID; -- 预期完整救回 3 行 [1, 3, 4]

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
