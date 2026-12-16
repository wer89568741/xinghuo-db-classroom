-- ============================================================================
-- 【AG10 安全加固标准头】课次：E20 | 脚本：02-字符截断与日期时间类型核对.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E20_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E20 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E20 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E20';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E20 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E20_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E20_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E20 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E20_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

/* ============================================================================
 * E20 · 工单 T08A（上）· 实验脚本 02：标识符、常量、VARCHAR/NVARCHAR 截断与日期类型
 * 对应知识点：K109（T-SQL与SQL区别）、K110（标识符）、K111（数据类型）、K112（常量）
 * 验证口径：静态语法核对 / 尚待机房验证（具体非 Unicode 截断行为受数据库排序规则影响）
 * ============================================================================ */

/* ----------------------------------------------------------------------------
 * 一、常规标识符与分隔标识符规范（K110）
 * ---------------------------------------------------------------------------- */
DECLARE @CoopSample TABLE (
    CoopID      VARCHAR(10)  NOT NULL,
    [合作社 简称] NVARCHAR(20) NOT NULL -- 含空格或特殊字符时须用方括号分隔；生产建表推荐英文规范列名
);

INSERT INTO @CoopSample (CoopID, [合作社 简称])
VALUES ('COOP_A', N'桥头合作社');

SELECT CoopID, [合作社 简称] AS CoopShortName FROM @CoopSample;
GO

/* ----------------------------------------------------------------------------
 * 二、VARCHAR vs NVARCHAR 中文截断与 N'...' Unicode 常量前缀（K111、K112）
 * 说明：在中文 GBK/CP936 下 1 个汉字占 2 字节，UTF-8 下占 3 字节；
 *       VARCHAR(4) 最多仅存 4 字节，无法完整容纳 5 个汉字的“黔阳冰糖橙”；
 *       NVARCHAR(5) 按字符计，配合 N'黔阳冰糖橙' 可完整无损存储。
 * ---------------------------------------------------------------------------- */
DECLARE @NarrowVarchar  VARCHAR(4)   = '黔阳冰糖橙';  -- 预期发生字节级截断（仅剩约 2 个字）
DECLARE @ProperNvarchar NVARCHAR(10) = N'黔阳冰糖橙'; -- 预期完整保留 5 个汉字

SELECT
    @NarrowVarchar           AS NarrowVarchar_Truncated,
    DATALENGTH(@NarrowVarchar)  AS NarrowVarchar_Bytes,
    @ProperNvarchar          AS ProperNvarchar_Full,
    LEN(@ProperNvarchar)     AS ProperNvarchar_Chars,
    DATALENGTH(@ProperNvarchar) AS ProperNvarchar_Bytes; -- NVARCHAR 每个常见汉字占 2 字节，5 字为 10 字节
GO

/* ----------------------------------------------------------------------------
 * 三、日期时间类型选择：DATE / DATETIME2(3) vs 旧版 DATETIME（K111）
 * 说明：旧版 DATETIME 仅支持 1753 年以后，且毫秒按 0/3/7 ms 步长近似舍入（.999 会进位到次日！）；
 *       推荐统一使用 DATE 与 DATETIME2(3)。
 * ---------------------------------------------------------------------------- */
DECLARE @OldDt  DATETIME     = '2026-10-31 23:59:59.999'; -- 旧版 DATETIME 会被舍入进位至 2026-11-01 00:00:00.000！
DECLARE @NewDt2 DATETIME2(3) = '2026-10-31 23:59:59.999'; -- 精确保留在 2026-10-31 23:59:59.999
DECLARE @BillDate DATE       = '2026-10-31';

SELECT
    @OldDt    AS LegacyDatetime_RoundedToNextMonth,
    @NewDt2   AS ModernDatetime2_Exact,
    @BillDate AS SettlementDateOnly;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
