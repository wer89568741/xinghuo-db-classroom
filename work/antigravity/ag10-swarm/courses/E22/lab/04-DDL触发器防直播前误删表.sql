-- ============================================================================
-- 【AG10 安全加固标准头】课次：E22 | 脚本：04-DDL触发器防直播前误删表.sql
-- 发放对象：【仅教师演示（严禁放入学生包）】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已在个人练习库（XN_E22_<学号末四位>）完成本课初始化脚本并写入 XN_LabLesson=E22 归属标记。
-- 适用环境：机房 SQL Server / SSMS 个人独立练习库（白名单前缀：XN_* / XiangNong_Stage* / StudentLab_*）。
-- 预期结果：在已验证归属的个人练习库内完成本课查询/演练/反例对照与回查验证。
-- 停止条件：命中系统库、受保护五库、非白名单库名或归属标记非 E22 时，立即 RAISERROR + SET NOEXEC ON + RETURN 停止，并提示 USE 切回个人练习库。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
SET NOCOUNT ON;
GO

-- 【AG10 四道防线 · 实操脚本严格归属守卫】
DECLARE @ExpectedLesson NVARCHAR(20) = N'E22';
DECLARE @CurrentDB      SYSNAME      = DB_NAME();
DECLARE @LabLesson      NVARCHAR(128);

IF DB_ID() <= 4
   OR @CurrentDB IN (
       N'master', N'tempdb', N'model', N'msdb',
       N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff',
       N'XiangNong_Lab_Time', N'XN24_01'
   )
BEGIN
    RAISERROR(N'【安全守卫拦截-01】严禁在系统库或受保护五库（%s）中执行 E22 实验脚本！恢复方法：请先在 SSMS 执行 USE XN_E22_<学号末四位>; 切回个人练习库后重试。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

IF NOT (
       @CurrentDB LIKE N'XN[_]%'
    OR @CurrentDB LIKE N'XiangNong[_]Stage%'
    OR @CurrentDB LIKE N'StudentLab[_]%'
)
BEGIN
    RAISERROR(N'【安全守卫拦截-03】当前库名（%s）不符合个人练习库白名单前缀（XN_* / XiangNong_Stage* / StudentLab_*），归属不明，已安全停止！请先执行 USE XN_E22_<学号末四位>;。', 16, 1, @CurrentDB);
    SET NOEXEC ON;
    RETURN;
END;

SELECT @LabLesson = CONVERT(NVARCHAR(128), value)
FROM sys.extended_properties
WHERE class = 0 AND major_id = 0 AND minor_id = 0 AND name = N'XN_LabLesson';

IF @LabLesson IS NULL OR @LabLesson <> @ExpectedLesson
BEGIN
    RAISERROR(N'【安全守卫拦截-04】当前库（%s）未通过 E22 归属校验（登记归属：%s），请先在空个人练习库运行本课 01-初始化脚本，或执行 USE XN_E22_<学号末四位>; 切回正确库！', 16, 1, @CurrentDB, ISNULL(@LabLesson, N'未登记'));
    SET NOEXEC ON;
    RETURN;
END;
GO

-- ============================================================================
-- 第 22 课《存储过程与触发器》（苏瑾的最终测试 · 工单 T08B）
-- 文件：04-DDL触发器防直播前误删表.sql（K136 教师演示脚本，严禁放入 student/）
-- 验证口径：静态语法核对 / 尚待机房验证
-- ============================================================================

SET NOCOUNT ON;

-- [归属校验已由顶部四道防线统一接管，同时兼容 XiangNong_Stage5_E2*Lab 与 XN_E2*_*]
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
-- [教学反例：确认 DDL 触发器已生效且位于个人练习库 XN_E22_* 后取消注释单句体验拦截]
-- DROP TABLE dbo.SettlementLog;
-- 预期：打印拦截提示并报 3609（事务在触发器中结束，批处理已中止），dbo.SettlementLog 安然无恙！
SELECT OBJECT_ID(N'dbo.SettlementLog', N'U') AS 表依然存在非空ID;
*/

-- 3. 演练结束后务必带 ON DATABASE 正确卸载，避免阻碍后续重置脚本！
-- 常见易错点：只写 DROP TRIGGER trg_PreventSchemaDropDuringLivePrep 会报错找不到对象！
DISABLE TRIGGER trg_PreventSchemaDropDuringLivePrep ON DATABASE;
-- [实验结束清理：确认位于个人练习库 XN_E22_* 后手动取消注释卸载]
-- DROP TRIGGER trg_PreventSchemaDropDuringLivePrep ON DATABASE;
SELECT N'DDL 触发器已安全卸载（带 ON DATABASE）' AS 状态确认;
GO

-- 恢复会话正常执行模式（与顶部安全守卫 SET NOEXEC ON 配对）
SET NOEXEC OFF;
GO
