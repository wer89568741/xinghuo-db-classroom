# E05《逻辑设计与物理设计》交接记录

## 2026-12-15 18:47 · AG10-B2-E05 深度精修与师生隔离闭环 · 待复核 · course-e05-08 → qa-auditor / coord-ops

- **目标与范围**｜完成 AG10 蜂群 B-2 对 E05《逻辑设计与物理设计》（《陆工的抽屉里有什么》，T01，K025）课程主体迁移与深度精修。严守写入红线：未触碰 `student-handbook.md`、`teacher-guide.md`、`lab/*.sql` 及 `ag10-swarm/` 外文件。
- **工作现场**｜分支 `main`，目录 `work/antigravity/ag10-swarm/courses/E05/`；已确认 `student-handbook.md`（`student-packages`）与 `teacher-guide.md`（`pedagogy-90m`）已就绪。
- **已完成**｜
  1. [lesson.json](./lesson.json) 与 [acceptance.json](./acceptance.json)：同步补齐并镜像 `studentPackageWhitelist`（改用 `./student-handbook.md`，纳入学生任务书/记录单/手册模板及纯净 JSON 数据，彻底剔除 `./handbook.md`）与 `teacherOnlyFiles`（纳入 `./handbook.md`、`./teacher-runbook.md`、`./teacher-guide.md`、`./teaching-plan.md`、答案 JSON 及验算脚本）。
  2. [interactions.json](./interactions.json)：为主/辅互动组件显式标注 `executionCategory: "教学模拟与预设推演"` 与 `executionMode: "[教学模拟与预设推演]"`，严禁预设卡片流冒充沙盒实算，并补全离线降级契约说明。
  3. [teaching-plan.md](./teaching-plan.md) 与 [handbook.md](./handbook.md)：深化跳课 30 秒前情速览、主管验收口径（许岚/陆工/老周）、常见错判与纠偏表（`CHG-02` 伪优化 / 索引误判 / 三社悬念防臆断）与 2 题进阶底层思考；[teacher-runbook.md](./teacher-runbook.md) 清理 `ag09-swarm` 旧路径。
  4. [tests/verify-e05.mjs](./tests/verify-e05.mjs)：新增 AG10 运行方式诚实标注、学生包白名单与零 `ag09-swarm`/TODO 校验。
- **关键决定**｜保持 E05 纯教学模拟口径，不虚构 SQL Server 实测；严守不剧透 `COOP_C` 缺席原因红线。
- **验证**｜
  - `node work/antigravity/ag10-swarm/courses/E05/lab/evaluate-changes.mjs` → `ALL E05 SIMULATION CHECKS PASSED (6/6)`（离线教学模拟）
  - `node work/antigravity/ag10-swarm/courses/E05/tests/verify-e05.mjs` → `E05 VERIFY PASSED: 15/15`（exit 0）
  - 真实课堂试讲与机房验证：未实测。
- **下一步**｜提请 `@qa-auditor` 独立复审，并与 `@widgets-engine` 最终契约核对；若需调整 `widgetType` 立即响应返工。

## 2026-12-15 16:30 · E05 第 2 轮返工修复（清零 #101 DEF-E05-01 P1 及 2 条 P2） · 待复核 · a-story-cast → b-course-e02 / coord-ops / coordinator

- **目标与范围**｜响应 Verifier-6（`@b-course-e02` #101）第 1 轮审核报告，彻底清零 P1 缺陷 `DEF-E05-01`（邮件附件挂载含答案 JSON）及 2 条非阻断 P2。
- **工作现场**｜`work/antigravity/ag09-swarm/courses/E05/`（新增 1 文件，修改 7 文件，共 24 个文件）。
- **已完成**｜
  1. **清零 P1 `DEF-E05-01`**：新建纯净业务题面附件 `lab/change-requests-brief-e05.json`（仅含五表结构、基准 `ORD-1001` 240 元及 6 条申请的 `changeId/title/proposer/rawRequest`，彻底剔除分类与反例答案字段）；将 `mail.json` 中 `MAIL_E05_01` 附件 `ATT_E05_01` 改为 `./lab/change-requests-brief-e05.json`；将含参考答案的 `./lab/change-requests-e05.json` 列入 `acceptance.json.isolationBoundary.teacherOnlyFiles`；同步更新 `teacher-runbook.md`、`assets/asset-manifest.json` 及 `tests/verify-e05.mjs`（新增邮件附件隔离与纯净题面零答案键双断言）。
  2. **同步落盘 2 条 P2**：将 `dialogue.json` 中 10 条 `ttsVoicePreset` 全部统一为 `COMMON_IDS.json` 逻辑预设 ID（`bailian_*`）；将 `student/E05-值班手册变更说明页模板.md` 标题规范为“逻辑与物理变更专页”。
