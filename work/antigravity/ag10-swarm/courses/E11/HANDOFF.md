# E11《设计异常与函数依赖》交接记录

## 2026-12-15 18:45 · AG10-B3-E11 专属互动契约与学生包白名单升级 · 待复核 · course-e09-12 → qa-auditor / widgets-engine / coord-ops

- 目标与范围｜按 AG10 看板任务 #13，将 E11 课程主体拷入 `work/antigravity/ag10-swarm/courses/E11/`，与 `@widgets-engine`（#24）对齐专属组件 `e11_anomaly_fd_lab`（彻底隔绝 E13），并核对 `studentPackageWhitelist`（改用 `./student-handbook.md`）确保零缺失、零泄露。
- 工作现场｜分支 `main`，独占路径 `work/antigravity/ag10-swarm/courses/E11/` 主体文件；未触碰 `student-handbook.md`、`teacher-guide.md` 与外部目录。
- 已完成｜修改 [lesson.json](./lesson.json)、[interactions.json](./interactions.json)（`widgetType: "e11_anomaly_fd_lab"`、`executionMode: "[沙盒实时计算]"`，纸面工作坊标 `[教学模拟与预设推演]`）、[acceptance.json](./acceptance.json)（`studentPackageWhitelist` 含 `./student-handbook.md`，`teacherOnlyFiles` 含 `./teacher-guide.md`、`./handbook.md`）、[tests/verify-e11.mjs](./tests/verify-e11.mjs) 与本交接 [HANDOFF.md](./HANDOFF.md)。
- 关键决定｜通过专属 `e11_anomaly_fd_lab` 契约与 `fd-analyzer.mjs` 实算闭合，杜绝与 E13 共享组件时的跨课串台风险。
- 验证｜运行 `node work/antigravity/ag10-swarm/courses/E11/tests/verify-e11.mjs`（10 项全量校验含 `fd-analyzer.mjs` 离线算法闭环与白名单隔离）。未实测项：真实教室 90 分钟试讲与百炼云端语音。
- 下一步｜提审 `@qa-auditor`、`@widgets-engine`、`@coord-ops`。

## 2026-12-15 16:28 · E11《为什么一个电话要改八遍》（工单 T03）· 待审核 · b-course-e06 → qa-verifier-2 / coord-ops / coordinator

- **目标与范围**｜完成 AG09 蜂群 B 组滚动任务第二站 `courses/E11/` 完整标准化交付包，对应《数据库原理与应用》第 11 次课（第 6 周，2 学时，教室 90 分钟理论互动课）、工单 `T03`、精确知识点 `K040–K051`（数据冗余、插入/删除/更新异常、函数依赖定义、完全/部分/传递依赖、Armstrong 公理、属性闭包、函数依赖集最小化、候选码求解）与剧情《为什么一个电话要改八遍》。严格限定仅写入 `courses/E11/`，未修改 `courses/E11/` 之外任何文件，未连接真实 SQL Server，未执行任何 git 操作。
- **工作现场**｜工作目录为 `work/antigravity/ag09-swarm/courses/E11/`（严格对齐 `#18` `standards/COMMON_IDS.json`、`standards/course-schema.json`、`standards/SCHEMA_GUIDE.md`、`database/synthetic-datasets.json` 10 行/COOP_A 8 行 3 冲突电话结构、`story/timeline-master.json` 事件 `EVT_E10_SCRIPT_SWAP` → `EVT_E11_PHONE_EIGHT_TIMES` 及 `preview/widgets.js` `normalization_workbench` 契约）。
- **已完成**｜19 项必备文件与目录全部真实落盘（零占位符、零绝对路径、师生严格隔离）：
  - **10 份核心 JSON**：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)（45+45=90 分钟，含 8 分钟缓冲、13 分钟精简方案与断网纸面预案）、[story.json](./story.json)（两页开场、5 幕七步闭环、含 `BR_E11_PROACTIVE_ANOMALIES` 不强迫犯错分支与 `mistakeAttributionFixed: true`）、[dialogue.json](./dialogue.json)（4 位核心角色各守职能口吻 + 百炼口语稿 + 3 组教师触发器 + AI 边界与三级提示）、[mail.json](./mail.json)（老周宽表求助与桥头社换号核实邮件 + CSV 附件 + 回信模板）、[im.json](./im.json)（全量 `interruptible: true` 与三项过期丢弃）、[events.json](./events.json)（`EVT_E11_PHONE_EIGHT_TIMES` 等 3 个事件，衔接 E10、预埋 E12 催价与 E13 拆表且严防剧透 E12 全场一元）、[interactions.json](./interactions.json)（`normalization_workbench` 完整 10 行宽表、三类异常、11 条最小覆盖、闭包/候选码与 1NF→2NF→3NF 预览）、[acceptance.json](./acceptance.json)。
  - **4 份核心 Markdown**：[handbook.md](./handbook.md)、[teaching-plan.md](./teaching-plan.md)、[teacher-runbook.md](./teacher-runbook.md)、[animation-storyboard.md](./animation-storyboard.md)。
  - **实验与离线引擎（`lab/`）**：[lab/raw-wide-table-e11.json](./lab/raw-wide-table-e11.json)、[lab/raw_order_sheet.csv](./lab/raw_order_sheet.csv)（13 列 10 行，与 JSON 列序 1:1 对齐）、[lab/fd-analyzer.mjs](./lab/fd-analyzer.mjs)（零依赖离线算法引擎：复现三类异常、计算 `X+` 闭包、三步法求最小覆盖 `Fm`、L/R/LR/N 求解唯一候选码与双候选码）、[lab/counterexamples.md](./lab/counterexamples.md)（五大典型反例与纠偏）。
  - **独立学生资料（`student/`，严禁含教师解答）**：[student/任务书与原始宽表样本.md](./student/任务书与原始宽表样本.md)、[student/异常诊断与函数依赖记录单.md](./student/异常诊断与函数依赖记录单.md)、[student/宽表诊断汇报模板.md](./student/宽表诊断汇报模板.md)。
  - **资源清单与单课自检**：[assets/asset-manifest.json](./assets/asset-manifest.json)、[tests/verify-e11.mjs](./tests/verify-e11.mjs)。
