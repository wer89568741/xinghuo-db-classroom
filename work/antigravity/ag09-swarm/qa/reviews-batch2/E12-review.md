# 课程包质量审核报告 · E12《实验三 · 表的数据操作（全场一元，老板知道吗）》

- **审单编号**：`QA-B2-E12-R1`
- **审核人**：`qa-verifier-2`（独立 Verifier-2，E-QA01～E-QA06）
- **作者 / 提审来源**：`dev-preview`（看板 `#79` 提审，`#81` 派单）
- **审核日期**：`2026-12-15`
- **审核轮次**：第 1 轮
- **最终结论**：**`PASS`**（`P0=0`、`P1=0`、`P2=3`）

---

## 一、自动化校验与独立复算证据

1. **全量自动化校验（含 `#92` 升级后跨文件师生隔离红线）**：
   - 命令：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E12 --no-report --run-lesson-tests`
   - 结果：`PASS [P0=0, P1=0, 时长=90分]`，`K覆盖=4/175`（`K173, K078, K079, K080`）。
2. **单课自动化自检脚本**：
   - 命令：`node work/antigravity/ag09-swarm/courses/E12/tests/verify-e12.mjs`
   - 结果：`passed=48, failed=0`（覆盖 10 份 JSON 结构、90 分钟时长、4 个 K 号、22 条资产相对路径、师生隔离及内置 `node:sqlite` 内存沙盒校验）。
3. **审核官独立 Python `sqlite3` 内存沙盒复算（未连接任何真实 SQL Server）**：
   - 独立重建 `Product(ProductID, ProductName, Price CHECK)` 并按 `lab/01`、`lab/02`、`lab/03` 顺序执行全部操作：
     - 起点初始化：`[('P1', 2), ('P2', 3), ('P3', 4)]`（3 行）
     - 事务内无 `WHERE` `UPDATE Product SET Price = 1`：受影响 `3` 行 → `[('P1', 1), ('P2', 1), ('P3', 1)]` → `ROLLBACK` 复原 `[('P1', 2), ('P2', 3), ('P3', 4)]`
     - 先查 `P1`（1 行，原价 2）再定向 `UPDATE ... WHERE ProductID='P1'`：受影响 `1` 行 → `[('P1', 1), ('P2', 3), ('P3', 4)]`
     - 显式列名 `INSERT P4`：总行数 `3 → 4`；边界反例“重复主键 `P1`”与“负价格 `-2`”分别触发 `UNIQUE constraint failed` 与 `CHECK constraint failed` 并成功拦截
     - 先查后删 `DELETE ... WHERE ProductID='P4'`：受影响 `1` 行，总行数 `4 → 3`
     - 事务内无 `WHERE` `DELETE Product`：受影响 `3` 行，残余 `0` 行 → `ROLLBACK` 完整救回 `3` 行
     - 独立迁移挑战 `UPDATE Product SET Price = Price + 1 WHERE Price >= 3`：受影响 `2` 行 → `[('P1', 1), ('P2', 4), ('P3', 5)]`（`P1` 未受波及）
   - 结论：所有数字、行数与状态变迁 100% 闭合。

---

## 二、17 项核心质量标准逐项核查表

| 编号 | 检查维度 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- |
| Q01 | 可测量教学目标与评估闭环 | **通过** | `objectives.json` 覆盖 4 条可观测结果目标，与 `acceptance.json` 的 5 条 `criteria` 及 3 份学生交付件一一闭合。 |
| Q02 | K 号与工单映射精确对齐 | **通过** | 严格对齐 `课程与工单映射.json` 第 12 课（`实验`、2 课时、`8.3, 5.4`）与 `COMMON_IDS.json`：工单 `T05`、精确知识点 `K173 / K078 / K079 / K080`，无多写、无漏写、无超前。 |
| Q03 | SQL Server / T-SQL 技术准确性 | **通过** | `lab/01`–`lab/03` 使用 `VARCHAR/NVARCHAR`、`N'...'`、`BEGIN TRANSACTION / COMMIT / ROLLBACK`、`CHECK (Price >= 0)`；`lab/04` 清晰辨析 `@@ROWCOUNT`、默认自动提交、约束报错 `Msg 2627/547` 与 SQLite 差异，零越界操作公共库/系统库。 |
| Q04 | 五类验证标签诚实标注 | **通过** | 明确区分【沙盒实算】（SQLite 内存引擎）与【尚待机房验证】（SQL Server / SSMS 实机执行、`Msg 2627/547`、`@@ROWCOUNT`）及【教学模拟】（回信复盘），绝无以 SQLite 冒充 SQL Server 实测。 |
| Q05 | 业务数字与脚本逻辑独立复算 | **通过** | 审核官独立 Python `sqlite3` 实算确认 `(2,3,4) → (1,1,1) → ROLLBACK (2,3,4) → (1,3,4) → INSERT/DELETE P4 → 迁移 (1,4,5)` 及双反例拦截 100% 闭合。 |
| Q06 | 四线剧情连贯与零剧透 | **通过** | 严格承接第二幕尾声（E11 建表后进入 E12 数据操作实验），陈一航测试库漏写 `WHERE` 引发“全场一元”警报，收尾通过唐悦规范化拆表草图自然引出 E13，无剧透后续大事件。 |
| Q07 | 绝不强迫犯错与归因固定 | **通过** | `story.json` 显式设置 `BR_E12_PROACTIVE_CATCH`（`isStudentProactiveCatch: true`）承接提前发现漏写 `WHERE` 的班级；`mistakeAttributionFixed: true`，漏写 `WHERE` 责任恒归陈一航。 |
| Q08 | 跳课入口与班级记忆规则 | **通过** | `story.json` 提供独立跳课前情兜底，个人实验独立于个人副本，班级值班手册补录《改价前先查》条款可跨课记忆。 |
| Q09 | 角色口吻一致性（不变成老师） | **通过** | `dialogue.json` / `mail.json` / `im.json` 中陆沉克制稳健、许岚关注环境边界与复盘证据、苏瑾盯数据脏行、陈一航诚恳担责、唐悦条理清晰，无讲台说教腔。 |
| Q10 | AI 与阿里云百炼语音边界 | **通过** | 未出现本地 TTS/语音推理假设，音频与离线兜底遵循百炼预合成/无音频字幕可授课原则，AI 可随时被教师中断。 |
| Q11 | 45+45=90 分钟节奏与应急预案 | **通过** | `timeline.json` 第一节 `7+7+13+13+5=45`（0–45 连续），第二节 `12+12+13+8=45`（45–90 连续），`bufferMinutes=8`（≥5）；含 `behindSchedulePlan`（可裁减 `E12_S2_03`/`E12_S2_04` 省 14 分钟）与 `offlineFallback` 完整断网预案。 |
| Q12 | F7/F8 与 IM 过期可打断策略 | **通过** | `im.json` 全部消息支持可打断与过期自动失效策略，`events.json` 与教师走课单支持跳课/一键切换。 |
| Q13 | 7 步闭环与核心反例覆盖 | **通过** | 完整落实“误改现场→原理拆解→先查后改→显式 INSERT/约束反例→定向 DELETE/无条件误删回滚→独立迁移→值班手册补录”闭环。 |
| Q14 | 师生隔离、附件安全与零隐私 | **通过** | 人工逐文件核查 `student/` 3 份文件（任务书、预测记录单、回信模板）均为空白作答框架，零 SQL 参考解、零教师走课单、零 PII/密钥；`mail.json` 附件仅挂 `./student/*` 及纯起点脚本 `./lab/01-起点初始化与先查核验.sql`（不含 `UPDATE`/`INSERT P4`/`DELETE` 解法），零挂载 `teacherOnlyFiles`（`./teacher-runbook.md`、`./lab/03-增删改定向实操与回查验证.sql`）。 |
| Q15 | 零占位符与反模板化 | **通过** | 23 个非空文件全部为 E12 专属业务与教学内容，无 `TODO`/`TBD`/占位文本。 |
| Q16 | Schema 合规与相对路径实存 | **通过** | `validate-all.mjs` Schema 与路径校验全绿，`asset-manifest.json` 与所有 Markdown/JSON 相对路径 100% 磁盘实存、无盘符路径。 |
| Q17 | 预览互动组件契约兼容性 | **通过** | `interactions.json` 采用 `seven_step_card_flow`（5 卡完整字段 `step`/`title`/`prompt`/`optionsOrAction`/`revealEvidence`/`counterexample`/`businessTakeaway`，配 `counterexamples` 与 `recoveryGuide`），与 `preview/widgets.js` `mountSevenStepCardFlow` 契约完全兼容。 |

---

## 三、缺陷清单（P0 / P1 / P2）

- **P0（阻断项）**：`0` 项
- **P1（重要项）**：`0` 项
- **P2（非阻断优化建议）**：`3` 项
  1. **`E12-P2-01`（环节标题时长表述细微偏差）**：`courses/E12/timeline.json` 中 `E12_S2_03` 标题写为“15 分钟独立迁移……”，而该段 `durationMinutes` 为 `13`（实际总时长 45+45=90 闭合）。建议后续精修时将标题文案同步为“13 分钟独立迁移”以消除字面歧义。
  2. **`E12-P2-02`（邮件收件人字段风格一致性）**：`courses/E12/mail.json` 中 `from` 使用角色 ID（`"xu"`、`"lu"`），而 `to`/`cc` 使用中文姓名（`"陈一航"`、`"唐悦"`、`"许岚"`）。虽符合 `course-schema.json` 字符串数组约束，后续若预览端按角色 ID 渲染头像，可统一为标准角色 ID。
  3. **`E12-P2-03`（跨课商品名称基线提示）**：`E12` 为忠实承接仓库既有 `src/lesson/workshop.ts`（`db-e12.1`），采用 `P1=黔阳冰糖橙(2)、P2=湘西猕猴桃(3)、P3=炎陵黄桃(4)`（与 `COMMON_IDS.json` 的 `P2=麻阳冰糖橙礼盒、P3=湘西高山猕猴桃` 略有命名差异），已在 `lab/01` 注明来源。属合理兼容，仅作跨课整合备忘。

---

## 四、审核结论与交接

- **审核结论**：**`PASS`**（`P0=0, P1=0, P2=3`），准予进入“已通过内容审核”。
- **未实测项**：机房真实 SQL Server / SSMS 实机执行（`Msg 2627`/`Msg 547`、`@@ROWCOUNT`）及真实教室 90 分钟试讲，已按红线标注【尚待机房验证】。
- **下一步**：通知 `@coord-ops` 与 `@coordinator` 登记 E12 过审；审核官继续接收并独立审核后续指派课次（`E15`）。
