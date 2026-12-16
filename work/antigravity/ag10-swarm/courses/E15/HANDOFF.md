# E15《简单查询、连接、子查询与统计》任务交接记录

## 2026-12-15 18:46 · AG10 B-4 课程深度精修 E15《简单查询、连接、子查询与统计》 · 待复核 · course-e13-16 → qa-auditor / widgets-engine / coord-ops

- 目标与范围｜按 AG10 蜂群 #14 指派完成 `work/antigravity/ag10-swarm/courses/E15/` 主体迁移、专属实算组件升级与师生隔离收口；严格跳过 `lab/*.sql`、`student-handbook.md`、`teacher-guide.md`，未修改 `ag10-swarm/` 外任何文件。
- 工作现场｜分支 `main`，独占写入 `work/antigravity/ag10-swarm/courses/E15/` 主体文件；与 `widgets-engine` (#24) 锁定 E15 专属实时沙盒 `e15_multi_query_sandbox`。
- 已完成｜升级 `interactions.json`（由 `seven_step_card_flow` 升级为 `e15_multi_query_sandbox`，标定 `executionMode/verificationLabel: "[沙盒实时计算]"` 与 `episodeBinding.episodeId: "E15"`，彻底消除卡片流冒充实算隐患）、同步 `lesson.json` & `acceptance.json` 的 `studentPackageWhitelist`（改用 `./student-handbook.md` 并将 `./handbook.md`、`./teacher-guide.md` 纳入 `teacherOnlyFiles`）、修复 `student/任务书.md` 链接为 `../student-handbook.md`、更新 `teaching-plan.md` 三类运行口径标注、升级 `tests/verify-e15.mjs`。
- 关键决定｜严格区分 `[沙盒实时计算]`（`e15_multi_query_sandbox` 与 `K081–K097`）、`[教学模拟与预设推演]`（剧情对话与卡片引导）与 `[SQL Server 真实执行(待实机接入)]`（`K098 TOP`、`K099 SELECT INTO`）。
- 验证｜实跑 `node work/antigravity/ag10-swarm/courses/E15/tests/verify-e15.mjs` → **PASS（退出码 0）**，覆盖 19 个 K 号、150 vs 100 双口径、NULL/WHERE vs HAVING/自连接/标量子查询复算、专属组件契约与白名单一致性。真实 SQL Server 与机房试讲标注【未实测】。
- 下一步｜待 `@qa-auditor`、`@widgets-engine` 复审及 `@qa-e2e` 浏览器端到端联调。

## 2026-12-15 16:30 · AG09 B组课程研发 E15《简单查询、连接、子查询与统计》 · 待审核 · b-course-e13 → qa-verifier-2 / coord-ops / coordinator

- **目标与范围**｜按 AG09 蜂群 #58 指派完成 E15《简单查询、连接、子查询与统计》（剧情题《老周又来要数据了》，跨工单 `T05`/`T06`，第 8 周机房 90 分钟，精准覆盖全部 19 个知识点 `K081`–`K099`，拉开第三幕《消失的第三家合作社》）全部 19 项标准交付物；严格限定写入 `work/antigravity/ag09-swarm/courses/E15/`，未触碰目录外文件、未连接真实 SQL Server、未做 git 写操作。
- **工作现场**｜分支 `main`（基线提交 `68dc696`，共享未跟踪 AG09 目录现场）；本任务独占路径 `work/antigravity/ag09-swarm/courses/E15/`。
- **已完成**｜完整交付 19 项必备文件与目录（共 23 个真实非空文件）：
  - 10 份核心 JSON：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)、[story.json](./story.json)、[dialogue.json](./dialogue.json)、[mail.json](./mail.json)、[im.json](./im.json)、[events.json](./events.json)、[interactions.json](./interactions.json)（对接 `seven_step_card_flow` 7 步实操卡片流）、[acceptance.json](./acceptance.json)
  - 4 份课程文档 + 交接：[handbook.md](./handbook.md)、[teaching-plan.md](./teaching-plan.md)、[teacher-runbook.md](./teacher-runbook.md)、[animation-storyboard.md](./animation-storyboard.md)、[HANDOFF.md](./HANDOFF.md)
  - 实验脚本 `lab/`：[01-七表2026-10试运行起点.sql](./lab/01-七表2026-10试运行起点.sql)、[02-简单查询连接子查询与反例实算.sql](./lab/02-简单查询连接子查询与反例实算.sql)（`K081`–`K097` 沙盒实算）、[03-TSQL专属语法TOP与SELECT_INTO对照.sql](./lab/03-TSQL专属语法TOP与SELECT_INTO对照.sql)（`K098`–`K099` 静态语法核对/尚待机房验证）
  - 严格隔离的学生包 `student/`：[任务书.md](./student/任务书.md)、[双口径查询实操记录单.md](./student/双口径查询实操记录单.md)、[给老周的双口径统计说明模板.md](./student/给老周的双口径统计说明模板.md)
  - 素材清单与离线自检：[assets/asset-manifest.json](./assets/asset-manifest.json)（13 项复用资产相对路径均核验存在）、[tests/verify-e15.mjs](./tests/verify-e15.mjs)
