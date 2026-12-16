# 湘农鲜达研发一组值班手册 · E15《简单查询、连接、子查询与统计》

> 适用课次：第 15 次课（跨工单 `T05`/`T06` · 机房 90 分钟）  
> 核心知识点：`K081`–`K088`（简单查询与分组统计）、`K089`–`K099`（连接、子查询、并运算、TOP 与 SELECT INTO）  
> 适用范围：学生机房实操速查手册（含语法框架、执行顺序与四大避坑边界，不含记录单完整参考解）

---

## 1. SQL 逻辑执行顺序速查（排错第一抓手）

写 SQL 的书写顺序是 `SELECT → FROM → JOIN → WHERE → GROUP BY → HAVING → ORDER BY`，但数据库引擎实际的**逻辑执行顺序**如下：

1. **`FROM` / `JOIN ... ON`**：确定数据源与连接结果集（外连接在此步为未匹配行补 `NULL`）。
2. **`WHERE`**（`K083`）：**行级过滤**，仅保留条件计算为 `TRUE` 的单行（`FALSE` 与 `UNKNOWN` 均淘汰）。
3. **`GROUP BY`**（`K087`）：按分组列把保留下来的行划成若干小组。
4. **`HAVING`**（`K088`）：**组级过滤**，对每组的聚合结果（`SUM`/`COUNT`/`AVG`）做筛选。
5. **`SELECT`**（`K081`/`K082`/`K086`）：计算表达式、生成列别名并执行 `DISTINCT`（`K084`）去重。
6. **`ORDER BY`**（`K085`）与 **`TOP (n)`**（`K098`）：排序并截断前 `n` 行。

---

## 2. 19 个查询知识点语法速查矩阵（K081–K099）

### 2.1 T05 简单查询与统计（`K081`–`K088`）

| 知识点 | 语法要点 | 湘农业务提示 |
|---|---|---|
| `K081` SELECT 基本结构 | `SELECT 列1, 列2 FROM 表名` | 正式报表严禁无脑写 `SELECT *`，明确列出业务列 |
| `K082` 列别名与计算列 | `Quantity * UnitPrice AS LineAmount` | 明细小计优先按历史成交单价 `UnitPrice` 计算 |
| `K083` WHERE 条件筛选 | `Status = '已支付' AND Remark IS NULL` | 判空必须用 `IS NULL` / `IS NOT NULL`，严禁用 `= NULL` |
| `K084` DISTINCT 去重 | `SELECT DISTINCT Status FROM Orders` | 查看离散取值集合或核对参与交易的实体数 |
| `K085` ORDER BY 排序 | `ORDER BY TotalAmount DESC, CoopID ASC` | 多列排序可消除同分时的不确定顺序 |
| `K086` 聚合函数 | `COUNT(*)`, `COUNT(col)`, `SUM`, `AVG`, `MAX`, `MIN` | `COUNT(*)` 统计所有行，`COUNT(col)` 自动跳过该列为 `NULL` 的行 |
| `K087` GROUP BY 分组 | `GROUP BY CoopID, CoopName` | `SELECT` 中所有非聚合列都必须出现在 `GROUP BY` 中 |
| `K088` HAVING 筛选 | `HAVING SUM(LineAmount) >= 150` | 仅用于过滤分组后的聚合结果，绝不替代 `WHERE` 筛单行 |

### 2.2 T06 多表连接、子查询、集合与快照（`K089`–`K099`）

| 知识点 | 语法要点 | 关键区分与方言说明 |
|---|---|---|
| `K089` 内连接 | `A INNER JOIN B ON A.id = B.id` | 只保留双边匹配成功交集（自动排除零成交社） |
| `K090` 左外连接 | `A LEFT JOIN B ON ...` | 完整保留左表全集，右表无匹配补 `NULL`，配合 `COALESCE(..., 0)` 补零 |
| `K091` 右外连接 | `B RIGHT JOIN A ON ...` | 完整保留右表全集，逻辑上等价于交换表顺序的 `LEFT JOIN` |
| `K092` 自连接 | `FROM Product p1 JOIN Product p2 ON p1.CategoryID = p2.CategoryID AND p1.Price > p2.Price` | 同一张表起两个不同别名做行与行之间的两两比较 |
| `K093` IN 子查询 | `CoopID IN (SELECT ...)` | 警惕 `NOT IN`：子查询结果只要含任一 `NULL`，整句恒返回空集 |
| `K094` EXISTS 子查询 | `NOT EXISTS (SELECT 1 FROM ... WHERE ...)` | 按存在性短路判断，**完全免疫 `NULL` 陷阱**，查零成交社首选 |
| `K095` 比较运算符子查询 | `WHERE OrderTotal > (SELECT AVG(...) FROM ...)` | 子查询必须返回**单行单列标量值** |
| `K096` 相关子查询 | 内层引用外层表别名（如 `WHERE p.CoopID = c.CoopID`） | 外层每扫一行，内层按当前外层键关联求值 |
| `K097` UNION 并运算 | `查询1 UNION 查询2` / `UNION ALL` | 要求列数与兼容类型一致；`UNION` 去重，`UNION ALL` 保留重复且更快 |
| `K098` TOP 限制行数 | SQL Server：`SELECT TOP (2) ... ORDER BY ...` | SQLite 离线沙盒等效为 `LIMIT 2`；**SQL Server 方言需机房实测** |
| `K099` SELECT INTO 生成新表 | SQL Server：`SELECT ... INTO dbo.新表 FROM ...` | SQLite 离线沙盒等效为 `CREATE TABLE 新表 AS SELECT ...`；**SQL Server 方言需机房实测** |

---

## 3. 报表开发四大避坑红线

1. **三值逻辑红线**：SQL 判断结果有 `TRUE`、`FALSE`、`UNKNOWN` 三种。`Remark = NULL` 与 `Remark <> NULL` 永远是 `UNKNOWN`；同理，`NOT IN (含 NULL 列表)` 永远不会命中任何行。
2. **WHERE 与 HAVING 不混用**：单行条件放 `WHERE`（先滤行再聚合），整组汇总条件放 `HAVING`（先聚合再滤组）。
3. **LEFT JOIN 防退化**：用左连接保留“全部签约合作社”时，右表的业务状态过滤（如 `Status = '已支付'`）**严禁写在主查询的 `WHERE` 中**，必须放进 `ON` 条件或先在派生子查询内筛选已支付订单后再左连接。
4. **报平均数必附分母与零成交名单**：写报表说明时，永远把“统计对象、分母个数、适用场景及零成交名单”与平均数并排交付，杜绝一数两用。
