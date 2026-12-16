# E21 实验脚本说明（`lab/`）

本目录包含第 21 次课（E21《批处理、控制流与函数》· 工单 `T08A` 下）的 4 份 SQL Server 官方 T-SQL 核对脚本。

## 验证口径声明（严禁混淆）

- **当前已完成**：**静态语法核对**（逐句核查 T-SQL 官方语法、批处理边界、控制流块与函数签名）+ 前端 `tsql_batch_scope_sim` **教学模拟**。
- **当前未执行**：**尚待机房验证**（本轮任务严禁连接任何真实 SQL Server 实例；所有原生 `Msg 137` 报错截图、`CREATE FUNCTION` 执行计划及 `WHILE` 耗时观测均留待机房 SSMS 个人练习库完成）。
- **师生隔离红线**：本目录 4 份脚本包含完整修复方案与参考实现，已列入 `acceptance.json` 的 `teacherOnlyFiles`，严禁直接拷贝放入 `student/` 目录。

## 脚本清单

| 文件 | 覆盖 K 号 | 核心教学验证点 | 机房运行注意事项 |
|---|---|---|---|
| [01-批处理GO与变量作用域反例与修复.sql](./01-批处理GO与变量作用域反例与修复.sql) | `K125` | 跨 `GO` 引用 `@discountRate`/`@paidAmount` 触发 `Msg 137` 反例、合并批次修复、临时表 `#BatchContext` 跨批方案 | 反例批次 2 已用块注释安全包裹，机房演示时取消注释即可亲眼复现 137 |
| [02-控制流漏BEGIN_END与CASE边界反例.sql](./02-控制流漏BEGIN_END与CASE边界反例.sql) | `K126`–`K128` | `IF` 缺 `BEGIN...END` 导致正常 30.00 元退款误插告警日志；`CASE` 漏 100.00 等号边界穿透至 `ELSE`；`TRY...CATCH` 与 `TRY_CAST` 防护 | 全部使用临时表/表变量，不修改任何持久业务表 |
| [03-内置函数与三类自定义函数核对.sql](./03-内置函数与三类自定义函数核对.sql) | `K119`–`K124` | 字符串/日期/类型转换内置函数；标量函数 `dbo.fn_CalcRefundStatus`；内联表值函数 `dbo.tvf_CoopPeriodSummary`；多语句表值函数 `dbo.mstvf_RefundAuditDetail` | 运行表值函数调用前需确保练习库已存在 Stage 5 `dbo.Cooperative` 与 `dbo.SettlementLog` |
| [04-WHILE循环边界与集合写法对照.sql](./04-WHILE循环边界与集合写法对照.sql) | `K129` | 死循环常见陷阱说明、带 `@maxGuard` 护栏的标准 `WHILE` 遍历与单条 `GROUP BY` 集合查询对照 | 死循环示例仅保留在注释中；若学生自行改错卡死，立即按 `Alt+Break` 中止 |
