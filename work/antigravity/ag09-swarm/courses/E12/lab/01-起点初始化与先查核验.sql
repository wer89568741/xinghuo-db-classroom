-- ============================================================================
-- E12 实验三 · 01-起点初始化与先查核验.sql
-- 验证口径标注：
--   1. 本脚本逻辑已在本地 SQLite 内存副本完成【沙盒实算】（见 tests/verify-e12.mjs）
--   2. SQL Server 独立练习库（XiangNong_Stage4_PriceSandbox）与 N'...' 字符串实机执行属【尚待机房验证】
-- 安全红线：严禁在生产库或受保护公共库执行，仅限个人独立练习副本！
-- ============================================================================

-- [机房 SQL Server 独立库切换提示，仅机房执行时取消注释并替换为个人练习库名]
-- USE XiangNong_Stage4_PriceSandbox;
-- GO

-- 1. 清理旧表并建立标准起点（可重复执行，便于任意时刻复位到 [2, 3, 4]）
DROP TABLE IF EXISTS Product;

CREATE TABLE Product (
    ProductID   VARCHAR(16)  PRIMARY KEY,
    ProductName NVARCHAR(64) NOT NULL,
    Price       INT          NOT NULL CHECK (Price >= 0)
);

-- 2. 写入 db-e12.1 标准三款助农试卖商品（与 src/lesson/workshop.ts 保持一致）
INSERT INTO Product (ProductID, ProductName, Price)
VALUES
    ('P1', N'黔阳冰糖橙', 2),
    ('P2', N'湘西猕猴桃', 3),
    ('P3', N'炎陵黄桃',   4);

-- 3. 起点回查：预期恰为 3 行，价格向量 [2, 3, 4]
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;
