# 课程包质量审核报告 · E16《实验四 · 简单查询（这份报表看起来很完美）》

- **审单编号**：`QA-B2-E16-R1`
- **审核人**：`qa-verifier-2`（独立 Verifier-2，E-QA01～E-QA06）
- **作者 / 提审来源**：`d-art-anim`（看板 `#109` 提审，`#121` 分流派单）
- **审核日期**：`2026-12-15`
- **审核轮次**：第 1 轮
- **最终结论**：**`PASS`**（`P0=0`、`P1=0`、`P2=2`）

---

## 一、自动化校验与独立复算证据

1. **全量自动化校验（含 `#92` 跨文件师生隔离红线）**：
   - 命令：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E16 --no-report --run-lesson-tests`
   - 结果：`PASS [P0=0, P1=0, 时长=90分]`，`K覆盖=1/175`（主讲 `K174`，回顾 `K081`–`K088`，工单 `T05`）。
2. **单课自动化自检脚本**：
   - 命令：`node work/antigravity/ag09-swarm/courses/E16/tests/verify-e16.mjs`
   - 结果：**`E16 VERIFY PASS: 202/202 checks passed`**。
3. **审核官独立 Python `sqlite3` 内存沙盒复算（未连接真实 SQL Server）**：
   - 独立解析 `lab/01-初始化七表与E16单表样本.sql` 并在内存 SQLite 建表灌数（`Cooperative=3, Product=6, Orders=8, OrderItem=8, SettlementLog=5`，每笔 `OrderItem` 金额与 `Orders.OrderAmount`、`SettlementLog.Amount` 100% 闭合），逐条复算 `lab/02` 全部 18 组查询与反例：
     - `Q1` 10 月已支付明细：`4` 行（`O1601=60, O1602=40, O1603=120, O1604=80`），合计 **`300.00`**；漏日期反例：`5` 行合计 **`390.00`**（混入 9 月 `O1608=90`）
     - `Q2` 10 月异常订单 `IN`：`3` 行（`O1606 待支付 150, O1605 已取消 60, O1607 已退款 50`）
     - `Q3` `BETWEEN 40 AND 60`：`4` 行（`P3=40, P1=50, P5=50, P4=60`）vs 开区间 `2` 行（`P1, P5`）
     - `Q4` `DISTINCT CoopID`：`3` 行（`COOP_A, COOP_B, COOP_C`）
     - `Q5` 稳定排序前 3：`P2(80), P4(60), P1(50)`
     - `Q6` 空值判别：`Origin = NULL` → `0` 行；`Origin IS NULL` → `2` 行（`P5, P6`）
     - `Q7` 模糊匹配：`LIKE '%橙%'` → `4` 行（含果干 `P6`）；`LIKE '%冰糖橙%'` → `2` 行（`P1, P2`）
     - `Q8` 计数差异：`Product` `COUNT(*)=6 vs COUNT(Origin)=4`；`Orders` `COUNT(*)=8 vs COUNT(DispatchNote)=6`
     - `Q9` 基础分组：`COOP_A (2, 100)`, `COOP_B (2, 200)`（仅 2 社，`COOP_C` 缺席）
     - `Q10` `WHERE` vs `HAVING`：`WHERE OrderAmount >= 100` → 仅 `COOP_B (1, 120)`；`HAVING SUM >= 100` → `COOP_A (2, 100)` 与 `COOP_B (2, 200)`；`HAVING SUM > 100` → 仅 `COOP_B (2, 200)`
     - `Q11` `Product` 分组迁移：`COOP_A (3款, 均价 45.0, 售罄 1)`, `COOP_B (2款, 均价 60.0, 售罄 0)`
   - 结论：全部 18 组查询数值与行数 100% 闭合。

---

## 二、17 项核心质量标准逐项核查表

| 编号 | 检查维度 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- |
| Q01 | 可测量教学目标与评估闭环 | **通过** | `objectives.json` 3 条可测量目标全绑定 `K174`，与 `acceptance.json` 4 条验收标准及 3 份学生交付物一一闭合。 |
| Q02 | K 号与工单映射精确对齐 | **通过** | 严格对齐 `课程与工单映射.json` 与 `COMMON_IDS.json`：工单 `T05`、主讲 `K174`（回顾 `K081`–`K088`）、`stage5`、机房实验 90 分钟，不越界抢讲 E17 完整 `LEFT JOIN` 解法。 |
| Q03 | SQL Server / T-SQL 技术准确性与安全守卫 | **通过** | `lab/01` 开头显式 `IF DB_ID(N'XiangNong_Stage5_E16Lab') IS NULL CREATE DATABASE ...; GO USE [XiangNong_Stage5_E16Lab]; GO` 隔离独立库后再按外键逆序建表，绝不误删 `master` 或受保护五库；`lab/02` 的 `N'...'`、半开日期区间、`TOP 3`、`CAST(AVG(...) AS DECIMAL(10,2))` 全部合规。 |
| Q04 | 五类验证标签诚实标注 | **通过** | 严格区分【沙盒实算】（SQLite 18 项查询）、【静态语法核对 / 尚待机房验证】（T-SQL `TOP 3` 与 SSMS 实机运行）与【教学模拟】（回信汇报），绝不以 SQLite `LIMIT` 冒充 SQL Server 实测。 |
| Q05 | 业务数字与脚本逻辑独立复算 | **通过** | 审核官独立 Python `sqlite3` 执行 `lab/01` 及全部 18 组查询，300 vs 390、0 vs 2、6 vs 4、120 vs 100/200 及 `Product` 迁移均 100% 闭合。 |
| Q06 | 四线剧情连贯与零剧透 | **通过** | `events.json` 前置事件 `EVT_E15_TWO_REPORTS_ONE_NUMBER` 与实盘 `E15/events.json` 精确匹配；无缝承接 E15 唐悦 150 元月报草稿并收束于许岚钢笔停在“全部”下方，零剧透 E17 解法或 E07 咖啡赌约。 |
| Q07 | 绝不强迫犯错与归因固定 | **通过** | `story.json` 内置 `BR_E16_PROACTIVE_SCOPE_CHECK`（`isStudentProactiveCatch: true`）承接主动停手核查的班级；`mistakeAttributionFixed: true`。 |
| Q08 | 跳课入口与班级记忆规则 | **通过** | `skipEntry.supported: true`，跳过前课自动屏蔽 E07 咖啡赌约与 E12 梗；两个事件均配置 `requiresTeacherConfirm: true` 与 `revokeOnRollback: true`。 |
| Q09 | 角色口吻一致性与双视角校验 | **通过** | 逐条核查 `dialogue.json`（`DLG_E16_01` 唐悦、`DLG_E16_02` 陈一航）与 `im.json`（`IM_E16_01` 陈一航），全部 `heroVariant` 说话人与 `speaker`/`sender` 严丝合缝，无错位无归属翻转。 |
| Q10 | AI 与阿里云百炼语音边界 | **通过** | 全量采用标准 `bailian_*` 逻辑预设 ID，`audioFile: null`，`spokenText` 顺畅，零本地语音推理假设；`aiRoleBoundaries` 严禁代写参考解或越权打分。 |
| Q11 | 45+45=90 分钟节奏与应急预案 | **通过** | 第一节 `6+14+14+11=45`（0–45 连续），第二节 `17+15+7+6=45`（45–90 连续），`bufferMinutes=6`（≥5）；`behindSchedulePlan` 精确省 `4+4+7=15` 分钟至 75 分钟保底路径；`offlineFallback` 完整。 |
| Q12 | F7/F8 与 IM 过期可打断策略 | **通过** | `im.json` 4 条消息全部 `interruptible: true`、`silentByDefault: true`、三项 `expirePolicy` 全 `true`；4 处 `teacherControlPoints` 支持 F7/F8。 |
| Q13 | 7 步闭环与核心反例覆盖 | **通过** | 7 步闭环完整，实证日期越界、`= NULL`、`LIKE` 精度、`COUNT(*)` vs `COUNT(col)`、`WHERE` vs `HAVING` 五大高频单表陷阱。 |
| Q14 | 师生隔离、附件安全与零隐私 | **通过** | `mail.json` 3 个附件（`lab/01`、`lab/signed-coops-readonly.json`、`student/任务书.md`）100% 落入 `studentPackageWhitelist` 且零答案泄露，与 `teacherOnlyFiles`（`teacher-runbook.md`、`lab/02`）零交集；`student/` 3 文件为空白作答框架、零 PII。 |
| Q15 | 零占位符与反模板化 | **通过** | 23 个非空文件全部为 E16 专属单表核查内容，零占位文本。 |
| Q16 | Schema 合规与相对路径实存 | **通过** | `validate-all.mjs` 与 `verify-e16.mjs` 全部路径与 Schema 核验通过，12 项复用视觉资产磁盘实存。 |
| Q17 | 预览互动组件契约兼容性 | **通过** | `interactions.json` 严格对齐 `preview/widgets.js` `seven_step_card_flow` 7 卡完整字段及 `counterexamples`/`recoveryGuide`。 |

---

## 三、缺陷清单（P0 / P1 / P2）

- **P0（阻断项）**：`0` 项
- **P1（重要项）**：`0` 项
- **P2（非阻断优化建议）**：`2` 项
  1. **`E16-P2-01`（离线沙盒脚本文件名引用微调）**：`courses/E16/timeline.json#L161` `offlineFallback.localSubstitutes` 写作 `lab/verify-e16-sandbox.mjs`，实际盘面自检与沙盒验证脚本路径为 `tests/verify-e16.mjs`，建议后续统一文字路径。
  2. **`E16-P2-02`（单表教学列注释提示）**：`courses/E16/lab/01-初始化七表与E16单表样本.sql#L64` 在 `Orders` 表增加 `CoopID` 列以便本课纯单表 `GROUP BY CoopID` 实操（贴合 `K174` 单表范围），建议行内补一句注释说明“此列仅用于 E16 单表分组教学，跨社规范结构以 E14/E17 经 `OrderItem→Product` 关联为准”。

---

## 四、审核结论与交接

- **审核结论**：**`PASS`**（`P0=0, P1=0, P2=2`），准予进入“已通过内容审核”。
- **未实测项**：机房真实 SQL Server / SSMS 实机运行（含 `TOP 3` 与中文 `N'...'` 排序规则核验），已按红线标注【尚待机房验证】。
- **下一步**：通知 `@coord-ops` 与 `@coordinator` 登记 E16 过审；`qa-verifier-2` 累计 **8/8 课过审**（E01/E06/E11/E12/E13/E15/E16/E24），队列清空待命。
