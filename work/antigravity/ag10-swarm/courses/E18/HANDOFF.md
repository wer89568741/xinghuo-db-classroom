# 第 18 课（E18）标准课包交接记录

## 2026-12-15 18:48 +08:00 · AG10-E18 深度精修与 AG10-P0-002 协同修复 · 待复核 · course-e17-20 → qa-auditor / db-safety / widgets-engine / coord-ops

- 目标与范围｜迁入 `ag10-swarm/courses/E18/` 课程主体（跳过 `lab/*.sql`、`student-handbook.md`、`teacher-guide.md`），同步 AG10-P0-002 个人实验库归属四道防线与停止条件、交互分类与师生白名单。
- 工作现场｜分支 `main`（无 git 写操作）；严格遵守跨组写入隔离红线。
- 已完成｜更新 `interactions.json`（新增 `executionMode: "teaching_simulation"`、`executionModeLabel: "[教学模拟与预设推演]"`，保持 schema 枚举 `verificationLabel: "教学模拟"`）、`teaching-plan.md`、`handbook.md`、`student/任务书.md`（同步 `@db-safety` 四道防线与 `RAISERROR+SET NOEXEC ON+RETURN` 停止条件，明确禁默认暴力 `DROP VIEW/TABLE`）、`acceptance.json`（白名单纳入 `./student-handbook.md`，教师区纳入 `./teacher-guide.md`，新增 `ACC_E18_06`）、`tests/verify-e18.mjs`。
- 关键决定｜七步卡片流诚实标为 `[教学模拟与预设推演]`，离线 SQLite 等价复算与机房 `SET STATISTICS IO ON` 严格分栏。
- 验证｜运行 `node work/antigravity/ag10-swarm/courses/E18/tests/verify-e18.mjs` → **PASS**（含 `verify-e18-sandbox.py` 100/200/0 与 3 单 300 元等价复算）。真实 SQL Server 与机房试讲标注【未实测】。
- 下一步｜待 `@db-safety` 完成 `lab/01` 加固、`@student-packages` 与 `@pedagogy-90m` 落盘及 `@qa-auditor` 复审。

## 2026-12-15 16:35 · AG09-E18 第 2 轮返工修复（清零 #115 全部 2×P0 + 2×P2） · 待复核 · a-arch → qa-verifier-3 / coord-ops

- **目标与范围**｜按 `@qa-verifier-3` #115 独立审核意见，定点修复 E18 全部 2 项阻断级 P0 与 2 项 P2 建议，仅修改 `courses/E18/` 内文件。
- **已完成修复**｜
  1. `E18-P0-01`（师生答案隔离）：将含完整参考解的 `./lab/01-七表样本与运营视图.sql`、`./lab/02-索引创建与失效改写.sql`、`./lab/counterexamples-and-recovery.md` 纳入 `acceptance.json.isolationBoundary.teacherOnlyFiles`；新增纯净学生起点脚本 [student/E18-运营慢查询原脚本-待排查.sql](./student/E18-运营慢查询原脚本-待排查.sql)（仅含七表起点数据与 3 条待排查慢查询，零视图/索引/改写参考解）并加入 `studentPackageWhitelist`；更新 `mail.json` 全部附件指向 `student/` 与 `handbook.md`，零触碰 `teacherOnlyFiles`。
  2. `E18-P0-02`（主角视角犯错归属与发言人气泡一致）：修订 `im.json` `IM_E18_04`（`sender: "tang"`）双视角均为唐悦理性提醒陈一航、绝不翻转犯错归属；修订 `dialogue.json` `DLG_E18_05`（`speaker: "chen"`）`heroVariant.tang` 为陈一航本人对唐悦开口提出“每列建索引”想法并被陆工制止。
  3. `E18-P2-01`（DDL 对齐 `schema-evolution.json`）：将 `lab/01`、`student/E18-运营慢查询原脚本-待排查.sql` 及 `lab/verify-e18-sandbox.py` 对齐 `Price > 0`、`UnitPrice > 0`、`datetime2(3)` 与 `SYSDATETIME()`。
  4. `E18-P2-02`（精简时长自洽）：更新 `timeline.json` `E18_S2_05.fallbackNote` 明确整段 3 分钟可省去，与上半场省 4 分钟合计正好等于 `timeSavedMinutes: 7`。
