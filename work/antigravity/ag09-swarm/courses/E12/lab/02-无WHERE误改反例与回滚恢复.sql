-- ============================================================================
-- E12 实验三 · 02-无WHERE误改反例与回滚恢复.sql
-- 验证口径标注：【沙盒实算】（SQLite 内存事务实算闭合） / 【尚待机房验证】（SSMS 原生反馈）
-- 目的：在显式事务保护下重现“漏写 WHERE 影响 3 行全变 1 元”，并演练 ROLLBACK 零损复原。
-- ============================================================================

-- 1. 开启显式事务（高风险改价/删数前的第一道安全绳）
BEGIN TRANSACTION;

-- 2. [反例语句] 遗漏 WHERE 条件直接改价
-- 预期影响行数：3 rows affected（而非计划的 1 行！）
UPDATE Product
SET Price = 1;

-- 3. 观察误改后的全表现场：三款商品全部变成 1 元 [1, 1, 1]
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;

-- 4. 发现受影响行数(3)与目标(1)不符，立即执行回滚撤销全部改动！
ROLLBACK TRANSACTION;

-- 5. 回查确认：三款商品价格精确恢复到初始起点 [2, 3, 4]
SELECT ProductID, ProductName, Price
FROM Product
ORDER BY ProductID;
