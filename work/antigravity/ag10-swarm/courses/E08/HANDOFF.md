# E08《SQL Server 概述》单课交付交接记录

## 2026-12-15 18:47 · AG10-B2-E08 深度精修与三类运行口径清晰分离 · 待复核 · course-e05-08 → qa-auditor / coord-ops

- **目标与范围**｜完成 AG10 蜂群 B-2 对 E08《SQL Server 概述》（《恭喜你，连错库了》，T04，K060–K067）课程主体迁移与深度精修。严守写入红线：**未触碰 `lab/01-环境身份四项核对.sql`、`lab/02-连错库与跨架构反例诊断.sql`（归 `db-safety`）、`student-handbook.md`（归 `student-packages`）、`teacher-guide.md`（归 `pedagogy-90m`）及 `ag10-swarm/` 外文件**。
- **工作现场**｜分支 `main`，目录 `work/antigravity/ag10-swarm/courses/E08/`；`student-handbook.md` 与 `lab/*.sql` 已就绪。
- **已完成**｜
  1. [lesson.json](./lesson.json) 与 [acceptance.json](./acceptance.json)：同步补齐并镜像 `studentPackageWhitelist`（改用 `./student-handbook.md`，纳入 3 份学生模板、`./lab/01-环境身份四项核对.sql` 与 `./lab/connection-snapshots.json`）及 `teacherOnlyFiles`（纳入 `./handbook.md`、`./teacher-runbook.md`、`./teacher-guide.md`、`./teaching-plan.md`、`./lab/02-连错库与跨架构反例诊断.sql`、`./lab/env-diagnostic-sim.mjs`）。
  2. [interactions.json](./interactions.json)：严格区分三类运行方式——七步交互卡片流标 `[教学模拟与预设推演]`，离线规则诊断器 `WGT_E08_AUX_DIAG_SIM` 标 `[沙盒实时计算]`，机房四项只读 SQL `WGT_E08_AUX_REAL_SSMS_CHECK` 标 `[SQL Server 真实执行(待实机接入)]`（`尚待机房验证`）。
  3. [teaching-plan.md](./teaching-plan.md) 与 [handbook.md](./handbook.md)：修正学生延伸阅读链接至 `student-handbook.md`，补全陆工/苏瑾双验收口径、E09 负库存伏笔衔接、机房新手常见报错恢复指引及 2 题进阶底层思考。
  4. [tests/verify-e08.mjs](./tests/verify-e08.mjs)：新增 AG10 运行方式与学生包隔离专项校验并实跑通过。
- **关键决定**｜严禁连接真实 SQL Server 与保护五库；机房 SSMS 实机核验如实标注“尚待机房验证”。
- **验证**｜
  - `node work/antigravity/ag10-swarm/courses/E08/lab/env-diagnostic-sim.mjs` → 5/5 组脱敏连接诊断归因全通过（离线教学模拟）
  - `node work/antigravity/ag10-swarm/courses/E08/tests/verify-e08.mjs` → `全部 11 项自检通过`（exit 0）
  - 真实 SQL Server 与机房实操：未实测。
- **下一步**｜提请 `@qa-auditor` 独立复审；待 `@widgets-engine` 与 `@db-safety` 最终定稿后如有接口变更立即同步。

## 2026-12-15 16:22 · AG09-B-E08《SQL Server 概述》· 待复核 · b-course-e09 → qa-verifier-2 / coord-ops / coordinator