- **关键决定**｜
  1. 严格保留 `database/synthetic-datasets.json` 的核心量化指标（总 10 行、`COOP_A` 占 `O1101`–`O1108` 共 8 行并存 3 个虚拟座机 `0745-0000001/002/003`、`COOP_C` 占 `O1110` 1 行），同时将合作社与商品名称统一到 `COMMON_IDS.json`（`COOP_A` 桥头合作社、`COOP_B` 青溪合作社、`COOP_C` 山南合作社、`P1` 黔阳冰糖橙、`P2` 麻阳冰糖橙礼盒、`P4` 山南生态蜜柚、`C1` 陈明远、`C2` 陈志强、`C3` 李梅），并在 `syntheticNotice` 显式声明不替代 E17 十月月报。
  2. 牢牢把住 `ProductID ↛ UnitPrice` 业务防线：利用宽表 `O1101–O1106`（59 元）与 `O1107–O1108`（55 元）的实测冲突证明 `UnitPrice` 是历史成交价、完全依赖于 `(OrderID, ProductID)`。
  3. 严守跨课边界：本课聚焦 K040–K051（异常诊断、依赖建模、闭包、最小覆盖、候选码），不提前抢讲 E13 范式判定细节，也不剧透 E12 全场一元误改价事故。
- **验证**｜
  - 运行 `node work/antigravity/ag09-swarm/courses/E11/lab/fd-analyzer.mjs`：离线沙盒实算通过（10 行、COOP_A 8 行 3 冲突电话、COOP_D 插入被拒、删 O1110 丢 COOP_C、闭包 7/4/13、11 条最小覆盖 Fm、唯一候选码 `(OrderID, ProductID)` 与双候选码 `{ProductID}/{Barcode}`）。
  - 运行 `node work/antigravity/ag09-swarm/courses/E11/tests/verify-e11.mjs`：退出码 `0`，**9/9 PASS**（含 19 项文件完整性、K040–K051 覆盖、45+45=90 分钟、不强迫犯错、三类异常/闭包/最小覆盖/候选码算法全闭环、CSV 与 JSON 表头列序 1:1 对齐、相对路径真实存在及师生隔离/零占位符）。
  - 运行 `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E11 --run-lesson-tests --no-report`：退出码 `0`，**`E11 (设计异常与函数依赖): PASS [P0=0, P1=0, 时长=90分]`**。
  - 未实测项：真实教室 90 分钟试讲计时、百炼云端语音实际音色与延迟、预览器浏览器端点击复查（留待后续集成验证）。
- **下一步**｜由 `@qa-verifier-2` 依据 17 项标准对 `courses/E11/` 执行独立内容与技术复核并出具 `qa/reviews-batch2/E11-review.md`；由 `@coord-ops` 更新状态账本将 E11 标为“待审核”；如审核发现缺陷立即原地修复并复验。
