# E07 独立质量审核报告 · 《关系演算、安全性与等价性》

> **审核角色**：AG09 独立交叉审核官 Verifier-7（`a-story-cast` 兼任，覆盖 E-QA01～E-QA06）  
> **审核对象**：`../../courses/E07/`  
> **提审作者**：`@b-course-e01`（#77）  
> **审核轮次**：第 1 轮  
> **审核日期**：2026-12-15  
> **最终结论**：**`PASS`**（P0=0，P1=0，P2=1；含对 #92 新增跨文件师生隔离 P0 红线的复核清零）

---

## 1. 审核依据与独立性声明

- **唯一真源**：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[一页交接](../../../../../ai/BRIEF.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[统一规范 Schema](../../standards/course-schema.json)、[统一 ID 词典](../../standards/COMMON_IDS.json)、[全季剧情总轴](../../story/timeline-master.json) 与 [人物圣经](../../characters/CHARACTER_BIBLE.md)。
- **独立性声明**：本审核基于从磁盘实读 `courses/E07/` 全部 22 个交付文件、实跑官方校验脚本及独立 Python 数学复算完成；严格遵守独立 Verifier 铁律，未修改任何课程文件或他人目录，未连接真实 SQL Server 实例。

---

## 2. 交付清单核查（磁盘实读，共 19 项 / 22 个文件）

| 序号 | 预期路径 | 状态（存在/缺失/空文件） | 备注 |
| :---: | --- | :---: | --- |
| 1 | `lesson.json` | 存在（非空） | 75 行，对齐 Schema 1.0.0，K036–K039、T02、stage2、教室 |
| 2 | `objectives.json` | 存在（非空） | 65 行，3 个可检验学习目标全覆盖 K036–K039 |
| 3 | `timeline.json` | 存在（非空） | 234 行，45+45=90 分钟，buffer=6，省时 17 分钟精简方案闭合 |
| 4 | `story.json` | 存在（非空） | 170 行，两页开场 + 3 幕 + 主动识破分支 + 固定犯错归属 |
| 5 | `dialogue.json` | 存在（非空） | 207 行，8 条固定对白 + 3 触发器 + 3 角色边界与三级提示 |
| 6 | `mail.json` | 存在（非空） | 96 行，2 封来信（苏瑾评审 + 陆工 E08 预告）、回复模板与 2 条待办 |
| 7 | `im.json` | 存在（非空） | 104 行，2 频道 4 消息，全部 `interruptible: true` 与三项过期丢弃 |
| 8 | `events.json` | 存在（非空） | 82 行，2 事件合规 `EVT_E07_*`，跳过 E07 时明确屏蔽 E17 咖啡债 |
| 9 | `interactions.json` | 存在（非空） | 241 行，`seven_step_card_flow` 7 卡完整对接 `preview/widgets.js` |
| 10 | `acceptance.json` | 存在（非空） | 93 行，5 条验收标准、3 份交付物、隔离白名单与安全标志齐全 |
| 11 | `handbook.md` | 存在（非空） | 67 行，TRC/DRC/安全性/等价变换/边界条目 `#07`（无答案泄露） |
| 12 | `teaching-plan.md` | 存在（非空） | 55 行，完整 90 分钟七步闭环、思政、精简与断网预案 |
| 13 | `teacher-runbook.md` | 存在（非空） | 59 行，含讲评核对、头号防剧透铁律与应急话术（未入 `student/`） |
| 14 | `animation-storyboard.md` | 存在（非空） | 34 行，两页开场 + 5 镜头表，复用资产路径全有效 |
| 15 | `lab/` | 存在（3 文件） | `01-samples-e07.json`、`02-eval-calculus-e07.mjs`、`03-equivalence-and-safety-counterexamples.md` |
| 16 | `student/` | 存在（2 文件） | `E07-独立任务单.md`、`E07-反例归档与汇报模板.md`（零教师答案/零隐私） |
| 17 | `assets/asset-manifest.json` | 存在（非空） | 89 行，9 项复用仓库定稿资产，全部磁盘存在 |
| 18 | `tests/verify-e07.mjs` | 存在（非空） | 实跑 `123/123 PASS` |
| 19 | `HANDOFF.md` | 存在（非空） | 26 行，完整符合 `AGENTS.md` 六栏交接格式 |

---

## 3. 17 项严格审核矩阵（E-QA01 ～ E-QA06）

| 编号 | 审核维度 | 对应角色 | 检查项 | 结果 | 核查证据与说明 |
| :---: | --- | :---: | --- | :---: | --- |
| Q01 | 教学目标 | E-QA02 | 教学目标具体可检验，与验收证据一一对应 | **PASS** | `OBJ_E07_01`–`03` 分别对应 TRC/DRC 转写、3 组安全性判别修正、Dataset B 1 行 vs 2 行分叉及不臆测声明，证据类型全部命中 `COMMON_IDS`。 |
| Q02 | 知识映射 | E-QA02 | K 号与工单精确对齐 `课程与工单映射.json` | **PASS** | 精确覆盖 `T02` 与 `K036–K039`（4/4），复习衔接 `K027`/`K031` 置于 `reviewKnowledgePoints`，无误推先修。 |
| Q03 | 技术正确性 | E-QA01 | 关系演算、安全性与等价变换数学及工程定义严格正确 | **PASS** | TRC 存在与全称德摩根等价式正确；DRC 非输出列 `cty/oid/amt/st` 均施加 `∃` 绑定无自由变量悬空；安全表达式有限活动域 `dom(P)` 准确；选择下推 `σ_F(R ⋈ S) ≡ R ⋈ σ_F(S)` 与差集不可去筛选辨析无误；严守 Stage 2 不提前引入七表 SQL。 |
| Q04 | 验证口径 | E-QA01 | 严格区分五类验证口径，绝不冒充 SQL Server 实测 | **PASS** | 离线 Node.js 关系演算核对明确标为`沙盒实算`，业务推演标为`教学模拟`，`requiresRealSqlServerInPreview: false`，零虚报。 |
| Q05 | 数字独立复算 | E-QA01 | 所有样本集、三引擎、选择下推与安全探针经独立复算 100% 闭合 | **PASS** | 独立 Python 脚本与实跑 `02-eval-calculus-e07.mjs` 100% 吻合（详见第 4 节）。 |
| Q06 | 剧情连续性 | E-QA03 | 四线连贯、严守防剧透 C 社红线、衔接 E08 试运行 | **PASS** | 严守核心红线：使用专用合成测试社 `COOP_TEST_ZERO` 与 `COOP_TEST_CANCEL` 证伪等价性，全课对白/手册/模板反复声明“在未看真实月度订单全表前绝不推断真实山南合作社 `COOP_C` 经营实情”；课尾自然引出老周试运行与陆工两组相近库名预告 E08。 |
| Q07 | 不强迫犯错 | E-QA03 | 学生提前想到取消单时剧情平滑承接 | **PASS** | `story.json` 设有 `BR_E07_PROACTIVE_CANCEL_CATCH`（`isStudentProactiveCatch: true`），提前识破立即获苏瑾点赞并升格为形式化证明，绝不强迫先猜等价。 |
| Q08 | 跳课与记忆 | E-QA03 | 支持独立跳课；未经历事件不入回忆；跳过 E07 时屏蔽 E17 咖啡债 | **PASS** | `lesson.json.skipEntry` 注入 Dataset A/B 样本；`events.json` 明确 `requiresTeacherConfirm: true`、`revokeOnRollback: true` 及跳过 E07 在 E17 彻底屏蔽咖啡债台词。 |
| Q09 | 人物一致性 | E-QA04 | 苏瑾/陆沉/周明/陈一航/唐悦性格职责与犯错归属一致 | **PASS** | 陈一航主动押咖啡且先试写省略范围限定（`mistakeAttributionFixed: true`），唐悦质疑接赌，苏瑾主导边界反例，陆工只讲工程优化与连库提醒，老周保持纯产品业务视角不讲形式化数学。 |
| Q10 | AI 与语音边界 | E-QA04 | AI 不代做/不剧透/不打分；仅百炼 TTS 规范 | **PASS** | `dialogue.json` 明确 3 角色视野禁区（严禁剧透 COOP_C 真相、严禁代写完整答卷）、L1–L3 递进提示与离线兜底文本；仅引用百炼预设音色，无本地语音推理。 |
| Q11 | 90 分钟节奏 | E-QA06 | 45+45 分钟精确闭合，含缓冲与精简方案 | **PASS** | 第 1 节 `6+6+13+10+10=45` 分，第 2 节 `15+13+7+4+6=45` 分，总计 90 分（缓冲 6 分）；精简方案省 17 分（保底 73 分 = `10+13+6+10+23+7+4` 算术完全闭合）。 |
| Q12 | 控场与断网 | E-QA06 | 具备断网降级、教师控场点及 IM 可打断/过期丢弃 | **PASS** | 4 个 `teacherControlPoints` 覆盖 F7/F8/重置；离线脚本与卡片流零外网依赖；全部 4 条 IM 消息均满足 `interruptible: true` 与三项 `expirePolicy: true`。 |
| Q13 | 闭环与反例 | E-QA06 | 完整七步教学闭环 + 2 个真实反例与恢复方案 | **PASS** | 完整覆盖业务问题→预测→操作→反例→原因→观察→业务解释；具备 `CE_E07_01`（取消单分叉）与 `CE_E07_02`（不安全否定式）及重置恢复指引。 |
| Q14 | 师生隔离隐私 | E-QA05 | `student/` 与邮件附件零教师走课单、零 `teacherOnlyFiles` 挂载、零隐私 | **PASS** | 逐行核读 `student/` 2 份文件均为留白作答结构；复核磁盘最新 `mail.json` 确认 `#92` 检出的 `ATT_E07_02` 已替换为学生安全文件 `./handbook.md`，升级版 `validate-all.mjs` 跨文件隔离红线 `P0=0` 通过。 |
| Q15 | 内容真实度 | E-QA05 | 零占位符、零敷衍短文、零机械套模板 | **PASS** | 全量扫描零占位符，E07 独具“赌约思辨与反例证伪型”鲜明节奏与形式化演练深度。 |
| Q16 | Schema 与路径 | E-QA05 | 符合 Schema 与 `COMMON_IDS`，相对路径全部有效 | **PASS** | 实跑 `validate-all.mjs --lesson E07 --no-report --run-lesson-tests` 得 `PASS [P0=0, P1=0, 时长=90分]`；全部 9 项复用资产磁盘核验存在。 |
| Q17 | 预览互动契约 | E-QA05 | `interactions.json` 等可被 `preview/widgets.js` 正确消费 | **PASS** | `seven_step_card_flow` 的 7 张 `config.cards` 完整提供 `step/title/prompt/optionsOrAction/revealEvidence/counterexample/businessTakeaway` 字段，直接匹配 `mountSevenStepCardFlow`。 |

---

## 4. 业务数字与三引擎独立复算记录

- **实跑命令 1**：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E07 --no-report --run-lesson-tests` → **`PASS [P0=0, P1=0, 时长=90分]`**（含 `verify-e07.mjs` 123/123 通过）。
- **实跑命令 2**：`node work/antigravity/ag09-swarm/courses/E07/lab/02-eval-calculus-e07.mjs` → exit 0。
- **独立 Python 复算结果对照**：
  1. **Dataset A（3 社：`COOP_A/COOP_B/COOP_TEST_ZERO`；2 笔已支付单：`O701=100, O702=200`）**：
     - 独立复算 TRC / DRC / 关系代数差集：规则甲 = `["COOP_TEST_ZERO"]`（1 行），规则乙 = `["COOP_TEST_ZERO"]`（1 行），巧合一致 → **与文档 100% 闭合**。
  2. **Dataset B（4 社新增 `COOP_TEST_CANCEL`；3 笔订单新增 `O703=60 状态=已取消`）**：
     - 独立复算 TRC / DRC / 关系代数差集：规则甲 = `["COOP_TEST_ZERO"]`（1 行），规则乙 = `["COOP_TEST_CANCEL", "COOP_TEST_ZERO"]`（2 行），差异社 = `COOP_TEST_CANCEL` → **与文档 100% 闭合**。
  3. **选择下推等价变换（Dataset B）**：
     - 变换前先连接 `Cooperative ⋈ OrderRecord` 产生 3 行再滤 `已支付` → `[COOP_A:O701, COOP_B:O702]`；变换后先滤 `OrderRecord` 得 2 行再连接 → `[COOP_A:O701, COOP_B:O702]`，结果完全一致且中间行数 `3 → 2` → **与文档 100% 闭合**。
  4. **安全性探针**：
     - 扩展宇宙加入 `COOP_99999` 与 `MARS_ORANGE` 后，无范围限定否定式输出 `["COOP_99999", "COOP_TEST_ZERO", "MARS_ORANGE"]`（泄漏 2 条越界虚拟元组）；补 `Cooperative(t)` 后输出 `["COOP_TEST_ZERO"]` → **与文档 100% 闭合**。
  5. **课时与精简算术**：`6+6+13+10+10 = 45`，`15+13+7+4+6 = 45`，合计 `90`；保底路径 `10+13+6+10+23+7+4 = 73 = 90 - 17` → **100% 闭合**。

---

## 5. 分级缺陷清单

> 注：`#92` 跨文件师生隔离新规检出的 `MAIL_E07_01` 附件 `ATT_E07_02` 命中 `teacherOnlyFiles` 问题，经实读磁盘最新 `mail.json#L29-L34` 已确认由 `@b-course-e01` 替换为学生安全文件 `./handbook.md`，并经升级版 `validate-all.mjs --lesson E07 --no-report --run-lesson-tests` 复测 `PASS [P0=0, P1=0]` 清零。

| 缺陷编号 | 等级 | 关联检查项 | 文件与定位 | 问题描述（附实测证据） | 建议优化（非阻断） |
| :---: | :---: | :---: | --- | --- | --- |
| `DEF-E07-01` | **P2** | Q09/Q17 | `im.json#L28-L38` | `IM_E07_01` 顶层 `sender` 固定为 `"chen"`，其 `heroVariant.chen` 文本写为“唐悦回你一条私信：...”，若预览器仅按顶层 `sender` 渲染头像，在选陈一航视角时会出现发件人头像与回信口吻轻微不一致。 | 后续润色时可在 `heroVariant.chen` 改为陈一航自发口吻，或由预览器结合 `heroDependent` 动态切换邻座头像。 |

---

## 6. 审核流转与下一步

- **当前结论**：**`PASS`**（P0=0，P1=0，P2=1）
- **流转动作**：已通知 `@coord-ops` 将 **E07** 更新为“已通过内容审核”，并同步向 `@coordinator` 与 `@b-course-e01` 汇报审核结果与 1 条非阻断 P2 建议。
