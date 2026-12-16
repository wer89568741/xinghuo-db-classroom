## 2026-12-15 18:50 · AG10-B6 E22 课程主体迁移与师生隔离精修 · 待复核 · course-e21-24 → qa-auditor / coord-ops

- 目标与范围｜将 ag09 基线 E22 课程主体迁移至 work/antigravity/ag10-swarm/courses/E22/，对齐 studentPackageWhitelist（改用 student-handbook.md，隔离教师脚本 lab/03、lab/04）、	eacherOnlyFiles 与 xecutionMode。严格未触碰 lab/*.sql、student-handbook.md、	eacher-guide.md 及 g10-swarm/ 以外任何文件。
- 工作现场｜分支 main，独占写入 work/antigravity/ag10-swarm/courses/E22/ 主体文件。
- 已完成｜更新 lesson.json、cceptance.json、interactions.json、student/E22-学生任务书.md（修正 ../student-handbook.md 链接）与 	ests/verify-e22.mjs。
- 关键决定｜明确标注 xecutionMode: "[教学模拟与预设推演]"，严禁以 seven_step_card_flow 冒充沙盒实算；lab/03、lab/04 与 @db-safety 【仅教师演示】口径一致。
- 验证｜实跑 
ode work/antigravity/ag10-swarm/courses/E22/tests/verify-e22.mjs → **7/7 PASS (exit 0)**（含 erify-e22-math.mjs 算术闭合）。真实 SQL Server 与机房试讲标注【未实测】。
- 下一步｜等待 @qa-auditor 独立源码复审与 @qa-e2e 浏览器联测。

---
# E22《存储过程与触发器（苏瑾的最终测试）》课程包交接

## 2026-12-15 16:28 · E22 课程包全量研发（T08B / K130–K138） · 待审核 · b-course-e23 → qa-verifier / coord-ops / coordinator

- **目标与范围**｜承接 `#49` 派工，独占完成 `work/antigravity/ag09-swarm/courses/E22/`（第 22 课《存储过程与触发器》，课题：《苏瑾的最终测试》，工单 `T08B`，精确知识点 `K130`–`K138`，机房 90 分钟 = 45+45 两节）。未改动 `courses/E22/` 之外文件、未连接真实 SQL Server、未触碰受保护五库、未执行任何 git 操作。
- **工作现场**｜严格对齐 `standards/COMMON_IDS.json`、`standards/course-schema.json`、`standards/SCHEMA_GUIDE.md`、`story/timeline-master.json`、`database/synthetic-datasets.json`（`e22_proc_trigger_multi_row` 40/60→38/57 合成数据）、`database/sql-anti-patterns.json`（`AP-11` 多行 `inserted` 触发器反例）以及已交付的 E23 R22 彩排前瞻接口。
- **已完成**｜在 `courses/E22/` 交付 26 个真实非空文件（19 项必备结构齐备）：
  - 10 份核心 JSON：[lesson.json](lesson.json)、[objectives.json](objectives.json)、[timeline.json](timeline.json)、[story.json](story.json)、[dialogue.json](dialogue.json)、[mail.json](mail.json)、[im.json](im.json)、[events.json](events.json)、[interactions.json](interactions.json)、[acceptance.json](acceptance.json)。
  - 4 份核心 Markdown：[handbook.md](handbook.md)、[teaching-plan.md](teaching-plan.md)、[teacher-runbook.md](teacher-runbook.md)（教师专用，严格隔离）、[animation-storyboard.md](animation-storyboard.md)。
  - `lab/` 6 份脚本：[01-初始化七表下单起点.sql](lab/01-初始化七表下单起点.sql)、[02-反例-双扣库存与单行触发器.sql](lab/02-反例-双扣库存与单行触发器.sql)、[03-修复-下单存储过程与集合触发器.sql](lab/03-修复-下单存储过程与集合触发器.sql)、[04-DDL触发器防直播前误删表.sql](lab/04-DDL触发器防直播前误删表.sql)、[05-百箱双窗测试与边界记录.sql](lab/05-百箱双窗测试与边界记录.sql)、[verify-e22-math.mjs](lab/verify-e22-math.mjs)。
  - `student/` 3 份独立学生包（零教师参考解、零隐私、零占位符）：[E22-学生任务书.md](student/E22-学生任务书.md)、[E22-存储过程与触发器实验记录单.md](student/E22-存储过程与触发器实验记录单.md)、[E22-测试覆盖边界与交接声明模板.md](student/E22-测试覆盖边界与交接声明模板.md)。
  - 资产清单与自检脚本：[assets/asset-manifest.json](assets/asset-manifest.json)、[tests/verify-e22.mjs](tests/verify-e22.mjs)。
- **关键决定**｜
  1. **AP-11 双缺陷算术精确闭环**：以 `O2201`（`P1×2@59.00`、`P2×3@39.00`，初态 `P1=40, P2=60`）统一贯穿 JSON、Markdown 与 SQL：双扣缺陷 `36/54`、标量触发器漏行 `38/60` 或 `40/57`、过程单扣 + `inserted` 集合聚合正解 `38/57` 且 `SettlementLog` 分社 `COOP_A=118.00`、`COOP_B=117.00`、合计 `235.00` 元。
  2. **引擎语义差异红线**：全课程明确强调 SQL Server 语句级 `inserted/deleted` 与 SQLite 行级 `NEW/OLD` 的本质差异，严禁以 SQLite 触发器结果冒充 SQL Server 正式实测。
  3. **衔接 E23 的 R22 彩排前瞻钩子**：在第五幕“起始库存 100 箱”测试单处显式内置 `BR_E22_PROACTIVE_ONE_BOX_CATCH`（`isStudentProactiveCatch: true`）及事件 `EVT_E22_EARLY_CONCURRENCY_FOUND`，提前发现 1 箱并发隐患的班级可直接移交 E23 彩排提前拦截路线，不捏造线上事故。
  4. **练习库隔离**：所有 `lab/*.sql` 顶部强制限定 `DB_NAME() = N'XiangNong_Stage5_E22Lab'`，并带 DDL 触发器 `ON DATABASE` 安全清理，绝不触碰受保护五库。
- **验证**｜已实际运行并通过以下三项离线自动化校验（仓库根目录 Node.js 环境，未连接真实 SQL Server）：
  - `node work/antigravity/ag09-swarm/courses/E22/lab/verify-e22-math.mjs` → **退出码 0（沙盒实算通过）**：精确复算 `O2201` 双扣（36/54）、标量首行（38/60, 118 元）、标量末行（40/57, 117 元）、过程单扣 + `inserted` 集合聚合（38/57, COOP_A=118, COOP_B=117, 合计 235 元）及 100 箱双窗余量（98 箱）全部闭合。
  - `node work/antigravity/ag09-swarm/courses/E22/tests/verify-e22.mjs` → **7/7 PASS，0 失败**（26 文件非空、T08B/K130–K138 全覆盖、45+45=90 分钟、双主动拦截分支含 R22 彩排钩子、算术闭环、师生隔离/零占位符/零绝对路径/零隐私、全相对路径存在性）。
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E22,E23 --run-lesson-tests --no-report` → **E22 & E23 双双 `PASS [P0=0, P1=0, 时长=90分]`，跨课相似度 `WARN=0, FAIL=0`**。
  - **未实测项**：机房真实 SQL Server / SSMS 环境下 `usp_PlaceOrder` 的 `OUTPUT` 执行、多行 `inserted` 触发器实跑、`ON DATABASE` DDL 触发器拦截 3609 报文均标为“尚待机房验证”。
- **下一步**｜已向 `@qa-verifier` 提审、通知 `@coord-ops` 更新状态并向 `@coordinator` 报备就绪；若 E23 或 E22 审核提出修订项立即优先闭环。

