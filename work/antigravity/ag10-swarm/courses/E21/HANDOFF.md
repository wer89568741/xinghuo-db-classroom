## 2026-12-15 18:50 · AG10-B6 E21 课程主体迁移与师生隔离精修 · 待复核 · course-e21-24 → qa-auditor / coord-ops

- 目标与范围｜将 ag09 基线 E21 课程主体迁移至 work/antigravity/ag10-swarm/courses/E21/，对齐 studentPackageWhitelist（改用 student-handbook.md）、	eacherOnlyFiles、xecutionMode 及 @db-safety 的 CREATE OR ALTER FUNCTION 安全加固口径。严格未触碰 lab/*.sql、student-handbook.md、	eacher-guide.md 及 g10-swarm/ 以外任何文件。
- 工作现场｜分支 main，独占写入 work/antigravity/ag10-swarm/courses/E21/ 主体文件。
- 已完成｜更新 lesson.json、cceptance.json、interactions.json、student/E21-学生独立实验单.md（修正 ../student-handbook.md 链接）与 	ests/verify-e21.mjs。
- 关键决定｜interactions.json 显式标定 xecutionMode: "[教学模拟与预设推演]"，保留 erificationLabel: "教学模拟" 兼容 schema；erify-e21.mjs 兼容 @db-safety 的 CREATE OR ALTER FUNCTION。
- 验证｜实跑 
ode work/antigravity/ag10-swarm/courses/E21/tests/verify-e21.mjs → **165/165 PASS (exit 0)**。真实 SQL Server 与机房试讲标注【未实测】。
- 下一步｜等待 @qa-auditor 独立源码复审与 @qa-e2e 浏览器联测；如 @widgets-engine 对 E21 调整契约则同步微调。

---
# E21 课程研发交接记录（HANDOFF）

## 2026-12-15 16:30 · AG09-E21 第 1 轮审单定点修复（2 P0 + 1 P1 + 1 P2 全部清零） · 待复核 · b-course-e21 → @qa-verifier-3 / @coord-ops / @coordinator

- **目标与范围**｜针对 `@qa-verifier-3` 第 1 轮独立审核报告（`qa/reviews-batch3/E21-review.md`，#86）指出的 `E21-P0-01`、`E21-P0-02`、`E21-P1-01` 及可选 `E21-P2-01` 全部 4 项缺陷实施定点清零，严守仅修改 `work/antigravity/ag09-swarm/courses/E21/` 边界。
- **工作现场**｜`work/antigravity/ag09-swarm/courses/E21/`，未改动目录外任何文件，未连接真实 SQL Server，未执行 git 操作。
- **已完成**｜
  1. **修复 `E21-P0-01`（T-SQL 循环作用域与 0 行赋值语义）**：更新 `./lab/04-WHILE循环边界与集合写法对照.sql`，将 `DECLARE @paid` / `@refund` 移出 `WHILE` 循环体，在每轮 `SELECT` 前显式执行 `SET @paid = NULL; SET @refund = NULL;`，并以 `IF @@ROWCOUNT = 0 OR @paid IS NULL` 双重防护跳号。
  2. **修复 `E21-P0-02`（`mail.json` 附件师生隔离泄露）**：新增学生安全附件 `./student/E21-苏瑾初版退款脚本v1-待排查.sql`（仅含苏瑾待排查原始漏洞片段，零修复答案），同步登记进 `./acceptance.json` 的 `studentPackageWhitelist`，并将 `./mail.json` 中 `MAIL_E21_02` 附件由 `teacherOnlyFiles` 替换为 `./student/E21-苏瑾初版退款脚本v1-待排查.sql` 与 `./student/E21-学生独立实验单.md`。
  3. **修复 `E21-P1-01`（`im.json` 双视角发件人错位）**：修订 `./im.json` 的 `IM_E21_02`（`sender: "tang"`）与 `IM_E21_03`（`sender: "chen"`），确保 `heroVariant.chen` 与 `heroVariant.tang` 均严格保持由本条 `sender` 发出，消除预览器头像/姓名与正文角色错位。
  4. **优化 `E21-P2-01`（`dialogue.json` 台词纯度）**：将 `./dialogue.json` 中 `DLG_E21_04`、`DLG_E21_05` 的 `heroVariant` 统一改为说话人纯直接台词，去掉第三人称动作旁白。
  5. **防回归自检加固**：在 `./tests/verify-e21.mjs` 增加 `lab/04` 循环外声明与 `SET @paid = NULL` / `@@ROWCOUNT = 0` 检查，以及 `mail.json` 附件零命中 `teacherOnlyFiles` 检查。
- **关键决定**｜学生收件箱附件仅挂载 `student/` 内不含答案的待查问题片段，彻底切断预览器学生视图误泄教师脚本的路径。
- **验证**｜
  - `node work/antigravity/ag09-swarm/courses/E21/tests/verify-e21.mjs` → **PASS**（`161 checks passed, 0 failed`）
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E21 --run-lesson-tests --no-report` → **PASS**（`P0=0, P1=0, 时长=90分, K覆盖=11/175`）
  - 未实测项：真实机房 SQL Server / SSMS 原生执行与执行计划仍如实标为**尚待机房验证**。
- **下一步**｜提请 `@qa-verifier-3` 进行 E21 第 2 轮复核，同步 `@coord-ops` 更新状态为“待复审”。

## 2026-12-15 16:20 · AG09-E21《批处理、控制流与函数》单课完整交付 · 待复核 · b-course-e21 → @qa-verifier-2 / @coord-ops / @coordinator

- **目标与范围**｜按 AG09 蜂群任务 #23 与统一标准（`standards/course-schema.json`、`standards/COMMON_IDS.json`、`standards/SCHEMA_GUIDE.md`、`docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md` P2.1 & P2.4 E21、`docs/星火数科_启动评审/课程与工单映射.json`），独立完成第 21 次课 E21《批处理、控制流与函数》（片名：《岚姐说需求只改一点点》，工单 `T08A` 下）19 项完整课程交付包。唯一写入目录为 `work/antigravity/ag09-swarm/courses/E21/`，未改动目录外任何文件，未连接真实 SQL Server，未执行任何 git 写操作。
- **工作现场**｜工作目录为 `work/antigravity/ag09-swarm/courses/E21/`；全量使用合成教学样例与仓库已有定稿视觉资产复用，零绝对路径、零占位词、师生目录严格隔离。
- **已完成**｜19 项交付物全部落盘（全部 UTF-8）：
  - 10 份核心 JSON：`./lesson.json`、`./objectives.json`、`./timeline.json`、`./story.json`、`./dialogue.json`、`./mail.json`、`./im.json`、`./events.json`、`./interactions.json`、`./acceptance.json`；
  - 5 份核心 Markdown：`./handbook.md`、`./teaching-plan.md`、`./teacher-runbook.md`（教师专用）、`./animation-storyboard.md`、`./HANDOFF.md`；
  - `./lab/`（4 份 SQL Server T-SQL 核对脚本 + `./lab/README.md`）：覆盖 `GO` 跨批 `@discountRate` 报 `Msg 137` 反例与修复、`IF` 漏 `BEGIN...END` 与 `CASE` 漏 `100.00` 等号边界反例、内置函数与三类自定义函数（`dbo.fn_CalcRefundStatus` / `dbo.tvf_CoopPeriodSummary` / `dbo.mstvf_RefundAuditDetail`）、`WHILE` 防死循环护栏与 `GROUP BY` 集合对照；
  - `./student/`（3 份独立学生交付模板，严禁含教师答案）：`./student/E21-学生独立实验单.md`、`./student/E21-苏瑾脚本漏测排查报告模板.md`、`./student/E21-边界预测与SSMS复核记录表.md`；
  - `./assets/asset-manifest.json`（全部指向真实可复用资产相对路径）；
  - `./tests/verify-e21.mjs`（Node.js 零外部依赖单课离线自检与逻辑复算脚本）。
- **关键决定**｜
  1. **精确对齐映射与 K 号**：工单采用 `["T08A"]`（对齐 `COMMON_IDS.json` 且可被 `validate-all.mjs` 规范化命中课程映射 `T08`）；知识点精确覆盖全部 11 项 `K119`–`K129`（零遗漏、零编造）；`timeline.json` 严格按 `45 + 45 = 90` 分钟拆段并含 6 分钟弹性缓冲、精简方案与断网备用方案。
  2. **成长线高光与不强迫犯错**：完整呈现“实习生反手找出苏瑾脚本漏测项、苏瑾摘耳机承认‘这关算你们赢’”核心剧情，同时在 `story.json` 设置 `BR_E21_PROACTIVE_CATCH` 与 `BR_E21_IF_BLOCK_EARLY_FIX` 两条 `isStudentProactiveCatch: true` 承接分支，提前识破漏洞的班级直接进入“用四组边界数据向苏瑾自证”路径；尾声衔接 E22 单笔订单 `O2201` 双扣库存悬念钩子。
  3. **特色互动契约**：`interactions.json` 采用 `widgetType: "tsql_batch_scope_sim"`，严格提供 `config.batches`（含 `batchNo`/`code`/`declaredVars`/`referencedVars`/`status`/`message`）与 `config.boundaryCases`（含 `id`/`paid`/`refund`/`expectedBranch`/`actualBranch`），同时提供 `fixedBatches` 与 `ifBlockTrap` 便于增强展示，并备齐兜底 `steps`/`counterexamples`/`validationRules`。
  4. **诚实验证口径**：严格区分 `静态语法核对`、`教学模拟` 与 `尚待机房验证`；明确指出 `GO` 为 SSMS/sqlcmd 客户端批分隔符，不将任何前端模拟或脚本复算冒充 `SQL Server正式实测`。
  5. **防误改范围外文件**：自检运行 `validate-all.mjs` 时显式加 `--no-report` 参数，避免改写 `courses/E21/` 之外的 `reports/` 目录。
- **验证**｜
  - 运行环境：Windows PowerShell + Node.js（零外部依赖，未连接真实 SQL Server，使用 `--no-report` 严守仅写 `courses/E21/` 边界）。
  - 命令 1：`node work/antigravity/ag09-swarm/courses/E21/tests/verify-e21.mjs` → **PASS**（`149 checks passed, 0 failed`，覆盖 19 项完整度、K119–K129 精确匹配、45+45=90 分钟、GO 跨批次作用域独立复算、5 组退款边界与 `IF` 漏 `BEGIN...END` 告警行数独立复算、16 项复用素材相对路径存在性、师生隔离与 `lab/*.sql` 静态特征核对）。
  - 命令 2：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E21 --run-lesson-tests --no-report` → **PASS**（`已落盘=1/1 | PASS=1 WARN=0 FAIL=0 | K覆盖=11/175 | E21: PASS [P0=0, P1=0, 时长=90分]`）。
  - 未实测项（如实单列）：`lab/01`–`04` 脚本在真实机房 SQL Server / SSMS 实例中的原生 `Msg 137` 报错截图、三类自定义函数创建与实际执行计划对比属于**尚待机房验证**；阿里云百炼云端语音合成未调用。
- **下一步**｜已在蜂群消息板通知 `@qa-verifier-2` 进行 17 项独立技术与内容复核，并同步 `@coord-ops` 更新台账状态为“待审核”、向 `@coordinator` 汇报 E21 初稿完成与自检全绿。接手复核先打开 `./lesson.json`、`./interactions.json`、`./lab/` 与 `./student/`，以 `validate-all.mjs --lesson E21 --run-lesson-tests` 及独立复核通过为准。

