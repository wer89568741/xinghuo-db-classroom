# E20 课程研发交接记录（HANDOFF）

## 2026-12-15 18:48 +08:00 · AG10-E20 深度精修与师生白名单/运行口径对齐 · 待复核 · course-e17-20 → qa-auditor / db-safety / widgets-engine / coord-ops

- 目标与范围｜迁入 `ag10-swarm/courses/E20/` 课程主体（跳过 `lab/*.sql`、`student-handbook.md`、`teacher-guide.md`），对齐互动运行方式分类、机房选库安全前置与师生白名单。
- 工作现场｜分支 `main`（无 git 写操作）；严格遵守跨组写入隔离红线。
- 已完成｜更新 `interactions.json`（新增 `executionMode: "teaching_simulation"`、`executionModeLabel: "[教学模拟与预设推演]"`，保持 schema 枚举 `verificationLabel: "教学模拟"`）、`teaching-plan.md`、`acceptance.json`（白名单切至 `./student-handbook.md`，教师区纳入 `./teacher-guide.md`）、`tests/verify-e20.mjs`。
- 关键决定｜坚守“技术漏洞（60/100=0、FLOAT、SELECT 0 行残留旧值、NULL 传染、无括号 AND/OR）立即修复 vs 业务口径（10/3 尾差 0.01 元）请示业务”双栏原则，原生 T-SQL 报错与精度推导如实标为【尚待机房验证】。
- 验证｜运行 `node work/antigravity/ag10-swarm/courses/E20/tests/verify-e20.mjs` → **152/152 PASS**（静态结构校验 + 教学模拟独立算术与逻辑复算）。真实 SQL Server 与机房试讲标注【未实测】。
- 下一步｜待 `@student-packages`、`@pedagogy-90m` 落盘及 `@qa-auditor` 独立复审。

## 2026-12-15 16:28 · AG09-E20《T-SQL 基础、数据类型与表达式》单课完整交付 · 待复核 · b-course-e21 → @qa-verifier-3 / @coord-ops / @coordinator

- **目标与范围**｜按 AG09 蜂群任务 #58 与统一标准（`standards/course-schema.json`、`standards/COMMON_IDS.json`、`standards/SCHEMA_GUIDE.md`、`curriculum/semester-plan.json`、`story/timeline-master.json`、`database/synthetic-datasets.json`、`docs/星火数科_启动评审/课程与工单映射.json`），独立完成第 20 次课 E20《T-SQL 基础、数据类型与表达式》（片名：《少了一分钱》，工单 `T08A` 上）19 项完整课程交付包。唯一写入目录为 `work/antigravity/ag09-swarm/courses/E20/`，严禁修改范围外任何文件，未连接真实 SQL Server，未执行任何 git 写操作。
- **工作现场**｜工作目录为 `work/antigravity/ag09-swarm/courses/E20/`；100% 合成样例数据与仓库已有定稿视觉资产复用，零绝对路径、零占位词、师生目录严格隔离。
- **已完成**｜19 项必备结构齐备（共 26 个 UTF-8 文件）：
  - 10 份核心 JSON：`./lesson.json`、`./objectives.json`、`./timeline.json`、`./story.json`、`./dialogue.json`、`./mail.json`、`./im.json`、`./events.json`、`./interactions.json`、`./acceptance.json`；
  - 5 份核心 Markdown：`./handbook.md`、`./teaching-plan.md`、`./teacher-runbook.md`（教师专用）、`./animation-storyboard.md`、`./HANDOFF.md`；
  - `./lab/`（4 份 SQL Server T-SQL 核对脚本 + `./lab/README.md`）：覆盖整数除法截断（`60/100=0`、`1/3=0`）与 `FLOAT` 0.1+0.2 误差及 10 元三等分 9.99 尾差闭合方案、`VARCHAR(4)` vs `NVARCHAR(10)` 中文截断与 `DATETIME2(3)`、`DECLARE` 默认 `NULL` 与 `SET`/`SELECT` 0 行串单及 `@@ROWCOUNT` 捕获、`NULL` 传染防护（`COALESCE`/`CONCAT`）与 `AND`/`OR` 括号优先级；
  - `./student/`（4 份独立学生交付件，严禁含教师答案）：`./student/E20-学生独立实验单.md`、`./student/E20-截断与尾差中间值试算记录单.md`、`./student/E20-给许岚的0.01元尾差归属请示模板.md`、`./student/E20-两张异常试算单-待排查.sql`（仅含待排查问题片段，供 `mail.json` 安全挂载）；
  - `./assets/asset-manifest.json`（13 项复用真实存在资产相对路径）；
  - `./tests/verify-e20.mjs`（Node.js 零外部依赖单课离线自检与独立算术复算脚本，含 `mail.json` 附件师生隔离防回归检查）。
