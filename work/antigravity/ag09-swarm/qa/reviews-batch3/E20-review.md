# 课程包质量审核报告 · E20《T-SQL 基础、数据类型与表达式》（第 1 轮）

- **审核对象**：`work/antigravity/ag09-swarm/courses/E20/`（第 20 集《少了一分钱》· 工单 `T08A` 上）
- **开发作者**：`b-course-e21`（`#103` 提审）
- **独立审核官**：`qa-verifier-3`（Verifier-3，覆盖 E-QA01～E-QA06）
- **审核轮次**：第 1 轮
- **审核日期**：2026-12-15
- **最终结论**：**`PASS`**（`P0=0`、`P1=0`、`P2=3`）

---

## 一、自动化校验与独立核验命令实录

| 序号 | 命令 / 检查项 | 运行环境 | 实际结果 | 备注 |
|---|---|---|---|---|
| 1 | `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E20 --no-report --run-lesson-tests` | Windows PowerShell + Node.js（未连真实 SQL Server） | **PASS**（`PASS=1 WARN=0 FAIL=0`, `P0=0, P1=0`, `时长=90分`, `K覆盖=10/175`） | 含 `verify-e20.mjs`（148 项）及 `#92` 跨文件邮件附件隔离红线全通 |
| 2 | 独立 Python `Decimal` / IEEE-754 浮点 / 逻辑优先级复算 | Python 3 UTF-8 离线 | **PASS** | `60//100=0`、`1//3=0`、`Decimal(60)/Decimal(100)=0.6`、`0.1+0.2==0.3` 为 `False`（`0.30000000000000004`）、`10.00/3→3.33×3=9.99`（差 `0.01`）、方案 A/B/C 均闭合 `10.00`；`OR...AND` 无括号 2 行 vs 加括号 1 行（`O202`）闭合 |
| 3 | 跨文件相对路径、Markdown 链接与 `assets/asset-manifest.json` 实存检查 | Python 3 离线扫描 | **PASS** | `0` 条断链，`13/13` 复用视觉资产实存 |
| 4 | `docs/星火数科_启动评审/课程与工单映射.json` 与 `story/timeline-master.json` 对账 | 人工 + Python 核对 | **PASS** | Session 20（第 12 周、理论、工单 `08`、`5.1–5.3`、`6.1/6.2`、`K109`–`K118`）与 `EVT_E20_MISSING_ONE_CENT`（前置 `EVT_E19_CROSS_COOP_CURSOR`）完全一致 |
| 5 | 真实 SQL Server / SSMS 实例执行 | **未执行（严禁连接）** | **未实测（合规）** | 课程全部 T-SQL 脚本与学生材料均如实标注「静态语法核对 / 教学模拟 / 尚待机房验证」 |

---

## 二、17 项标准逐项核查（Q01–Q17）