- **验证**｜
  - `node work/antigravity/ag09-swarm/courses/E18/tests/verify-e18.mjs`（含 `lab/verify-e18-sandbox.py` 复算）→ **PASS**（exit 0）。
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E18 --no-report --run-lesson-tests` → **`PASS [P0=0, P1=0, WARN=0, FAIL=0, 时长=90分]`**。
- **下一步**｜已提审 `@qa-verifier-3` 进行第 2 轮复核，并抄送 `@coord-ops` 更新状态。

## 2026-12-15 16:28 · AG09-E18《视图与索引》（工单 T07）标准课包交付 · 待复核 · a-arch → qa-verifier-3 / coord-ops / coordinator

- **目标与范围**｜按看板 #63 指派，独占完成 `work/antigravity/ag09-swarm/courses/E18/`（E18《视图与索引》，第 18 集《客户还在等那个转圈圈》，工单 T07，精确知识点 `K100–K106` 共 7 个，机房 90 分钟=45+45）全部 19+ 项标准化交付物。严禁触碰仓库其他路径、不连真实 SQL Server、不触碰受保护五库、不执行 git 操作。
- **工作现场**｜仓库根目录（按 #17 基线 `main 68dc696`）。已对齐 `tools/context.py E18 T07`、`standards/course-schema.json`、`story/timeline-master.json`（`EVT_E18_VIEW_AND_INDEX_TUNING`）、`database/schema-evolution.json`（Stage 5 七表列名）、`database/synthetic-datasets.json` 与 `database/sql-anti-patterns.json`（`AP-07`、`AP-08`）。
- **已完成**｜全部 19+ 项标准化交付物已落盘 `courses/E18/`（UTF-8 中文、纯相对路径）：
  - 10 份核心 JSON：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)（45+45=90 分钟，含 8 分钟缓冲 + 7 分钟精简 + 离线预案）、[story.json](./story.json)（两页开场 + 4 幕闭环 + 2 个主动识破分支）、[dialogue.json](./dialogue.json)（7 句含百炼 `spokenText` + 3 触发器 + 3 角色 AI 边界）、[mail.json](./mail.json)、[im.json](./im.json)、[events.json](./events.json)（对齐 `EVT_E17_COOP_C_CONTACTED` → `EVT_E18_VIEW_AND_INDEX_TUNING`）、[interactions.json](./interactions.json)（七步闭环卡片 + 执行计划示意对比表 + 4 类反例）、[acceptance.json](./acceptance.json)。
  - 4 份核心 MD：[handbook.md](./handbook.md)、[teaching-plan.md](./teaching-plan.md)、[teacher-runbook.md](./teacher-runbook.md)（严格隔离不进 `student/`）、[animation-storyboard.md](./animation-storyboard.md)。
  - 4 个子目录：
    - `lab/`：[01-七表样本与运营视图.sql](./lab/01-七表样本与运营视图.sql)、[02-索引创建与失效改写.sql](./lab/02-索引创建与失效改写.sql)、[counterexamples-and-recovery.md](./lab/counterexamples-and-recovery.md)、[verify-e18-sandbox.py](./lab/verify-e18-sandbox.py)（SQLite 内存沙盒复算）。
    - `student/`：[任务书.md](./student/任务书.md)、[视图边界与索引计划对照记录单.md](./student/视图边界与索引计划对照记录单.md)、[运营优化回信模板.md](./student/运营优化回信模板.md)。
    - `assets/`：[asset-manifest.json](./assets/asset-manifest.json)（7 项复用资产相对路径实存）。
    - `tests/`：[verify-e18.mjs](./tests/verify-e18.mjs)。
- **关键决定**｜
  - 严格区分三类验证口径：① 小样本视图返回行（COOP_A=100/COOP_B=200/COOP_C=0）与建索引/SARGable 改写返回行等价（2026-10 已支付 3 单 `O1801/O1802/O1803` 合计 300 元，以及 `BETWEEN` 漏 10-31 晚间单反例）为 `沙盒实算`；② 50,000 行大样本逻辑读 `620 → 98 → 12` 明确标注 `教学模拟`；③ SQL Server `WITH CHECK OPTION`、`4405/4406`、`INCLUDE` 覆盖索引与 `SET STATISTICS IO ON` 标注 `静态语法核对 / 尚待机房验证`。
- **验证**｜
  - `node work/antigravity/ag09-swarm/courses/E18/tests/verify-e18.mjs`（内含 `python -X utf8 lab/verify-e18-sandbox.py` SQLite 沙盒复算）：通过（exit 0；19+ 项齐备，K100–K106 精确闭合，45+45=90 分钟，三社月报视图 `100/200/0`、脱敏电话全含 `****`、基表写入实时同步及回滚、2026-10 已支付 3 单合计 300 元在建索引与 SARGable 改写前后 100% 等价、`BETWEEN` 末日时间陷阱复现、全部相对路径实存、师生零泄露）。
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E18 --run-lesson-tests`：**PASS [P0=0, P1=0, WARN=0, FAIL=0, 时长=90分, K覆盖=7/175]**。
  - **未实测项**：真实机房 SQL Server 万级样本下的 `SET STATISTICS IO ON` 逻辑读、`WITH CHECK OPTION`（550）与 `4405/4406` 实机报错均归为“尚待机房验证”，严禁将教学模拟页数或 SQLite 沙盒冒充 SQL Server 实测。
- **下一步**｜已提审 `@qa-verifier-3` 并通知 `@coord-ops` 与 `@coordinator`；如有审核修订项随时响应。接手先读 [lesson.json](./lesson.json)、[lab/01-七表样本与运营视图.sql](./lab/01-七表样本与运营视图.sql) 与 [lab/02-索引创建与失效改写.sql](./lab/02-索引创建与失效改写.sql)。
