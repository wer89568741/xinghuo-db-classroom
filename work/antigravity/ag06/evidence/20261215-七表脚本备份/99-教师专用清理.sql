-- 99　仅限教师。默认整页只预览。网页没有删除入口。
-- 只允许清理本次由本人明确创建、已联机且交接已结束的单个练习库。备份文件原样保留。
-- 切到 master，核对 01 的原库名和完整本轮标记。每次只填一个候选名。先保持 @confirm 为空。
-- 确认预览正确后，再填“删除 ”加候选名。三份副本分别确认，原库放最后。不得清理已有资源。
USE master;
DECLARE @base sysname=N'', @target sysname=N'', @round nvarchar(36)=N'', @confirm nvarchar(150)=N'';
IF @base=N'' OR @target=N'' OR @round=N''
BEGIN
    SELECT N'只预览。请从本人本次 01 的结果填入原库、单个目标和本轮标记。' AS 提示;
    RETURN;
END;
IF DB_NAME()<>N'master' OR @@TRANCOUNT<>0 OR TRY_CONVERT(uniqueidentifier,@round) IS NULL
   OR LEFT(@base,6) NOT IN ('XH24_S','XH24_W','XH24_T')
   OR LEN(@base)<>CASE WHEN LEFT(@base,6)='XH24_T' THEN 18 ELSE 14 END
   OR SUBSTRING(@base,7,128) COLLATE Latin1_General_100_BIN2 LIKE '%[^0-9A-F]%'
   OR @target NOT IN (@base,@base+'_Full',@base+'_Diff',@base+'_Time')
    THROW 51024,N'标记或目标不属于本课，停止。',1;
IF NOT EXISTS (SELECT 1 FROM sys.databases WHERE name=@target AND owner_sid=SUSER_SID() AND state_desc='ONLINE'
               AND database_id>4 AND create_date>=DATEADD(hour,-12,GETDATE()))
    THROW 51025,N'仅允许本人近 12 小时创建且已联机的本轮库。',1;
IF @target=@base AND EXISTS (SELECT 1 FROM sys.databases WHERE name IN (@base+'_Full',@base+'_Diff',@base+'_Time'))
    THROW 51026,N'请先逐一确认副本。',1;
DECLARE @check nvarchar(max)=N'IF NOT EXISTS (SELECT 1 FROM '+QUOTENAME(@target)+N'.sys.extended_properties
    WHERE class=0 AND name=N''E24.Round'' AND CONVERT(nvarchar(36),value)=@round)
    OR NOT EXISTS (SELECT 1 FROM '+QUOTENAME(@target)+N'.sys.extended_properties
    WHERE class=0 AND name=N''E24.Source'' AND CONVERT(sysname,value)=@base)
    THROW 51027,N''本轮标记不符。'',1;';
EXEC sys.sp_executesql @check,N'@round nvarchar(36),@base sysname',@round,@base;
SELECT @target AS 本次唯一候选库, @round AS 本轮标记,physical_name AS 物理文件 FROM sys.master_files WHERE database_id=DB_ID(@target);
IF @confirm COLLATE Latin1_General_100_BIN2<>N'删除 '+@target OR @confirm IS NULL RETURN;
-- 不踢连接。有人正在使用时，交给教师核实。
DECLARE @ddl nvarchar(400)=N'DROP DATABASE '+QUOTENAME(@target)+N';';
EXEC sys.sp_executesql @ddl;
SELECT DB_ID(@target) AS 删除后编号;
