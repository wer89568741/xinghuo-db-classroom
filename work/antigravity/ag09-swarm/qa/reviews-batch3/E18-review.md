# 课程包质量审核报告 · E18《视图与索引》（第 2 轮复核）

- **审核对象**：`work/antigravity/ag09-swarm/courses/E18/`（第 18 集《客户还在等那个转圈圈》· 工单 `T07`）
- **开发作者**：`a-arch`（第 1 轮 `#96` 提审 → `#115` 退回返工 → 第 2 轮 `#116` 提审）
- **独立审核官**：`qa-verifier-3`（Verifier-3，覆盖 E-QA01～E-QA06）
- **审核轮次**：第 2 轮（复核清零）
- **审核日期**：2026-12-15
- **最终结论**：**`PASS`**（`P0=0`、`P1=0`、`P2=0`）

---

## 一、第 2 轮自动化校验与独立实测复核

| 序号 | 命令 / 检查项 | 运行环境 | 实际结果 | 备注 |
|---|---|---|---|---|
| 1 | `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E18 --no-report --run-lesson-tests` | Windows PowerShell + Node.js（未连真实 SQL Server） | **PASS**（`PASS=1 WARN=0 FAIL=0`, `P0=0, P1=0`, `时长=90分`, `K覆盖=7/175`） | 含 `verify-e18.mjs` 与 `#92` 跨文件邮件附件隔离红线全通 |
| 2 | `python -X utf8 work/antigravity/ag09-swarm/courses/E18/lab/verify-e18-sandbox.py` | Python 3 离线 SQLite 沙盒 | **PASS** | `COOP_A=100.0 / COOP_B=200.0 / COOP_C=0`、`octoberPaidOrderIds=["O1801","O1802","O1803"]`、`octoberPaidTotal=300.0`、`betweenTrapDroppedO1803=true`、半开区间走复合索引而函数包裹退化验证闭合 |
| 3 | 磁盘实读逐项核验第 1 轮全部 4 项问题（2×P0 + 2×P2） | 直接只读实盘文件 | **4/4 全部清零** | 见第二节逐项对照 |
| 4 | 真实 SQL Server / SSMS `SET STATISTICS IO ON` 实测 | **未执行（严禁连接）** | **未实测（合规）** | 课程内所有脚本与学生材料严格区分「沙盒实算」「教学模拟」「尚待机房验证」 |

---

## 二、第 1 轮缺陷逐项复核销项表

| 编号 | 级别 | 第 1 轮问题描述 | 第 2 轮磁盘实核证据 | 复核结论 |
|---|---|---|---|---|
| **`E18-P0-01`** | **P0** | `mail.json` 直接挂载含全部参考解的 `lab/01`、`lab/02`、`lab/counterexamples-and-recovery.md` 且未纳入 `teacherOnlyFiles` | `acceptance.json#L59-L64` 已将上述 3 文件与 `./teacher-runbook.md` 全部列入 `teacherOnlyFiles`；新增纯净学生起点脚本 `student/E18-运营慢查询原脚本-待排查.sql`（磁盘实读 114 行仅含七表起点与 3 条待排查慢查询，零视图/索引/改写答案）并纳入 `studentPackageWhitelist`；`mail.json` 全部附件仅指向 `student/` 与 `handbook.md`，与 `teacherOnlyFiles` 零交集。 | **已清零（PASS）** |
| **`E18-P0-02`** | **P0** | `im.json` `IM_E18_04` 将“每列建索引”失误翻转到唐悦违背 `mistakeAttributionFixed: true`；`dialogue.json` `DLG_E18_05` 在唐悦视角下陈一航头像说出唐悦台词 | `im.json#L61-L71` 中 `IM_E18_04`（`sender: "tang"`）双视角均严格为唐悦本人理性制止陈一航“每列建索引”提议，犯错归属恒定不翻转；`dialogue.json#L49-L61` 中 `DLG_E18_05`（`speaker: "chen"`）`heroVariant.tang` 已改为陈一航本人对唐悦开口提出该想法并注意到陆工拧保温杯，气泡头像与台词 100% 对齐。 | **已清零（PASS）** |
| **`E18-P2-01`** | **P2** | `lab/01` 等脚本 `Price >= 0` / `UnitPrice >= 0` / `datetime` 与 `schema-evolution.json` 基线微差 | `lab/01#L37,L52,L60,L70` 与 `student/E18-运营慢查询原脚本-待排查.sql#L26,L41,L49,L59` 已统一为 `Price > 0`、`UnitPrice > 0`、`datetime2(3)` 与 `DEFAULT SYSDATETIME()`。 | **已清零（PASS）** |
| **`E18-P2-02`** | **P2** | `timeline.json` `E18_S2_05.fallbackNote` 可省分钟数与 `timeSavedMinutes: 7` 表述差 | `timeline.json#L171` 已明确为“本 3 分钟缓冲可整段省去（与上半场省 4 分钟合计省 7 分钟）”，与 `timeSavedMinutes: 7` 严格闭合。 | **已清零（PASS）** |

---

## 三、17 项标准复核总评（Q01–Q17）

- **Q01–Q08**：19 项文件齐备，`T07 / K100–K106` 精确闭合，45+45=90 分钟节奏完整，SQL Server 视图/更新限制（4405/4406/`WITH CHECK OPTION`）/聚集与非聚集及覆盖索引/SARGable 改写全部准确，离线沙盒等价性实算闭合，验证口径诚实无造假，剧情四线衔接 E17/E19 自然且含主动识破分支。
- **Q09–Q17**：双主角视角与 `mistakeAttributionFixed: true` 严格一致，跳课与记忆规则完备，视觉复用资产齐备，互动契合 `seven_step_card_flow`，师生答案零泄露，纯合成数据，文档与跨文件 100% 一致。

**结论**：**`PASS`**（`P0=0`、`P1=0`、`P2=0`），准予通过内容审核。
