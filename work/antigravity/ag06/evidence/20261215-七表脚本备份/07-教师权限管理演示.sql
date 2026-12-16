-- 07　仅供教师在本轮原练习库演示。整页 F5，两名用户均无登录名，不建真实账户。
-- 同一连接内，实际切换身份查视图、查表、试写、回收、复查并还原身份。拒绝是本实验的证据之一。
SET NOCOUNT ON;
IF @@TRANCOUNT <> 0 OR (2 & @@OPTIONS) = 2
    THROW 51001, N'请另开一个不含未提交事务、未启用隐式事务的查询窗口。', 1;
DECLARE @root sysname = DB_NAME();
IF LEFT(@root,6) NOT IN ('XH24_S','XH24_W','XH24_T') OR
   LEN(@root) <> CASE WHEN LEFT(@root,6)='XH24_T' THEN 18 ELSE 14 END OR
   SUBSTRING(@root,7,128) COLLATE Latin1_General_100_BIN2 LIKE '%[^0-9A-F]%'
    THROW 51002, N'请在工具栏选中本次获准的原练习库，勿选 master、其他库或还原副本。', 1;
DECLARE @round nvarchar(36) = (SELECT CONVERT(nvarchar(36), value) FROM sys.extended_properties WHERE class=0 AND name=N'E24.Round');
IF TRY_CONVERT(uniqueidentifier,@round) IS NULL OR NOT EXISTS
    (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N'E24.Source' AND CONVERT(sysname,value)=@root)
    THROW 51003, N'没有找到本轮七表标记，请确认原练习库和 01 的运行结果。', 1;

IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID='O24051')
    THROW 51019, N'请先完成李四下单。', 1;
DECLARE @original sysname=USER_NAME(), @login sysname=ORIGINAL_LOGIN();
IF @original<>N'dbo' THROW 51020, N'此演示仅由练习库所有者执行。请在独立查询连接中操作。', 1;
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N'E24.Demo' AND CONVERT(nvarchar(36),value)=@round)
    BEGIN
        IF OBJECT_ID(N'dbo.vw_DeliveryLookup') IS NOT NULL OR USER_ID('xn_kefu') IS NOT NULL
           OR USER_ID('xn_audit') IS NOT NULL OR DATABASE_PRINCIPAL_ID('kefu_role') IS NOT NULL
            THROW 51021, N'演示对象重名，未改动已有权限。', 1;
        -- CREATE VIEW 在自己的动态批次中为首句。仅展示这笔配送的必要字段。
        EXEC(N'CREATE VIEW dbo.vw_DeliveryLookup AS
               SELECT o.OrderID AS 订单号,o.Status AS 状态,c.City AS 城市,
                      LEFT(c.Phone,3)+''****''+RIGHT(c.Phone,4) AS 脱敏电话
               FROM dbo.Orders o JOIN dbo.Customer c ON o.CustomerID=c.CustomerID
               WHERE o.OrderID=''O24051'';');
        CREATE USER xn_kefu WITHOUT LOGIN;
        CREATE USER xn_audit WITHOUT LOGIN;
        CREATE ROLE kefu_role;
        ALTER ROLE kefu_role ADD MEMBER xn_kefu;
        ALTER ROLE db_datareader ADD MEMBER xn_audit;
        EXEC sys.sp_addextendedproperty @name=N'E24.Demo', @value=@round;
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- 两个读者和一个临时授权。试写限定零行，并且无论是否意外有权都回滚。
SET XACT_ABORT OFF;
DECLARE @proof TABLE (序号 int, 执行身份 sysname, 操作 nvarchar(40), 消息编号 int, 原始反馈 nvarchar(1500));
DECLARE @step int=1,@actor sysname,@action nvarchar(40),@cmd nvarchar(1000),@n int,@msg nvarchar(1500);
BEGIN TRY
    GRANT SELECT ON dbo.vw_DeliveryLookup TO kefu_role;
    WHILE @step<=6
    BEGIN
        IF @step=6 REVOKE SELECT ON dbo.vw_DeliveryLookup FROM kefu_role;
        SET @actor=CASE WHEN @step IN (4,5) THEN N'xn_audit' ELSE N'xn_kefu' END;
        SET @action=CASE @step WHEN 1 THEN N'查配送视图' WHEN 2 THEN N'查顾客表' WHEN 3 THEN N'试改订单'
                       WHEN 4 THEN N'查顾客表' WHEN 5 THEN N'试删结算' ELSE N'回收后查配送视图' END;
        SET @cmd=CASE WHEN @step IN (1,6) THEN N'SELECT USER_NAME() AS 执行身份,* FROM dbo.vw_DeliveryLookup;'
                      WHEN @step IN (2,4) THEN N'SELECT USER_NAME() AS 执行身份,CustomerID,Name,Phone,Address FROM dbo.Customer ORDER BY CustomerID;'
                      WHEN @step=3 THEN N'UPDATE dbo.Orders SET Status=N''试写'' WHERE 1=0;'
                      ELSE N'DELETE FROM dbo.SettlementLog WHERE 1=0;' END;
        SELECT @n=0,@msg=N'允许';
        IF @step IN (3,5) BEGIN TRANSACTION;
        EXECUTE AS USER=@actor;
        IF USER_NAME()<>@actor THROW 51022, N'切换身份失败。', 1;
        BEGIN TRY
            EXEC sys.sp_executesql @cmd;
        END TRY
        BEGIN CATCH
            SELECT @n=ERROR_NUMBER(),@msg=ERROR_MESSAGE();
        END CATCH;
        REVERT;
        IF USER_NAME()<>@original OR ORIGINAL_LOGIN()<>@login THROW 51023,N'未还原身份，请断开本查询连接。',1;
        IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
        INSERT @proof VALUES (@step,@actor,@action,@n,@msg);
        SET @step+=1;
    END;
    SELECT * FROM @proof ORDER BY 序号;
    SELECT @original AS 原身份,USER_NAME() AS 还原后身份,@@TRANCOUNT AS 未结事务,
           IS_ROLEMEMBER(N'kefu_role',N'xn_kefu') AS 客服成员,
           IS_ROLEMEMBER(N'db_datareader',N'xn_audit') AS 对账成员,
           (SELECT COUNT(*) FROM sys.database_permissions
            WHERE major_id=OBJECT_ID('dbo.vw_DeliveryLookup') AND permission_name='SELECT'
              AND grantee_principal_id=DATABASE_PRINCIPAL_ID('kefu_role')) AS 回收后授权数;
END TRY
BEGIN CATCH
    IF USER_NAME()<>@original REVERT;
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    REVOKE SELECT ON dbo.vw_DeliveryLookup FROM kefu_role;
    THROW;
END CATCH;
-- REVOKE 撤掉本次对象授权。来自其他角色的权限可能仍然存在，须用同一身份再查。
-- 如手动取消，关闭这条查询连接，核查授权状态后再试。不要在身份不明的连接上继续。
