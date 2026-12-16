# E04 独立质量审核报告 · 《实验一 · E-R 图转关系模型》

> **审核角色**：AG09 第三独立质量审核官（`qa-verifier-3`，覆盖 E-QA01～E-QA06）  
> **审核对象**：`../../courses/E04/`  
> **提审作者**：`@b-course-e04`（看板 `#50` 提审，`#55`/`#56` 分流至 `qa-verifier-3`）  
> **审核轮次**：第 1 轮  
> **审核日期**：2026-12-15  
> **最终结论**：**`PASS`**（P0 = 0，P1 = 0，P2 = 3）

---

## 1. 审核依据与独立性声明

- **唯一真源**：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[统一规范 Schema](../../standards/course-schema.json)、[统一 ID 词典](../../standards/COMMON_IDS.json)、[Schema 实施手册](../../standards/SCHEMA_GUIDE.md)、[17 项验收标准](../automation/ACCEPTANCE_CRITERIA.md)、[统一剧情时间轴](../../story/timeline-master.json)、[数据库演进蓝图](../../database/schema-evolution.json)。
- **独立性声明**：本审核基于磁盘实读 `courses/E04/` 全部 23 个交付文件、自动化校验与独立脚本复算完成，**未修改任何课程文件、脚本或代码，未连接真实 SQL Server 实例，未执行任何 git 操作，未触碰他人审核目录**。

---

## 2. 交付清单核查（磁盘实读，19 项 / 23 文件）

| 序号 | 预期路径 | 状态 | 实测字节数 / 备注 |
| --- | --- | --- | --- |
| 1 | `lesson.json` | 存在且非空 | 2,175 B，`E04` / `T01` / `K171` / `stage1` / `机房` / `实验` / 90 分 |
| 2 | `objectives.json` | 存在且非空 | 5,270 B，4 条可检验目标（`OBJ_E04_01`～`04`），全绑 `K171` |
| 3 | `timeline.json` | 存在且非空 | 13,302 B，两节 45+45=90 分，8 分缓冲，11 分精简，完整断网预案 |
| 4 | `story.json` | 存在且非空 | 11,533 B，两页开场 + 4 幕 + 2 个 `isStudentProactiveCatch: true` 分支 |
| 5 | `dialogue.json` | 存在且非空 | 17,606 B，11 句固定对白含百炼 `spokenText` + 3 触发器 + 4 角色 AI 边界 |
| 6 | `mail.json` | 存在且非空 | 5,791 B，2 封收件 + 回复模板 + 2 项未完成事项跟踪（多批发货 & E05 预告） |
| 7 | `im.json` | 存在且非空 | 4,686 B，2 频道 + 5 条消息，全部 `interruptible: true` 且三项 `expirePolicy` 全 `true` |
| 8 | `events.json` | 存在且非空 | 5,244 B，3 事件均 `requiresTeacherConfirm: true`、`revokeOnRollback: true` 且具跳课前情 |
| 9 | `interactions.json` | 存在且非空 | 19,785 B，`er_to_relation_mapper` 契约字段完整，含 3 反例与 3 互检场景 |
| 10 | `acceptance.json` | 存在且非空 | 3,502 B，4 维验收标准、3 交付物与严格师生隔离白名单/禁入词 |
| 11 | `handbook.md` | 存在且非空 | 4,787 B，值班手册建模五步法与三口诀，不含单课现成参考解 |
| 12 | `teaching-plan.md` | 存在且非空 | 7,009 B，90 分钟七步闭环教学方案、左右栏板书对照与应急预案 |
| 13 | `teacher-runbook.md` | 存在且非空 | 8,115 B，教师专用走课单、巡堂 4 类卡点点拨与标准五表评分参考 |
| 14 | `animation-storyboard.md` | 存在且非空 | 5,973 B，两页开场与四幕镜头表，严守四画面分场制 |
| 15 | `lab/` | 存在且非空 | 4 文件：`mixed-order-sample.json`、`correct-relation-schemas.json`、`wrong-models-counterexamples.md`、`schema-mapping-check.mjs` |
| 16 | `student/` | 存在且非空 | 2 文件：`实验一-E-R图转关系模型指导书.md`、`同桌互检与关系模式记录表.md`（零参考解） |
| 17 | `assets/asset-manifest.json` | 存在且非空 | 4,117 B，11 项复用资产与 `styleSpecRef` 及 P0 计划素材降级路径均实盘存在 |
| 18 | `tests/verify-e04.mjs` | 存在且非空 | 8,977 B，126 项零依赖单课离线自检全部通过 |
| 19 | `HANDOFF.md` | 存在且非空 | 4,741 B，按 `AGENTS.md` 规范填写完整交接记录 |

