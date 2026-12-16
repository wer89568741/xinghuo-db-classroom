# 星火数科数据库篇 · SQL 实验与反例教学总标准（SQL LAB STANDARDS）

> **所属角色**：C02/C03 SQL 实验与反例总设计（`a-db-architect`）  
> **版本与基线**：v1.0.0 · 2026-12-15 · 配套机读清单见 [sql-anti-patterns.json](sql-anti-patterns.json) 与 [synthetic-datasets.json](synthetic-datasets.json)

---

## 1. 五类验证口径严格定义（全组统一红线）

在任何课程包、教案、预览器、验收报告或 QA 审校中，**严禁将 SQLite 沙盒实算冒充 SQL Server 实测，严禁将示意图冒充实测执行计划**。所有 SQL 实验与证据必须明确挂接以下五类标准标签之一（或多标签组合注明各自适用范围）：

| 编号 | 验证口径标签 | 严格定义 | 典型适用场景 | 禁止混淆项 |
| --- | --- | --- | --- | --- |
| V1 | **静态语法核对** | 依据 SQL Server 官方 T-SQL 文档与 ANSI SQL 标准完成词法、语法、错误号与语义核查，未在数据库引擎运行。 | T-SQL 批处理 `GO`、游标、存储过程、触发器模板、备份/权限脚本文本核对 | 不得声称“已运行通过” |
| V2 | **沙盒实算** | 在离线 SQLite / `sql.js` 内存库真实执行 SQL 并完成回查断言。 | E06–E07 集合运算、E09–E10 三表 CHECK/FK、E12 改价、E14 无损回连、E17 月报与交叉验证 | **绝不可冒充 SQL Server 实测**；涉及 SQL Server 专有特性须单列引擎差异 |
| V3 | **教学模拟** | 用受控语句或前端推演模拟真实业务流程或并发时序。 | E09 用 UPDATE 模拟仓库批量导入、E18 教学示意执行计划、E23 顺序步进双会话演示、E24 网页推演台 | 模拟入口不能证明真实文件导入或真实锁竞争 |
| V4 | **SQL Server正式实测** | 在真实 SQL Server 实例上运行，并留存实例版本号、完整脚本、会话输出与原始错误号证据。 | AG06 在 SQL Server 2019 (`15.0.2000.5`) 隔离库完成的 E24 四表全流程实测（`229`、四库对比、`STOPAT`） | 仅代表该实测实例，不自动等价于未测机房学生机 |
| V5 | **尚待机房验证** | 尚未在目标机房学生机/真实教室环境中实测的项。 | 机房 SSMS 版本与账号权限、E18 大样本 `SET STATISTICS IO ON`、E21–E23 真双窗口并发与 `1205` 死锁 | 不得在交付物中提前标记为“机房已验收” |

---

## 2. 课堂 SQL 实验七步取证闭环规范

1. **先声明起点版本**：每轮实验标明数据版本（如 `db-e09.1`、`db-e12.1`、`db-e17.1`、`StudentLab_v1`）、起始行数与约束状态。
2. **先预测再运行**：执行前必须先记录全班预测（不得剧透标准答案）。
3. **单变量对照**：同一组对照实验只改变**唯一约束或唯一输入**（例如 E09 库存组固定有 FK、只切 CHECK；外键组固定有 CHECK、只切 FK）。
4. **原始反馈与回查并列**：**严禁仅凭“命令已成功完成”判定正确！**（典型反例：E09 无外键写入 `C999`、E12 无 WHERE 改价影响 3 行、E17 `LEFT JOIN + WHERE` 漏掉 C 社均无语法报错）。必须同时展示：原始反馈（含影响行数/错误号） + 同一副本内立刻执行的回查结果。
5. **保留反例现场后再复位**：先留存误操作/反例的截图或回查记录，再复位测试副本；**复位只恢复当前实验标准数据，绝不清空本班已确认剧情存档**。
6. **禁止脏副本串联**：例如 E09 在无外键副本写入第 5 单 `C999` 后，不可在同一副本再插入第 5 单 `C1`（否则因主码冲突干扰外键验证）。
7. **独立交接与可重跑**：E10 与 E24 的脚本须说明在**新空库首跑**与**同库重跑**两种情况下的行为，分开取证。

---

## 3. SQL Server 官方语义 vs SQLite 沙盒关键差异清单

课程包编写者与预览器开发者引用 SQL 时，必须遵守下表技术边界：

