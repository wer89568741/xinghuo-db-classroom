-- ============================================================================
-- 【AG10 安全加固标准头】课次：E10 | 脚本：00-机房环境与空库核对.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已通过 SSMS 连接本机或机房 SQL Server 实例，纯只读诊断，不执行任何建表/删表/写操作。
-- 适用环境：机房 SQL Server / SSMS（只读环境诊断，严禁在 master 或受保护五库中执行写操作）。
-- 预期结果：返回当前实例名、版本或当前活动库名；若当前库为 master，按提示 USE 切换至个人练习库。
-- 停止条件：本脚本仅含只读 SELECT 查询；严禁在此脚本后直接拼接 DDL/DML。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
-- E10《实验二 · 创建和管理数据库与表》｜ 00-机房环境与空库核对.sql
-- 验证口径：【静态语法核对】【尚待机房验证】（对齐 docs/课堂样板/第10次课-练习库核对.sql）
-- 安全红线：只读查询！不创建、不修改、不删除任何库或表；严禁在 master/model/msdb/tempdb 或受保护库运行业务建表。
-- 导出实验记录时请用实例代号、库代号替代真实服务器名。

SET NOCOUNT ON;

SELECT SERVERPROPERTY('ProductVersion') AS [SQL Server 版本],
       SERVERPROPERTY('ServerName')     AS [当前实例],
       DB_NAME()                        AS [当前库],
       DB_ID()                          AS [库编号],
       HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE TABLE') AS [建表权限],
       HAS_PERMS_BY_NAME(N'dbo', 'SCHEMA', 'ALTER')             AS [dbo 架构修改权限];
-- 权限 1 表示具备，0 表示没有，NULL 表示无法确认。SSMS 版本从“帮助 / 关于”另记。

IF DB_ID() <= 4
BEGIN
    PRINT N'[拦截] 当前选中的是系统数据库（master/model/msdb/tempdb），请先切换到获准的个人练习库！';
    RETURN;
END;

-- 1. 核对当前库已有用户表与列结构（空库首跑前应为 0 行；加产地列后应能看见 Product.Origin）
SELECT SCHEMA_NAME(t.schema_id) AS [架构],
       t.name                   AS [表名],
       c.column_id              AS [列序],
       c.name                   AS [列名],
       TYPE_NAME(c.user_type_id) AS [类型],
       c.is_nullable            AS [允许空值]
FROM sys.tables AS t
JOIN sys.columns AS c ON c.object_id = t.object_id
WHERE t.is_ms_shipped = 0
ORDER BY t.schema_id, t.name, c.column_id;

-- 2. 核对当前库可见的主键、外键、检查、唯一与默认约束
SELECT SCHEMA_NAME(t.schema_id) AS [架构],
       t.name                   AS [表名],
       o.name                   AS [约束名],
       o.type_desc              AS [约束类型]
FROM sys.tables AS t
JOIN sys.objects AS o ON o.parent_object_id = t.object_id
WHERE t.is_ms_shipped = 0
  AND o.type IN ('PK', 'UQ', 'F', 'C', 'D')
ORDER BY t.schema_id, t.name, o.name;
