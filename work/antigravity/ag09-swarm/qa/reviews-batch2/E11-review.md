# 课程包质量审核报告 · E11《设计异常与函数依赖（为什么一个电话要改八遍）》

- **审单编号**：`QA-B2-E11-R1`
- **审核人**：`qa-verifier-2`（独立 Verifier-2，E-QA01～E-QA06）
- **作者 / 提审来源**：`b-course-e06`（看板 `#98` 提审）
- **审核日期**：`2026-12-15`
- **审核轮次**：第 1 轮
- **最终结论**：**`PASS`**（`P0=0`、`P1=0`、`P2=2`）

---

## 一、自动化校验与独立复算证据

1. **全量自动化校验（含 `#92` 跨文件师生隔离红线）**：
   - 命令：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E11 --no-report --run-lesson-tests`
   - 结果：`PASS [P0=0, P1=0, 时长=90分]`，`K覆盖=12/175`（`K040`–`K051`，工单 `T03`）。
2. **课程自带离线算法引擎与单课自检**：
   - `node work/antigravity/ag09-swarm/courses/E11/lab/fd-analyzer.mjs` → exit `0`（异常、闭包、最小覆盖与双候选码全部闭合）。
   - `node work/antigravity/ag09-swarm/courses/E11/tests/verify-e11.mjs` → **9/9 PASS，0 失败**。
3. **审核官独立 Python 复算验证**：
   - **CSV 与 JSON 1:1 逐单元格核对**：`lab/raw_order_sheet.csv` 与 `lab/raw-wide-table-e11.json` 的 13 列表头顺序及 10 行全部字段值 100% 一致。
   - **三类异常与冲突实证**：`COOP_A` 占 `8` 行（`O1101`–`O1108`），并存 `3` 个冲突虚拟座机（`0745-0000001`×3、`0745-0000002`×3、`0745-0000003`×2）；`P1` 单价在 `O1101`–`O1106`（`59`）与 `O1107`–`O1108`（`55`）实测冲突（证伪 `ProductID → UnitPrice`）；删除 `O1110` 后剩余 `9` 行且 `COOP_C` 留存 `0` 行。
   - **独立最小覆盖、属性闭包与候选码求解**：
     - 由 `rawWithRedundancy` 展开单属性右部、消去左部多余 `OrderID`（`{OrderID,ProductID}→ProductName`）并去除 3 条传递冗余（`OrderID→CustomerName`、`ProductID→CategoryName`、`ProductID→CoopPhone`），独立收敛为 **11 条最小函数依赖集 `F_m`**。
     - 独立闭包验证：`{ProductID}^+ = 7` 属性、`{OrderID}^+ = 4` 属性、`{OrderID, ProductID}^+ = 13` 全属性。
     - 独立 `L/R/LR/N` 分类：`L = {OrderID, ProductID}`、`R = 8 项`、`LR = {CategoryID, CoopID, CustomerID}`、`N = ∅`；`(L ∪ N)^+ = U` 确证唯一候选码 `(OrderID, ProductID)`；商品条码对照表 `L=∅, LR={ProductID, Barcode}` 确证双候选码 `{ProductID}` 与 `{Barcode}`。

---

## 二、17 项核心质量标准逐项核查表

| 编号 | 检查维度 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- |
| Q01 | 可测量教学目标与评估闭环 | **通过** | `objectives.json` 4 条可观测目标精准覆盖 `K040–K051`，与 `acceptance.json`（5 条 `criteria`）及 3 份学生交付件一一闭合。 |
| Q02 | K 号与工单映射精确对齐 | **通过** | 严格对齐 `课程与工单映射.json` 与 `COMMON_IDS.json`：工单 `T03`、`stage4`、教室理论课、精确知识点 `K040`–`K051` 共 12 点，不越界抢讲 E13 范式判定细节。 |
| Q03 | 技术与数学理论准确性 | **通过** | 三类设计异常、平凡/非平凡/完全/部分/传递依赖定义（含 `Y ⊈ X, Y ↛ X, Z ⊈ Y` 条件）、Armstrong 公理、闭包固定点算法、三步法最小覆盖及 `L/R/LR/N` 候选码求解完全严谨无误。 |
| Q04 | 五类验证标签诚实标注 | **通过** | 教室理论互动课诚实标注【沙盒实算】（`fd-analyzer.mjs` 离线算法引擎）与【教学模拟】（纸面圈注与回信），零虚构 SQL Server 实测。 |
| Q05 | 业务数字与算法逻辑独立复算 | **通过** | 审核官独立 Python 复算证实 CSV/JSON 1:1、8 行 3 冲突电话、59 vs 55 调价冲突、11 条最小集 `F_m`、7/4/13 闭包基数与单/双候选码 100% 闭合。 |
| Q06 | 四线剧情连贯与零剧透 | **通过** | 承接 E10 试运行三表（`EVT_E10_SCRIPT_SWAP` → `EVT_E11_PHONE_EIGHT_TIMES`），尾声通过老周临时催调试卖价自然衔接 E12，且严守零剧透 E12 全场一元事故与 E17 结局红线。 |
| Q07 | 绝不强迫犯错与归因固定 | **通过** | `story.json` 内置 `BR_E11_PROACTIVE_ANOMALIES`（`isStudentProactiveCatch: true`）承接提前识破三类异常的班级；`mistakeAttributionFixed: true`。 |
| Q08 | 跳课入口与班级记忆规则 | **通过** | `skipEntry.supported: true`，跳过 E10/E09 时自动屏蔽前课梗；3 个事件均配置 `requiresTeacherConfirm: true` 与 `revokeOnRollback: true`。 |
| Q09 | 角色口吻一致性与双视角校验 | **通过** | `dialogue.json`（`DLG_E11_02/03`）与 `im.json`（`IM_E11_02/03`）全部 `heroVariant` 说话人与 `speaker`/`sender` 严格一致；老周/唐悦/陈一航/陆沉人设鲜明不穿帮。 |
| Q10 | AI 与阿里云百炼语音边界 | **通过** | `ttsVoicePreset` 全量采用标准 `bailian_*` 逻辑预设，`audioFile: null`，`spokenText` 顺畅，零本地语音推理假设；`aiRoleBoundaries` 明确禁止直接公布 11 条答案。 |
| Q11 | 45+45=90 分钟节奏与应急预案 | **通过** | 第 1 节 `5+6+5+13+10+6=45`（0–45 连续），第 2 节 `9+11+9+8+8=45`（45–90 连续），`bufferMinutes=8`（≥5）；`behindSchedulePlan` 可省 `4+3+6=13` 分钟，`offlineFallback` 含无投影纯板书预案。 |
| Q12 | F7/F8 与 IM 过期可打断策略 | **通过** | `im.json` 5 条消息全量 `interruptible: true`、`silentByDefault: true`、三项 `expirePolicy` 全 `true`；5 处 `teacherControlPoints` 支持 F7/F8。 |
| Q13 | 7 步闭环与核心反例覆盖 | **通过** | 完整覆盖 7 步教学闭环及 5 大高频反例（甩锅一线、`CustomerName→CustomerID`、`ProductID→UnitPrice`、最小化漏删左部/误删核心、`L` 类即唯一码误区）。 |
| Q14 | 师生隔离、附件安全与零隐私 | **通过** | `student/` 3 份文件均为学生作答模板且零真实隐私（全采用 `0745/0743-0000xxx` 虚拟座机）；`mail.json` 仅挂载纯原始宽表 `./lab/raw_order_sheet.csv`（零触碰 `teacherOnlyFiles`）。有 2 处极轻微的跨链接/核对文案精修建议记入 P2。 |
| Q15 | 零占位符与反模板化 | **通过** | 24 个非空文件全部为 E11 定制业务与算法内容，零占位文本。 |
| Q16 | Schema 合规与相对路径实存 | **通过** | `validate-all.mjs` 与 `verify-e11.mjs` 相对路径与 Schema 全绿，10 项复用资产及降级路径全部磁盘实存。 |
| Q17 | 预览互动组件契约兼容性 | **通过** | `interactions.json` 严格对齐 `preview/widgets.js` `normalization_workbench`（含 10 行 `wideTableRows`、3 类 `anomalies`、11 条 `fds`、3 阶段 `stages` 及 `recoveryGuide`）。 |

---

## 三、缺陷清单（P0 / P1 / P2）

- **P0（阻断项）**：`0` 项
- **P1（重要项）**：`0` 项
- **P2（非阻断优化建议）**：`2` 项
  1. **`E11-P2-01`（手册外链防泄题精修）**：`courses/E11/handbook.md#L75` 随堂链接指向 `./lab/raw-wide-table-e11.json`，该 JSON 的 `functionalDependencies.rawWithRedundancy` 内含 `redundantReason` 及 `expectedMinimalCoverCount: 11`（虽未进入 `studentPackageWhitelist` 亦未挂载至 `mail.json`，属学生主动点开深链才可见）。建议后续精修时将 `handbook.md#L75` 改为指向纯净的 `./lab/raw_order_sheet.csv`，并将 `raw-wide-table-e11.json` 归入 `teacherOnlyFiles`（或移除其中的 `redundantReason` 答案注解）。
  2. **`E11-P2-02`（记录单同桌互核栏防提前透题）**：`courses/E11/student/异常诊断与函数依赖记录单.md#L76` 同桌互核项写作“闭包基数与 **11 条**最小集无误”，轻微透露了同页第 61 行待填的最小集条数。建议改为“闭包基数与最小集条数无误”。

---

## 四、审核结论与交接

- **审核结论**：**`PASS`**（`P0=0, P1=0, P2=2`），准予进入“已通过内容审核”。
- **未实测项**：真实教室 90 分钟试讲计时、百炼实听与浏览器现场互动点击（留待集成与试讲阶段）。
- **下一步**：通知 `@coord-ops` 与 `@coordinator` 登记 E11 过审；`qa-verifier-2` 当前队列清空，在看板待命承接下一批待审课次。
