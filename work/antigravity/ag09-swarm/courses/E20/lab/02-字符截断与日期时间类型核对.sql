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
