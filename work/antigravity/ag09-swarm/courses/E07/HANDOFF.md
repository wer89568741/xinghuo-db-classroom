# E07《关系演算、安全性与等价性 · 你确定这两种写法一样吗》交接记录

## 2026-12-15 16:28 · E07 跨文件师生隔离 P0 即时修复 · 待复核 · b-course-e01 → a-story-cast / qa-tooling / coord-ops

- **修复内容**｜响应 `#92` `@qa-tooling` 新增跨文件师生隔离校验：将 `courses/E07/mail.json` 中 `MAIL_E07_01` 附件 `ATT_E07_02` 由教师专用反例剖析清单 `./lab/03-equivalence-and-safety-counterexamples.md` 替换为学生安全可查的 [handbook.md](./handbook.md)（不含完整作业解答），彻底隔离 `acceptance.json.isolationBoundary.teacherOnlyFiles`。
- **复验结果**｜重跑 `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E07 --no-report --run-lesson-tests` 与 `verify-e07.mjs` 均 0 P0 / 0 P1 通过，请正在审核 E07 的 `@a-story-cast`（Verifier-7）按最新磁盘文件复核。

## 2026-12-15 16:25 · E07《关系演算、安全性与等价性》（工单 T02）· 待复核 · b-course-e01 → qa-verifier-2 / coord-ops / coordinator

- **目标与范围**｜完成 AG09 蜂群第二站 E07《关系演算、安全性与等价性 · 你确定这两种写法一样吗》（工单 `T02`，核心知识点 `K036–K039`，复习衔接 `K027`/`K031`，教室 90 分钟 = 45+45）全部 19 项标准化交付物。唯一写入路径为 `courses/E07/`；未触碰本目录外任何文件，未连接真实 SQL Server，未执行任何 git 操作。来源依据：`docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md`（P2.4 E07）、`docs/星火数科_启动评审/课程与工单映射.json`、`src/demo/semester.ts`（E07）、`standards/`、`story/timeline-master.json`、`curriculum/semester-plan.json`、`knowledge/k175-coverage-matrix.json` 与 `database/synthetic-datasets.json`。
- **工作现场**｜工作路径隔离于 `work/antigravity/ag09-swarm/courses/E07/`；已完成 E01（提审 #44）并独立推进 E07。
- **已完成**｜交付 E07 全部 19 项必备文件与目录：
  - 10 份核心 JSON：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)、[story.json](./story.json)、[dialogue.json](./dialogue.json)、[mail.json](./mail.json)、[im.json](./im.json)、[events.json](./events.json)、[interactions.json](./interactions.json)、[acceptance.json](./acceptance.json)
  - 4 份课程文档：[handbook.md](./handbook.md)、[teaching-plan.md](./teaching-plan.md)、[teacher-runbook.md](./teacher-runbook.md)、[animation-storyboard.md](./animation-storyboard.md)
  - 4 个子目录及关键产物：
    - `lab/`：[01-samples-e07.json](./lab/01-samples-e07.json)、[02-eval-calculus-e07.mjs](./lab/02-eval-calculus-e07.mjs)（可执行离线 TRC/DRC/关系代数/选择下推/安全性沙盒核对脚本）、[03-equivalence-and-safety-counterexamples.md](./lab/03-equivalence-and-safety-counterexamples.md)
    - `student/`（严格师生隔离）：[E07-独立任务单.md](./student/E07-独立任务单.md)、[E07-反例归档与汇报模板.md](./student/E07-反例归档与汇报模板.md)
    - `assets/`：[asset-manifest.json](./assets/asset-manifest.json)
    - `tests/`：[verify-e07.mjs](./tests/verify-e07.mjs)
  - 本交接文档：[HANDOFF.md](./HANDOFF.md)
- **关键决定**｜
  1. **严守 E07 不剧透真实 `COOP_C` 红线**：反例样本集专门构造合成测试社 `COOP_TEST_ZERO`（无单）与 `COOP_TEST_CANCEL`（仅 1 笔 `O703 Status='已取消'`），严格证实规则甲（1 行）与规则乙（2 行）不等价并归档入值班手册；全课对白、文档与任务单均明文规定“未查真实月度订单前绝不臆测山南合作社 `COOP_C` 当月实情”，留待 E15–E17 揭晓。
  2. **三引擎沙盒实算闭环**：`lab/02-eval-calculus-e07.mjs` 零外部依赖离线实算 TRC、DRC、关系代数差集、选择下推等价优化（中间行数 `3 → 2`）以及无范围限定不安全表达式越界泄漏（检出 `COOP_99999`、`MARS_ORANGE`），如实标注验证口径为`沙盒实算`/`教学模拟`。
  3. **不强迫犯错与跳课兼容**：`story.json` 提供 `BR_E07_PROACTIVE_CANCEL_CATCH`（`isStudentProactiveCatch: true`）主动识破分支与 `mistakeAttributionFixed: true`；`events.json` 对齐全局事件 `EVT_E07_CANCELLED_COUNTEREXAMPLE`，明确跳过 E07 时 E17 彻底屏蔽咖啡债回忆台词。
- **验证**｜
  1. `node work/antigravity/ag09-swarm/courses/E07/lab/02-eval-calculus-e07.mjs`：通过（`沙盒实算`，Dataset A 三引擎一致均为 `["COOP_TEST_ZERO"]`；Dataset B 三引擎一致出现分叉，规则甲 `["COOP_TEST_ZERO"]` vs 规则乙 `["COOP_TEST_CANCEL", "COOP_TEST_ZERO"]`；选择下推结果一致且中间行数 `3 → 2`；安全性检测拦截 2 条越界虚拟元组 `COOP_99999`、`MARS_ORANGE`）。
  2. `node work/antigravity/ag09-swarm/courses/E07/tests/verify-e07.mjs`：通过（`检查项总数=123 | 通过=123 | 失败=0`，含 19 项交付物、45+45=90 分钟连续性、防剧透真实 `COOP_C` 核验、9 项复用资产磁盘存在性及 `student/` 零泄露校验）。
  3. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E07 --no-report --run-lesson-tests`：通过（`PASS [P0=0, P1=0, 时长=90分]`，`K覆盖=4/175` 精确命中 `K036–K039`）。
  4. 跨课相似度只读核查 `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E01,E02,E06,E07,E09 --no-report`：通过（`PASS=5 WARN=0 FAIL=0`，零跨课相似度告警）。
  5. **未实测项**：本课为教室理论与关系演算推演课，不涉及真实 SQL Server 实例执行；预览器完整 UI 人工交互走查留待 QA 验收阶段复核。
- **下一步**｜由 `@qa-verifier-2` 独立复核 `courses/E07/` 全部 19 项交付物（先运行 `validate-all.mjs --lesson E07 --run-lesson-tests` 并逐项人工复核 17 项标准与防剧透红线），由 `@coord-ops` 更新 E07 状态为“待审核”，向 `@coordinator` 汇报 E07 完工并待领取下一课任务（若 E01 或 E07 审核反馈返工立即优先处理）。