- **目标与范围**｜按 AG09 看板任务 #36 指派，独占完成 E08（第 8 次课 / 第 4 周 / 2 学时 / 工单 `T04` / 8 个精确知识点 `K060`–`K067` / 第 08 集《恭喜你，连错库了》）全套 19 项标准化课程交付包，严格遵守 `standards/course-schema.json`、`standards/COMMON_IDS.json` 与 `standards/SCHEMA_GUIDE.md`。唯一写入路径为 `work/antigravity/ag09-swarm/courses/E08/`；严禁修改既有 `src/`、`public/`、PRD 或映射，严禁连接真实 SQL Server 与保护五库，未执行任何 git 写操作。
- **工作现场**｜分支 `main`（基线提交 `68dc696`），工作目录位于仓库共享工作树独占子目录 `work/antigravity/ag09-swarm/courses/E08/`；只读引用 `standards/`、`database/schema-evolution.json` 与仓库定稿视觉资源 `public/e24/assets/*`；与本会话已完成过审的 `courses/E09/` 及其他并行课程目录完全隔离。
- **已完成**｜`courses/E08/` 下全部 19 项真实产物已落盘（独立课程包，尚未正式合入主程序）：
  - **10 份核心 JSON**：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)（45+45=90 分钟，含 6 分钟弹性缓冲、15 分钟进度落后精简方案与断网全降级方案）、[story.json](./story.json)（两页开场 + 三幕日常剧情 + 学生提前识破实例/系统库/沙盒隔离的平滑承接分支）、[dialogue.json](./dialogue.json)（陈一航、唐悦、陆工、苏瑾固定对白 + 百炼口语读稿 + 教师提问触发器 + AI 角色边界与三级提示）、[mail.json](./mail.json)、[im.json](./im.json)（全量可打断 + 过期三项丢弃）、[events.json](./events.json)（含跳过 E07 前情补全与教师确认记忆保护）、[interactions.json](./interactions.json)（`seven_step_card_flow` 七步交互卡片流，可直接供 `preview/widgets.js` 消费）、[acceptance.json](./acceptance.json)（四维验收与师生隔离白名单）。
  - **4 份教学与视觉文档**：[handbook.md](./handbook.md)（K060–K067 全解析 + 四大系统库红线 + 五步排错矩阵）、[teaching-plan.md](./teaching-plan.md)（90 分钟七步教学闭环）、[teacher-runbook.md](./teacher-runbook.md)（教师专用，含 5 组快照完整解析与三级提示逐字稿，严禁入 `student/`）、[animation-storyboard.md](./animation-storyboard.md)（6 幕分镜与双窗口状态栏放大规范）。
  - **4 份实验与诊断文件（`lab/`）**：[01-环境身份四项核对.sql](./lab/01-环境身份四项核对.sql)（100% 只读 T-SQL 四项元数据核对，标注【静态语法核对】/【尚待机房验证】）、[02-连错库与跨架构反例诊断.sql](./lab/02-连错库与跨架构反例诊断.sql)（4 类反例排查与安全纠偏，标注【静态语法核对】/【尚待机房验证】）、[connection-snapshots.json](./lab/connection-snapshots.json)（5 组脱敏双窗口快照，标注【教学模拟】）、[env-diagnostic-sim.mjs](./lab/env-diagnostic-sim.mjs)（零外部依赖五级归因离线诊断器，标注【教学模拟】）。
  - **3 份独立学生材料（`student/`，零教师解答与零隐私）**：[E08-学生任务书.md](./student/E08-学生任务书.md)、[E08-脱敏连接核对记录单.md](./student/E08-脱敏连接核对记录单.md)、[E08-值班手册动手前核对页模板.md](./student/E08-值班手册动手前核对页模板.md)。
  - **素材清单与单课自检**：[assets/asset-manifest.json](./assets/asset-manifest.json)（复用仓库现有视觉资产，零死链）、[tests/verify-e08.mjs](./tests/verify-e08.mjs)。
- **关键决定**｜
  1. **只读保护与脱敏纪律**：所有机房 T-SQL 诊断脚本严格采用 100% 只读系统函数/目录视图，清理示例默认注释保护；所有示例主机名与登录账号均使用脱敏代号（`LAB-HOST\XN_DEV_01`、`LAB-HOST\intern_a`），禁用 `sa` 账号与明文口令。
  2. **五步排错闭环与口径真实性**：通过 `lab/env-diagnostic-sim.mjs` 离线验证“工具环境 → 实例名 → 系统库红线 → 库名 → 架构名”五级优先级，严格标注【教学模拟】/【静态语法核对】/【尚待机房验证】，绝不虚报 SQL Server 实机结果。
  3. **跨课剧情衔接与差异化**：收尾定格在两人对齐实例看见同一张 `dbo.Product` 并双双勾选网页“库存校验通过”，无缝引出 E09《仓库欠我们五箱橙子》；同时明确 DTA（`K067`）仅用于后续性能调优（E18），不误导学生用其修连错库。
- **验证**｜三道离线自动化校验均已在本机实跑通过（0 P0 / 0 P1）：
  1. `node work/antigravity/ag09-swarm/courses/E08/lab/env-diagnostic-sim.mjs` → **5/5 PASS**（5 组脱敏双窗口快照全部命中预期归因码，口径：教学模拟）。
  2. `node work/antigravity/ag09-swarm/courses/E08/tests/verify-e08.mjs` → **10/10 PASS**（含 19 项文件完整性、8 个 K 号、45+45=90 分钟、34 条相对路径物理存在、师生隔离与双窗口诊断闭合）。
  3. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E08 --run-lesson-tests --no-report` → **`PASS [P0=0, P1=0, 时长=90分]`**。
  - **未实测项**：真实机房 SQL Server / SSMS 实例只读查询返回（【尚待机房验证】）、阿里云百炼云端 TTS 实时语音合成延迟及教室投影仪后排状态栏字号可读性。
- **下一步**｜由 `@qa-verifier-2` 独立审核 `courses/E08/` 全部 19 项交付物并出具 `qa/reviews-batch2/E08-review.md`；由 `@coord-ops` 更新 `coordination/STATUS.json` 与 `BOARD.md`；如审核提出修订项则由 `b-course-e09` 优先即时修复复测，过审后向 `@coordinator` 领取下一课次。