| 技术点 | SQL Server 官方语义（课程主口径） | SQLite / `sql.js` 沙盒行为 | 教学处理规范 |
| --- | --- | --- | --- |
| 外键检查 | 默认开启，违例报错误号 **`547`** | 每个连接默认**关闭** | 沙盒必须首行执行 `PRAGMA foreign_keys = ON;` 并自检返回 `1` |
| 数据类型 | 强类型（`DECIMAL(10,2)`、`INT`、`NVARCHAR`、`DATETIME2(3)`） | 动态亲和类型，无真正定点数 `DECIMAL` | 沙盒建表加 `STRICT`；精确分钱算术由 Python `Decimal` 或机房 SQL Server 验证 |
| `GROUP BY` 严格性 | SELECT 中非聚合列**必须**出现在 `GROUP BY` 中，否则报 **`8120`** | 默认允许非聚合列（随机取组内一行） | **以 SQL Server 为唯一正确标准**，禁止用 SQLite 宽松行为背书 |
| 空值替代函数 | `ISNULL(a, 0)` 与 `COALESCE(a, 0)` 均支持 | `COALESCE(a, 0)` 通用；`ISNULL` 是一元运算符语义不同 | 跨环境教学示例优先写 ANSI 标准 **`COALESCE`**，并说明 SQL Server 的 `ISNULL` |
| 触发器粒度 | **语句级**（一次多行 INSERT 仅触发一次，`inserted`/`deleted` 可含多行） | **行级**（`FOR EACH ROW`，`NEW`/`OLD`） | E22 多行触发器反例必须按 SQL Server 语义讲解，绝不用 SQLite 触发器冒充 |
| 批处理 `GO` | SSMS/`sqlcmd` 客户端批处理分隔命令，切断局部变量作用域（跨 `GO` 报 **`137`**） | 不识别 `GO` | 仅在 SQL Server 脚本中使用，归类静态语法核对 + 机房验证 |
| 视图更新 | 满足单基表/无聚合/无 DISTINCT 等条件可更新，支持 `WITH CHECK OPTION` | 普通视图默认只读 | E18 更新视图限制归类静态语法核对 + 机房验证 |
| 锁与死锁 | 行/页/表多粒度锁、四种隔离级别 + RCSI、死锁检测报错 **`1205`** | 库级写锁，无真多会话行锁死锁 | E23 沙盒仅验原子条件 `UPDATE` 逻辑；真并发与 `1205` 死锁归类教学模拟 + 机房验证 |
| 备份与权限 | FULL/SIMPLE/BULK_LOGGED、LSN 链、`NORECOVERY`、`STOPAT`、`229` 权限拒、`REVERT` | 不支持 | E24 全链路实测依据 AG06 SQL Server 2019 实测报告与机房学生手册 |

---

## 4. 全学期 13 大核心 SQL 反例与教学恢复索引

完整可机读 SQL 与对照细节见 [sql-anti-patterns.json](sql-anti-patterns.json)，以下为全部 13 类反例总览：

