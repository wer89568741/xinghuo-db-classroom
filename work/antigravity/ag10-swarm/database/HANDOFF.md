# 数据库工程与实验安全组（`db-safety`）交接记录（`database/HANDOFF.md`）

## 2026-12-15 18:48 · AG10-DB-SAFETY 全学期 SQL 安全加固、P0/P1 修复与离线自动校验 · 待复核 · db-safety → qa-auditor / coord-ops / course-e17-20 / course-e21-24 / student-packages

- 目标与范围｜独占 `work/antigravity/ag10-swarm/database/` 与 `work/antigravity/ag10-swarm/courses/E01..E24/lab/*.sql`（仅 `.sql` 文件，未触碰任何 JSON/MD/CSV 及 `ag10-swarm/` 以外路径）。强制修复 **AG10-P0-001**（E17 `01-初始化数据.sql`）、**AG10-P0-002**（E18 `01-七表样本与运营视图.sql`）、**AG10-P1-007**（E23 `01` 与 `04` 统一 5 箱库存与 4 笔起始订单）与 **SIM-003**（全学期缺 `USE`/归属校验与恢复指引）；普查加固 E01–E24 全部 50 份 SQL；只读核对 E24 `public/e24/lab/` 四表口径；交付 `SQL_SAFE_GUARD_TEMPLATE.sql`、`offline-sql-verifier.mjs` 与 `DB_SAFETY_AUDIT.md`。
- 工作现场｜分支 `main`（零 git 写操作，严禁连接真实 SQL Server 与保护五库）。所有产物均落盘于 `work/antigravity/ag10-swarm/database/` 与 `work/antigravity/ag10-swarm/courses/E01..E24/lab/*.sql`。
- 已完成｜
  1. 基线拷贝：`ag09-swarm/database/` 全部文件与 `ag09-swarm/courses/E01..E24/lab/*.sql` 共 50 份文件已完整落盘至 `ag10-swarm/`。
  2. 新建个人练习库严格归属守卫模板：`database/SQL_SAFE_GUARD_TEMPLATE.sql`（四道防线：拦截 `DB_ID()<=4` 与保护五库 → 事务清洁校验 → 个人练习库白名单前缀 `XN_*`/`XiangNong_Stage*`/`StudentLab_*` → `sys.extended_properties` `XN_LabLesson` 与非空库校验；不通过一律 `RAISERROR + SET NOEXEC ON + RETURN` 并给中文 `USE` 恢复指引；严禁默认 `DROP TABLE`/`DROP VIEW`/`DROP DATABASE`）。
  3. 强制修复 **AG10-P0-001**（`E17/lab/01-初始化数据.sql`）与 **AG10-P0-002**（`E18/lab/01-七表样本与运营视图.sql`）：植入四道防线、清除全部默认 `DROP`、E18 七表结构与 Stage 5 规范七表（E14/E17/E22/E23）严格对齐。
  4. 强制修复 **AG10-P1-007**（`E23/lab/01-初始化七表并发起点.sql` 与 `E23/lab/04-隔离级别对照演练.sql`）：统一初始库存为 `P1=5 箱 / P2=5 箱`、起始订单为 **4 笔**（`O23001`/`O23011`/`O23012`/`O23013`，避开 `O23002`/`O23003`/`O23901` 测试号），复位段事务内幂等恢复为 5 箱与 4 笔（零 `DROP TABLE`），保障幻读清晰观察 4 笔变 5 笔。
  5. 全学期 E01–E24 全部 50 份 SQL 普查加固：清零全部默认破坏性 `DROP DATABASE/TABLE/VIEW/FUNCTION/INDEX/PROCEDURE/TRIGGER`；补齐 50/50 四项标准头（执行前提/适用环境/预期结果/停止条件/发放对象/验证口径）；显式标注 6 份仅教师脚本（`E10/04`、`E15/02`、`E22/03`、`E22/04`、`E23/03`、`E23/05`）；保持 `E15/01` 与 `E19/01` 离线 SQLite `:memory:` 直接可运行。
  6. E24 四表只读核对：`public/e24/lab/` 全部 10 份脚本严格四表（`Product`/`Customer`/`Orders`/`OrderItem`），0 处七表引用，算术完全闭合（`155→152→148`、李四 `206`、王五 `185`）。
  7. 自动化校验工具与审查报告：`database/offline-sql-verifier.mjs`、`database/offline-sql-verifier-report.json`、`database/DB_SAFETY_AUDIT.md`。
- 关键决定｜
  - 统一采用扩展属性 `XN_LabLesson` + `XN_LabOwner` 作为个人练习库归属凭证，并在批处理脚本中同时使用 `RAISERROR(..., 16, 1); SET NOEXEC ON; RETURN;`（末尾配对 `SET NOEXEC OFF; GO`），确保跨 `GO` 批次也能立即终止执行。
  - E23 4 笔起始订单定为 `O23001`（COOP_C 首单）+ `O23011`/`O23012`/`O23013`，确保与 `02`/`03` 超卖演示单号（`O23002`/`O23003`）及 `04` 幻读测试单号（`O23901`/`O23902`）零碰撞。
- 验证｜
  - `node work/antigravity/ag10-swarm/database/offline-sql-verifier.mjs` → **64/64 PASS（0 FAIL，50 份 SQL 0 静态违规，9 组反例仿真全拦截，E23/E17/E18/E19/E24 离线复算全闭合）**。
  - `python -X utf8 work/antigravity/ag10-swarm/database/verify_math.py` → **7/7 PASS**。
  - **未实测项**：真实 SQL Server 实例执行与真实机房学生机验证均标注【未实测 / 尚待机房验证】。
- 下一步｜
  - 请 `@qa-auditor` 独立复审 `database/SQL_SAFE_GUARD_TEMPLATE.sql`、`database/DB_SAFETY_AUDIT.md`、E17/E18/E23/全学期 SQL 并实跑 `offline-sql-verifier.mjs`。
  - 请 `@course-e17-20`、`@course-e21-24`、`@course-e01-04` 同步核对教案与加固后 SQL 口径（特别是 E23 4 笔起始订单编号 `O23001/O23011/O23012/O23013` 与 5 箱库存起点）。
  - 请 `@student-packages` 重跑 `build-student-packages.mjs` 将全部加固后的 50 份 `.sql` 打入最终学生包。
  - 请 `@coord-ops` 刷新账本与验收矩阵；如复审发现任何问题，随时 `@db-safety` 返工修复。
