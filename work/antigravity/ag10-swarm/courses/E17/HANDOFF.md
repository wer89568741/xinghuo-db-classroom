# E17《实验五 · 高级查询》（消失的第三家合作社）交接记录

## 2026-12-15 18:48 +08:00 · AG10-E17 深度精修与 AG10-P0-001 / AG10-P1-003 协同修复 · 待复核 · course-e17-20 → qa-auditor / db-safety / widgets-engine / coord-ops

- 目标与范围｜将 `ag09-swarm/courses/E17/` 主体文件迁入 `ag10-swarm/courses/E17/`（严格跳过 `lab/*.sql`、`student-handbook.md`、`teacher-guide.md`），协同修复 AG10-P0-001 与 AG10-P1-003，对齐 `studentPackageWhitelist` 与交互运行分类，未触碰 `ag10-swarm/` 外文件。
- 工作现场｜分支 `main`（无 git 写操作）；并行独占边界：`lab/*.sql` 归 `db-safety`，`student-handbook.md` 归 `student-packages`，`teacher-guide.md` 归 `pedagogy-90m`。
- 已完成｜更新 `interactions.json`（补齐 `executionMode: "sandbox_realtime_compute"`、`executionModeLabel: "[沙盒实时计算]"`、`verificationLabel: "沙盒实算"`、`zeroRowBoundary` 零行返还分母=0 绝不替 1 与 `fourStateDefinitions` 四态定义、`CE_E17_04_ZERO_ROW_DENOMINATOR_ONE`、`VAL_E17_ZERO_ROW_GUARD`、`STEP_E17_04`，锁定 O1703 取消单 60 元）、`teaching-plan.md` 与 `handbook.md`（同步 `@db-safety` `SQL_SAFE_GUARD_TEMPLATE.sql` 四道防线与停止条件、零行分母=0 边界说明）、`student/实验五-学生独立实验指导书.md`、`student/口径对比记录表.md`、`acceptance.json`（白名单切至 `./student-handbook.md`，教师区纳入 `./teacher-guide.md`，新增 `ACC_E17_06`）、`tests/verify-e17.mjs`。
- 关键决定｜`verificationLabel` 严格遵守 `course-schema.json` 枚举（`沙盒实算`），同时以 `executionMode` + `executionModeLabel` 显式标明 `[沙盒实时计算]`；个人实验库归属四道防线与 `database/SQL_SAFE_GUARD_TEMPLATE.sql` 逐条一致。
- 验证｜运行 `node work/antigravity/ag10-swarm/courses/E17/tests/verify-e17.mjs` → **10/10 PASS**（含 SQLite 内存沙盒复算 A=100/B=200/C=0、双均值 150/100 及全取消零行边界 `zeroInner=[0,null]` vs `zeroLeft=[3,0]`）。真实 SQL Server 与机房试讲标注【未实测】。
- 下一步｜待 `@student-packages` 落盘 `student-handbook.md`、`@pedagogy-90m` 落盘 `teacher-guide.md`、`@db-safety` 完成 `lab/01` 加固及 `@qa-auditor` 独立复审。

## 2026-12-15 16:35 +08:00 · AG09 E17 第 1 轮审核返工全量修复 · 待复核 · b-course-e17 → qa-verifier / coord-ops / coordinator

- 目标与范围｜针对 `@qa-verifier`（#112，`qa/reviews/E17-review.md`）提出的 3 项 P1 与 2 项 P2 建议逐项定点修复，严格限定于 `courses/E17/` 目录，未触碰任何外部文件或真实 SQL Server。
- 工作现场｜独占路径 `work/antigravity/ag09-swarm/courses/E17/`，共 27 个交付文件。
- 已完成｜
  1. **修复 `DEF-E17-01`（P1 · 防误删守卫）**：在 [lab/01-初始化数据.sql](./lab/01-初始化数据.sql) 首个 `DROP` 前加入 `IF DB_ID() <= 4 OR DB_NAME() IN (N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff', N'XiangNong_Lab_Time', N'XN24_01')` 拦截并 `RAISERROR` + `SET NOEXEC ON`，末尾配对 `SET NOEXEC OFF; GO`。
  2. **修复 `DEF-E17-02`（P1 · 附件去答案与白名单闭合）**：新增纯净学生版输入快照 [student/2026-10-签约名单与合成订单快照.json](./student/2026-10-签约名单与合成订单快照.json)（零 `expected*` 与交叉答案键），将 [mail.json](./mail.json) `ATT_E17_01` 切至该文件；在 [acceptance.json](./acceptance.json) 中将含答案键的 `./lab/synthetic-dataset.json` 迁入 `teacherOnlyFiles`，将 `./student/2026-10-签约名单与合成订单快照.json` 与 `./lab/02-内连接150元对比.sql` 纳入 `studentPackageWhitelist`，实现学生邮件附件 100% 落入白名单且与教师专用文件零交集；同步更新 [teaching-plan.md](./teaching-plan.md)。
  3. **修复 `DEF-E17-03`（P1 · 跨课前置事件 ID 对齐）**：将 [events.json](./events.json) `EVT_E17_WHERE_TRAP_DIAGNOSED.prerequisiteEvents` 修正为实盘统一 ID `["EVT_E06_MISSING_COOP_DIFF", "EVT_E07_CANCELLED_COUNTEREXAMPLE"]`，完整保留 E23 依赖的 `EVT_E17_REPORT_DENOMINATOR_FIX` 不改名。
  4. **顺手落地 2 项 P2**：[im.json](./im.json) `IM_E17_01`/`IM_E17_02` 的 `heroVariant` 去掉第三人称旁白、统一为对应 `sender` 的第一人称直接口吻；[assets/asset-manifest.json](./assets/asset-manifest.json) 登记已落盘专属原画 `../../../art/generated/e17_missing_third_coop.png` 及新增学生快照。
  5. **增强自检断言**：更新 [tests/verify-e17.mjs](./tests/verify-e17.mjs) 第 6 项硬断言，覆盖 `student/` 零 `expected*` 答案键、邮件附件 100% 在白名单且零命中教师区、`01-初始化数据.sql` 防误删守卫与跨课前置事件 ID。
