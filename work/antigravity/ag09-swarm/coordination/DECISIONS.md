# AG09 蜂群核心工程决策日志（DECISIONS）

> 本文档记录 AG09 蜂群启动阶段已确立且全体成员必须严格遵守的工程、数据、课程与质量决策。如有变更，须经 `@coordinator` 确认后由 `coord-ops` 追加记录。

---

## D-001 · AG09 独占目录隔离与零破坏原则

- **状态**：已拍板生效（2026-12-15）
- **决策内容**：AG09 全蜂群所有产出严格限定在 `work/antigravity/ag09-swarm/` 下，按成员划分互不重叠的独占子目录。任何成员均严禁修改仓库主线代码与共享文档（包括但不限于 `src/`、`public/`、`server/`、`docs/`、`ai/`、`work/antigravity/ag06/`、`work/antigravity/ag07-living-office/`、`work/antigravity/ag08-transition/`、`work/ag06-opening/`、`work/courseware/`），严禁执行 `git commit`、`git push`、`git checkout`、`git reset`。
- **原因**：仓库当前存在多组未提交/未跟踪成果（AG06/AG07/AG08 及 PRD 本地改动），必须避免覆盖或污染既有交付物，确保 AG09 成果可独立审查、独立预览、再按计划正式合入。

## D-002 · 继承 Workspace 只读共享既有未跟踪成果

- **状态**：已拍板生效（2026-12-15）
- **决策内容**：蜂群成员采用 `inherit` 工作区模式，允许直接只读查阅 `public/e24/`、`work/antigravity/ag06/`、`work/antigravity/ag07-living-office/`、`work/antigravity/ag08-transition/`、`work/ag06-opening/` 等未跟踪目录中的接口与视觉资产，但严格禁止向这些目录写入任何文件。
- **原因**：既能与 AG06/AG07/AG08 保持接口与美术资产一致，又避免重复造轮子（如不重复制作 Q 版通用动作库、过肩转场和 Win11 虚拟桌面）。

## D-003 · 严禁连接真实 SQL Server 与保护本机五库

- **状态**：已拍板生效（红线）（2026-12-15）
- **决策内容**：AG09 全部成员严禁连接、查询、写入、备份、还原或重置本机任何真实 SQL Server 实例与数据库，特别严禁触碰以下五个受保护数据库：`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`；严禁运行仓库中任何既有建库/删库/备份/恢复回归脚本。
- **原因**：保护教师本机与试讲演练环境数据安全，避免破坏明日机房试讲依赖的真实库现场。

## D-004 · 第 24 课（E24）对齐四表 `XiangNong_Lab` 与不覆写 AG06 约定

- **状态**：已拍板生效（2026-12-15）
- **决策内容**：全学期数据库演进在 Stage 4–5（E13–E23）按 PRD 规范化升级至七表；而在 Stage 6（E24《数据库维护与安全管理》）严格遵循教师最新试讲要求，对齐 `XiangNong_Lab` 四表手册版本（`Product`、`Customer`、`Orders`、`OrderItem`）。AG09 对 E24 仅负责整理标准接口、衔接说明与独立复核，绝不覆写 AG06 与 `public/e24/` 已有实现，也不擅自将 E24 改回七表。
- **原因**：尊重教师最新机房试讲口径与 AG06 既有成果，保持阶段衔接透明且不产生口径冲突。

## D-005 · 五类验证口径严格区分（严禁沙盒冒充实测）

- **状态**：已拍板生效（红线）（2026-12-15）
- **决策内容**：所有 SQL 脚本、实验数据、算术结果与性能说明必须明确标注以下五类验证口径之一：
  1. `静态语法核对`（按 SQL Server 官方 T-SQL 规范做静态审查）
  2. `沙盒实算`（通过离线 Python / SQLite / sql.js 实际计算并验证数据闭合）
  3. `教学模拟`（如台账冲突回放、并发时序步进器、查询计划教学示意）
  4. `SQL Server正式实测`（仅当真实 SQL Server 环境实际运行并留存证据时方可使用，AG09 离线阶段不得擅标）
  5. `尚待机房验证`（需留待真实机房 SSMS/SQL Server 实测确认的项，如 GO 批次、真实锁阻塞与死锁、备份链与权限切换）
- **原因**：贯彻 `AGENTS.md` 与 `PRD v1.3` 的实事求是原则，杜绝将 SQLite 沙盒行为误报为 SQL Server 实测结论。

## D-006 · 24 课统一课程内容包格式与师生严格隔离

- **状态**：已拍板生效（2026-12-15）
- **决策内容**：每门课统一落盘于 `courses/E##/`，严格遵循 `standards/course-schema.json` 与 `standards/COMMON_IDS.json`，包含 10 个核心 JSON（`lesson.json`、`objectives.json`、`timeline.json`、`story.json`、`dialogue.json`、`mail.json`、`im.json`、`events.json`、`interactions.json`、`acceptance.json`）、4 个核心 Markdown（`handbook.md`、`teaching-plan.md`、`teacher-runbook.md`、`animation-storyboard.md`）及 `lab/`、`student/`、`assets/`、`tests/`、`HANDOFF.md`。
  - **师生隔离红线**：`student/` 目录下严禁出现教师走课单、完整参考解、评分标准或任何真实学生隐私/密钥。
  - **反占位符红线**：严禁出现任何未填待办占位标记、空壳敷衍段落及跨课机械复制模板。
  - **路径与编码红线**：全库统一 UTF-8 中文与相对路径，严禁出现任何本地盘符绝对路径。

## D-007 · 剧情、教学与语音边界不可混淆

- **状态**：已拍板生效（2026-12-15）
- **决策内容**：
  1. 严禁强迫学生犯错：若学生提前发现风险（如 E02 覆盖、E09 绕过前端、E17 漏掉 C 社、E23 最后一箱超卖），剧情分支必须允许提前拦截/彩排解决。
  2. E23 陆工在岗协助；E24 陆工休假仅电话，同事按手册独立接班。
  3. 课程映射唯一真源为 `docs/星火数科_启动评审/课程与工单映射.json`（24 课 / 48 学时 / 理论 38 实验 10 / 建议场地 8 教室 16 机房 / 10 工单 / 175 个 K 号）；E17 中 K175 为综合任务，K089/K090 为同课回顾而非先修推导。
  4. 语音仅规划阿里云百炼 TTS + 离线音频/纯字幕降级方案，AG09 阶段不调用付费云服务；AI 角色严禁代跑 SQL、改库、打分或剧透未发生事件。

## D-008 · 离线零依赖预览器与独立双轨 QA 机制

- **状态**：已拍板生效（2026-12-15）
- **决策内容**：
  - `preview/` 采用零外部依赖原生 HTML5 + ES Modules + CSS3 + Node.js 内置模块静态服务（默认端口 4290），离线可直接运行并消费课程 JSON。
  - 质量保障采用双轨独立验证：`qa-tooling` 负责自动化脚本扫描与冒烟测试，`qa-verifier` 负责 17 项独立人工/语义/算术审核；`qa-verifier` 严禁代改作者文件，发现缺陷一律打回原负责人返工并复核。
