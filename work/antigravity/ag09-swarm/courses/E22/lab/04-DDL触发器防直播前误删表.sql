-- ============================================================================
-- 第 22 课《存储过程与触发器》（苏瑾的最终测试 · 工单 T08B）
-- 文件：04-DDL触发器防直播前误删表.sql（K136 教师演示脚本，严禁放入 student/）
-- 验证口径：静态语法核对 / 尚待机房验证
-- ============================================================================

SET NOCOUNT ON;

IF DB_NAME() <> N'XiangNong_Stage5_E22Lab'
    THROW 52230, N'请切换到独立练习库 XiangNong_Stage5_E22Lab 再执行 DDL 触发器演练！', 1;
GO

-- 1. 创建数据库级 DDL 触发器：直播封板期阻止误删表或误改核心表结构
CREATE OR ALTER TRIGGER trg_PreventSchemaDropDuringLivePrep
ON DATABASE
FOR DROP_TABLE, ALTER_TABLE
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @EventXml  XML           = EVENTDATA();
    DECLARE @EventType NVARCHAR(100) = @EventXml.value('(/EVENT_INSTANCE/EventType)[1]', 'NVARCHAR(100)');
    DECLARE @ObjName   NVARCHAR(256) = @EventXml.value('(/EVENT_INSTANCE/ObjectName)[1]', 'NVARCHAR(256)');

    PRINT N'[封板护栏拦截] 检测到危险结构变更：' + ISNULL(@EventType, N'') + N' -> ' + ISNULL(@ObjName, N'');
    PRINT N'直播前表结构已封板，请先向主管许岚申请解封窗口后再执行结构变更！';

    ROLLBACK;
END;
GO

-- 2. 演示拦截效果（在机房 SSMS 取消注释单句测试，预期被 DDL 触发器阻断并回滚，表仍然存在）
/*
DROP TABLE dbo.SettlementLog;
-- 预期：打印拦截提示并报 3609（事务在触发器中结束，批处理已中止），dbo.SettlementLog 安然无恙！
SELECT OBJECT_ID(N'dbo.SettlementLog', N'U') AS 表依然存在非空ID;
*/

-- 3. 演练结束后务必带 ON DATABASE 正确卸载，避免阻碍后续重置脚本！
-- 常见易错点：只写 DROP TRIGGER trg_PreventSchemaDropDuringLivePrep 会报错找不到对象！
DISABLE TRIGGER trg_PreventSchemaDropDuringLivePrep ON DATABASE;
DROP TRIGGER trg_PreventSchemaDropDuringLivePrep ON DATABASE;
SELECT N'DDL 触发器已安全卸载（带 ON DATABASE）' AS 状态确认;
GO
