-- 99　教师专用单库显式清理脚本（不发给学生，不入网页）。
-- 默认空参数只预览不删除；必须同时填齐原库名、目标库名和精确中文确认句，并核验归属标记，绝不触碰既有数据库。
SET NOCOUNT ON;
IF DB_NAME() <> N'master' OR @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
    THROW 51200, N'请在 master 中单独运行 99。', 1;
DECLARE @base sysname=N'', @target sysname=N'', @sid nvarchar(36)=N'', @confirm nvarchar(150)=N'';
IF @base=N'' OR @target=N'' OR @confirm=N''
BEGIN
    SELECT d.name AS 本机可疑隔离测试库, d.state_desc AS 状态, d.create_date AS 创建时间
    FROM sys.databases d WHERE d.name LIKE N'XH24_T%' ORDER BY d.name;
    PRINT N'预览模式：未填参数，未删除任何数据库。';
    RETURN;
END
IF @target NOT IN (@base,@base+N'_Full',@base+N'_Diff',@base+N'_Time')
    THROW 51201, N'目标库不在本次前缀范围内。', 1;
IF @confirm <> N'删除 '+@target
    THROW 51202, N'确认口令不匹配，未删除。', 1;
IF DB_ID(@target) IS NULL
    THROW 51203, N'目标库不存在。', 1;
DECLARE @ok int=0, @chk nvarchar(max)=N'SELECT @ok=COUNT(*) FROM '+QUOTENAME(@target)+N'.sys.extended_properties WHERE class=0 AND name=N''E24.Web'' AND CONVERT(nvarchar(36),value)=@sid;';
EXEC sys.sp_executesql @chk, N'@sid nvarchar(36), @ok int OUTPUT', @sid=@sid, @ok=@ok OUTPUT;
IF @ok<>1 THROW 51204, N'归属标记核验失败，拒绝删除。', 1;
DECLARE @drop nvarchar(max)=N'ALTER DATABASE '+QUOTENAME(@target)+N' SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE '+QUOTENAME(@target)+N';';
EXEC sys.sp_executesql @drop;
SELECT DB_ID(@target) AS 删除后检查应为NULL;