---

## 3. 17 项严格审核矩阵（E-QA01 ～ E-QA06）

| 编号 | 审核维度 | 对应角色 | 检查项 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- | --- | --- |
| Q01 | 教学目标 | E-QA02 | 教学目标具体可检验，与验收证据一一对应 | **PASS** | `objectives.json` 4 项目标（`OBJ_E04_01`～`04`）均使用可观察动作动词，逐条绑定 `K171` 与证据类型（`schema_artifact`/`business_explanation`/`risk_and_handover`），与 `acceptance.json`（`ACC_E04_01`～`04`）及 `student/` 任务闭环。 |
| Q02 | 知识映射 | E-QA02 | K 号与工单精确对齐 `课程与工单映射.json` | **PASS** | 核对 `课程与工单映射.json` 第 4 课（`session: 4`, `week: 2`, `periods: 2`, `format: 实验`, `tickets: ["01"]`, `sections: ["8.1"]`, `K171: E-R图设计步骤`），与 `lesson.json`（`T01`、`K171`、`stage1`、90 分钟）100% 一致，先修 `K014/K015/K016/K021` 合理。 |
| Q03 | 技术正确性 | E-QA01 | 表结构/主外键/关系模型转换规范且阶段不超前 | **PASS** | 严格停留在 Stage 1 概念建模与关系模式转换，未提前塞入 SQL Server 建表脚本。4 实体、3 联系（供货 1:N、下单 1:N、包含 M:N）正确转换为 5 张关系模式；`OrderItem` 复合主码 `(OrderID, ProductID)` + 双外码 + 联系属性 `Quantity`/`UnitPrice`（区分 `Product.CurrentPrice`）规范严谨；4 条 FK 参照闭合；多批发货单列为七表外扩展（`Shipment`/`ShipmentItem`）不污染核心模型。 |
| Q04 | 验证口径 | E-QA01 | 严格区分五类验证口径，不虚报 SQL Server 实测 | **PASS** | 全包统一准确标注 `静态语法核对` + `教学模拟`，`requiresRealSqlServerInPreview: false`，无任何虚报 `SQL Server正式实测` 或连接真实库指令。 |
| Q05 | 数字独立复算 | E-QA01 | 业务样例、表格与预期结果经独立复算 100% 闭合 | **PASS** | 独立 Node 脚本及手工复算全数闭合（详见第 4 节）：`O0401 = 371` 元、现价误算 `391` 元（差 `20` 元）、`O0402 = 216` 元、两单合计 `587` 元 / `11` 箱、`P1` 跨 2 单 `8` 箱、分批发货 `3 + 2 = 5` 箱。 |
| Q06 | 剧情连续性 | E-QA03 | 四线连贯、不剧透未发生事件 | **PASS** | 承接 E03（`EVT_E03_ENTITY_SPLIT` 两位同名陈老师 C1/C2 区分与历史价冻结），自然落脚 E04（`EVT_E04_ER_MIXED_ORDER`），尾声由周明提出“换存储位置会改订单吗”精准引出 E05；`aiRoleBoundaries` 明确隔离 E05–E24 未发生事件。 |
| Q07 | 不强迫犯错 | E-QA03 | 学生提前识破时可平滑承接 | **PASS** | `story.json` 包含 2 个 `isStudentProactiveCatch: true` 分支（`BR_E04_01_PROACTIVE`、`BR_E04_03_PROACTIVE_PK`），并在 `teacher-runbook.md` 明确给出提前识破时的正向承接话术，不强迫学生先犯错。 |
| Q08 | 跳课与记忆 | E-QA03 | 支持独立跳课与前情补充；教师确认写记忆 | **PASS** | `lesson.json` 含完整 `skipEntry`（`recapSummary`、`injectedArtifacts`、`defaultPriorState`）；`events.json` 三事件均配置 `requiresTeacherConfirm: true`、`revokeOnRollback: true` 与 `skipModeFallback`（含 `suppressJokesOrCallbacks` 屏蔽未经历前课梗）。 |
| Q09 | 人物一致性 | E-QA04 | 角色口吻、职责与固定犯错归属一致 | **PASS** | 陈一航动手快（画三层组织架构图、试提重复列）、唐悦逻辑敏锐带同事吐槽（拿混合订单破局与挑出分车边界）、陆沉沉稳带教不包办、周明纯业务视角提问；`mistakeAttributionFixed: true` 严守；双视角说明清晰（见 P2-01 对白微调建议）。 |
| Q10 | AI 与语音边界 | E-QA04 | AI 边界清晰、仅百炼 TTS 规范、无本地语音推理 | **PASS** | `dialogue.json` 含 4 角色完整 `aiRoleBoundaries` 与 3 级 `hintLadder`，明令禁止直接给标准答案、代画图、打分或剧透；11 句对白全部配自然中文 `spokenText` 及阿里云百炼音色预设，`asset-manifest.json` 声明严禁本机本地 TTS 推理。 |
| Q11 | 90 分钟节奏 | E-QA06 | 45+45 分钟精确闭合且可行，含缓冲与精简方案 | **PASS** | `timeline.json` 第 1 节 `6+8+6+20+5 = 45` 分，第 2 节 `8+15+8+6+8 = 45` 分，总计 90 分钟；含 8 分钟弹性缓冲与 11 分钟精简方案（`3+3+5=11` 分），机房实操 35 分钟 + 同桌盲测 8 分钟配比真实可行，与 `teaching-plan.md`、`teacher-runbook.md`、`student/` 指导书时间分段完全一致。 |
| Q12 | 控场与断网 | E-QA06 | 断网降级、F7/F8 控场、IM 可打断与过期丢弃 | **PASS** | `timeline.json` 具备完整 `offlineFallback`（本地预览器 + Draw.io 离线版/A4 方格纸 + 纯字幕）与 4 处 `teacherControlPoints`；`im.json` 5 条消息全部 `interruptible: true`、`silentByDefault: true` 且三项 `expirePolicy` 全为 `true`。 |
| Q13 | 闭环与反例 | E-QA06 | 七步教学闭环完整，具真实可操作反例与恢复方案 | **PASS** | `timeline.json`、`interactions.json` 与 `teaching-plan.md` 完整落地七步教学闭环；`lab/wrong-models-counterexamples.md` 与 `interactions.json` 给出 3 类典型反例（组织架构树、Orders 重复列、漏存 UnitPrice）及清晰恢复路径。 |
| Q14 | 师生隔离隐私 | E-QA05 | `student/` 零参考解/教师走课单，全包零隐私密钥 | **PASS** | 实读 `student/` 下两份文件：仅含业务样本、预测思考题、步骤指引与空白填写表，零五表参考答案泄露，零 `teacher-runbook`；手机号/座机统一为 `00000000001`/`0745-0000001` 脱敏合成号，零真实学生信息与凭证。 |
| Q15 | 内容真实度 | E-QA05 | 零占位符、零空文件、零机械套模板 | **PASS** | 全包 23 个文件实质内容充实（JSON/MD 2KB–19KB），自动与人工扫描零 `TODO`/`TBD`/`待补充` 等占位词，剧情、反例与机房互检流程高度贴合 E04 主题。 |
| Q16 | Schema 与路径 | E-QA05 | 严格符合 Schema/COMMON_IDS，相对路径全有效 | **PASS** | `validate-all.mjs --lesson E04 --no-report --run-lesson-tests` 零 P0/P1 通过；实检全部 Markdown 相对链接与 `assets/asset-manifest.json`（11 复用资产 + `styleSpecRef` + 降级底图）均实盘存在，零盘符绝对路径。 |
| Q17 | 预览互动契约 | E-QA05 | `interactions`/`mail`/`im`/`assets` 可被预览器消费 | **PASS** | `interactions.json` 严格命中 `SCHEMA_GUIDE.md` 第 3 节 `er_to_relation_mapper` 契约（含 `mixedOrderSample`/`entities`/`relationships`/`relationSchemas`/`steps`/`validationRules`/`counterexamples`/`recoveryGuide`）；`tests/smoke-preview.mjs --port 4297` 实测 `62/62 PASS`（注：预览器 `widgets.js` 动态消费扩展属于预览器侧优化，不构成 E04 缺陷）。 |

