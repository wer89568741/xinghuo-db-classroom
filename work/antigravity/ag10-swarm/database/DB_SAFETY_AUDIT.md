# 星火数科数据库篇（AG10）· 数据库工程与实验安全审查报告（`DB_SAFETY_AUDIT.md`）

> **编制单位**：蜂群 C（数据库工程与实验安全组 `db-safety`）  
> **审查日期**：2026-12-15  
> **自动化校验工具**：[offline-sql-verifier.mjs](offline-sql-verifier.mjs)（输出证据：[offline-sql-verifier-report.json](offline-sql-verifier-report.json)）  
> **数学与沙盒基线核验**：[verify_math.py](verify_math.py)（输出证据：[math-check-report.json](math-check-report.json)）  
> **安全守卫标准模板**：[SQL_SAFE_GUARD_TEMPLATE.sql](SQL_SAFE_GUARD_TEMPLATE.sql)

---

## 1. 验证口径与红线声明（严禁混淆）

本轮审查严格遵守 AG10 最高红线：**未连接任何真实 SQL Server 实例，未触碰本机受保护五库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`），未修改 `ag10-swarm/` 以外任何文件，未执行任何 git 写操作**。

| 验证维度 | 本轮执行状态 | 证据来源 | 说明 |
| --- | --- | --- | --- |
| 静态语法与安全守卫普查（E01–E24 共 50 份 SQL） | **已完成（50/50 PASS，0 违规）** | `offline-sql-verifier.mjs` | 逐文件校验四道防线守卫、四项标准头、零默认 `DROP` |
| 四道防线反例拦截仿真（9 组对抗场景） | **已完成（9/9 PASS）** | `offline-sql-verifier.mjs` | 覆盖系统库/保护五库/未提交事务/归属不明/跨课复用/同课重跑 |
| 离线 SQLite `:memory:` 沙盒复算（E17/E18/E19/E23/E24） | **已完成（全部闭合）** | `offline-sql-verifier.mjs` + `verify_math.py` (7/7 PASS) | 仅验证关系代数与业务算术逻辑，**绝不冒充 SQL Server 实测** |
| E24 四表只读核对（对照 `public/e24/lab/`） | **已完成（10/10 一致）** | `offline-sql-verifier.mjs` | 严守四表，0 处恢复七表 |
| 真实 SQL Server 2019/2022 执行验证 | **未实测（待机房/教师机实测）** | — | 归类【尚待机房验证】 |
| 真实机房学生机与多窗口并发实测 | **未实测（待机房验证）** | — | 归类【尚待机房验证】 |

---

## 2. Codex 强制返工项与高危缺陷闭环明细

### 2.1 AG10-P0-001（P0）：E17 `01-初始化数据.sql` 危险 `DROP` 与归属校验缺失
- **源文件**：`courses/E17/lab/01-初始化数据.sql`
- **原缺陷（AG09 基线）**：仅用黑名单排除 `DB_ID() <= 4` 与保护五库，未校验目标库是否属于明确声明的个人练习库；随后无条件执行 1 条 `DROP VIEW` + 7 条 `DROP TABLE`，若学生误连非黑名单的普通数据库或已有其他实验表的库，会静默清空表结构与数据。
- **AG10 强制修复**：
  1. 植入 `SQL_SAFE_GUARD_TEMPLATE.sql` **四道防线**：
     - 防线 1：拦截系统库（`DB_ID() <= 4`）与受保护五库；
     - 防线 2：拦截未提交事务与隐式事务（`@@TRANCOUNT <> 0 OR (@@OPTIONS & 2) <> 0`）；
     - 防线 3：强制校验个人练习库命名白名单前缀（`XN_*` / `XiangNong_Stage*` / `StudentLab_*`）；
     - 防线 4：检查 `sys.extended_properties`（`XN_LabLesson = N'E17'`）及 `sys.tables`/`sys.views`（`is_ms_shipped = 0`）；存在非本实验对象、归属不明或重复初始化时一律 `RAISERROR(..., 16, 1); SET NOEXEC ON; RETURN;` 安全停止，并给出明确中文 `USE` 恢复指引（同步闭环 `SIM-003`）。
  2. 彻底移除全部 `DROP TABLE` / `DROP VIEW` 语句；视图改用 `CREATE OR ALTER VIEW`；顶部补齐【执行前提 / 适用环境 / 预期结果 / 停止条件 / 发放对象 / 验证口径】标准头。
  3. 离线 SQLite 复算确认：2026-10 月报 `COOP_A = 100.00`、`COOP_B = 200.00`、`COOP_C = 0.00`（已取消单 `O1703 = 60.00` 不计入），三社平均 `100.00` 元。

### 2.2 AG10-P0-002（P0）：E18 `01-七表样本与运营视图.sql` 裸奔 `DROP` 与表结构漂移
- **源文件**：`courses/E18/lab/01-七表样本与运营视图.sql`
- **原缺陷（AG09 基线）**：**零数据库安全守卫**，开头直接执行 3 条 `DROP VIEW` + 7 条 `DROP TABLE`；同时存在多处列宽与 Stage 5 规范七表漂移（如 `Phone varchar(11)` 漂移、应为 `VARCHAR(15)`；`CoopName nvarchar(50)` 应为 `NVARCHAR(40)` 等）。
- **AG10 强制修复**：
  1. 植入完整四道防线个人练习库归属守卫（`XN_LabLesson = N'E18'`），空库验证通过后写入扩展属性，遇任何非白名单/非空/归属不明库立即 `RAISERROR + SET NOEXEC ON + RETURN` 停止。
  2. 彻底移除全部 3 条 `DROP VIEW` 与 7 条 `DROP TABLE`；三张运营视图统一采用 `CREATE OR ALTER VIEW`。
  3. 七表结构与 E14/E17/E22/E23 Stage 5 规范七表逐列对齐（`CoopID VARCHAR(10)`、`ProductID VARCHAR(10)`、`CustomerID VARCHAR(10)`、`OrderID VARCHAR(20)`、`Phone VARCHAR(15)`、`Status NVARCHAR(10)` 等）。

### 2.3 AG10-P1-007（P1）：E23 并发实验起点不一致（库存 1 箱/1 笔订单 vs 5 箱/4 笔订单）
- **源文件**：`courses/E23/lab/01-初始化七表并发起点.sql`、`courses/E23/lab/04-隔离级别对照演练.sql`
- **原缺陷（AG09 基线）**：`01` 初始化时把 `P1` 设为 1 箱且仅插入 1 笔订单（`O23001`），与 `04` 顶部声明的“统一测试样本（P1 库存 = 5 箱，订单总数 = 4 单）”及预览器严重冲突；且 `04` 的重置段仅删 `O23901/O23902` 而不补齐 4 笔基线单，导致幻读实验无法观察 4 笔变 5 笔。
- **AG10 强制修复**：
  1. `01-初始化七表并发起点.sql`：植入四道防线守卫、移除 7 条 `DROP TABLE`，严格统一初始状态为 **`P1` 库存 = 5 箱、`P2` 库存 = 5 箱、起始订单 = 4 笔**（`O23001` 山南合作社首单 + `O23011` + `O23012` + `O23013`，4 条明细、4 条成交结算日志），刻意避开 `02`/`03` 超卖测试单号 `O23002`/`O23003` 与 `04` 幻读测试单号 `O23901`/`O23902`，零主键冲突。
  2. `04-隔离级别对照演练.sql`：植入四道防线守卫；安全复位段改为事务内按外键子→父顺序清理非基线测试单 + 幂等补齐 4 笔基线单 + 恢复 `P1/P2` 库存为 5 箱（零 `DROP TABLE`），复位后回查精确为 **5 箱库存、4 笔订单**，插入 `O23901` 后清晰观察 **4 笔变 5 笔**。
  3. 离线 SQLite `:memory:` 实算全流程通过（`initStock=5, initOrders=4, afterInsertOrders=5, resetStock=5, resetOrders=4`）。

### 2.4 SIM-003（P0，来自 `student-sim` #31）：全学期缺少 `USE`/归属校验与中文恢复指引
- 全部 44 份 T-SQL 实操/初始化脚本均已补齐四道防线归属守卫，拦截提示内明确写出中文恢复命令（如 `请先在 SSMS 执行 USE XN_<课次>_<学号末四位>; 切回个人练习库后重试`），彻底解决新手忘记 `USE` 后报错不知如何继续的问题。

---

## 3. 全学期 E01–E24 全部 50 份 SQL 普查与加固总表

| 课次 | SQL 数量 | 加固模式 | 主要清理与加固项 | 师生隔离标注 |
| --- | :---: | --- | --- | --- |
| E01 | 1 | 只读环境诊断 | 补齐四项标准头与只读红线声明（`04-first-connection-check.sql`） | 学生+教师 |
| E08 | 2 | 只读环境诊断 | 补齐四项标准头、系统库识别与 `USE` 切库指引 | 学生+教师 |
| E09 | 4 | 初始化(A)×2 + 实操(B)×2 | 移除 `01/02` 中危险 `ALTER DATABASE ... SINGLE_USER` + `DROP DATABASE`；注释保护 `04` 教学反例 `DROP TABLE dbo.Customer` | 学生+教师 |
| E10 | 5 | 只读×1 + 初始化(A)×1 + 实操(B)×3 | 全部补齐四道防线与四项标准头；`04` 明确标注仅教师参考 | `04` 仅教师，其余学生+教师 |
| E12 | 3 | 初始化(A)×1 + 实操(B)×2 | 移除 `01` 裸奔 `DROP TABLE IF EXISTS Product`，植入四道防线 | 学生+教师 |
| E13 | 1 | 初始化(A)×1 | 植入四道防线与 `XN_LabLesson=E13` 归属注册 | 学生+教师 |
| E14 | 1 | 初始化(A)×1 | 移除 7 条默认 `DROP TABLE`，植入四道防线 | 学生+教师 |
| E15 | 3 | SQLite沙盒×1 + 实操(B)×2 | `01` 保留 SQLite 内存直跑兼容并补标准头；`03` 注释保护快照 `DROP TABLE` 并植入四道防线 | `02` 仅教师，其余学生+教师 |
| E16 | 2 | 初始化(A)×1 + 实操(B)×1 | 移除 `01` 中 7 条默认 `DROP TABLE` 与自动切库，植入四道防线 | 学生+教师 |
| E17 | 5 | 初始化(A)×1 + 实操(B)×4 | **AG10-P0-001 定稿**：移除 `01` 全部 `DROP VIEW`/`DROP TABLE`，5 份脚本全量四道防线 | 学生+教师 |
| E18 | 2 | 初始化(A)×1 + 实操(B)×1 | **AG10-P0-002 定稿**：移除 `01` 10 条 `DROP` 并对齐 Stage 5 七表；`02` 注释保护 3 条 `DROP INDEX` 并植入四道防线 | 学生+教师 |
| E19 | 3 | SQLite沙盒×1 + 实操(B)×2 | `01` 保持 SQLite 直跑通过（已实测）并补标准头；`02/03` 植入四道防线 | 学生+教师 |
| E20 | 4 | 实操(B)×4 | 全量植入四道防线与四项标准头 | 学生+教师 |
| E21 | 4 | 实操(B)×4 | `03` 将 3 处 `DROP FUNCTION` 升级为 `CREATE OR ALTER FUNCTION`；全量植入四道防线（会话临时表 `#BatchContext`/`#RefundAlertLog` 保留安全清理） | 学生+教师 |
| E22 | 5 | 初始化(A)×1 + 实操(B)×4 | 移除 `01` 10 条 `DROP`；`02/03` 升级为 `CREATE OR ALTER`；`04` 注释保护教学反例 `DROP TABLE`/`DROP TRIGGER`；全量植入四道防线 | `03/04` 仅教师，其余学生+教师 |
| E23 | 5 | 初始化(A)×1 + 实操(B)×4 | **AG10-P1-007 定稿**：移除 `01` 7 条 `DROP TABLE`，统一 5 箱库存 / 4 笔起始订单；`04` 幂等复位回 5 箱与 4 笔；全量植入四道防线 | `03/05` 仅教师，其余学生+教师 |
| E24 | 0（只读引用 `public/e24/lab/` 10 份） | 只读口径核对 | 10/10 严格四表（`Product`/`Customer`/`Orders`/`OrderItem`），0 处恢复七表；`08`/`99` 仅教师严禁进学生包 | 见 `ag06-script-map.md` |