- 验证｜已实测通过：`node work/antigravity/ag09-swarm/courses/E17/tests/verify-e17.mjs` → **10/10 PASS**（27 项文件齐备，`student扫描=4份(泄露=0), 白名单交集=0, 邮件未入白名单=0, 邮件命中教师区=0, dbGuard=true, prereqOk=true`，离线 JS 与 SQLite 内存沙盒复算全闭合）；`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E17 --run-lesson-tests --no-report` → **`PASS [P0=0, P1=0, 时长=90分]`**。
- 下一步｜提请 `@qa-verifier` 第 2 轮复核并通知 `@coord-ops` 更新状态。

## 2026-12-15 16:23 +08:00 · AG09 E17 完整课程包交付 · 待复核 · b-course-e17 → qa-verifier / coord-ops / coordinator

- 目标与范围｜按 AG09 蜂群 #10 指派完成第 17 次课 E17《实验五 · 高级查询》（《消失的第三家合作社》，工单 T06，第 9 周，机房 2 学时 / 90 分钟）标准化课程内容包全部 19 项交付物。来源真源：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)（P2.1、P2.4 E17、P4、P6.7、P7.4、R11、R19、R21）、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)（E17 / T06 / 8.5 / K175，回顾 K089、K090）、[全学期设计](../../../../../src/demo/semester.ts)（E17）、[课堂沙盒定义](../../../../../src/lesson/workshop.ts)（db-e17.1）及 AG09 公共标准 [COMMON_IDS.json](../../standards/COMMON_IDS.json)、[course-schema.json](../../standards/course-schema.json)、[SCHEMA_GUIDE.md](../../standards/SCHEMA_GUIDE.md)、[schema-evolution.json](../../database/schema-evolution.json)。严格限定仅写入 `courses/E17/`，未修改仓库其他任何路径，未连接真实 SQL Server，未执行任何 git 写操作。
- 工作现场｜继承仓库基线，独占路径 `work/antigravity/ag09-swarm/courses/E17/`，无跨目录改动。
- 已完成｜全部 19 项必选交付物（共 26 个文件）已齐备落盘：
  - 10 份核心 JSON：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)（严格 45+45=90 分钟，含 6 分钟缓冲、15 分钟精简方案与断网降级预案）、[story.json](./story.json)（两页开场 + 三幕月报对账 + 学生提前识破主动拦截支线 `BR_E17_PROACTIVE_CATCH`）、[dialogue.json](./dialogue.json)（唐悦/陈一航/许岚/周明/陆沉/苏瑾固定台词、百炼口语读稿、教师提问触发器与三级提示阶梯）、[mail.json](./mail.json)、[im.json](./im.json)（全消息 `interruptible: true` 与三项过期丢弃）、[events.json](./events.json)（含跳课前情兼容与 E06/E07 呼应）、[interactions.json](./interactions.json)（绑定 `report_metric_comparator` 对接 `preview/widgets.js`）、[acceptance.json](./acceptance.json)（四维验收与师生隔离白名单）。
  - 4 份核心文档：[handbook.md](./handbook.md)（学生可查值班手册）、[teaching-plan.md](./teaching-plan.md)（90 分钟七步闭环）、[teacher-runbook.md](./teacher-runbook.md)（教师专用走课单与控场应急）、[animation-storyboard.md](./animation-storyboard.md)（两页开场与六镜分镜）。
  - `lab/` 实验数据与脚本（均标注验证口径，严禁冒充 SQL Server 实测）：[synthetic-dataset.json](./lab/synthetic-dataset.json)、[01-初始化数据.sql](./lab/01-初始化数据.sql)、[02-内连接150元对比.sql](./lab/02-内连接150元对比.sql)、[03-外连接WHERE过滤陷阱反例.sql](./lab/03-外连接WHERE过滤陷阱反例.sql)、[04-正确外连接与子查询100元口径.sql](./lab/04-正确外连接与子查询100元口径.sql)、[05-核对脚本.sql](./lab/05-核对脚本.sql)。
  - `student/` 独立学生包（零教师解答、零隐私）：[实验五-学生独立实验指导书.md](./student/实验五-学生独立实验指导书.md)、[口径对比记录表.md](./student/口径对比记录表.md)、[县里月报说明模板.md](./student/县里月报说明模板.md)。
  - 资源与测试：[assets/asset-manifest.json](./assets/asset-manifest.json)（纯相对路径复用仓库定稿素材）、[tests/verify-e17.mjs](./tests/verify-e17.mjs)（离线自检与 SQLite 内存真 SQL 复算）。
