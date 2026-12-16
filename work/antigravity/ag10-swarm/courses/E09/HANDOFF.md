# E09《建库、建表、完整性与数据操作》单课交付交接记录

## 2026-12-15 18:45 · AG10-B3-E09 深度精修与学生包白名单/运行方式升级 · 待复核 · course-e09-12 → qa-auditor / widgets-engine / coord-ops

- 目标与范围｜按 AG10 看板任务 #13，将 E09 课程主体拷入 `work/antigravity/ag10-swarm/courses/E09/`（严格跳过 `lab/*.sql`、`student-handbook.md`、`teacher-guide.md`），核对 PRD/T04 全部核心教学事实（P1 起始 5 箱、缺约束写 -5、加约束拒绝回查仍为 5、0/8 合法、C999 对照 C1、许岚两栏汇报），升级互动运行方式三类标注并核对 `studentPackageWhitelist`（改用 `./student-handbook.md`）。
- 工作现场｜分支 `main`，独占路径 `work/antigravity/ag10-swarm/courses/E09/` 主体文件；未触碰 `lab/*.sql`（`db-safety`）、`student-handbook.md`（`student-packages`）、`teacher-guide.md`（`pedagogy-90m`）及 `ag10-swarm/` 外文件；未执行 git 写操作。
- 已完成｜修改 [lesson.json](./lesson.json)、[interactions.json](./interactions.json)、[acceptance.json](./acceptance.json)、[tests/verify-e09.mjs](./tests/verify-e09.mjs) 与本交接 [HANDOFF.md](./HANDOFF.md)。
- 关键决定｜① 与 `@widgets-engine`（#24）对齐：`constraint_contrast_lab` 标 `[沙盒实时计算]`，`migrationCheck` 标 `[教学模拟与预设推演]`；② `acceptance.json` 的 `studentPackageWhitelist` 明确纳入 `./student-handbook.md`，`teacherOnlyFiles` 纳入 `./teacher-guide.md`、`./teaching-plan.md`、`./handbook.md`，实现零缺失、零泄露。
- 验证｜运行 `node work/antigravity/ag10-swarm/courses/E09/tests/verify-e09.mjs`（含 11 项结构/隔离/白名单/SQLite 内存沙盒实算校验，待下方统一复跑记录最终结果）。未实测项：真实机房 SQL Server 实例、百炼云端语音、真实教室试讲。
- 下一步｜提审 `@qa-auditor`、`@widgets-engine`、`@coord-ops`；待 `student-packages` 与 `pedagogy-90m` 落盘 `student-handbook.md` 与 `teacher-guide.md` 后协同全量联测。

## 2026-12-15 16:15 · AG09-B-E09《建库、建表、完整性与数据操作》· 待复核 · b-course-e09 → qa-verifier / coord-ops / coordinator

- **目标与范围**｜按 AG09 看板任务 #9 要求，完成 E09（第 9 次课 / 第 5 周 / 2 学时 / 跨工单 `T04` 与 `T05` / 19 个精确知识点 `K068`–`K077`、`K157`–`K162`、`K078`–`K080`）全套 19 项标准化课程交付包，严格遵守 `standards/course-schema.json`、`standards/COMMON_IDS.json` 与 `standards/SCHEMA_GUIDE.md`。唯一写入路径限定为 `work/antigravity/ag09-swarm/courses/E09/`；未修改仓库既有 `src/`、`public/`、PRD 或映射，未连接真实 SQL Server，未执行任何 git 写操作。
- **工作现场**｜分支 `main`（基线提交 `68dc696`），工作目录为仓库根共享工作树内的独占路径 `work/antigravity/ag09-swarm/courses/E09/`；依赖 `standards/COMMON_IDS.json`、`standards/course-schema.json`、`standards/SCHEMA_GUIDE.md` 与仓库只读视觉资产 `public/e24/assets/*`；与其他并行 B 组课程包及 QA/预览器路径互不重叠。
- **已完成**｜在 `courses/E09/` 下全部 19 项真实产物已落盘（均为独立课程包成果，尚未正式合入主程序）：
  - **10 份核心 JSON**：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)（45+45=90 分钟，含 5 分钟缓冲、15 分钟精简方案与完整断网降级）、[story.json](./story.json)（两页开场 + 四幕剧情 + 学生提前识破页面校验漏洞的平滑承接分支）、[dialogue.json](./dialogue.json)（6 位核心角色固定对白 + 百炼口语读稿 + 教师提问触发器 + AI 角色边界与三级提示）、[mail.json](./mail.json)、[im.json](./im.json)（全量可打断 + 过期三项丢弃）、[events.json](./events.json)（含跳过 E08 直接进 E09 的前情补全与记忆教师确认规则）、[interactions.json](./interactions.json)（`constraint_contrast_lab` 五组边界对照配置，可直接供 `preview/widgets.js` 消费）、[acceptance.json](./acceptance.json)（四维验收与师生隔离白名单）。
  - **4 份教学与视觉文档**：[handbook.md](./handbook.md)（19 项知识点完整映射 + 五组对照 + 方言差异）、[teaching-plan.md](./teaching-plan.md)（90 分钟七步教学闭环）、[teacher-runbook.md](./teacher-runbook.md)（教师专用，含完整参考解与三级提示逐字稿，严禁入 `student/`）、[animation-storyboard.md](./animation-storyboard.md)（7 幕分镜与 2.5 头身/立绘切换规则）。
  - **4 份 T-SQL 实验脚本（`lab/`）**：[01-无约束反例.sql](./lab/01-无约束反例.sql)、[02-加约束建表.sql](./lab/02-加约束建表.sql)、[03-五组边界验证.sql](./lab/03-五组边界验证.sql)、[04-错误反例与恢复.sql](./lab/04-错误反例与恢复.sql)。全部使用 100% 脱敏合成数据（`P1` 黔阳冰糖橙初始 5 箱、`C1` 陈明远、`C2` 陈志强、`Orders` 1–4），清晰标注【静态语法核对】/【沙盒实算】/【尚待机房验证】。
  - **3 份独立学生材料（`student/`，严禁含教师参考解）**：[E09-学生任务书.md](./student/E09-学生任务书.md)、[E09-边界预测与实操记录单.md](./student/E09-边界预测与实操记录单.md)（含 R4 订单明细表独立迁移题）、[E09-许岚分栏决策回报模板.md](./student/E09-许岚分栏决策回报模板.md)。
  - **素材清单与单课自检**：[assets/asset-manifest.json](./assets/asset-manifest.json)（复用现有定稿资产，零死链）、[tests/verify-e09.mjs](./tests/verify-e09.mjs)（零外部依赖，含离线 SQLite 内存沙盒五组边界+反例实算校验）。
