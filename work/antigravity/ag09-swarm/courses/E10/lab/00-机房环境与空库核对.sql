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