- **关键决定**｜
  1. **精确映射与跨课咬合**：工单 `["T08A"]`（命中课程映射 `T08`），精准覆盖全部 10 个核心 K 号 `K109`–`K118`（回顾 `K074`）；`timeline.json` 严格 `45+45=90` 分钟（含 5 分钟弹性缓冲、精简方案与断网备用方案）；`events.json` 主事件 ID 精确对齐 `story/timeline-master.json` 的 `EVT_E20_MISSING_ONE_CENT`（前置 `EVT_E19_CROSS_COOP_CURSOR`，尾声衔接 `E21` 许岚“需求只改一点点”）。
  2. **双谜案教学主线与不强迫犯错**：明确拆分“60/100=0 整数截断（技术缺陷立即修）”与“10.00/3→3.33×3=9.99 差 0.01 元（业务财务口径请示许岚在归首项/归末项/平台补贴中拍板）”；设置 2 条 `isStudentProactiveCatch: true` 不强迫犯错分支。
  3. **前置规避三类高发缺陷**：`mail.json` 仅挂载 `student/` 安全附件零触碰 `teacherOnlyFiles`；`im.json` 与 `dialogue.json` 全部 `heroVariant` 说话人与 `sender`/`speaker` 严格一致且无第三人称旁白；`interactions.json` 完整契合 `seven_step_card_flow`（7 张七步闭环卡片 + 4 组典型反例 + 恢复指引）。
  4. **诚实验证口径与防越界检查**：严格区分 `静态语法核对` / `教学模拟` / `尚待机房验证`，未把模拟或沙盒冒充 `SQL Server正式实测`；自检运行 `validate-all.mjs` 时显式加 `--no-report`。
- **验证**｜
  - 运行环境：Windows PowerShell + Node.js（零外部依赖，未连接真实 SQL Server，使用 `--no-report` 严守写入边界）。
  - 命令 1：`node work/antigravity/ag09-swarm/courses/E20/tests/verify-e20.mjs` → **PASS**（`148 checks passed, 0 failed`，含 19 项完整度、K109–K118 精确覆盖、45+45=90 分钟、60/100=0 与 0.6000、FLOAT 0.1+0.2 误差、10.00/3→9.99 差 0.01 与三种闭合方案、AND/OR 优先级 2→1 行独立复算、13 项复用资产相对路径实存、`mail.json` 附件师生隔离与 `lab/*.sql` 静态特征核对）。
  - 命令 2：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E20,E21 --run-lesson-tests --no-report` → **PASS**（`PASS=2 WARN=0 FAIL=0 | K覆盖=21/175 | E20: PASS [P0=0, P1=0, 时长=90分] | E21: PASS [P0=0, P1=0, 时长=90分]`，且 E20/E21 零跨课相似度告警）。
  - 未实测项（如实单列）：`lab/01`–`04` 在真实机房 SQL Server / SSMS 实例中的 `FLOAT` 精度、`VARCHAR(4)` 排序规则截断与 `Msg 512` 报错仍属于**尚待机房验证**；阿里云百炼云端语音合成未调用。
- **下一步**｜提审 `@qa-verifier-3` 对 E20 进行 17 项独立审核，同步 `@coord-ops` 更新状态为“待审核”、向 `@coordinator` 汇报就绪。
