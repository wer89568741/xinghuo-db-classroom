# E03 独立质量审核报告 · 《数据模型、实体与联系》

> **审核角色**：AG09 第八独立质量审核官（Verifier-8 · `b-course-e01` 兼任，独占 `qa/reviews-batch8/`，严守“互不审自写课”原则）  
> **审核对象**：`../../courses/E03/`（《两位陈老师，五箱橙子》，工单 `T01`，`K010–K024`）  
> **提审作者**：`@b-course-e02`（`#73`）  
> **审核轮次**：第 1 轮  
> **审核日期**：2026-12-15  
> **最终结论**：**`PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 3`）

---

## 1. 审核依据与独立性声明

- **唯一真源**：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[统一规范 Schema](../../standards/course-schema.json)、[统一 ID 词典](../../standards/COMMON_IDS.json)、[17 项验收标准](../automation/ACCEPTANCE_CRITERIA.md)。
- **独立性声明**：本审核基于从磁盘逐一实读 `courses/E03/` 全部 23 个交付文件、实跑自动验收脚本及独立编写 Node.js 算术/路径/合约核验完成，未修改 `courses/E03/` 任何内容，未触碰他人审核目录，未连接任何真实 SQL Server 实例。

---

## 2. 交付清单核查（磁盘实读）

| 序号 | 预期路径 | 状态（存在/缺失/空文件） | 备注 |
| --- | --- | --- | --- |
| 1 | `lesson.json` | 存在（2,318 字节） | `E03 / T01 / K010–K024 / stage1 / 教室 / 90 分钟` 完整匹配 |
| 2 | `objectives.json` | 存在（5,718 字节） | 4 条可检验目标覆盖全部 15 个 K 号 |
| 3 | `timeline.json` | 存在（12,887 字节） | `45+45=90` 分钟连续闭合，含 `3+2=5` 分钟缓冲、精简与断网方案 |
| 4 | `story.json` | 存在（10,430 字节） | 两页动态开场 + 4 幕 + `BR_E03_PROACTIVE_MODEL`（`isStudentProactiveCatch: true`） |
| 5 | `dialogue.json` | 存在（14,067 字节） | 8 条固定对白、3 个教师触发器、5 位角色 AI 边界与 3 级提示阶梯 |
| 6 | `mail.json` | 存在（5,535 字节） | 老周/许岚双邮件、2 个有效相对路径附件、回信模板与 3 项未完跟踪 |
| 7 | `im.json` | 存在（3,479 字节） | 2 频道 + 4 消息，全员 `interruptible: true` 且三项 `expirePolicy` 全 `true` |
| 8 | `events.json` | 存在（3,661 字节） | 2 个核心事件均含教师确认写入、回退撤回与跳课兜底 |
| 9 | `interactions.json` | 存在（11,688 字节） | 精准对接 `entity_field_classifier`（4 实体 + 12 字段 + 涨价对照 + 4 守门员） |
| 10 | `acceptance.json` | 存在（3,743 字节） | 4 条验收标准、5 项交付物、严格白名单与隐私安全声明 |
| 11 | `handbook.md` | 存在（7,380 字节） | 完整覆盖三要素、三层模型、E-R 图元、层次/网状/关系模型、术语与三类完整性 |
| 12 | `teaching-plan.md` | 存在（9,110 字节） | 七步闭环完整，含 9 分钟精简方案与断网方案 |
| 13 | `teacher-runbook.md` | 存在（9,334 字节） | 含教师核对口径、话术、排障与严格隔离声明 |
| 14 | `animation-storyboard.md` | 存在（4,735 字节） | 两页开场 + 5 镜分镜，双比例隔离清晰 |
| 15 | `lab/` | 存在（3 个文件） | `paper-slips-raw.json`、`verify-entities-and-price.mjs`、`counterexamples.md` |
| 16 | `student/` | 存在（3 个文件） | `task-sheet.md`、`practice-log.md`、`submission-template.md`（零参考答案泄露） |
| 17 | `assets/asset-manifest.json` | 存在（4,562 字节） | 15 项复用资产物理存在性 15/15 通过 |
| 18 | `tests/verify-e03.mjs` | 存在（8,381 字节） | 离线运行通过（291/291 PASS） |
| 19 | `HANDOFF.md` | 存在（4,123 字节） | 符合 `AGENTS.md` 六段交接规范，明确列示未实测项 |

---

## 3. 17 项严格审核矩阵（E-QA01 ～ E-QA06）

