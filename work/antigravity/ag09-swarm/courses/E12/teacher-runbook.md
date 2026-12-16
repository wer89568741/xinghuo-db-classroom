# E12 教师专用走课单与参考解答（严禁下发至 student/ 目录）

> **隔离警示**：本文档仅限授课教师查阅，包含完整参考 SQL、预期回查向量、课堂控场话术与应急排错指南，**严禁复制到 `student/` 目录或直接发送给学生**。

---

## 一、课前 3 分钟机房核查

1. 核对教师机本地预览器可离线打开 `E12`（`node preview/serve.mjs --port 4290`），检查 `F7` 安静、`F8` 暂停与“跳课前情”弹窗工作正常。
2. 强调机房操作纪律：学生仅在个人独立练习库（建议命名 `XiangNong_Stage4_PriceSandbox` 或带学号后缀副本）运行脚本，**严禁修改教师公共库或系统库**。
3. 明确验证口径边界：本地离线 `tests/verify-e12.mjs` 属于【沙盒实算】（SQLite 内存引擎），机房 SSMS 上实操记录的 `Msg 2627 / 547` 与 `@@ROWCOUNT` 属于学生实机【尚待机房验证】项，课堂上提醒学生如实填写所用环境。

---

## 二、关键节点教师控场与话术

### 节点 1（第 7–14 分钟）：尊重学生提前识破漏写 WHERE（双分支平滑承接）
- **情形 A（多数学生未察觉缺 WHERE）**：按正常节奏进入事务内复现，让全班直观看到 `(3 rows affected)` 与三款全变 1 元的冲击感。
- **情形 B（有学生立刻喊出“少了 WHERE！”）**：按下 `F8` 暂停夸奖学生：“非常敏锐！如果这是线上库，你刚才一句话就帮公司保住了全店货款。”随后切入 `BR_E12_PROACTIVE_CATCH` 分支：“既然咱们保住了现场，现在把陈一航那张历史误改截图当成演练题，在显式事务里跑一次看看数据库怎么反馈、怎么靠 `ROLLBACK` 零损撤回。”

### 节点 2（第 27–40 分钟）：盯住“先查后改”的严格次序
- 巡视时警惕学生偷懒跳过 `SELECT` 直接敲 `UPDATE ... WHERE ProductID = 'P1'`。提醒学生：在 `src/lesson/workshop.ts` 与本课验收口径里，**先 `SELECT` 确认 1 行原价，紧接着再跑同条件 `UPDATE`** 才算完整达标。
- 若有学生没开事务就跑了无 `WHERE` 更新，引导其直接重跑 `lab/01-起点初始化与先查核验.sql` 复位，顺势强化“为什么需要可重复执行的初始化脚本（呼应 E10）”。

### 节点 3（第 45–69 分钟）：INSERT / DELETE 常见卡点
- **主键重复报错**：部分学生把 `INSERT` 当成改价用，再次插入 `P1` 触发主键冲突——正好借机辨析 `INSERT`（新增行）与 `UPDATE`（改已有行）。
- **无 `WHERE` DELETE 演练**：务必先提醒学生确认已经写下 `BEGIN TRANSACTION;` 再按执行，避免直接清空后还要重新建表；若清空则用 `01` 脚本复位即可。

---

## 三、本课完整参考 SQL 与标准结果核对（教师专阅）

### 1. 初始数据校验
- 初始 3 行：`P1 黔阳冰糖橙 = 2`、`P2 湘西猕猴桃 = 3`、`P3 炎陵黄桃 = 4`（向量 `[2, 3, 4]`）。

### 2. 误改复现与事务回滚（K079）
```sql
BEGIN TRANSACTION;
UPDATE Product SET Price = 1;
-- 预期反馈：3 rows affected；查询得 [1, 1, 1]
SELECT ProductID, ProductName, Price FROM Product ORDER BY ProductID;
ROLLBACK TRANSACTION;
-- 预期复原：[2, 3, 4]
SELECT ProductID, ProductName, Price FROM Product ORDER BY ProductID;
```

### 3. 先查后改定向更新 P1（K079）
```sql
-- 先查锁定唯一目标行（返回 1 行：P1, 黔阳冰糖橙, 2）
SELECT ProductID, ProductName, Price FROM Product WHERE ProductID = 'P1';
-- 同条件定向更新（返回 1 row affected）
UPDATE Product SET Price = 1 WHERE ProductID = 'P1';
-- 全表回查（返回 3 行，向量 [1, 3, 4]）
SELECT ProductID, ProductName, Price FROM Product ORDER BY ProductID;
```

### 4. 显式列名 INSERT 与定向 DELETE 闭环（K078 / K080）
```sql
-- 显式列名插入新品（影响 1 行，总行数 3 → 4）
INSERT INTO Product (ProductID, ProductName, Price)
VALUES ('P4', N'山南生态蜜柚', 5);

-- 反例验证（均应报错且影响 0 行）：
-- INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P1', N'重复橙子', 6);
-- INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P5', N'非法负价', -2);

-- 先查后删清理测试品 P4（先查 1 行 → 删除影响 1 行，总行数 4 → 3）
SELECT ProductID, ProductName, Price FROM Product WHERE ProductID = 'P4';
DELETE FROM Product WHERE ProductID = 'P4';
```

### 5. 15 分钟独立迁移参考解（多条件加价，先查后改）
```sql
-- 题目：在 (1,3,4) 基础上，仅将当前价格 >= 3 的商品统一上调 1 元
SELECT ProductID, ProductName, Price FROM Product WHERE Price >= 3 ORDER BY ProductID;
-- 预期先查命中 2 行：P2(3)、P3(4)
BEGIN TRANSACTION;
UPDATE Product SET Price = Price + 1 WHERE Price >= 3;
-- 预期影响 2 行；回查全表为 P1=1, P2=4, P3=5；核对无误后 COMMIT
SELECT ProductID, ProductName, Price FROM Product ORDER BY ProductID;
COMMIT TRANSACTION;
```

---

## 四、给许岚回信的教师批阅要点

合格回信须同时包含以下四点：
1. **环境定性**：明确指出发生在个人/测试副本，未影响对外上线环境。
2. **完整数字链**：起点 `(2,3,4)` → 误改 `(1,1,1)`（影响 3 行）→ 回滚 `(2,3,4)` → 定向修改 `(1,3,4)`（影响 1 行）。
3. **增删清理闭环**：说明试录 `P4`（3→4 行）与按主键清理 `P4`（4→3 行）均已完成，无残留脏数据。
4. **长效预防**：明确给出写入值班手册的“先开事务/备份 → 先查行数 → 同条件修改 → 全表回查”四步核查单。
