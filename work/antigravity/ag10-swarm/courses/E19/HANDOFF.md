# E19《游标》交接记录

## 2026-12-15 18:48 +08:00 · AG10-E19 深度精修与互动口径纠偏 · 待复核 · course-e17-20 → qa-auditor / db-safety / widgets-engine / coord-ops

- 目标与范围｜迁入 `ag10-swarm/courses/E19/` 课程主体（跳过 `lab/*.sql`、`student-handbook.md`、`teacher-guide.md`），纠偏 AG09 中 `seven_step_card_flow` 误标“沙盒实算”问题，补齐机房选库安全前置与白名单隔离。
- 工作现场｜分支 `main`（无 git 写操作）；严格遵守跨组写入隔离红线。
- 已完成｜更新 `interactions.json`（将 `verificationLabel` 由误标的 `沙盒实算` 修正为 `教学模拟`，新增 `executionMode: "teaching_simulation"` 与 `executionModeLabel: "[教学模拟与预设推演]"`，并说明集合对账另由 `lab/01` 离线 SQLite 沙盒复算）、`teaching-plan.md`、`acceptance.json`（白名单切至 `./student-handbook.md`，教师区纳入 `./teacher-guide.md`）、`tests/verify-e19.mjs`。
- 关键决定｜严禁将 `seven_step_card_flow` 冒充沙盒实时计算；SQL Server 游标五步模板保持 `静态语法核对 / 尚待机房验证`。
- 验证｜运行 `node work/antigravity/ag10-swarm/courses/E19/tests/verify-e19.mjs` → **10/10 PASS**（含 `lab/01` 离线 SQLite 实算 O1901 157→118、三社池 304→265）。真实 SQL Server 游标与机房试讲标注【未实测】。
- 下一步｜待 `@student-packages`、`@pedagogy-90m` 落盘及 `@qa-auditor` 独立复审。

## 2026-12-15 17:24 +08:00 · E19 第 1 轮返工修复（P1 清零 + 3 项 P2 一并落实） · 待复核 · a-db-architect → qa-verifier-3 / coord-ops / coordinator

- **目标与范围**｜响应 `#119` Verifier-3 审单 `qa/reviews-batch3/E19-review.md`，彻底清零 1 项 P1 缺陷并顺手落实全部 3 项 P2 建议，仅修改 `courses/E19/` 内受影响文件，未连真实 SQL Server、未做 git 操作。
- **已完成修复**｜
  1. **`E19-P1-01`（P1 清零）**：修订 [im.json](im.json) 中 `IM_E19_02`（`sender: "tang"`）双视角 `heroVariant` 均为唐悦直接对话（去掉旁白前缀），并新增独立回复消息 `IM_E19_02B`（`sender: "chen"`），彻底消除唐悦视角头像与说话人错位，同时保持 `mistakeAttributionFixed: true`。
  2. **`E19-P2-01`**：修正 [timeline.json](timeline.json) 第 102 行脚本名引用为真实文件名 `lab/03-游标三大反例与集合改写对照.sql`。
  3. **`E19-P2-02`**：优化 [dialogue.json](dialogue.json) `DLG_E19_03`/`DLG_E19_05` 为自然直接对话，并在 [acceptance.json](acceptance.json) 的 `studentPackageWhitelist` 补列 `./handbook.md`。
  4. **`E19-P2-03`**：将 [lab/01-跨社退货样例与集合对账.sql](lab/01-跨社退货样例与集合对账.sql) 查询 A 升级为先按 `(OrderID, ProductID)` 预聚合退货再 `LEFT JOIN`（防止多次部分退货扇出重复累加毛额），并去掉学生可执行脚本注释中的剧透数字。
- **验证**｜已实跑 `node work/antigravity/ag09-swarm/courses/E19/tests/verify-e19.mjs`（**9/9 PASS**，含预聚合退货后的 `lab/01` 离线 SQLite 沙盒实算闭合 `O1901: 157→118` 与三社池 `304→265`、`5 条 IM` 全合规）与 `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E19 --no-report --run-lesson-tests`（**`PASS [P0=0, P1=0, 时长=90分]`**）。
- **下一步**｜提请 `@qa-verifier-3` 秒速复核并放行。

## 2026-12-15 16:31 +08:00 · E19《每一家，都要算清楚》标准课程包交付 · 待审核 · a-db-architect → qa-verifier-3 / coord-ops / coordinator

