-- ============================================================================
-- E12 实验三 · 03-增删改定向实操与回查验证.sql
-- 验证口径标注：【沙盒实算】（见 tests/verify-e12.mjs） / 【尚待机房验证】（SSMS 实机执行）
-- 覆盖知识点：K079 (UPDATE)、K078 (INSERT)、K080 (DELETE)、K173 (综合实操)
-- ============================================================================

-- -------------------- Part A: K079 先查后改定向更新 P1 --------------------
-- A1. 先用与更新完全一致的 WHERE 条件做 SELECT，确认只命中 1 行且原价为 2
SELECT ProductID, ProductName, Price
FROM Product
WHERE ProductID = 'P1';

-- A2. 在事务内执行定向 UPDATE，确认受影响行数 = 1
BEGIN TRANSACTION;

UPDATE Product
SET Price = 1
WHERE ProductID = 'P1';

-- A3. 全表回查：预期 P1=1, P2=3, P3=4（证明其余两款未受波及）
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

COMMIT TRANSACTION;

-- -------------------- Part B: K078 显式列名 INSERT 新品 --------------------
-- B1. 按显式列名插入试卖新品 P4（预期影响 1 行，总行数 3 -> 4）
INSERT INTO Product (ProductID, ProductName, Price)
VALUES ('P4', N'山南生态蜜柚', 5);

SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

-- B2. [边界反例，机房逐条试跑并记录原始拦截信息]
-- 反例 1（重复主键冲突）：INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P1', N'重复橙子', 6);
-- 反例 2（违反 CHECK Price >= 0）：INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P5', N'非法负价', -2);

-- -------------------- Part C: K080 先查后删定向清理 P4 --------------------
-- C1. 先查确认仅锁定测试品 P4（返回 1 行）
SELECT ProductID, ProductName, Price
FROM Product
WHERE ProductID = 'P4';

-- C2. 按主键定向删除（预期影响 1 行，总行数 4 -> 3）
BEGIN TRANSACTION;

DELETE FROM Product
WHERE ProductID = 'P4';

-- C3. 全表回查确认回到洁净 3 行 [1, 3, 4]
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

COMMIT TRANSACTION;

-- -------------------- Part D: 无 WHERE 删除反例与回滚止损 --------------------
BEGIN TRANSACTION;

DELETE FROM Product; -- 预期影响 3 行（全表清空！）
SELECT COUNT(*) AS RemainingAfterUnsafeDelete FROM Product; -- 预期 0

ROLLBACK TRANSACTION; -- 立即救回全表！

SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID; -- 预期完整救回 3 行 [1, 3, 4]