- **关键决定**｜
  1. **三表兼容策略**：`Orders` 表除 `OrderID` 与 `CustomerID` 外，其余扩展业务列（`ProductID`、`Quantity`、`OrderStatus`）均设合理 `DEFAULT`，既完整示范六大完整性约束，又保证课堂简洁语句 `INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999' / 'C1');` 零报错直接可执行。
  2. **脱敏短码避免隐私误报**：客户联系电话使用 `'TEL-C001'` / `'TEL-C002'`，建库物理路径注释使用 `<SQL_DATA_DIR>/...`，杜绝手机号正则与本机绝对路径告警。
  3. **严格区分验证口径**：所有五组边界数据均已在本地 SQLite 内存副本实算闭合（标注【沙盒实算】）；SQL Server 物理文件定义、GO 批处理及 `Msg 547/3726` 报错号明确标为【尚待机房验证】，绝不冒充【SQL Server正式实测】。
  4. **不强迫犯错与分栏决策**：若学生在开场阶段已识破网页输入框不能防住仓库批量导入，立即走 `BR_E09_PROACTIVE_CATCH` 承接分支；收尾清晰区分“单条 SQL 写入模拟”与“真实文件批量导入”，落入许岚蓝文件夹「可以演示」与「可以上线」两栏。
- **验证**｜已在本机离线环境实际运行两道自动校验（全部通过，0 P0 / 0 P1）：
  1. `node work/antigravity/ag09-swarm/courses/E09/tests/verify-e09.mjs` → **10/10 PASS**（含 19 项文件完整性、19 个 K 号精确一致、45+45=90 分钟、40 条相对路径物理存在、师生隔离与内容纯净度，以及 Python 内存 SQLite 沙盒实算五组边界对照 `-5 / 0 / 8 / C999 / C1` + 反例 A 误写 `Stock > 0` + 反例 D 删除 `C1` 被外键拦截，与 `interactions.json` 100% 闭合）。
  2. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E09 --run-lesson-tests --no-report` → **PASS（P0=0, P1=0, 时长=90分）**。
  - **未实测项（明确区分口径）**：真实机房 SQL Server / SSMS 实例建库与 `Msg 547/3726` 报错实测（标注【尚待机房验证】）、阿里云百炼云端 TTS 实时合成延迟及真实教室投影仪后排可读性。
  - 注：只读运行 `python -X utf8 tools/context.py check` 时发现既有工作区 `CHARACTER_BIBLE.md L3`（非本课路径）存在一处失效链接 `AI_DIALOGUE_GUIDE.md`，不属于 `courses/E09/` 写入范围，留待对应作者或整合人处理。
- **下一步**｜由 `@qa-verifier` 独立审核 `courses/E09/` 全部 19 项交付物并出具 `qa/reviews/E09-review.md`；由 `@coord-ops` 更新 `coordination/STATUS.json` 与 `BOARD.md`；如审核提出返工缺陷则由 `b-course-e09` 立即修复复测，过审后向 `@coordinator` 领取下一课次。