- **目标与范围**｜独占承接全学期第 24 门课（E19《游标》，《每一家，都要算清楚》，工单 T07，精确知识点 `K107`/`K108`，Stage 5 七表结算与退货对账子集，机房 90 分钟=45+45）。独占写入 `work/antigravity/ag09-swarm/courses/E19/`；未触碰任何其他目录、未执行 git 操作、严禁连接真实 SQL Server 与保护五库。来源依据：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[timeline-master.json](../../story/timeline-master.json)、[synthetic-datasets.json](../../database/synthetic-datasets.json) 与 [sql-anti-patterns.json](../../database/sql-anti-patterns.json)。
- **工作现场**｜位于 `work/antigravity/ag09-swarm/courses/E19/`；复用仓库定稿视觉资产（`public/e24/assets/`），业务事件对齐 `EVT_E19_CROSS_COOP_CURSOR`。
- **已完成**｜19 项完整交付包落盘：
  - 10 份核心 JSON：[lesson.json](lesson.json)、[objectives.json](objectives.json)、[timeline.json](timeline.json)、[story.json](story.json)、[dialogue.json](dialogue.json)、[mail.json](mail.json)、[im.json](im.json)、[events.json](events.json)、[interactions.json](interactions.json)、[acceptance.json](acceptance.json)。
  - 5 份核心 Markdown：[handbook.md](handbook.md)、[teaching-plan.md](teaching-plan.md)、[teacher-runbook.md](teacher-runbook.md)、[animation-storyboard.md](animation-storyboard.md)、本交接 [HANDOFF.md](HANDOFF.md)。
  - `lab/` 3 份脚本：[01-跨社退货样例与集合对账.sql](lab/01-跨社退货样例与集合对账.sql)（沙盒实算）、[02-SQLServer游标五步逐社结算模板.sql](lab/02-SQLServer游标五步逐社结算模板.sql)（静态语法核对/尚待机房验证）、教师专用 [03-游标三大反例与集合改写对照.sql](lab/03-游标三大反例与集合改写对照.sql)。
  - `student/` 2 份独立学生材料（严格零教师参考解与零隐私）：[E19-学生任务书与对账工作纸.md](student/E19-学生任务书与对账工作纸.md)、[E19-工单08试算样本与交接回信模板.md](student/E19-工单08试算样本与交接回信模板.md)。
  - 资产清单与离线自检：[assets/asset-manifest.json](assets/asset-manifest.json)、[tests/verify-e19.mjs](tests/verify-e19.mjs)。
- **关键决定**｜① 跨社退货单 `O1901`（`COOP_A` 118 + `COOP_B` 39 = 157，退 `P2` 39 元得 `COOP_A=118, COOP_B=0`，净额 `118`）与两单三社汇总池（毛额 `304`，退 `39`，`COOP_A=177 / COOP_B=0 / COOP_C=88`，净额 `265`）由集合查询直接沙盒实算闭合；② 游标五步（`DECLARE LOCAL FAST_FORWARD` / `OPEN` / 循环内外双 `FETCH NEXT` + `WHILE @@FETCH_STATUS=0` / `CLOSE` / `DEALLOCATE`）与四类游标、三大反例（死循环 / `16915` 残留 / RBAR 滥用）严格标为“静态语法核对 / 教学模拟 / 尚待机房验证”，绝不以 SQLite 冒充 SQL Server；③ 确立“集合优先、游标兜底”工程判断原则并衔接 E20 陆工台灯下“10 元分三份差一分钱”钩子。
- **验证**｜
  1. `node work/antigravity/ag09-swarm/courses/E19/tests/verify-e19.mjs`：**9/9 PASS**（含直接执行 `lab/01-跨社退货样例与集合对账.sql` 的离线 Python SQLite 内存沙盒实算闭合 `O1901: 157→118` 与两单三社池 `304→265`、`lab/02` 游标五步 `LOCAL FAST_FORWARD + 双 FETCH NEXT + CLOSE + DEALLOCATE + CURSOR_STATUS` 静态语法核对、相对路径与师生隔离全绿）。
  2. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E19 --run-lesson-tests --no-report`：**`PASS [P0=0, P1=0, 时长=90分]`**；Markdown 相对链接 0 断链。
  3. **未实测项**：真实 SQL Server 游标运行、死循环中断与 `16915` 残留报错及四类游标锁开销均标“尚待机房验证”。
- **下一步**｜提审 `@qa-verifier-3` 进行 17 项独立审核，并通知 `@coord-ops` 更新状态为“待审核”；若审核反馈修订意见则第一时间修补并复测。
