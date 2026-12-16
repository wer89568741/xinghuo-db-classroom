-- 第24课 | 湘农鲜达 | 四表练习 | 教师权限管理演示（仅教师使用，不发给学生）
-- 演示最小权限原则：数据库角色、脱敏视图所有权链、越权 229 拒绝、同一身份回收后复查与同连接 REVERT。
-- 左上角选择原练习库 XiangNong_Lab，整页按 F5 执行。
SET NOCOUNT ON;
IF DB_NAME() <> N'XiangNong_Lab' OR @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0
    THROW 51000, N'请切换到原练习库并在未打开事务的新查询窗口执行。', 1;
IF NOT EXISTS (SELECT 1 FROM sys.extended_properties
 WHERE class = 0 AND name = N'E24FourTables'
 AND CONVERT(nvarchar(50),value) = N'StudentLab_v1')
    THROW 51001, N'缺少本套脚本的练习标记。请勿在其他数据库操作。', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderID='O24051')
    THROW 51004, N'请先完成李四下单（02），再演示客服权限。', 1;
GO
CREATE OR ALTER VIEW dbo.vw_DeliveryLookup AS
SELECT o.OrderID AS 订单号, o.Status AS 状态, c.City AS 城市,
       LEFT(c.Phone,3) + N'****' + RIGHT(c.Phone,4) AS 脱敏电话
FROM dbo.Orders o
JOIN dbo.Customer c ON c.CustomerID = o.CustomerID
WHERE o.OrderID = 'O24051';
GO
SET NOCOUNT ON;
DECLARE @orig sysname = USER_NAME();
IF DATABASE_PRINCIPAL_ID(N'kefu_role') IS NULL CREATE ROLE [kefu_role];
IF DATABASE_PRINCIPAL_ID(N'xn_kefu') IS NULL CREATE USER [xn_kefu] WITHOUT LOGIN;
IF DATABASE_PRINCIPAL_ID(N'xn_audit') IS NULL CREATE USER [xn_audit] WITHOUT LOGIN;
IF IS_ROLEMEMBER(N'kefu_role', N'xn_kefu') <> 1 ALTER ROLE [kefu_role] ADD MEMBER [xn_kefu];
IF IS_ROLEMEMBER(N'db_datareader', N'xn_audit') <> 1 ALTER ROLE [db_datareader] ADD MEMBER [xn_audit];
GRANT SELECT ON dbo.vw_DeliveryLookup TO [kefu_role];

CREATE TABLE #PermLog(
    序号 int PRIMARY KEY,
    执行身份 sysname,
    操作 nvarchar(40),
    消息编号 int,
    原始反馈 nvarchar(240)
);

-- 1. xn_kefu 允许查脱敏配送视图
EXECUTE AS USER = N'xn_kefu';
BEGIN TRY
    SELECT USER_NAME() AS 执行身份, 订单号, 状态, 城市, 脱敏电话 FROM dbo.vw_DeliveryLookup;
    INSERT #PermLog VALUES (1, USER_NAME(), N'查配送视图', 0, N'允许：仅返回脱敏配送字段');
END TRY
BEGIN CATCH
    INSERT #PermLog VALUES (1, USER_NAME(), N'查配送视图', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;
REVERT;

-- 2. xn_kefu 越权查整张顾客表 -> 229
EXECUTE AS USER = N'xn_kefu';
BEGIN TRY
    SELECT TOP (1) * FROM dbo.Customer;
    INSERT #PermLog VALUES (2, USER_NAME(), N'查顾客表', 0, N'意外允许');
END TRY
BEGIN CATCH
    INSERT #PermLog VALUES (2, USER_NAME(), N'查顾客表', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;
REVERT;

-- 3. xn_kefu 在必回滚事务中试改订单 -> 229
EXECUTE AS USER = N'xn_kefu';
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE dbo.Orders SET Status = N'测试修改' WHERE OrderID = 'O24051';
    ROLLBACK TRANSACTION;
    INSERT #PermLog VALUES (3, USER_NAME(), N'试改订单', 0, N'意外允许（已回滚）');
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    INSERT #PermLog VALUES (3, USER_NAME(), N'试改订单', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;
REVERT;

-- 4. xn_audit (db_datareader) 可读整张顾客表
EXECUTE AS USER = N'xn_audit';
BEGIN TRY
    SELECT USER_NAME() AS 执行身份, CustomerID, Name, Phone, City FROM dbo.Customer ORDER BY CustomerID;
    INSERT #PermLog VALUES (4, USER_NAME(), N'查顾客表', 0, N'允许：db_datareader 可读全表');
END TRY
BEGIN CATCH
    INSERT #PermLog VALUES (4, USER_NAME(), N'查顾客表', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;
REVERT;

-- 5. xn_audit 在必回滚事务中试删明细 -> 229
EXECUTE AS USER = N'xn_audit';
BEGIN TRY
    BEGIN TRANSACTION;
    DELETE FROM dbo.OrderItem WHERE OrderID = 'O24051';
    ROLLBACK TRANSACTION;
    INSERT #PermLog VALUES (5, USER_NAME(), N'试删明细', 0, N'意外允许（已回滚）');
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    INSERT #PermLog VALUES (5, USER_NAME(), N'试删明细', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;
REVERT;

-- 6. 回收权限后用同一身份 xn_kefu 复查 -> 229
REVOKE SELECT ON dbo.vw_DeliveryLookup FROM [kefu_role];
EXECUTE AS USER = N'xn_kefu';
BEGIN TRY
    SELECT TOP (1) * FROM dbo.vw_DeliveryLookup;
    INSERT #PermLog VALUES (6, USER_NAME(), N'回收后查配送视图', 0, N'意外允许');
END TRY
BEGIN CATCH
    INSERT #PermLog VALUES (6, USER_NAME(), N'回收后查配送视图', ERROR_NUMBER(), ERROR_MESSAGE());
END CATCH;
REVERT;

SELECT 序号, 执行身份, 操作, 消息编号, 原始反馈 FROM #PermLog ORDER BY 序号;
SELECT @orig AS 原身份, USER_NAME() AS 还原后身份, @@TRANCOUNT AS 未结事务,
       IS_ROLEMEMBER(N'kefu_role', N'xn_kefu') AS 客服成员,
       IS_ROLEMEMBER(N'db_datareader', N'xn_audit') AS 对账成员,
       (SELECT COUNT(*) FROM sys.database_permissions pe
        JOIN sys.database_principals pr ON pe.grantee_principal_id = pr.principal_id
        WHERE pr.name = N'kefu_role' AND pe.class = 1) AS 回收后授权数;
DROP TABLE #PermLog;
