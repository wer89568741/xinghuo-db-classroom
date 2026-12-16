-- ============================================================================
-- 星火数科数据库篇 · 个人练习库严格归属安全守卫标准模板（AG10 强制规范）
-- 文件：database/SQL_SAFE_GUARD_TEMPLATE.sql
-- 版本：v2.0.0（AG10 安全加固版，修复 AG10-P0-001 / AG10-P0-002 及全学期同类隐患）
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 适用范围：全学期 E01–E24 全部 SQL Server (T-SQL) 机房实验脚本（E24 四表脚本仍遵循 public/e24/lab/ 既有口径）
-- ============================================================================
-- 【标准注释头必填四项（所有实验脚本顶部必须包含）】
-- 1. 执行前提：目标库为新建或已标记归属本课次的个人练习库，无未提交事务与隐式事务；
-- 2. 适用环境：机房 SQL Server / SSMS 个人独立练习库（前缀必须为 XN_ / XiangNong_Stage / StudentLab_）；
-- 3. 预期结果：明确列出成功时的表数、行数、关键核对值或预期报错号；
-- 4. 停止条件：命中系统库、保护五库、非白名单库名、已有非本实验对象/数据、归属不明或存在未提交事务时，
--              必须立即 RAISERROR(..., 16, 1) + SET NOEXEC ON + RETURN 安全停止。
-- ============================================================================


-- ############################################################################
-- 模板 A：初始化脚本严格归属守卫（严禁默认 DROP DATABASE / DROP TABLE / DROP VIEW）
-- 适用脚本：所有 01-初始化*.sql / 建表脚本
-- 使用方式：将 @ExpectedLesson 替换为本课编号（如 N'E17'、N'E18'、N'E23'）
-- ############################################################################

SET NOCOUNT ON;
GO

DECLARE @ExpectedLesson NVARCHAR(20) = N'E17'; -- 按课次替换
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

-- 【第一道防线】拦截系统库（DB_ID <= 4）与受保护五库
IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行初始化脚本！请先新建并切换到个人练习库（如 XN_%s_学号末四位）。', 16, 1, @CurrentDB, @ExpectedLesson);
    SET NOEXEC ON;
    RETURN;
END;

-- 【第二道防线】校验事务清洁状态（禁止在未提交事务或隐式事务中初始化）
IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
BEGIN
    RAISERROR(N'【安全守卫拦截-02】检测到未提交事务或隐式事务已开启，请先 ROLLBACK 并关闭隐式事务后再执行！', 16, 1);
    SET NOEXEC ON;
    RETURN;
END;

-- 【第三道防线】白名单个人练习库前缀校验（目标不明确一律停止）
IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单命名规范（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

-- 【第四道防线】数据库归属扩展属性与非空库检查（严禁暴力 DROP 覆盖已有对象）
SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped = 0)
   OR EXISTS (SELECT 1 FROM sys.views WHERE is_ms_shipped = 0)
BEGIN
    IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
    BEGIN
        RAISERROR(N'【安全守卫拦截-04】当前库（%s）已存在非本实验对象或归属不明（登记归属：%s，期望：%s），严禁覆盖或删表，已安全停止！请新建空个人练习库。', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'), @ExpectedLesson);
        SET NOEXEC ON;
        RETURN;
    END;
    ELSE
    BEGIN
        RAISERROR(N'【安全守卫提示-05】当前库（%s）已完成 %s 实验初始化。默认禁止 DROP TABLE 暴力重建；如需重跑，请直接执行后续实操脚本，或新建干净个人练习库（或使用同实验数据重置段）。', 16, 1, @CurrentDB, @ExpectedLesson);
        SET NOEXEC ON;
        RETURN;
    END;
END;

-- 【通过全部防线】为空个人练习库写入唯一归属标记（扩展属性）
IF @LabLesson IS NULL
BEGIN
    EXEC sys.sp_addextendedproperty @name = N'XN_LabLesson', @value = @ExpectedLesson;
    EXEC sys.sp_addextendedproperty @name = N'XN_LabOwner',  @value = N'PersonalStudentLab';
END;
GO

-- >>> 此处编写 CREATE TABLE / INSERT / CREATE VIEW 等初始化语句（无任何 DROP TABLE / DROP VIEW）<<<

-- 脚本末尾必须配对恢复执行模式：
SET NOEXEC OFF;
GO


-- ############################################################################
-- 模板 B：后续实操 / 查询 / 演练脚本归属守卫
-- 适用脚本：所有 02-*.sql ~ 05-*.sql（对已初始化的个人练习库执行查询、DML、索引、视图、事务演练）
-- ############################################################################
/*
SET NOCOUNT ON;
GO

DECLARE @ExpectedLesson NVARCHAR(20) = N'E17';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 %s 实验脚本！', 16, 1, @CurrentDB, @ExpectedLesson);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀，归属不明，已安全停止！', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 %s 归属校验（登记归属：%s），请先在个人练习库运行本课 01-初始化脚本！', 16, 1, @CurrentDB, @ExpectedLesson, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- >>> 此处编写本课实操/查询/演练语句 <<<

SET NOEXEC OFF;
GO
*/


-- ############################################################################
-- 模板 C：同实验安全数据复位段（仅清理业务行并恢复基线，严禁 DROP TABLE）
-- 适用场景：需要反复演练并发/改价/边界测试时，在已验证归属的同实验个人练习库中安全复位
-- ############################################################################
/*
-- 先通过模板 B 的全部 4 道防线，再在事务内按外键子→父顺序 DELETE 并重插标准合成数据，
-- 绝不使用 DROP DATABASE / DROP TABLE / DROP VIEW 暴力清对象。
*/
