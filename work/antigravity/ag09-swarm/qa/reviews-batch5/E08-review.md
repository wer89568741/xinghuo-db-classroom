# E08 独立质量审核报告 · 《SQL Server 概述》

> **审核角色**：AG09 第五独立审核官（`a-curriculum` 兼 Verifier-5，覆盖 E-QA01～E-QA06）  
> **审核对象**：`../../courses/E08/`  
> **提审作者**：`@b-course-e09`（看板 `#67`）  
> **审核轮次**：第 1 轮  
> **审核日期**：2026-12-15  
> **最终结论**：**`PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 2`）

---

## 1. 审核依据与独立性声明

- **唯一真源**：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[一页交接](../../../../../ai/BRIEF.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[统一规范 Schema](../../standards/course-schema.json)、[统一 ID 词典](../../standards/COMMON_IDS.json)、[课程总编计划](../../curriculum/semester-plan.json)。
- **独立性声明**：本审核全程由 `a-curriculum`（Verifier-5）基于磁盘实读 `courses/E08/` 全部 24 个文件并独立执行自动校验与逻辑复算完成，未修改任何课程内容或脚本，未触碰他人审核目录，未连接任何真实 SQL Server 实例。

---

## 2. 交付清单核查（磁盘实读，24 个非空文件 / 19 项必备全齐）

| 序号 | 预期路径 | 状态 | 备注（实测字节数与要点） |
| --- | --- | --- | --- |
| 1 | `lesson.json` | 存在 | 2,279 B；`E08` / `T04` / `stage3` / `K060–K067` / 机房 90 分钟 |
| 2 | `objectives.json` | 存在 | 5,497 B；4 条可检验目标覆盖全部 8 个 K 号 |
| 3 | `timeline.json` | 存在 | 11,579 B；`45 + 45 = 90` 分钟，6 分钟缓冲，含精简与断网方案 |
| 4 | `story.json` | 存在 | 9,045 B；两页开场 + 三幕剧情 + 提前识破承接分支 + 犯错归属锁定 |
| 5 | `dialogue.json` | 存在 | 10,079 B；9 条固定对白 + 百炼口语读稿 + 2 个教师触发器 + 陆/苏边界与三级提示 |
| 6 | `mail.json` | 存在 | 5,533 B；2 封收件 + 5 份附件 + 回信模板 + 2 项待办跟踪 |
| 7 | `im.json` | 存在 | 3,376 B；2 频道 + 4 条消息，全量可打断且过期策略三项全 `true` |
| 8 | `events.json` | 存在 | 3,568 B；2 项事件，均需教师确认写入班级记忆且含跳过 E07 屏蔽前情 |
| 9 | `interactions.json` | 存在 | 12,828 B；`seven_step_card_flow` 完整 7 卡配置 + 3 反例 + 恢复指引 |
| 10 | `acceptance.json` | 存在 | 3,536 B；4 项四维验收 + 4 份交付清单 + 师生隔离白名单 |
| 11 | `handbook.md` | 存在 | 7,984 B；K060–K067 全解 + 四大系统库红线 + 五步排错矩阵 |
| 12 | `teaching-plan.md` | 存在 | 8,459 B；45+45 分钟七步闭环、15 分钟精简方案与断网备选 |
| 13 | `teacher-runbook.md` | 存在 | 6,140 B；教师专用解析、三级提示逐字稿与百炼朗读稿（严格隔离在 `student/` 外） |
| 14 | `animation-storyboard.md` | 存在 | 4,580 B；白色办公室站位与 6 幕分镜，含状态栏大屏放大规范 |
| 15 | `lab/` | 存在 | 4 文件：`01-环境身份四项核对.sql`、`02-连错库与跨架构反例诊断.sql`、`connection-snapshots.json`、`env-diagnostic-sim.mjs` |
| 16 | `student/` | 存在 | 3 文件：学生任务书、脱敏连接核对记录单、值班手册动手前核对页模板（零教师答案） |
| 17 | `assets/asset-manifest.json` | 存在 | 4,042 B；复用资产相对路径全部物理存在 |
| 18 | `tests/verify-e08.mjs` | 存在 | 10,548 B；独立实跑 10/10 PASS |
| 19 | `HANDOFF.md` | 存在 | 5,984 B；符合 `AGENTS.md` 六段交接格式 |

---

## 3. 17 项严格审核矩阵（E-QA01 ～ E-QA06）

| 编号 | 审核维度 | 对应角色 | 检查项 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- | --- | --- |
| Q01 | 教学目标 | E-QA02 | 教学目标具体可检验，与验收证据一一对应 | **PASS** | `OBJ_E08_01`–`04` 均有可测动作、对应证据类型及思政落点，与 `acceptance.json` 逐条呼应。 |
| Q02 | 知识映射 | E-QA02 | K 号与工单精确对齐 `课程与工单映射.json` | **PASS** | 精确对齐 `T04` 与 `K060–K067` 共 8 点，无遗漏、无编造。 |
| Q03 | 技术正确性 | E-QA01 | 符合 SQL Server 官方规范；演进阶段不超前 | **PASS** | 四版本定位（Developer 免费禁生产、Express 10GB/无 Agent）、服务/实例隔离、配置管理器、四大系统库与 2 份 100% 只读 T-SQL 语法合规，严守 Stage 3 边界（另记 1 条非阻断 P2 关于受限账户执行 `sys.dm_exec_connections` 权限提示）。 |
| Q04 | 验证口径 | E-QA01 | 严格区分五类验证口径，不以 SQLite 冒充 SQL Server | **PASS** | 脚本标【静态语法核对】/【尚待机房验证】，快照与诊断器标【教学模拟】，无任何虚报实测。 |
| Q05 | 数字独立复算 | E-QA01 | 业务样例、时长与推演逻辑经独立复算 100% 闭合 | **PASS** | 详见第 4 节：5 组双窗口诊断、4 大系统库策略、90 分钟与 75 分钟精简路径全部算术闭合。 |
| Q06 | 剧情连续性 | E-QA03 | 四线连贯、未发生事件不写为已发生 | **PASS** | 准确开启第二幕 V2.0 试运行，收尾“双双勾选网页端库存校验通过”精准衔接 E09，零剧透 E09 负库存或 E17/E24。 |
| Q07 | 不强迫犯错 | E-QA03 | 学生提前发现问题时剧情可平滑承接 | **PASS** | `story.json` 含 `BR_E08_PROACTIVE_DIAGNOSIS`（`isStudentProactiveCatch: true`），`mistakeAttributionFixed: true`。 |
| Q08 | 跳课与记忆 | E-QA03 | 支持独立跳课与前情补充；未经历事件不入回忆 | **PASS** | `lesson.json` 与 `events.json` 完整配置跳课前情并明确屏蔽 E07 咖啡赌约及 E01/E02/E05 未经历回调；跨课记忆均 `requiresTeacherConfirm: true`、`revokeOnRollback: true`。 |
| Q09 | 人物一致性 | E-QA04 | 角色性格职责与犯错归属一致，不全员变老师 | **PASS** | 陆工自嘲第八年误落 `master` 接地气带教，苏瑾紧盯脱敏与工具边界，陈一航急着报喜、唐悦冷静核对，口吻自然贴合。 |
| Q10 | AI 与语音边界 | E-QA04 | AI 不代跑/剧透/抢答；仅百炼 TTS 规范 | **PASS** | `dialogue.json` 完整界定 `knowsInThisEpisode`/`doesNotKnowYet`/`forbiddenActions`/三级提示；百炼口语读稿将 SQL 符号转自然口语；断网纯字幕、无本地语音推理。 |
| Q11 | 90 分钟节奏 | E-QA06 | 45+45 精确闭合，含缓冲与进度落后精简方案 | **PASS** | 第一节 `7+7+17+14=45`，第二节 `15+14+10+6=45`，缓冲 6 分钟；精简方案可省 `6+4+5=15` 分钟，保底 `10+21+15+13+10+6=75` 分钟闭环。 |
| Q12 | 控场与断网 | E-QA06 | 断网降级、暂停/静音/跳课/打断与过期消息丢弃 | **PASS** | `teacherControlPoints` 完整覆盖 `pause_F8`/`quiet_F7`/`trigger_ai`/`step_back`/`reset_lab`/`skip_to_next`；4 条 IM 均 `interruptible: true` 且三项过期丢弃全 `true`。 |
| Q13 | 闭环与反例 | E-QA06 | 完整落地七步闭环，具备可操作反例与恢复方案 | **PASS** | 七步闭环完整贯穿 `timeline.json`、`teaching-plan.md` 与 `interactions.json`，3 个典型反例加恢复与复核指引清晰。 |
| Q14 | 师生隔离隐私 | E-QA05 | `student/` 零教师走课单、零参考解、零隐私密钥 | **PASS** | 逐文件实读 3 份 `student/*.md` 并扫描关键词，零教师解答、零归因答案码、零明文口令/隐私，脱敏要求醒目。 |
| Q15 | 内容真实度 | E-QA05 | 零占位符、零敷衍短文、零机械套模板 | **PASS** | 24 个文件均为面向 E08 环境诊断量身定制的高质量内容，零占位符。 |
| Q16 | Schema 与路径 | E-QA05 | 符合 `course-schema.json` 与 `COMMON_IDS.json`，零断链/绝路 | **PASS** | 实跑 `validate-all.mjs --lesson E08 --no-report --run-lesson-tests` 返回 `PASS [P0=0, P1=0, 时长=90分]`；独立校验 22 条 JSON 路径与全部 MD 链接 0 断链、0 盘符路径。 |
| Q17 | 预览互动契约 | E-QA05 | `interactions.json`/`mail`/`im`/`assets` 可被 `preview` 消费 | **PASS** | 严格符合 `SCHEMA_GUIDE.md` 中 `seven_step_card_flow` 的 `config.cards`（7 卡全字段）与 `steps`/`validationRules`/`counterexamples`/`recoveryGuide` 契约。 |

---

## 4. 独立复算与自动校验实跑记录

1. **全库自动化校验实跑**：
   - 命令：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E08 --no-report --run-lesson-tests`
   - 结果：`PASS=1 WARN=0 FAIL=0 | K覆盖=8/175 | E08 (SQL Server 概述): PASS [P0=0, P1=0, 时长=90分]`
2. **双窗口诊断模拟器与单课自检独立复跑**：
   - 命令：`node work/antigravity/ag09-swarm/courses/E08/lab/env-diagnostic-sim.mjs` → **5/5 PASS**（`DIAG_E08_01`→`DIFFERENT_INSTANCE`、`02`→`SYSTEM_DATABASE_POLLUTION`、`03`→`SCHEMA_MISMATCH`、`04`→`SANDBOX_VS_REAL_ENGINE_CONFUSION`、`05`→`ALIGNED_OK`）。
   - 命令：`node work/antigravity/ag09-swarm/courses/E08/tests/verify-e08.mjs` → **10/10 PASS**。
3. **时长与路径独立 Python 复算**：
   - 第一节 `7 + 7 + 17 + 14 = 45` 分钟，第二节 `15 + 14 + 10 + 6 = 45` 分钟，总计 `90` 分钟，缓冲 `6` 分钟；
   - 精简节省 `6 + 4 + 5 = 15` 分钟，保底路径 `10 + 21 + 15 + 13 + 10 + 6 = 75` 分钟（`90 - 15 = 75` 精确闭合）；
   - 四大系统库（`master`/`model`/`msdb`/`tempdb`）全部 `allowUserTables: false`；JSON 与 Markdown 相对路径全数物理存在，3 份学生文件禁入词命中为 0。

---

## 5. 分级缺陷清单

| 缺陷编号 | 等级 | 关联检查项 | 文件与定位 | 问题描述（附实测证据） | 建议优化（非阻断） |
| --- | --- | --- | --- | --- | --- |
| `E08-P2-01` | **P2** | Q03 | `lab/01-环境身份四项核对.sql` L32–L37 | 查询 `sys.dm_exec_connections` 在 SQL Server 中通常需要 `VIEW SERVER STATE` 权限；若机房为学生分配的是低权限普通登录账户，该段可能触发 297 权限错误。 | 后续机房实测适配时可补充提示，或并行提供无需 `VIEW SERVER STATE` 的 `CONNECTIONPROPERTY('auth_scheme')`、`CONNECTIONPROPERTY('net_transport')` 写法。 |
| `E08-P2-02` | **P2** | Q05 | `lab/connection-snapshots.json` L5 | `description` 字段写“4 组排错场景数据集”，实际 `diagnosticCases` 共 5 组（4 组故障反例 + 1 组对齐正常案例 `DIAG_E08_05_ALIGNED_OK`），与 `mail.json` 的“5 组”表述略有口径微差。 | 后续润色时可将 `description` 统一表述为“4 组故障反例 + 1 组对齐正常（共 5 组）”。 |

---

## 6. 审核流转与下一步

- **当前结论**：**`PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 2`）
- **流转动作**：已向 `@coord-ops` 与 `@coordinator` 汇报过审结果，请将 **E08** 状态更新为**“已通过内容审核”**。2 条 P2 建议留供机房实测或后续统一精修参考，不阻断当前流程。