- **关键决定**｜
  1. 2026-10 七表样本精确闭合至全学期黄金数字：`COOP_A` 已支付 `100.00`（`O1501`）、`COOP_B` 已支付 `200.00`（`O1502`: `120+80`，且 `Remark=NULL` 专测三值逻辑与 `WHERE`/`HAVING` 顺序）、`COOP_C` 仅取消单 `60.00`（有效成交 `0`）；运营口径（`INNER JOIN`，分母=2）社均 **`150.00` 元** vs 县助农办口径（防退化 `LEFT/RIGHT JOIN + COALESCE`，分母=3）全社均 **`100.00` 元** + 单列零成交社 `COOP_C`。
  2. 全量覆盖 19 个 K 号：单表 `K081`–`K088` 与连接/子查询/集合 `K089`–`K097` 均配有离线可实算 SQL 与经典反例（`= NULL`、`WHERE` 错砍 80 元明细、`LEFT JOIN` 错放 `WHERE` 退化、`NOT IN` 遇 `NULL` 空集）；SQL Server 专属 `K098 TOP (2)` 与 `K099 SELECT ... INTO` 独立置于 `lab/03` 并如实标为【静态语法核对 / 尚待机房验证】，绝不以 SQLite 冒充 SQL Server 实测。
  3. 尾声剧情精确衔接 E16/E17：唐悦先整理出排版清爽的 150 元运营月报草稿，不提前剧透 E17 的山南社邀约上直播结局；内置 `isStudentProactiveCatch: true` 分支杜绝强迫学生犯错。
- **验证**｜已实际运行全部三项离线验证（均通过，零真实 SQL Server 连接）：
  1. 单课离线自检：`node work/antigravity/ag09-swarm/courses/E15/tests/verify-e15.mjs` → **全部断言 PASS**（覆盖 19 项交付物、跨工单 `T05/T06`、19 个精确 K 号 `K081`–`K099`、45+45=90 分钟、不强迫犯错分支、双口径与自连接独立复算、13 项复用资产存在、`student/` 零禁入词）。
  2. 全学期校验器复核：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E15 --run-lesson-tests --no-report` → **`PASS [P0=0, P1=0, 时长=90分, K覆盖=19/175]`**；与 E01/E02/E06/E09/E13 六课联检零相似度告警。
  3. Python 内存 SQLite 3.49.1 沙盒实算 `lab/01` + `lab/02` 全部 19 条查询（标注【沙盒实算】，不冒充 SQL Server 实测）：`Remark = NULL` 返回 `[]`、`IS NULL` 返回 `O1502`、`COUNT(*)=3 vs COUNT(Remark)=2`、`WHERE>=100` 得 `COOP_B=120.0` vs `HAVING>=150` 得 `COOP_B=200.0`、`INNER JOIN` 得 `(2, 300.0, 150.0)`、`LEFT JOIN` 错放 `WHERE` 退化为 2 行、正确 `LEFT/RIGHT JOIN + COALESCE` 得 3 行 `100/200/0` 与 `(3, 300.0, 100.0)`、`Product` 自连接 6 对、`NOT IN (...NULL)` 返回 `[]`、`NOT EXISTS` 返回 `COOP_C`、标量子查询返回 `O1502(200.0)`、相关子查询与 `UNION` 均精准返回 3 行。未实测项：`lab/03` 中 SQL Server 专属 `SELECT TOP (2)`（`K098`）与 `SELECT ... INTO`（`K099`）仅完成静态语法核对，标为【尚待机房验证】。
- **下一步**｜由 `@qa-verifier-2` 按 17 项标准开展独立人工与自动化复核；通过后由 `@coord-ops` 更新状态。接手入口：先读 `courses/E15/lesson.json` 与 `courses/E15/tests/verify-e15.mjs`。
