# E12 常见操作反例与 SQLite / SQL Server 方言差异说明

> 验证口径：`静态语法核对` + `沙盒实算`（SQLite 内存引擎）+ `尚待机房验证`（SQL Server / SSMS 实机表现）

---

## 一、本课四大典型反例与恢复路线

| 编号 | 误操作语句 | 观察到的异常后果 | 根因分析 | 恢复动作与验证 |
| --- | --- | --- | --- | --- |
| 1 | `UPDATE Product SET Price = 1;` | 无报错但 `3 rows affected`，价格 `(2,3,4)` 全变 `(1,1,1)` | 漏写 `WHERE` 子句，默认更新整张表 | 事务内立即 `ROLLBACK`；若已提交则重跑 `01-起点初始化与先查核验.sql` 并回查 `(2,3,4)` |
| 2 | `DELETE FROM Product;` | 无报错但 `3 rows affected`，商品表清空为 `0` 行 | 漏写 `WHERE` 子句，默认删除全表所有行 | 事务内立即 `ROLLBACK`；回查确认 3 行商品完整复原 |
| 3 | `INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P1', N'重复橙子', 6);` | 写入被拒绝，影响 `0` 行 | 违反 `PRIMARY KEY` 实体完整性；改价应使用 `UPDATE` 而非重复 `INSERT` | 改用定向 `UPDATE` 修改已有商品 |
| 4 | `INSERT INTO Product (ProductID, ProductName, Price) VALUES ('P5', N'非法负价', -2);` | 写入被拒绝，影响 `0` 行 | 违反 `CHECK (Price >= 0)` 用户定义完整性约束 | 更正合法非负价格后重新提交 |

---

## 二、SQLite 沙盒与 SQL Server / SSMS 差异边界

1. **事务关键字**：SQLite 支持 `BEGIN TRANSACTION;` 与 `ROLLBACK;`（或 `ROLLBACK TRANSACTION;`）；SQL Server / SSMS 支持 `BEGIN TRANSACTION;`、`ROLLBACK TRANSACTION;`、`COMMIT TRANSACTION;`，并可用 `@@TRANCOUNT` 检查未关闭事务层数（属机房验证项）。
2. **Unicode 字符串前缀 `N'...'`**：SQL Server 中对 `NVARCHAR` 列插入中文推荐加 `N'...'` 前缀防止编码问号；SQLite 不识别 `N'...'` 前缀，离线沙盒脚本 `tests/verify-e12.mjs` 在 SQLite 运行时已做透明语法剥离（严禁将 SQLite 沙盒结果冒充 SQL Server 实测）。
3. **报错信息与错误号**：SQLite 抛出文本提示 `UNIQUE constraint failed` / `CHECK constraint failed`；SQL Server 返回带编号的标准消息（如 `Msg 2627` 主键重复、`Msg 547` 约束冲突），需在机房 SSMS 实机核验并记录截图。
4. **影响行数获取**：SQLite 内存驱动通过 `changes` 返回受影响行数；SQL Server 在消息栏输出 `(N row(s) affected)` 且支持通过 `@@ROWCOUNT` 捕获。