| 编号 | 审核维度 | 对应角色 | 检查项 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- | --- | --- |
| Q01 | 教学目标 | E-QA02 | 教学目标具体可检验，与验收证据一一对应 | **PASS** | `objectives.json` 4 条目标均含具体可测量行为（12 字段分类、440 vs 472 复算、PK/FK 标注、4 组守门员拦截与三项物流追问）及对应 `evidenceType`，与 `student/` 任务闭环。 |
| Q02 | 知识映射 | E-QA02 | K 号与工单精确对齐 `课程与工单映射.json` | **PASS** | 核对 `tools/context.py E03 T01` 与映射真源：`T01`、`K010–K024` 共 15 个知识点零遗漏、零编造，且在 `handbook.md`/`teaching-plan.md`/`objectives.json` 逐点落地。 |
| Q03 | 技术正确性 | E-QA01 | 模型、术语、主外码与三类完整性符合数据库原理规范，阶段不超前 | **PASS** | 严格停留在 `stage1` 四张候选实体表（`Customer`/`Product`/`Orders`/`OrderItem`），未提前灌输七表或 3NF/SQL 建表；复合主码 `(OrderID, ProductID)`、外码参照与 K022/K023/K024 界定准确无误。 |
| Q04 | 验证口径 | E-QA01 | 严格区分五类口径，不以 SQLite 冒充 SQL Server | **PASS** | JSON 内统一标为 `教学模拟`，未连接真实 SQL Server，未虚报 `SQL Server正式实测`（细节措辞统一建议见 P2-03）。 |
| Q05 | 数字独立复算 | E-QA01 | 所有业务样例、表格与预期结果经独立复算 100% 闭合 | **PASS** | 独立运行 `lab/verify-entities-and-price.mjs` 并自编脚本从 `paper-slips-raw.json` 重算：`O0301 = 5×55 = 275` vs `5×59 = 295`（+20），`O0302 = 3×55 = 165` vs `3×59 = 177`（+12），合计 `440` vs `472`（偏差 `32` 元），100% 闭合。 |
| Q06 | 剧情连续性 | E-QA03 | 四线连贯、未发生事件不剧透 | **PASS** | 顺接 E02 两位同名陈老师回电证实，陈一航收起补发便签，单列待查物流事实，尾声唐悦推出含两种水果的混合订单自然衔接 E04，零剧透后续课次。 |
| Q07 | 不强迫犯错 | E-QA03 | 学生提前识破时可平滑承接 | **PASS** | `story.json` 提供 `BR_E03_PROACTIVE_MODEL`（`isStudentProactiveCatch: true`），提前识破同名冲突与历史价冻结时直接进入精准拆单与量化 32 元偏差挑战。 |
| Q08 | 跳课与记忆 | E-QA03 | 支持独立跳课与前情补充；未经历事件不入回忆 | **PASS** | `lesson.json.skipEntry` 与 `events.json.skipModeFallback` 均提供 1 分钟双纸单速览卡，并显式屏蔽 E01 拉错门与 E02 课堂即兴玩笑；跨课记忆均要求教师确认且支持回退撤回。 |
| Q09 | 人物一致性 | E-QA04 | 性格职责与犯错归属一致，不把全员写成老师 | **PASS** | `mistakeAttributionFixed: true`（双视角均固定陈一航拟补发便签、唐悦拦单拆表）；老周严守客户与价格口碑视角（`forbiddenActions` 明令禁止讲数据库术语），许岚把关决策与物流边界，陆工负责模型与完整性点拨。 |
| Q10 | AI 与语音边界 | E-QA04 | AI 不代跑/剧透/打分，仅百炼 TTS 规范 | **PASS** | `dialogue.json` 5 位角色均列明知识视野、禁止动作与 3 级提示阶梯；`ttsVoicePreset` 命中百炼规范，`audioFile: null` 离线纯字幕可用，严禁本地语音推理。 |
| Q11 | 90 分钟节奏 | E-QA06 | 45+45 分钟精确闭合，含缓冲与精简方案 | **PASS** | 独立核验：`5+7+12+10+8+3 = 45` 分钟 + `11+12+11+5+4+2 = 45` 分钟 = `90` 分钟；显式缓冲 `3+2 = 5` 分钟；精简方案可追回 9 分钟并保底核心路径。 |
| Q12 | 控场与断网 | E-QA06 | 断网降级、暂停/静音/跳课与过期消息丢弃 | **PASS** | 具备 4 个教师控场点（含 `pause_F8`/`quiet_F7`/`reset_lab`/`step_back`），完整离线替代方案，`im.json` 全部 4 条消息满足可打断且切课/重跑/重置立即丢弃。 |
| Q13 | 闭环与反例 | E-QA06 | 七步闭环完整，具备典型反例与恢复方案 | **PASS** | 完整覆盖 7 步教学闭环；配备 3 大反例（姓名作主码、不存历史成交价、5-3 盲目补发）及 4 组完整性守门员样例，含一键重置与复核指引。 |
| Q14 | 师生隔离隐私 | E-QA05 | `student/` 零教师走课单、零完整解答、零真实隐私 | **PASS** | 逐行通读 `student/` 下全部 3 份文档：仅含引导填空与待归类字段池，零标准答案泄露、零教师走课单词条、联系方式统一为“合成专线-0001/0002”，零隐私与密钥。 |
| Q15 | 内容真实度 | E-QA05 | 零占位符、零敷衍短文、零机械套模板 | **PASS** | `validate-all.mjs` 对 E01/E02/E03/E06/E07/E09 六课联合扫描得 `PASS=6 WARN=0 FAIL=0`，零占位符、零跨课高相似度告警。 |
| Q16 | Schema 与路径 | E-QA05 | 符合 Schema/COMMON_IDS，相对路径有效且零盘符路径 | **PASS** | 实跑 `validate-all.mjs --lesson E03 --no-report --run-lesson-tests` 零 P0/P1 错误；独立验证 `asset-manifest.json` 中 15/15 复用资产文件全部在磁盘真实存在。 |
| Q17 | 预览互动契约 | E-QA05 | `interactions.json` 可被 `preview/widgets.js` 消费 | **PASS** | 核对 `preview/widgets.js` 中 `mountEntityFieldClassifier`：`interactions.json` 精准提供 `entities`（4 项）及 `sourceSlip.fields`（12 项，全部 `targetEntity` 100% 命中 `entities`），离线可正常渲染与计分。 |

