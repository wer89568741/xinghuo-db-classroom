-- ============================================================================
-- 【AG10 安全加固标准头】课次：E08 | 脚本：01-环境身份四项核对.sql
-- 发放对象：【学生+教师】
-- 验证口径：【静态语法核对】【尚待机房验证】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：已通过 SSMS 连接本机或机房 SQL Server 实例，纯只读诊断，不执行任何建表/删表/写操作。
-- 适用环境：机房 SQL Server / SSMS（只读环境诊断，严禁在 master 或受保护五库中执行写操作）。
-- 预期结果：返回当前实例名、版本或当前活动库名；若当前库为 master，按提示 USE 切换至个人练习库。
-- 停止条件：本脚本仅含只读 SELECT 查询；严禁在此脚本后直接拼接 DDL/DML。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
/*
===============================================================================
课程：E08《SQL Server 概述》（工单 T04 · 第 4 周 · 第 08 集《恭喜你，连错库了》）
脚本：01-环境身份四项核对.sql
目的：进入机房 SSMS 查询编辑器后、执行任何建库或建表语句之前，必须先运行的
      “只读四项环境身份核对脚本”（K060–K066）。
      本脚本 100% 只读，不创建、修改或删除任何数据库对象。
数据性质：仅查询当前连接的系统元数据（无真实业务数据，提交记录前请按规范脱敏主机名）。
验证口径标注：
  - 本 T-SQL 脚本已完成【静态语法核对】（SQL Server 官方 T-SQL 系统函数与目录视图规范）；
  - 因本轮开发禁止连接本机真实 SQL Server 实例，实际 SSMS 返回值属【尚待机房验证】，
    课堂离线推演请配合 lab/connection-snapshots.json 与 lab/env-diagnostic-sim.mjs（【教学模拟】）。
===============================================================================
*/

-- 1. 核心四项身份核对：服务器/实例、当前数据库、登录身份、默认架构与版本（K060 / K062 / K063 / K066）
SELECT
    @@SERVERNAME                                   AS ServerAndInstance,   -- 完整服务器与实例名（默认实例无反斜杠，命名实例含 \实例名）
    ISNULL(CAST(SERVERPROPERTY('InstanceName') AS NVARCHAR(128)), N'MSSQLSERVER(默认实例)')
                                                   AS InstanceName,        -- 区分默认实例与命名实例（K062）
    CAST(SERVERPROPERTY('Edition') AS NVARCHAR(128))
                                                   AS SqlServerEdition,    -- SQL Server 版本：Developer / Express / Standard / Enterprise（K060）
    CAST(SERVERPROPERTY('ProductVersion') AS NVARCHAR(64))
                                                   AS ProductVersion,      -- 主次版本号（如 16.0.x 对应 SQL Server 2022）
    DB_NAME()                                      AS CurrentDatabase,     -- 当前查询窗口落脚数据库（切忌误停在 master！）
    SUSER_SNAME()                                  AS LoginName,           -- 当前登录账户（区分 Windows 集成认证 vs SQL 登录，K063）
    SCHEMA_NAME()                                  AS DefaultSchema,       -- 当前用户默认架构（通常为 dbo）
    @@SPID                                         AS SessionId;           -- 当前查询窗口会话编号（对应 SSMS 底部状态栏括号内数字）
GO

-- 2. 辨认当前认证方式与服务传输协议（K063 / K064）
SELECT
    auth_scheme      AS AuthScheme,       -- NTLM / KERBEROS 表示 Windows 身份验证；SQL 表示 SQL Server 身份验证
    net_transport    AS NetTransport,     -- Shared memory / TCP / Named pipe（与配置管理器启用的协议对应）
    local_tcp_port   AS LocalTcpPort      -- TCP 监听端口（默认实例常为 1433，命名实例可能为动态端口）
FROM sys.dm_exec_connections
WHERE session_id = @@SPID;
GO

-- 3. 区分四大系统数据库与用户练习数据库（K065 / K070 衔接）
SELECT
    database_id,
    name AS DatabaseName,
    CASE
        WHEN name IN (N'master', N'model', N'msdb', N'tempdb') THEN N'系统数据库（严禁建业务表）'
        ELSE N'用户数据库'
    END AS DatabaseCategory,
    state_desc AS StateDesc
FROM sys.databases
ORDER BY database_id;
GO

-- 4. 查看当前数据库中全部用户表及其所属架构（K065 / K066）
--    排查“同事说建好了，我刷新三次还是一片空白”时，先用此查询确认表是否真在当前库及哪个架构下！
SELECT
    s.name AS SchemaName,
    t.name AS TableName,
    s.name + N'.' + t.name AS TwoPartName,
    t.create_date AS CreatedAt
FROM sys.tables AS t
INNER JOIN sys.schemas AS s
    ON t.schema_id = s.schema_id
ORDER BY s.name, t.name;
GO