| 编号 | 核查项 | 结论 | 独立审核证据 |
|---|---|---|---|
| **Q01** | 课程结构与 Schema 完整性 | **PASS** | 19 项必备结构齐备（共 26 个 UTF-8 文件：10 JSON + 5 MD + `lab/` 5 文件 + `student/` 4 文件 + `assets/asset-manifest.json` + `tests/verify-e20.mjs`）。 |
| **Q02** | 课次/工单/K 号精确匹配 | **PASS** | `lesson.json` 精确覆盖 `K109`–`K118`（10 点，回顾 `K074`）、工单 `T08A`、第 12 周、机房 90 分钟，与课程映射 Session 20 完全一致，无缺漏无编造。 |
| **Q03** | 45+45=90 分钟节奏与弹性缓冲 | **PASS** | 第一节 `6+8+16+15=45` 分（0–45），第二节 `12+15+7+6+5=45` 分（45–90）；`bufferMinutes=5`（`SEG_E20_09`）；`behindSchedulePlan` 精简 `5+4+4=13` 分与 `timeSavedMinutes=13` 精确吻合；具备 `offlineFallback` 与 3 处 `teacherControlPoints`（含 `F7/F8`）。 |
| **Q04** | SQL Server 2019+ 技术正确性 | **PASS** | 逐行核对 `lab/01`–`04`：① `60/100=0`、`1/3=0`、`DECIMAL(10,4)`/`DECIMAL(10,6)` 标度精度正确；② `FLOAT 0.1+0.2` 对比 `DECIMAL(10,2)` 准确；③ `VARCHAR(4)` 中文截断（明确标注排序规则差异）与 `DATETIME` `.999` 进位至次日 vs `DATETIME2(3)` 准确；④ `DECLARE` 默认 `NULL`、`SET` vs `SELECT` 0 行保留旧值/多行 `Msg 512` 准确，`DECLARE @RowCountAfterMiss INT = @@ROWCOUNT` 在 SQL Server 2008+ 可正确捕获上句 `0` 行；⑤ `COALESCE`/`CONCAT` 防 `NULL` 传染与 `NOT > AND > OR` 括号修复准确；全部使用表变量与局部变量，零持久化建表删表风险。 |
| **Q05** | 数据与业务数值独立验证 | **PASS** | 独立 Python 复算全部闭合：`60/100=0` vs `0.6000`；`10.00/3=3.3333...` → `3.33×3=9.99` → 尾差 `0.01`；方案 A（`3.34+3.33+3.33=10.00`）、方案 B（`3.33+3.33+3.34=10.00`）、方案 C（`3.33×3+0.01=10.00`）；`AND/OR` 样本 4 单无括号得 2 行（`O201, O202`）、加括号得 1 行（`O202`）。 |
| **Q06** | 诚实验证口径与未实测边界 | **PASS** | 严格区分「教学模拟」「静态语法核对」「尚待机房验证」，多处显式提醒不得把模拟或 SQLite 冒充 SQL Server 实测。 |
| **Q07** | 剧情四线连贯与不剧透 | **PASS** | 承接 `EVT_E19_CROSS_COOP_CURSOR`，以“两张异常试算单”开启第四幕，收尾由许岚自然引出 E21“退款规则只改一点点（整单退、部分退、刚好退完）”钩子，零剧透 E21 苏瑾脚本漏等号及 E22–E24 内容。 |
| **Q08** | 不强迫犯错分支设计 | **PASS** | `story.json` 包含 2 条 `isStudentProactiveCatch: true` 分支（`BR_E20_PROACTIVE_SPLIT`、`BR_E20_PROACTIVE_NULL_GUARD`），尊重学生提前识破。 |
| **Q09** | 角色人设与双主角视角一致 | **PASS** | `mistakeAttributionFixed: true`；逐条核对 `im.json`（`IM_E20_02`/`03`）与 `dialogue.json`（`DLG_E20_02`/`03`），在陈一航与唐悦双视角下均严格由 `sender`/`speaker` 本人开口，无气泡错位、无第三人称旁白、无犯错归属翻转。 |
| **Q10** | 跳课兼容与记忆写入边界 | **PASS** | `skipEntry.supported: true`，`events.json` 配置 `skipModeFallback` 屏蔽未上过的 E18/E19 梗；`memoryWriteRule` 含 `requiresTeacherConfirm: true` 与 `revokeOnRollback: true`。 |
| **Q11** | 视觉、动画与语音规范 | **PASS** | `animation-storyboard.md` 与 `assets/asset-manifest.json` 复用 13 项实存视觉资产，严守 `aliyun_bailian_only` 与 `localTtsAllowed: false`，无本地语音推理。 |
| **Q12** | 预览互动器契约一致性 | **PASS** | `interactions.json` 精确匹配 `seven_step_card_flow`（7 张七步闭环卡片 + `auxiliaryWidgets` 选型速查表 + 4 组 `counterexamples` + `recoveryGuide`），满足离线运行与教师重置契约。 |
| **Q13** | 可验证学生成果与思政自然融入 | **PASS** | 学生独立实验单、中间值试算记录单、给许岚的 0.01 元尾差归属请示模板形成闭环；以“技术 bug 立刻修、财务尾差归属书面请示不私自吞掉一分钱”自然呈现工程治理与助农诚信，无生硬说教。 |
| **Q14** | 师生隔离与零答案泄露 | **PASS** | `mail.json` 仅挂载 `student/` 目录下 3 份纯净学生材料（含仅放问题片段、零修复解的 `student/E20-两张异常试算单-待排查.sql`）；`lab/01`–`04` 全部完整对照脚本与 `teacher-runbook.md` 均严格列入 `acceptance.json.isolationBoundary.teacherOnlyFiles`，师生交集为空。 |
| **Q15** | 隐私合规与纯合成数据 | **PASS** | 100% 合成数据（`COOP_A/B/C`、`O201`–`O204`、`O2001/O2002`），零真实身份/成绩/手机号/密钥。 |
| **Q16** | 文档规范、相对路径与交接 | **PASS** | 全量 UTF-8，相对路径 0 断链，零占位符，`HANDOFF.md` 要素完整。 |
| **Q17** | 跨文件一致性 | **PASS** | 10 份 JSON、5 份 MD、`lab/` 与 `student/` 在数字、K 号、验证口径与时间轴上高度一致（仅 3 项非阻断 P2 细节优化建议）。 |

---

## 三、缺陷与建议清单（`P0=0`、`P1=0`、`P2=3`）

### 阻断项（P0 / P1）
- 无。

### 非阻断优化建议（P2，不阻断过审，后续迭代可选润色）
1. **`E20-P2-01`（`teacher-runbook.md#L44` 样本条数表述对齐）**：`teacher-runbook.md` 第 44 行写“投影 `lab/04` 反例：3 笔订单（`O201`/`O202`/`O203`）”，而 `lab/04` 第 37–40 行实际插入了 4 笔订单（含第 4 笔 `O204 已取消 300.00`）。由于 `O204` 状态不符，无括号 2 行 vs 加括号 1 行的查询结论完全不变，建议后续同步改为“4 笔订单（含 `O204` 已取消 300 元）”。
2. **`E20-P2-02`（`teacher-runbook.md#L13` 学生目录文件数表述对齐）**：`teacher-runbook.md` 第 13 行写“`student/` 下三份空白任务单/模板”，实际 `student/` 下共 4 个文件（3 份 MD 模板 + 1 份 `E20-两张异常试算单-待排查.sql`），建议后续同步为“四份学生材料”。
3. **`E20-P2-03`（`lab/03` 第 67–71 行 `@@ERROR` 捕获时机教学注释补充）**：`lab/03` 先 `SET @UpdatedRows = @@ROWCOUNT;`，再在下一条 `SELECT` 中读 `@@ERROR`，此时 `@@ERROR` 反映的是 `SET` 语句而非前一条 `UPDATE`（两者皆为 0 不影响本例输出）。建议后续加一行注释说明生产中需用单条 `SELECT @Err = @@ERROR, @Rc = @@ROWCOUNT;` 原子同句捕获，进一步提升教学严谨度。