---

## 4. 自动化校验与业务数字独立复算记录

1. **自动化验收命令**：
   - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E03 --no-report --run-lesson-tests` → 退出码 `0`，**`PASS [P0=0, P1=0, 时长=90分]`**，`K覆盖=15/175`（`verify-e03.mjs` 291/291 通过）。
   - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E01,E02,E03,E06,E07,E09 --no-report` → 退出码 `0`，**`PASS=6 WARN=0 FAIL=0`**，零跨课相似度告警。
2. **业务数字独立复算（读取 `lab/paper-slips-raw.json` 独立脚本计算）**：
   - 昨日历史成交价（`¥55/箱`）：`O0301`（5 箱）= `275` 元，`O0302`（3 箱）= `165` 元，合计 **`440` 元**（与文档完全一致）。
   - 误用今日目录价（`¥59/箱`）：`O0301` = `295` 元（+20），`O0302` = `177` 元（+12），合计 **`472` 元**（偏差 **`+32` 元**，与文档完全一致）。
   - 资产与时长核验：`reusedAssets = 15/15` 物理存在，`s1 = 45`，`s2 = 45`，`total = 90`，`buffer = 5`，`fields = 12`（0 无效目标实体）。

---

## 5. 分级缺陷清单

| 缺陷编号 | 等级 | 关联检查项 | 文件与定位 | 问题描述（附实测证据） | 建议改进方式（非阻断） |
| --- | --- | --- | --- | --- | --- |
| `E03-P2-01` | **P2** | Q15 / Q17 | `teaching-plan.md`、`teacher-runbook.md`、`animation-storyboard.md` vs `interactions.json`、`student/practice-log.md` | `interactions.json` 与 `timeline.json` 为 12 项字段归类池，`student/practice-log.md` 列出 13 个字段（含 `CoopID`、`OrderStatus`），而教案/走课单/分镜局部文案仍写“10 个核心字段”。不影响程序运行与教学闭环，但数字表述略有出入。 | 后续统一修订文案为“12 项互动字段池（纸面练习另附 `CoopID`/`OrderStatus` 拓展核对）”。 |
| `E03-P2-02` | **P2** | Q06 / Q08 | `events.json` L10 | 前置事件 ID 写为 `EVT_E02_TWO_TEACHER_CENS_HOOK`（`CENS` 略漏字母 `H`），后续跨课联动建议与 `story/timeline-master.json` 中 E02 事件 ID 做最终命名统一。 | 在全学期事件联调阶段与全局时间轴做一次性拼写/ID 对齐。 |
| `E03-P2-03` | **P2** | Q04 | `handbook.md`、`lab/paper-slips-raw.json`、`lab/counterexamples.md` | JSON 的 `verificationLabel` 严格命中规范枚举 `教学模拟`，但文档副标题使用“教学模拟 / 离线算术复核”非标准组合词。 | 后续润色时可顺手统一标为规范枚举 `教学模拟 / 沙盒实算`。 |

---

## 6. 审核流转与下一步

- **当前结论**：**`PASS`**（P0 = 0，P1 = 0，P2 = 3）
- **流转动作**：已同步登记至 [LEDGER-B8.json](./LEDGER-B8.json)，即刻在看板通知 `@coord-ops` 将 **E03** 状态更新为“已通过内容审核”，并汇报 `@coordinator`（抄送 `@b-course-e02` 知悉 3 条非阻断 P2 建议）。