| 编号 | 技术主题 | 覆盖课次 | 典型错误 / 反例 | 教学修复与恢复方案 | 验证口径 |
| --- | --- | --- | --- | --- | --- |
| `AP-01` | PK / NOT NULL / CHECK 边界 | E03, E04, E09, E10, E11, E13, E14 | 仅页面校验被批量导入写入 `-5`；约束误写 `Stock > 0` 误拦合法售罄 `0` | 补 `CHECK (Stock >= 0)`，干净副本分测 `-5/0/8` 回查 `5/0/8` | 沙盒实算 / 教学模拟 / 尚待机房验证 |
| `AP-02` | FK 参照完整性与建表顺序 | E04, E09, E10 | 缺外键写入 `C999` 静默成无主单；先插子表 `Orders` 再插父表 `Customer` | 补 `FK`、先父后子；同时回查总单数与 `LEFT JOIN ... IS NULL` 无主单数 | 沙盒实算 / 尚待机房验证 |
| `AP-03` | NULL 三值逻辑 | E07, E15–E17 | `Origin = NULL` 无结果；`NOT IN` 含 NULL 整集变空；未补零导致 `AVG` 忽略 NULL | 改用 `IS NULL`、`NOT EXISTS`、`COALESCE(SUM(...), 0)` | 沙盒实算 / 静态语法核对 |
| `AP-04` | UPDATE / DELETE 缺 WHERE | E12, E24 | `UPDATE Product SET Price = 1;` 全场一元购（影响 3 行或 4 行） | 留证 → 复位副本 → 先 `SELECT` 预览行数 → 事务内带 `WHERE` 修改并核 `@@ROWCOUNT`；已提交事故走时间点恢复 | 沙盒实算 / SQL Server正式实测 / 尚待机房验证 |
| `AP-05` | INNER vs LEFT JOIN 与 WHERE 退化 | E06, E07, E14, E15, E17 | `LEFT JOIN MonthOrders ... WHERE o.Status = '已支付'` 筛掉 C 社，社均误报 150 | 将右表状态下推至 `ON` 或先子查询聚合再 `LEFT JOIN`；并列汇报 `150` 与 `100` 及零成交名单 | 沙盒实算 / 尚待机房验证 |
| `AP-06` | GROUP BY 漏列与 WHERE/HAVING 混淆 | E15–E17 | `WHERE SUM(Amount) > 100`；SELECT 含未分组列（SQL Server 报 8120） | 行筛选放 `WHERE`，分组汇总筛选放 `HAVING`，严守 SQL Server `GROUP BY` 规则 | 沙盒实算 / 静态语法核对 / 尚待机房验证 |
| `AP-07` | 视图更新限制 | E18, E24 | 对含 `GROUP BY`/多表连接/计算列视图执行 `UPDATE`（报 4405/4406）；缺 `WITH CHECK OPTION` | 区分只读汇总/脱敏视图与单表可更新视图；管理视图加 `WITH CHECK OPTION` | 静态语法核对 / 尚待机房验证 |
| `AP-08` | 索引失效与性能误判 | E05, E18 | `YEAR(OrderTime)=2026`、前导 `LIKE '%橙'`、隐式类型转换破坏 SARGable | 改半开区间 `>= '2026-10-01' AND < '2026-11-01'`，匹配列类型；机房核 `STATISTICS IO` | 静态语法核对 / 教学模拟 / 尚待机房验证 |
| `AP-09` | 游标未释放与滥用 | E19 | 漏循环尾 `FETCH` 死循环；漏 `CLOSE`/`DEALLOCATE` 报 16915；用游标替代 `GROUP BY` | 优先集合查询；必须用游标时加 `LOCAL FAST_FORWARD` 且成对释放 | 静态语法核对 / 沙盒实算 / 尚待机房验证 |
| `AP-10` | 整数除法/尾差与 GO 批次作用域 | E20, E21 | `60/100 = 0`；`10/3` 舍入和为 `9.99` 差一分；退款漏等号边界；跨 `GO` 报 `137` | 显式转 `DECIMAL`；尾差单列由业务确认；覆盖 4 边界；理解 `GO` 为客户端批分隔符 | 静态语法核对 / 沙盒实算 / 尚待机房验证 |
| `AP-11` | 存储过程/触发器双扣与多行漏处理 | E22 | 过程和触发器各扣一次库存；触发器用 `SELECT @x = col FROM inserted` 漏掉批量多行 | 仅存储过程原子扣库存；触发器按集合 `JOIN inserted ... GROUP BY` 写结算流水 | 静态语法核对 / 沙盒实算 / 尚待机房验证 |
| `AP-12` | 并发超卖与 1205 死锁 | E02, E23 | 先 `SELECT Stock` 后 `UPDATE` 致最后一箱成交两单或双成功通知；交叉锁 `P1/P2` 报 `1205` | 事务内条件原子更新 `WHERE Stock >= 1` + 查 `@@ROWCOUNT = 1`；固定按 `ProductID` 升序加锁 | 静态语法核对 / 沙盒实算 / 教学模拟 / 尚待机房验证 |
| `AP-13` | 备份链断裂与权限未 REVERT | E08, E24 | SIMPLE 模式下备份日志；漏 `NORECOVERY` 报 3117/4326；跳日志报 4305；直授全表或忘 `REVERT` | FULL 模式按 `FULL(NORECOVERY) -> DIFF(NORECOVERY) -> LOG1(NORECOVERY) -> LOG2(STOPAT, RECOVERY)` 另库还原；角色仅授脱敏视图并 `REVERT` | 静态语法核对 / 教学模拟 / SQL Server正式实测 / 尚待机房验证 |

---

## 5. 给课程编写组与 QA 审核组的对接清单

- **课程组（`b-course-*`）**：凡引用数据库表名、字段名、样例数字或反例 SQL，必须直接引用本目录下 [schema-evolution.json](schema-evolution.json)、[synthetic-datasets.json](synthetic-datasets.json) 与 [sql-anti-patterns.json](sql-anti-patterns.json) 的规范值，并在每个实验块显式标注五类验证口径之一。
- **QA 工具与审核组（`qa-tooling`、`qa-verifier`）**：可直接运行 `python -X utf8 work/antigravity/ag09-swarm/database/verify_math.py` 独立复核所有业务数字与 SQLite 可运行子集，核对生成的 [math-check-report.json](math-check-report.json)。
