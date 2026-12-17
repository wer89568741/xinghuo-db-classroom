-- ============================================================================
-- 【AG10 安全加固标准头】课次：E12 | 脚本：01-起点初始化与先查核验.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：1) 已新建空个人练习库（如 XN_E12_<学号末四位> 或 XiangNong_Stage*）；2) 无未提交事务与隐式事务；3) 目标库无已有用户表/视图。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：写入归属扩展属性 XN_LabLesson=E12，成功建立本课实验基线表与合成数据，严禁默认 DROP TABLE/DROP DATABASE。
-- 停止条件：命中系统库(DB_ID<=4)、受保护五库(XiangNong_Lab*/XN24_01)、非白名单库名、未提交事务、已有非本实验对象/归属不明或重复初始化时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 初始化脚本严格归属守卫（严禁默认 DROP TABLE / DROP DATABASE）】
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
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E12 初始化脚本！恢复方法：请先在 SSMS 执行 USE XN_E12_<学号末四位>;（若尚未建库请先 CREATE DATABASE XN_E12_<学号末四位>;）后再重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
BEGIN
    RAISERROR(N'【安全守卫拦截-02】检测到未提交事务或隐式事务，请先执行 ROLLBACK TRANSACTION; 后重试！', 16, 1);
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

IF EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped = 0)
   OR EXISTS (SELECT 1 FROM sys.views WHERE is_ms_shipped = 0)
BEGIN
    IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
    BEGIN
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非 E12 实验对象或归属不明（登记归属：%s），严禁删表或覆盖，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 E12 初始化。默认禁止 DROP TABLE 暴力重建；如需重跑，请直接运行后续实操脚本或新建干净个人练习库。', 16, 1, @CurrentDB);
        SET NOEXEC ON;
        RETURN;
    END;
END;

IF @LabLesson IS NOT NULL AND @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-06】当前库（%s）已登记为其他课次（%s），非 E12 专属库，已安全停止！', 16, 1, @CurrentDB, @LabLesson);
    SET NOEXEC ON;
    RETURN;
END;

IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = N'E12';
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

-- ============================================================================
-- E12 实验三 · 01-起点初始化与先查核验.sql
-- 验证口径标注：
--   1. 本脚本逻辑已在本地 SQLite 内存副本完成【沙盒实算】（见 tests/verify-e12.mjs）
--   2. SQL Server 独立练习库（XiangNong_Stage4_PriceSandbox）与 N'...' 字符串实机执行属【尚待机房验证】
-- 安全红线：严禁在生产库或受保护公共库执行，仅限个人独立练习副本！
-- ============================================================================

-- [机房 SQL Server 独立库切换提示，仅机房执行时取消注释并替换为个人练习库名]
-- USE XiangNong_Stage4_PriceSandbox;
-- GO

-- 1. 清理旧表并建立标准起点（可重复执行，便于任意时刻复位到 [2, 3, 4]）
-- [AG10 安全加固] 已移除默认 DROP TABLE，改由顶部四道防线保障空库初始化
CREATE TABLE Product (
    ProductID   VARCHAR(16)  PRIMARY KEY,
    ProductName NVARCHAR(64) NOT NULL,
    Price       INT          NOT NULL CHECK (Price >= 0)
);

-- 2. 写入 db-e12.1 标准三款助农试卖商品（与 src/lesson/workshop.ts 保持一致）
INSERT INTO Product (ProductID, ProductName, Price)
VALUES
    ('P1', N'黔阳冰糖橙', 2),
    ('P2', N'湘西猕猴桃', 3),
    ('P3', N'炎陵黄桃',   4);

-- 3. 起点回查：预期恰为 3 行，价格向量 [2, 3, 4]
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
