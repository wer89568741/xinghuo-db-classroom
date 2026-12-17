-- ============================================================================
-- 【AG10 安全加固标准头】课次：E15 | 脚本：01-七表2026-10试运行起点.sql
-- 发放对象：【学生+教师】
-- 验证口径：【沙盒实算（SQLite 内存库）】【静态语法核对】（严禁连接真实 SQL Server 与保护五库）
-- 执行前提：在全新空白 SQLite :memory: 离线内存沙盒中运行（不连接任何真实 SQL Server）。
-- 适用环境：离线教学沙盒（SQLite 3 / Node node:sqlite / Python sqlite3 :memory:）；移植 SQL Server 时须套用 database/SQL_SAFE_GUARD_TEMPLATE.sql。
-- 预期结果：成功创建当课合成示例表并输出预期对账结果，零 DROP TABLE、零真实业务数据。
-- 停止条件：严禁在真实 SQL Server 或已有业务库中直接运行本 SQLite 沙盒脚本。
-- 安全模板：遵循 database/SQL_SAFE_GUARD_TEMPLATE.sql 四道防线规范
-- ============================================================================
-- ============================================================================
-- E15《简单查询、连接、子查询与统计》：七表 2026-10 试运行起点初始化脚本
-- ============================================================================
-- 【验证口径】：沙盒实算（兼容离线 SQLite 沙盒与标准 SQL；SQL Server 对应类型见注释）
-- 【安全红线】：仅供独立练习库/内存沙盒运行，严禁触碰受保护五库；全量合成脱敏数据。
-- 【数据基准】：
--   签约合作社 3 家：COOP_A(桥头)、COOP_B(青溪)、COOP_C(山南)
--   2026-10 订单：
--     O1501 (已支付, COOP_A): P1×2×50 = 100.00, Remark = '正常发货'
--     O1502 (已支付, COOP_B): P2×1×120 + P3×2×40 = 200.00, Remark = NULL (专测 NULL 逻辑)
--     O1503 (已取消, COOP_C): P4×1×60 = 60.00 (有效成交为 0), Remark = '客户改期取消'
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE Cooperative (
    CoopID        TEXT PRIMARY KEY,        -- SQL Server: VARCHAR(10)
    CoopName      TEXT NOT NULL,           -- SQL Server: NVARCHAR(40)
    County        TEXT NOT NULL,           -- SQL Server: NVARCHAR(20)
    ContactPhone  TEXT NOT NULL            -- SQL Server: VARCHAR(15)
);

CREATE TABLE Category (
    CategoryID    TEXT PRIMARY KEY,        -- SQL Server: VARCHAR(10)
    CategoryName  TEXT NOT NULL UNIQUE     -- SQL Server: NVARCHAR(20)
);

CREATE TABLE Product (
    ProductID     TEXT PRIMARY KEY,        -- SQL Server: VARCHAR(10)
    ProductName   TEXT NOT NULL,           -- SQL Server: NVARCHAR(50)
    CoopID        TEXT NOT NULL REFERENCES Cooperative(CoopID),
    CategoryID    TEXT NOT NULL REFERENCES Category(CategoryID),
    Price         REAL NOT NULL CHECK (Price > 0),  -- SQL Server: DECIMAL(10,2)
    Stock         INTEGER NOT NULL CHECK (Stock >= 0)
);

CREATE TABLE Customer (
    CustomerID    TEXT PRIMARY KEY,        -- SQL Server: VARCHAR(10)
    Name          TEXT NOT NULL,           -- SQL Server: NVARCHAR(20)
    Phone         TEXT NOT NULL,           -- SQL Server: VARCHAR(15)
    City          TEXT NOT NULL            -- SQL Server: NVARCHAR(20)
);

CREATE TABLE Orders (
    OrderID       TEXT PRIMARY KEY,        -- SQL Server: VARCHAR(20)
    CustomerID    TEXT NOT NULL REFERENCES Customer(CustomerID),
    OrderTime     TEXT NOT NULL,           -- SQL Server: DATETIME2(3)
    Status        TEXT NOT NULL CHECK (Status IN ('待支付','已支付','已发货','已完成','已取消','已退款')),
    Remark        TEXT NULL                -- SQL Server: NVARCHAR(100) NULL
);

CREATE TABLE OrderItem (
    OrderID       TEXT NOT NULL REFERENCES Orders(OrderID),
    ProductID     TEXT NOT NULL REFERENCES Product(ProductID),
    Quantity      INTEGER NOT NULL CHECK (Quantity > 0),
    UnitPrice     REAL NOT NULL CHECK (UnitPrice > 0),
    PRIMARY KEY (OrderID, ProductID)
);

CREATE TABLE SettlementLog (
    LogID         INTEGER PRIMARY KEY AUTOINCREMENT,
    OrderID       TEXT NOT NULL REFERENCES Orders(OrderID),
    CoopID        TEXT NOT NULL REFERENCES Cooperative(CoopID),
    LogType       TEXT NOT NULL CHECK (LogType IN ('成交','退款冲回')),
    Amount        REAL NOT NULL,
    LoggedAt      TEXT NOT NULL
);

INSERT INTO Cooperative VALUES
('COOP_A','桥头合作社','黔阳县','0745-0000003'),
('COOP_B','青溪合作社','麻阳县','0745-0000011'),
('COOP_C','山南合作社','通道县','0745-0000021');

INSERT INTO Category VALUES ('FR','鲜果');

INSERT INTO Product VALUES
('P1','黔阳冰糖橙','COOP_A','FR',50.00,40),
('P2','麻阳冰糖橙礼盒','COOP_B','FR',100.00,30),
('P3','湘西高山猕猴桃','COOP_B','FR',40.00,50),
('P4','山南生态蜜柚','COOP_C','FR',60.00,20);

INSERT INTO Customer VALUES
('C1','陈明远','00000000001','长沙市'),
('C2','陈志强','00000000002','株洲市'),
('C3','李梅','00000000003','湘潭市');

INSERT INTO Orders VALUES
('O1501','C1','2026-10-05 10:00:00','已支付','正常发货'),
('O1502','C2','2026-10-12 14:30:00','已支付',NULL),
('O1503','C3','2026-10-19 16:00:00','已取消','客户改期取消');

INSERT INTO OrderItem VALUES
('O1501','P1',2,50.00),
('O1502','P2',1,120.00),
('O1502','P3',2,40.00),
('O1503','P4',1,60.00);

INSERT INTO SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt) VALUES
('O1501','COOP_A','成交',100.00,'2026-10-05 10:05:00'),
('O1502','COOP_B','成交',200.00,'2026-10-12 14:35:00');
