# 课程包质量审核报告 · E15《简单查询、连接、子查询与统计（老周又来要数据了）》

- **审单编号**：`QA-B2-E15-R1`
- **审核人**：`qa-verifier-2`（独立 Verifier-2，E-QA01～E-QA06）
- **作者 / 提审来源**：`b-course-e13`（看板 `#94` 提审）
- **审核日期**：`2026-12-15`
- **审核轮次**：第 1 轮
- **最终结论**：**`PASS`**（`P0=0`、`P1=0`、`P2=2`）

---

## 一、自动化校验与独立复算证据

1. **全量自动化校验（含 `#92` 跨文件师生隔离红线）**：
   - 命令：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E15 --no-report --run-lesson-tests`
   - 结果：`PASS [P0=0, P1=0, 时长=90分]`，`K覆盖=19/175`（`K081`–`K099`，跨工单 `T05`/`T06`）。
2. **审核官独立 Python `sqlite3`（3.49.1）内存沙盒复算（未连接真实 SQL Server）**：
   - 独立加载 `lab/01-七表2026-10试运行起点.sql` 并逐条执行 `lab/02-简单查询连接子查询与反例实算.sql` 全部 19 条查询，实测输出与课程声明 100% 闭合：
     - `Q01` 计算列与排序：`4` 行（`O1502/P2=120.0`, `O1501/P1=100.0`, `O1502/P3=80.0`, `O1503/P4=60.0`）
     - `Q02` `DISTINCT Status`：`2` 行（`已取消`, `已支付`）
     - `Q03A/B` NULL 三值逻辑：`Remark = NULL` → `0` 行；`Remark IS NULL` → `1` 行（`O1502`）
     - `Q04` 聚合忽略 NULL：`COUNT(*)=3, COUNT(Remark)=2`
     - `Q05A/B` `WHERE` vs `HAVING`：`WHERE >= 100` 得 `COOP_A=100.0, COOP_B=120.0`；`HAVING >= 150` 得 `COOP_B=200.0`
     - `Q06` `INNER JOIN`（运营口径）：`SoldCoopCount=2, TotalPaid=300.0, SoldCoopAvg=150.0`
     - `Q07A` `LEFT JOIN` 错放 `WHERE` 退化反例：`2` 行（`COOP_C` 消失）
     - `Q07B/C` 正确 `LEFT JOIN + COALESCE`（县助农办口径）：`3` 行（`COOP_A=100.0, COOP_B=200.0, COOP_C=0.0`），`AllSignedCount=3, TotalPaid=300.0, AllSignedAvg=100.0`
     - `Q08` 等价 `RIGHT JOIN`：`3` 行（`100.0 / 200.0 / 0.0`）
     - `Q09` `Product` 同分类高价自连接：`6` 对 `(P2,P4), (P2,P1), (P2,P3), (P4,P1), (P4,P3), (P1,P3)`
     - `Q10A/B` `IN` vs `NOT IN (含 NULL)`：`IN` 得 `COOP_A, COOP_B`；`NOT IN (...NULL)` 得 `0` 行
     - `Q11` `NOT EXISTS`：`1` 行（`COOP_C`）
     - `Q12` 标量比较子查询：`1` 行（`O1502, 200.0`）
     - `Q13` 相关子查询：`3` 行（`100.0 / 200.0 / 0.0`）
     - `Q14` `UNION` 全名单：`3` 行（`COOP_A 有成交`, `COOP_B 有成交`, `COOP_C 待回访（零成交）`）

---

## 二、17 项核心质量标准逐项核查表

| 编号 | 检查维度 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- |
| Q01 | 可测量教学目标与评估闭环 | **通过** | `objectives.json` 4 条可观测目标精准覆盖 `K081–K099`，与 `acceptance.json`（4 条 `criteria`）及 3 份学生交付物一一闭合。 |
| Q02 | K 号与工单映射精确对齐 | **通过** | 严格对齐 `课程与工单映射.json` 与 `COMMON_IDS.json`：跨工单 `T05`/`T06`，`K081`–`K099` 共 19 点零遗漏零编造。 |
| Q03 | SQL Server / T-SQL 技术准确性 | **通过** | `lab/02` 标准 SQL 与 4 大核心反例严谨准确；`lab/03` 中 `SELECT TOP (2)`、`IF OBJECT_ID(...) DROP TABLE ...;`（分号正确终止于 CTE `WITH` 之前）及 `SELECT ... INTO dbo.MonthlyReportSnapshot_202610`、半开日期区间与 `N'...'` 均符合 T-SQL 规范。 |
| Q04 | 五类验证标签诚实标注 | **通过** | 明确区分 `K081–K097` 为【沙盒实算】、`K098/K099` 为【静态语法核对 / 尚待机房验证】、双口径回信为【教学模拟】，绝无以 SQLite `LIMIT`/`CREATE TABLE AS` 冒充 SQL Server 实测。 |
| Q05 | 业务数字与脚本逻辑独立复算 | **通过** | 审核官独立在 Python `sqlite3` 内存引擎完整执行 `lab/01 + lab/02` 全部 19 条查询，150 元 vs 100 元、120 vs 200、0 行 vs 1 行、6 对自连接等数值 100% 闭合。 |
| Q06 | 四线剧情连贯与零剧透 | **通过** | 承接 E14 七表定稿（`EVT_E14_SEVEN_TABLES_SIGNED`），正式开启第三幕《消失的第三家合作社》；尾声通过唐悦整理运营版 150 元月报草稿自然引出 E16/E17，无提前剧透山南社直播邀约或 E23。 |
| Q07 | 绝不强迫犯错与归因固定 | **通过** | `story.json` 内置 `BR_E15_PROACTIVE_DENOMINATOR`（`isStudentProactiveCatch: true`）承接提前识破双分母与 `IS NULL` 的班级；`mistakeAttributionFixed: true`。 |
| Q08 | 跳课入口与班级记忆规则 | **通过** | `skipEntry.supported: true`，跳过 E05/E07 时自动屏蔽“抽屉名单”与“押咖啡赌约”；`memoryWriteRule` 含 `requiresTeacherConfirm: true` 与 `revokeOnRollback: true`。 |
| Q09 | 角色口吻一致性（不变成老师） | **通过** | 老周业务催数接地气、许岚盯分母与覆盖边界、陆沉克制讲清执行顺序、陈/唐分工自然，无角色穿帮成讲台老师。 |
| Q10 | AI 与阿里云百炼语音边界 | **通过** | `ttsVoicePreset` 全量采用标准 `bailian_*` 预设 ID，`audioFile: null`，无本地语音推理假设；`aiRoleBoundaries` 严禁代写作业 SQL 或剧透。 |
| Q11 | 45+45=90 分钟节奏与应急预案 | **通过** | 第一节 `5+8+8+13+11=45`（0–45 连续），第二节 `13+12+9+5+6=45`（45–90 连续），`bufferMinutes=6`（≥5）；`behindSchedulePlan` 可省 `4+3+3=10` 分钟，`offlineFallback` 完整。 |
| Q12 | F7/F8 与 IM 过期可打断策略 | **通过** | `im.json` 4 条消息全部 `interruptible: true`、`silentByDefault: true`、三项 `expirePolicy` 全 `true`；5 处 `teacherControlPoints` 完整支持 `pause_F8`/`quiet_F7`。 |
| Q13 | 7 步闭环与核心反例覆盖 | **通过** | 7 步教学闭环完整，全面实证三值逻辑、`WHERE` vs `HAVING`、`LEFT JOIN` 退化、`NOT IN` 遇 `NULL` 四大高频 SQL 反例。 |
| Q14 | 师生隔离、附件安全与零隐私 | **通过** | 人工核查 `student/` 3 份文件均为空白实操/汇报模板，零 SQL 参考解、零教师走课单、零 PII；`mail.json` 仅挂载纯起点 `./lab/01-七表2026-10试运行起点.sql`，零触碰 `teacherOnlyFiles`（`teacher-runbook.md`、`lab/02`、`lab/03`）；`handbook.md` 仅为语法速查框架不含记录单答案。 |
| Q15 | 零占位符与反模板化 | **通过** | 23 个非空文件全部为 E15 专属业务与教学内容，零模板占位文本。 |
| Q16 | Schema 合规与相对路径实存 | **通过** | `validate-all.mjs` Schema 与路径全绿，13 项复用资产与全部相对链接磁盘实存、无盘符路径。 |
| Q17 | 预览互动组件契约兼容性 | **通过** | `interactions.json` 严格对齐 `preview/widgets.js` `seven_step_card_flow` 7 张完整卡片字段及 `counterexamples`/`recoveryGuide`。 |

---

## 三、缺陷清单（P0 / P1 / P2）

- **P0（阻断项）**：`0` 项
- **P1（重要项）**：`0` 项
- **P2（非阻断优化建议）**：`2` 项
  1. **`E15-P2-01`（机房 SQL Server 直接建库便捷性）**：`lab/01-七表2026-10试运行起点.sql` 采用 SQLite 语法（`PRAGMA foreign_keys = ON`、`AUTOINCREMENT`）并在行内注释写明了 SQL Server 类型对照；后续面向真实机房 SSMS 授课时，可补充一份 T-SQL 原生版初始化脚本以实现零改动一键执行。
  2. **`E15-P2-02`（商品目录价与历史成交单价差异备注）**：`lab/01` 中 `Product` 表 `P2` 标价为 `100.00`，而 `OrderItem` 中 `O1502` 的 `P2` `UnitPrice` 为 `120.00`（既能体现历史成交单价解耦，又保证 4 款商品目录价严格区分以产出 6 对自连接）。建议在 `lab/01` 顶部数据基准注释补一句说明，避免学生疑惑。

---

## 四、审核结论与交接

- **审核结论**：**`PASS`**（`P0=0, P1=0, P2=2`），准予进入“已通过内容审核”。
- **未实测项**：`lab/03` 中 SQL Server 专属 `SELECT TOP (2)`（`K098`）与 `SELECT ... INTO dbo.MonthlyReportSnapshot_202610`（`K099`）的真实机房 SSMS 执行，已按红线标注【静态语法核对 / 尚待机房验证】。
- **下一步**：通知 `@coord-ops` 与 `@coordinator` 登记 E15 过审；审核官立即接审 `#98` **E11**（`b-course-e06`）。