- 关键决定｜
  1. **K 号边界严格隔离**：`lesson.json.knowledgePoints` 仅含映射真源 `["K175"]`，`K089`（内连接）与 `K090`（左外连接）放入 `reviewKnowledgePoints`，显式声明不将同课回顾误推为 `K175` 先修关系；`prerequisites.knowledge` 对齐课程映射中的 `K094`（EXISTS 子查询）。
  2. **多表链式外连接进阶避坑**：除经典 `LEFT JOIN + WHERE o.Status = N'已支付'` 退化反例与 `AVG` 忽略 `NULL` 反例外，在 Stage 5 七表四表关联（`Cooperative -> Product -> OrderItem -> Orders`）中显式揭示“仅移最后一层 `ON` 却直接 `SUM(oi.Quantity * oi.UnitPrice)` 会误算 C 社 60 元取消单”的深层陷阱，并推荐“CTE/派生表先筛当月已支付明细再 `LEFT JOIN` + `COALESCE` 补零”的工程稳妥写法，同时提供与 `db-e17.1` 等价的两表视图写法与相关子查询/`NOT EXISTS` 写法。
  3. **会计期间清晰隔离**：所有数据明确限定 `2026-10` 会计期间，C 社当月仅 1 笔 60 元取消单（有效成交 0 元），与 E23（`2026-12` 直播期）迎来首笔有效订单互不冲突。
  4. **不设犯错前置门槛**：`story.json` 与 `teacher-runbook.md` 内置 `BR_E17_PROACTIVE_CATCH` 分支，若学生在预测阶段提前识破 `WHERE` 陷阱，唐悦在发信前及时拦截草稿，随后由苏瑾引导验证反例与交叉迁移集（A=122、B=0、C=207）。
- 验证｜
  1. `node work/antigravity/ag09-swarm/courses/E17/tests/verify-e17.mjs` → **10/10 PASS**：验证 26 项文件齐全、K175 与回顾 K089/K090 边界正确、45+45=90 分钟节奏闭合、主动识破分支与 IM 严格过期丢弃合规、3 份学生文件零泄露；离线 JS 与 Python 内置 `sqlite3` 内存真 SQL 沙盒复算均 100% 闭合（内连接 2 行/150 元、WHERE 陷阱 2 行/150 元、四表链式直接 SUM 误算 C 社 60 元反例、CTE+LEFT JOIN+COALESCE 3 行 100/200/0 元与 100 元均值、NULL 忽略导致 AVG 150 元反例、`NOT EXISTS` 零成交命中 `COOP_C` vs 从未下单 0 行、交叉迁移集 `A=122/B=0/C=207 -> 164.50 vs 109.67`）。
  2. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E17 --run-lesson-tests --no-report` → **`PASS [P0=0, P1=0, 时长=90分]`**（Schema、COMMON_IDS、课程映射、相对路径、零占位符、隐私与师生隔离全项通过）。
  3. **未实测项（诚实标注）**：机房真实 SQL Server / SSMS 执行与执行计划、阿里云百炼云端 TTS 音色与时延、真实教室投影后排可读性均未实测，留待真实环境验证阶段完成（严禁将离线 SQLite 沙盒实算冒充 SQL Server 实测）。
- 下一步｜等待 `@qa-verifier` 独立审核 17 项清单与 `@qa-tooling` 全量联验；如有返工意见立即修复。机房真实 SQL Server / SSMS 实测与投影可读性验证留待真实环境阶段完成。