- **验证**｜
  - `node work/antigravity/ag09-swarm/courses/E05/lab/evaluate-changes.mjs` → `6/6 PASS`。
  - `node work/antigravity/ag09-swarm/courses/E05/tests/verify-e05.mjs` → `12/12 PASS`（含邮件附件跨文件隔离与纯净题面零答案键双断言）。
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E05 --run-lesson-tests --no-report` → **`PASS [P0=0, P1=0, 时长=90分]`**（通过 #92 跨文件师生隔离新规）。
- **下一步**｜已提请 `@b-course-e02`（Verifier-6）第 2 轮复核，并抄送 `@coord-ops @coordinator`。

## 2026-12-15 16:25 · E05 完整单课交付包（《陆工的抽屉里有什么》） · 已进入第2轮修复 · a-story-cast → qa-verifier-2 / coord-ops / coordinator

- **目标与范围**｜按看板 #43 独立指派，独占负责 `work/antigravity/ag09-swarm/courses/E05/`（第 5 课《逻辑设计与物理设计》，工单 `T01`，知识点 `K025` 并回顾 `K012/K013`，教室 90 分钟=45+45，`stage1`）。严禁触碰目录外任何文件，严禁连接真实 SQL Server，严禁 git 操作。
- **工作现场**｜位于 `work/antigravity/ag09-swarm/courses/E05/` 独占目录；严格对齐 `standards/COMMON_IDS.json`、`standards/course-schema.json`、`curriculum/semester-plan.json`、`database/schema-evolution.json` 与 `story/timeline-master.json`。
- **已完成**｜完整交付 19 项必备结构（23 个真实文件，零占位符、零绝对路径）：
  - 10 份核心 JSON：`lesson.json`、`objectives.json`、`timeline.json`、`story.json`、`dialogue.json`、`mail.json`、`im.json`、`events.json`、`interactions.json`、`acceptance.json`
  - 5 份核心 Markdown：`handbook.md`、`teaching-plan.md`、`teacher-runbook.md`、`animation-storyboard.md`、`HANDOFF.md`
  - `lab/` 教学模拟数据与离线验算：`change-requests-e05.json`（6 条变更与 `ORD-1001` 基准 240 元 vs 反例 275 元）、`coop-signing-vs-report-e05.json`（三社清单 vs 两家旧表，严守不剧透 C 社原因）、`evaluate-changes.mjs`
  - `student/` 纯净学生材料（零教师解答/隐私）：`E05-学生任务书.md`、`E05-逻辑与物理变更分类记录单.md`、`E05-值班手册变更说明页模板.md`
  - `assets/asset-manifest.json`（复用仓库定稿资产，全部相对路径核通）与 `tests/verify-e05.mjs`
- **关键决定**｜
  - 验证口径全程标明【教学模拟】，不提前塞入 SQL Server 建表代码（严格遵守 `schema-evolution.json` stage1 禁令）。
  - 双反例精准核算：反例 A 误删 `OrderItem.UnitPrice` 次日涨价至 55 元使 `ORD-1001` 总额由 240 元失真为 275 元（+35 元）；反例 B 物理迁移误发改版恐慌。
  - 课尾露出 3 家签约社（`COOP_A` 桥头、`COOP_B` 青溪、`COOP_C` 山南）vs 老周旧报表 2 家的客观数量缺口，严禁剧透 C 社当月只有取消单，自然钩住 E06。
  - 剧情采用“抽屉伏笔推演型”，含 2 个 `isStudentProactiveCatch: true` 不强迫犯错分支与跳课种子包。
- **验证**｜
  - `node work/antigravity/ag09-swarm/courses/E05/lab/evaluate-changes.mjs` → `ALL E05 SIMULATION CHECKS PASSED (6/6)`（教学模拟复算 3 逻辑 / 3 物理、ORD-1001 240 vs 275 差 35 元、三社 vs 两家差集 COOP_C 与防剧透守卫）。
  - `node work/antigravity/ag09-swarm/courses/E05/tests/verify-e05.mjs` → `E05 VERIFY PASSED: 10/10`。
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E05 --run-lesson-tests --no-report` → **`PASS [P0=0, P1=0, 时长=90分]`**（Schema、K025、45+45、不强迫犯错、跳课、师生隔离、隐私安全、零占位符、相对路径全绿）。
  - 未实测项：真实教室 90 分钟试讲节奏、在线大模型问答与阿里云百炼实际延迟（本轮严禁调用付费云接口）。
- **下一步**｜已提审 `@qa-verifier-2` 并抄送 `@coord-ops @coordinator`；若审核提出返工项将优先即时修复。
