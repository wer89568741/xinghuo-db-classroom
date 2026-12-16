# AG09 数据库与 SQL 反例总设计交接（database/）

## 2026-12-15 16:15 +08:00 · A05/C02/C03 数据库结构演进与 SQL 反例总基线 · 待复核（已完成首轮完整交付与离线自检） · a-db-architect → qa-verifier / qa-tooling / B 组课程研发 / coordinator

- **目标与范围**｜承担 AG09 蜂群 A05 数据库总设计师与 C02/C03 SQL 实验与反例总设计（看板 #6）。独占写入 `work/antigravity/ag09-swarm/database/`；严禁修改该目录以外任何文件、严禁 git 操作、严禁连接或触碰任何本机真实 SQL Server 实例及五座受保护数据库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）。来源基线：[PRD v1.3](../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[课程与工单映射](../../../../docs/星火数科_启动评审/课程与工单映射.json)、[D1 合成数据与验收边界](../../../data/review.md)、[T04 双课脚本](../../../../docs/星火数科_开发前准备/02_工单04双课脚本与验收.md)、[E24 四表脚本](../../../../public/e24/lab/)、[AG06 交接](../../ag06/HANDOFF.md) 及 [COMMON_IDS](../standards/COMMON_IDS.json)。
- **工作现场**｜位于 `work/antigravity/ag09-swarm/database/` 独占目录；未执行任何 git 操作，未连接真实 SQL Server，未改动任何其他目录。
- **已完成**｜
  1. [schema-evolution.json](schema-evolution.json)：6 阶段（Stage 1–6）× 24 课（E01–E24）完整数据库结构演进机读规范，覆盖全部 175 个 K 号（含 E17 `K089`/`K090` 归入 `reviewKnowledgePoints`）、三表→七表→E24 四表 `XiangNong_Lab` 衔接桥梁与合作社显示名映射。
  2. [DATA_EVOLUTION_MASTER.md](DATA_EVOLUTION_MASTER.md)：全学期数据库渐进演进权威总设计说明（含 Mermaid 演进图、逐阶段表结构、24 课映射表、E24 四表特别约定红线与待业务核定项）。
  3. [synthetic-datasets.json](synthetic-datasets.json)：全学期 6 阶段统一合成业务数据（零真实隐私、零真实订单，全部 `ProductID` 符合 `^P[1-9]\d*$`、`CustomerID` 符合 `^C([1-9]\d*|999)$`），业务数字逐项闭合（E01 5箱vs3箱、E02 三版覆盖、E06–E07 取消单反例、E09–E10 1/2/4行与P1库存5与-5/0/8与C999/C1、E11 宽表8行3冲突电话、E12 (2,3,4)→(1,1,1)→(1,3,4)、E14 七表无损回连149元、E17 A100/B200/C0→150 vs 100 及交叉集329、E19 跨社退货157→118、E20 整数除法与10/3差0.01、E21 四边界、E22 多行40/60→38/57、E23 C社首单88与最后一箱1→0、E24 四库3/4/155→4/6/152→5/8/148与206/185元）。
  4. [sql-anti-patterns.json](sql-anti-patterns.json) 与 [SQL_LAB_STANDARDS.md](SQL_LAB_STANDARDS.md)：覆盖全学期 13 大核心 SQL 反例（`AP-01`–`AP-13`）、SQL Server 官方语义 vs SQLite 沙盒关键差异清单、课堂七步取证闭环及严格五类验证口径定义（附与 `COMMON_IDS.json` 对齐的英文 `code`）。
  5. [verify_math.py](verify_math.py) 与 [math-check-report.json](math-check-report.json)：纯离线 Python + SQLite 内存库复算自检脚本与校验报告（明确标明“沙盒实算/离线算术复核”，`sqlServerTouched: false`）。
- **关键决定**｜① 初学阶段（Stage 1–3）严禁塞入七表，E08–E10 严格维持三表试运行库；② E12 使用独立改价副本解耦规范化主线；③ 多批发货明确作为七表外扩展记录，另向仓库核实；④ E24 严格遵循教师 2026-12-15 决定采用四表 `XiangNong_Lab` 手册版，绝不改回七表；⑤ 绝不以 SQLite 沙盒冒充 SQL Server 正式实测，凡 SQLite 宽松行为（如 `GROUP BY` 非聚合列、默认关闭外键、行级触发器）均显式标明以 SQL Server 官方语义为准。
- **验证**｜执行 `python -X utf8 work/antigravity/ag09-swarm/database/verify_math.py`（Python 3.12.10 / SQLite 3.49.1 内存库），**7/7 离线自检全通过**（含 24 课 / 175 K 号官方映射零差异、全部 ID 正则校验、E09 10 组对照与 E10 幂等重跑、E12/E14/E17/E19/E20/E21/E22/E23/E24 算术与 SQLite 可运行子集闭合、0 占位符 / 0 绝对路径 / 0 隐私违规）；结果落盘 [math-check-report.json](math-check-report.json)。**未实测项**：本轮按安全红线未连接任何真实 SQL Server 实例，E18 执行计划/IO、E21 `GO` 批次、E22 语句级触发器、E23 双会话真并发与 `1205` 死锁及目标机房学生机权限均标为“尚待机房验证”（E24 本机实测证据引用 AG06 报告）。
- **下一步**｜提请 `@qa-verifier` 纳入 A 组公共基线交叉一致性审核，供 `@b-course-*` 全量课程研发直接消费；若审核提出修订意见，由 `a-db-architect` 立即修复并重跑 `verify_math.py` 刷新报告。
