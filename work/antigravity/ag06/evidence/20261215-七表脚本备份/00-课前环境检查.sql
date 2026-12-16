-- 00　课前先按 F5。只读，不建库。桌面版的建议库名每次运行都会变化，请只记录你本轮选定的那个。
-- 个人独占的本机实例才按教师安排新建。共享实例或权限不足时，先问教师，勿自行改权限。
SELECT CONVERT(nvarchar(128), SERVERPROPERTY('ProductVersion')) AS 实例版本,
       CONVERT(nvarchar(128), SERVERPROPERTY('Edition')) AS 版本类型,
       DB_NAME() AS 当前数据库,
       CONVERT(varchar(19), GETDATE(), 120) AS 服务器现在,
       HAS_PERMS_BY_NAME(NULL,NULL,'CREATE ANY DATABASE') AS 可建库线索,
       IS_SRVROLEMEMBER('dbcreator') AS 建库角色,
       IS_SRVROLEMEMBER('sysadmin') AS 管理角色,
       CONVERT(nvarchar(260), SERVERPROPERTY('InstanceDefaultBackupPath')) AS 默认备份目录,
       CONVERT(nvarchar(260), SERVERPROPERTY('InstanceDefaultDataPath')) AS 默认数据目录,
       CONVERT(nvarchar(260), SERVERPROPERTY('InstanceDefaultLogPath')) AS 默认日志目录;
GO
DECLARE @base sysname = COALESCE(CONVERT(sysname,SESSION_CONTEXT(N'E24.Root')),N'XH24_S' + LEFT(UPPER(CONVERT(varchar(36),NEWID())),8));
SELECT @base AS 建议新库名, @base+N'_Full' AS 完整副本,
       @base+N'_Diff' AS 差异副本, @base+N'_Time' AS 时点副本
WHERE NOT EXISTS (SELECT 1 FROM sys.databases WHERE name IN (@base,@base+'_Full',@base+'_Diff',@base+'_Time'));
-- 这是权限线索。能否备份、读回、另库还原，必须用本人账号和服务账户可访问的目录分别实试。
-- 复制第一个建议名。在“数据库”节点右键 → 新建数据库，设置完整恢复模式。打开 01 后确认库名。