> 注：E02–E07、E11 为业务台账/建模/关系代数/规范化课程，无 `lab/*.sql` 脚本，符合课程大纲设计。

---

## 4. 自动化校验结果摘要（`offline-sql-verifier.mjs`）

运行命令：`node work/antigravity/ag10-swarm/database/offline-sql-verifier.mjs`  
运行结果：**64/64 PASS，0 FAIL**

1. **全学期 50 份 SQL 静态安全检查**：**50/50 PASS**（0 处未注释破坏性 `DROP`，50/50 具备四项标准头，44/44 T-SQL 脚本具备完整四道防线守卫与 `SET NOEXEC OFF` 配对）。
2. **四道防线反例仿真测试**：**9/9 PASS**（系统库 `master`、保护五库 `XiangNong_Lab`/`XN24_01`、未提交事务、归属不明库 `MyCompanyDB`、已有无关表、跨课次复用 `E18->E17`、同课次重复初始化均按预期拦截；新建空个人库 `XN_E17_0001` 正常放行）。
3. **E23 4 笔订单与 5 箱库存复算**：**PASS**（初态 `Stock=5, Orders=4` → 插入 `O23901` 观察 `4→5` → 复位恢复 `Stock=5, Orders=4`）。
4. **E17/E18 月报基线复算**：**PASS**（`COOP_A=100, COOP_B=200, COOP_C=0, avgAll3=100`）。
5. **E19 SQLite 沙盒直跑复核**：**PASS**（加标准头后零语法破坏）。
6. **E24 四表只读核对与算术闭合**：**PASS**（10 份脚本 0 处七表引用，库存 `155→152→148`，李四 `206`、王五 `185`）。
7. **Stage 5 七表跨课次 PK/FK 一致性核查（E14/E17/E18/E22/E23）**：**PASS**（0 处漂移）。
8. **配套 `verify_math.py` 离线全学期业务算术核验**：**7/7 PASS**。