---

## 4. 自动化实测与业务数字独立复算记录

### 4.1 自动化校验实测命令与结果

1. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E04 --no-report --run-lesson-tests`
   - 结果：**PASS**（`已落盘=1/1 | PASS=1 WARN=0 FAIL=0 | P0=0, P1=0, 时长=90分 | K覆盖=1/175`，内含 `tests/verify-e04.mjs` 126/126 全过）。
2. `node work/antigravity/ag09-swarm/courses/E04/lab/schema-mapping-check.mjs`
   - 结果：**PASS**（`5表关系模式与4条外码闭合 | O0401=371元(现价误算391元, 跨2社) | O0402=216元 | P1跨2单共8箱 | 分批发货3+2=5箱`）。
3. `node work/antigravity/ag09-swarm/tests/smoke-preview.mjs --port 4297`
   - 结果：**PASS**（`passed=62 failed=0`）。

### 4.2 独立复算明细对照表

| 复算项 | 原始样本与公式 | 文档声称值 | 独立复算值 | 结论 |
| --- | --- | --- | --- | --- |
| `O0401` 历史成交总额 | `P1(5×55=275) + P5(2×48=96)` | `371` 元 | `371` 元 | 一致 |
| `O0401` 误用现价总额 | `P1(5×59=295) + P5(2×48=96)` | `391` 元 | `391` 元 | 一致 |
| 漏存 `UnitPrice` 偏差 | `391 - 371` | `+20` 元 | `+20` 元 | 一致 |
| `O0401` 跨社与箱数 | `COOP_A(P1)` + `COOP_B(P5)`；`5 + 2` | 跨 2 社 / 7 箱 | 跨 2 社 / 7 箱 | 一致 |
| `O0402` 历史成交总额 | `P1(3×59=177) + P3(1×39=39)` | `216` 元 | `216` 元 | 一致 |
| 两单总计金额与箱数 | `371 + 216`；`7 + 4` | `587` 元 / `11` 箱 | `587` 元 / `11` 箱 | 一致 |
| `P1` 跨单累计箱数 | `O0401(5) + O0402(3)` | 2 单 / `8` 箱 | 2 单 / `8` 箱 | 一致 |
| 多批发货扩展求和 | `SH01(3) + SH02(2)` | `5` 箱（七表外） | `5` 箱 | 一致 |
| 90 分钟课堂总时长 | 第1节 `6+8+6+20+5` + 第2节 `8+15+8+6+8` | `45 + 45 = 90` 分 | `45 + 45 = 90` 分 | 一致 |
| 进度落后精简节省 | `3 + 3 + 5`（E04_S1_05 / S2_01 / S2_05） | `11` 分钟 | `11` 分钟 | 一致 |

---

## 5. 分级缺陷清单

- **P0（阻断性缺陷）**：0 项
- **P1（重要缺陷）**：0 项
- **P2（改进建议，不阻断 `PASS`）**：3 项

| 缺陷编号 | 等级 | 关联检查项 | 文件与定位 | 问题描述（附实测证据） | 建议优化方向（可选） |
| --- | --- | --- | --- | --- | --- |
| `E04-P2-01` | P2 | Q09 | `dialogue.json` (`DLG_E04_01`, `DLG_E04_02`) | `heroVariant` 在非当前主角视角下混入了第三人称旁白（如 `speaker: "chen"` 时 `heroVariant.tang` 为“陈一航把合作社画在最上面……”），在预览器气泡中以说话人口吻渲染时略有叙事视角混杂。 | 建议将 `heroVariant` 统一为说话人的第一人称台词微调，避免在对话气泡中出现第三人称旁白。 |
| `E04-P2-02` | P2 | Q06 | `story.json` (`storylines`) vs `events.json` (`EVT_E04_MULTIBATCH_BOUNDARY_NOTE`) | `events.json` 第 3 个事件标注 `storyline: "value"`，而 `story.json` 顶层 `storylines` 数组为 `["career", "growth", "bond"]`，未列入 `"value"`。 | 建议在 `story.json.storylines` 补入 `"value"` 以实现两文件主线声明完全对齐。 |
| `E04-P2-03` | P2 | Q14 / Q03 | `mail.json` (`replyTemplate.subjectTemplate`) & `lab/mixed-order-sample.json` (`P5`) | 1) 邮件主题模板写了 `[姓名/学号后四位]`，而 `student/同桌互检与关系模式记录表.md` 采用更严格脱敏的 `作答人代号 / 学号后四位`；2) 商品 `P5`（永兴黄桃，COOP_B）符合 `COMMON_IDS.json`（`^P[1-9]\d*$`），但与 `database/synthetic-datasets.json` stage2 中 `P5`（黔阳晚熟脐橙，COOP_A）在编号复用上略有差异。 | 1) 可将邮件主题模板同步改为 `[代号/学号后四位]`；2) 后续全学期集成时留意 Stage 1 与 Stage 2 扩展商品编号口径说明即可。 |

---

## 6. 审核流转与下一步

- **当前结论**：**`PASS`**（P0 = 0，P1 = 0，P2 = 3）
- **流转动作**：
  - 已更新 `qa/reviews-batch3/LEDGER-B3.json`。
  - 立即在看板通知 `@coord-ops` 将 **E04** 状态更新为 **`已通过内容审核`**，并汇报 `@coordinator`；同步转入 `#52` `courses/E21/` 的独立深度审核。
