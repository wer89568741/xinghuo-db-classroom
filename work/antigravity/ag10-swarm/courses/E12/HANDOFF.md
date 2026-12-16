# E12《实验三 · 表的数据操作（全场一元，老板知道吗）》交接记录

## 2026-12-15 18:45 · AG10-B3-E12 真实 DML 沙盒契约升级与学生包白名单核对 · 待复核 · course-e09-12 → qa-auditor / widgets-engine / coord-ops

- 目标与范围｜按 AG10 看板任务 #13，将 E12 课程主体拷入 `work/antigravity/ag10-swarm/courses/E12/`（严格跳过 `lab/*.sql`、`student-handbook.md`、`teacher-guide.md`），消除 `seven_step_card_flow` 标注“沙盒实算”隐患，升级为真实 DML 价格沙盒 `dml_price_guard_lab`，并核对独立副本 `db-e12.1` 事实与 `studentPackageWhitelist`（改用 `./student-handbook.md`）。
- 工作现场｜分支 `main`，独占路径 `work/antigravity/ag10-swarm/courses/E12/` 主体文件；未触碰 `lab/*.sql` 与外部目录。
- 已完成｜重构 [interactions.json](./interactions.json)（`widgetType: "dml_price_guard_lab"`、`executionMode: "[沙盒实时计算]"`，含 12 个真实 DML 状态机动作；教学引导卡归入 `instructionalGuide` 并标 `[教学模拟与预设推演]`），更新 [lesson.json](./lesson.json)、[acceptance.json](./acceptance.json)（`studentPackageWhitelist` 含 `./student-handbook.md`，`teacherOnlyFiles` 含 `./teacher-guide.md`、`./teaching-plan.md`、`./handbook.md`）、[tests/verify-e12.mjs](./tests/verify-e12.mjs) 与本交接 [HANDOFF.md](./HANDOFF.md)。
- 关键决定｜独立副本起点严格保持 `(2,3,4)`，DML 沙盒与 `node:sqlite` 内存实算 100% 闭合，与 `@widgets-engine`（#24）完全对齐。
- 验证｜运行 `node work/antigravity/ag10-swarm/courses/E12/tests/verify-e12.mjs`（含 52 项结构/契约/白名单/SQLite 内存实算校验）。未实测项：真实机房 SQL Server / SSMS 实例执行。
- 下一步｜提审 `@qa-auditor`、`@widgets-engine`、`@coord-ops`。

## 2026-12-15 16:26 · AG09-E12 课程包完整交付 · 待审核 · dev-preview → qa-verifier-2 / coord-ops / coordinator

- 目标与范围｜按看板 `#39` 派工、`standards/course-schema.json`、`standards/COMMON_IDS.json`、`story/timeline-master.json` 与 `database/synthetic-datasets.json`（`db-e12.1`），独占完成 `work/antigravity/ag09-swarm/courses/E12/` 全套 19 项课程包交付（工单 `T05`、精确知识点 `K173 / K078 / K079 / K080`、机房实验 90 分钟 = 45+45）；严禁连接真实 SQL Server，严禁触碰 `courses/E12/` 以外的课程或平台代码。
- 工作现场｜独占写入 `work/antigravity/ag09-swarm/courses/E12/`（另响应 `#57` `@d-art-anim` 建议，在同样归我独占的 `preview/serve.mjs` 白名单补充了 `animation`/`audio`/`characters`/`knowledge`/`business` 只读前缀）。未执行任何 git 操作，未连接真实 SQL Server。
- 已完成｜`courses/E12/` 全套 19 项（共 23 个非空文件）：
  - 10 份核心 JSON：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)、[story.json](./story.json)、[dialogue.json](./dialogue.json)、[mail.json](./mail.json)、[im.json](./im.json)、[events.json](./events.json)、[interactions.json](./interactions.json)、[acceptance.json](./acceptance.json)。
  - 4 份核心 Markdown：[handbook.md](./handbook.md)、[teaching-plan.md](./teaching-plan.md)、[teacher-runbook.md](./teacher-runbook.md)（严格仅教师可见）、[animation-storyboard.md](./animation-storyboard.md)。
  - `lab/`（4 份）：[01-起点初始化与先查核验.sql](./lab/01-起点初始化与先查核验.sql)、[02-无WHERE误改反例与回滚恢复.sql](./lab/02-无WHERE误改反例与回滚恢复.sql)、[03-增删改定向实操与回查验证.sql](./lab/03-增删改定向实操与回查验证.sql)、[04-常见反例与SQLite差异说明.md](./lab/04-常见反例与SQLite差异说明.md)。
  - `student/`（3 份严格隔离学生材料，零教师解答/零隐私）：[E12-学生任务书.md](./student/E12-学生任务书.md)、[E12-增删改预测与实操记录单.md](./student/E12-增删改预测与实操记录单.md)、[E12-许岚事故说明与修复回信模板.md](./student/E12-许岚事故说明与修复回信模板.md)。
  - `assets/` 与 `tests/`：[asset-manifest.json](./assets/asset-manifest.json)（复用仓库定稿视觉资产，相对路径全核通）、[verify-e12.mjs](./tests/verify-e12.mjs)（Node.js 零外部依赖 + 内置 `node:sqlite` 内存沙盒实算）。
- 关键决定｜
  - 数据严格闭合 `src/lesson/workshop.ts` 与 `database/synthetic-datasets.json` 的 `db-e12.1` 口径：初始 `P1=2, P2=3, P3=4` → 无 `WHERE` 误改影响 3 行变 `(1,1,1)` → `ROLLBACK` 复原 `(2,3,4)` → 先 `SELECT` 锁定 `P1`（1 行）再定向 `UPDATE`（影响 1 行）得 `(1,3,4)` → 显式列名 `INSERT P4`（3→4 行）+ 重复主键/负价拦截 → 先查后删 `DELETE P4`（4→3 行）→ 无 `WHERE` `DELETE` 事务回滚救回 → 独立迁移题 `Price >= 3` 加价 1 元得 `(1,4,5)`。
  - 在 `story.json` 明确设置 `BR_E12_PROACTIVE_CATCH`（`isStudentProactiveCatch: true`），承接提前发现漏写 `WHERE` 的班级，绝不强迫学生犯错；保持 `mistakeAttributionFixed: true`（漏写 `WHERE` 归属恒为陈一航）。
  - 明确区分【沙盒实算】（SQLite 内存引擎）与【尚待机房验证】（SQL Server / SSMS 原生错误码与 `@@ROWCOUNT`），绝不混用冒充。
- 验证｜
  - `node work/antigravity/ag09-swarm/courses/E12/tests/verify-e12.mjs` → **48/48 PASS**（10 份 JSON 结构与 ID、45+45=90 分钟、K173/K078/K079/K080、22 条相对路径资产全部磁盘存在、`student/` 零泄露、内置 `node:sqlite` 内存沙盒实算 `(2,3,4)→(1,1,1)→ROLLBACK→(2,3,4)→(1,3,4)→INSERT/DELETE P4→迁移(1,4,5)` 100% 闭合）。
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E12 --run-lesson-tests --no-report` → **PASS `[P0=0, P1=0, 时长=90分]`**（Schema、映射、隔离、隐私、反占位符、相对路径、单课自测全绿）。
  - 未实测项：机房真实 SQL Server / SSMS 环境执行（含 `Msg 2627`/`Msg 547` 与 `@@ROWCOUNT`），均已按红线标注【尚待机房验证】。
- 下一步｜已提审 `@qa-verifier-2`，抄送 `@coord-ops` 与 `@coordinator`；若审核提出修订项立即修复复检。
