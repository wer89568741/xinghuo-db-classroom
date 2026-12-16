# 第 16 课（E16）《实验四 · 简单查询》任务交接

## 2026-12-15 18:46 · AG10 B-4 课程深度精修 E16《实验四 · 简单查询》 · 待复核 · course-e13-16 → qa-auditor / widgets-engine / coord-ops

- 目标与范围｜按 AG10 蜂群 #14 指派完成 `work/antigravity/ag10-swarm/courses/E16/` 主体迁移、专属实算组件升级与师生隔离收口；严格跳过 `lab/*.sql`、`student-handbook.md`、`teacher-guide.md`，未修改 `ag10-swarm/` 外任何文件。
- 工作现场｜分支 `main`，独占写入 `work/antigravity/ag10-swarm/courses/E16/` 主体文件；与 `widgets-engine` (#24) 锁定 E16 专属实时沙盒 `e16_single_table_null_lab`。
- 已完成｜升级 `interactions.json`（由 `seven_step_card_flow` 升级为 `e16_single_table_null_lab`，标定 `executionMode/verificationLabel: "[沙盒实时计算]"` 与 `episodeBinding.episodeId: "E16"`）、同步 `lesson.json` & `acceptance.json` 的 `studentPackageWhitelist`（改用 `./student-handbook.md` 并将 `./handbook.md`、`./teacher-guide.md` 纳入 `teacherOnlyFiles`）、更新 `teaching-plan.md` 与 `handbook.md` 三类运行口径标注、升级 `tests/verify-e16.mjs`。
- 关键决定｜E16 专属组件实算三值逻辑 NULL / NOT IN / WHERE vs HAVING，严守不提前剧透 E17 完整外连接解法，且 SQLite `LIMIT` 与 SQL Server `TOP` 严格分标。
- 验证｜实跑 `node work/antigravity/ag10-swarm/courses/E16/tests/verify-e16.mjs` → **PASS（208/208 checks passed，退出码 0）**，含内存 SQLite 18 项查询与反例实算全闭合、组件契约与白名单一致性。真实 SQL Server 与机房试讲标注【未实测】。
- 下一步｜待 `@qa-auditor`、`@widgets-engine` 复审及 `@qa-e2e` 浏览器端到端联调。

## 2026-12-15 · E16《实验四 · 简单查询》（《这份报表看起来很完美》） · 待审核 · d-art-anim → qa-verifier-3 / coord-ops / coordinator

- **目标与范围**｜按 AG09 #59 指派，独占完成 `work/antigravity/ag09-swarm/courses/E16/` 全部 19+ 项标准化交付包（工单 `T05`、精确主讲知识点 `K174`、回顾 `K081`–`K088`、机房 90 分钟 = 45+45、阶段 `stage5`）。严守边界：未修改 `courses/E16/` 以外任何文件，未连接真实 SQL Server，未触碰受保护五库，未执行 git 操作。
- **工作现场**｜位于 `work/antigravity/ag09-swarm/courses/E16/`，严格对齐 `standards/COMMON_IDS.json`、`standards/course-schema.json`、`story/timeline-master.json`、`database/schema-evolution.json` 与 `database/synthetic-datasets.json`。
- **已完成**｜共交付 23 个文件（完整满足 19 项必备结构）：
  - **10 份核心 JSON**：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)（45+45=90 分钟，含 6 分钟缓冲、15 分钟精简方案与断网方案）、[story.json](./story.json)（两页开场 + 5 幕 + 主动识破分支 `BR_E16_PROACTIVE_SCOPE_CHECK` + 固定犯错归属）、[dialogue.json](./dialogue.json)、[mail.json](./mail.json)、[im.json](./im.json)（全量可打断与三项过期丢弃）、[events.json](./events.json)（含跳课兼容与记忆审核规则）、[interactions.json](./interactions.json)（`seven_step_card_flow` 7 卡完整闭环，对齐 `preview/widgets.js`）、[acceptance.json](./acceptance.json)。
  - **4 份核心文档 + 交接**：[handbook.md](./handbook.md)（学生可查值班手册，无完整答案）、[teaching-plan.md](./teaching-plan.md)、[teacher-runbook.md](./teacher-runbook.md)（教师专用）、[animation-storyboard.md](./animation-storyboard.md)、本交接文件。
  - **`lab/`（3 文件）**：[01-初始化七表与E16单表样本.sql](./lab/01-初始化七表与E16单表样本.sql)（独立练习库 `XiangNong_Stage5_E16Lab`，3 社/6 商品/8 订单）、[02-单表查询标准参考与反例对照.sql](./lab/02-单表查询标准参考与反例对照.sql)（教师专用参考与 11 组正反例）、[signed-coops-readonly.json](./lab/signed-coops-readonly.json)（三社签约只读对照清单）。
  - **`student/`（3 文件，严格隔离零教师答案与零隐私）**：[任务书.md](./student/任务书.md)、[单表查询实操记录单.md](./student/单表查询实操记录单.md)、[月报核对回信模板.md](./student/月报核对回信模板.md)。
  - **`assets/` 与 `tests/`**：[asset-manifest.json](./assets/asset-manifest.json)（12 项复用资产相对路径实存）、[verify-e16.mjs](./tests/verify-e16.mjs)（离线自检 + Python 内存 SQLite 18 项查询实算闭环）。
- **关键决定**｜① 以规范化七表为骨架设计 6 款商品（含 2 行 `Origin IS NULL` 与 1 行 `Stock=0`）与 8 笔订单（含 10 月已支付 4 笔=300 元、`COOP_A=100`/`COOP_B=200`、10 月异常 3 笔含 `COOP_C` 取消单、9 月跨月单 1 笔=90 元），无缝闭合 E15–E17 核心数字口径并直观演示 `WHERE` vs `HAVING`、`= NULL`、`LIKE` 精度与 `COUNT(*)` vs `COUNT(col)`。② 严守不提前在 E16 给出 E17 完整 `LEFT JOIN` 解法，也不强迫学生误发月报。③ 明确标注“沙盒实算”与“尚待机房验证”（SQL Server `TOP 3` vs SQLite `LIMIT 3`）。
- **验证**｜
  1. `node work/antigravity/ag09-swarm/courses/E16/tests/verify-e16.mjs` → **PASS（202/202 checks passed**，含 Python 内存 SQLite 沙盒 18 项查询与反例实算全闭合、相对路径与师生隔离全绿）。
  2. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E16 --run-lesson-tests --no-report` → **`PASS [P0=0, P1=0, WARN=0, FAIL=0, 时长=90分, K覆盖=1/175]`**。
  3. 未实测项：真实机房 SQL Server / SSMS 环境实跑（按本轮安全红线严禁连真库，已统一标注“尚待机房验证”）。
- **下一步**｜提审 `@qa-verifier-3` 进行 17 项独立审核，同步 `@coord-ops` 更新 E16 状态为“待审核”；如有审核修订意见优先即时修复。
