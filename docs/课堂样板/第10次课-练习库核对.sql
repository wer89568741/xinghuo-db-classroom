-- 星火数科 · 实验二 · K172 · 0.2.0 · 合成试讲材料，待教师核定
-- 只读。请先在 SSMS 中核对连接和窗口，手动选中获准的个人练习库。
-- 结果仅在机房核对，导出实验记录时以实例、库代号替代实际名称。
-- SSMS 版本从“帮助 / 关于”另记。版本、权限或目标不符时，请教师核对后再实验。
SELECT SERVERPROPERTY('ProductVersion') AS [SQL Server 版本],
       SERVERPROPERTY('ServerName') AS [当前实例],
       DB_NAME() AS [当前库],
       HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE TABLE') AS [建表权限],
       HAS_PERMS_BY_NAME(N'dbo', 'SCHEMA', 'ALTER') AS [dbo 架构修改权限];
-- 权限 1 表示具备，0 表示没有，NULL 表示无法确认。其他架构请与教师另核。
-- 本页不创建库或表。若需要自行建库，请先向教师核实授权和练习库范围。
IF DB_ID() <= 4
BEGIN
    PRINT N'当前为系统库，请切换到个人练习库。';
    RETURN;
END;

-- 在空库、首次运行、结构变更及同库重跑后分别查看。无可见行不能单独证明是空库。
SELECT SCHEMA_NAME(t.schema_id) AS [架构], t.name AS [表名], c.column_id AS [列序],
       c.name AS [列名], TYPE_NAME(c.user_type_id) AS [类型], c.is_nullable AS [允许空值]
FROM sys.tables AS t
JOIN sys.columns AS c ON c.object_id = t.object_id
WHERE t.is_ms_shipped = 0
ORDER BY t.schema_id, t.name, c.column_id;

-- 对照可见的键与约束名称。实际输入、原始错误、行数和数据回查请用个人脚本另验。
SELECT SCHEMA_NAME(t.schema_id) AS [架构], t.name AS [表名],
       o.name AS [约束名], o.type_desc AS [约束类型]
FROM sys.tables AS t
JOIN sys.objects AS o ON o.parent_object_id = t.object_id
WHERE t.is_ms_shipped = 0 AND o.type IN ('PK', 'UQ', 'F', 'C', 'D')
ORDER BY t.schema_id, t.name, o.name;
