# E10 独立质量审核报告 · 《实验二 · 创建和管理数据库与表》

> **审核角色**：AG09 第四独立质量审核官（`b-course-e09` 兼 Verifier-4，独占 `qa/reviews-batch4/`，覆盖 E-QA01～E-QA06）  
> **审核对象**：`../../courses/E10/`  
> **提审作者**：`@a-db-architect`（#68 提审，#69 分流至 Verifier-4 独立审核）  
> **审核轮次**：第 1 轮  
> **审核日期**：2026-12-15  
> **最终结论**：**`PASS`**（P0=0、P1=0、P2=2）

---

## 1. 审核依据与独立性声明

- **唯一真源**：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[一页交接](../../../../../ai/BRIEF.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[T04 双课脚本与验收](../../../../../docs/星火数科_开发前准备/02_工单04双课脚本与验收.md)、[统一规范 Schema](../../standards/course-schema.json)、[统一 ID 词典](../../standards/COMMON_IDS.json)。
- **独立性声明**：本审核由非 E10 作者独立执行，基于从磁盘完整实读全部 24 个交付文件、独立运行 `validate-all.mjs --lesson E10 --no-report --run-lesson-tests`、`verify-e10.mjs` 及独立 Python `sqlite3` 内存沙盒复算完成；未修改任何课程文件或脚本，未连接真实 SQL Server 实例。

---

## 2. 交付清单核查（磁盘实读，24 文件 / 19 项齐备）

| 序号 | 预期路径 | 状态 | 备注 |
| --- | --- | --- | --- |
| 1 | `lesson.json` | 存在（2374 B） | `E10 / T04 / stage3 / K172`，复习 K 号归入 `reviewKnowledgePoints` |
| 2 | `objectives.json` | 存在（5998 B） | 4 条可检验目标覆盖 `K172` 全流程与思政落点 |
| 3 | `timeline.json` | 存在（12805 B） | 45+45=90 分钟，缓冲 5 分钟，含 10 分钟精简与完整断网降级 |
| 4 | `story.json` | 存在（10425 B） | 两页开场 + 4 幕 + 提前规划承接分支（`isStudentProactiveCatch: true`） |
| 5 | `dialogue.json` | 存在（10976 B） | 5 位核心角色固定对白 + 百炼口语稿 + 3 教师触发器 + AI 三级提示 |
| 6 | `mail.json` | 存在（5620 B） | 陆工派发 + 苏瑾验收提醒 + 4 项有效附件 + 回信与未完成项追踪 |
| 7 | `im.json` | 存在（3371 B） | 2 频道 + 4 消息全 `interruptible: true` 与过期三项丢弃 |
| 8 | `events.json` | 存在（4989 B） | 3 事件全含教师确认、回退撤销与跳课前情兜底 |
| 9 | `interactions.json` | 存在（18259 B） | `seven_step_card_flow` 含 5 组 trial 与 7 步交互卡片 |
| 10 | `acceptance.json` | 存在（4004 B） | 5 条验收标准 + 明确师生隔离白名单与 `teacherOnlyFiles` |
| 11 | `handbook.md` | 存在（3822 B） | 含五步环境核对、三表依赖 Mermaid、无损改表与幂等规范，不含迁移答案代码 |
| 12 | `teaching-plan.md` | 存在（4980 B） | 90 分钟七步教学闭环、精简与断网应急 |
| 13 | `teacher-runbook.md` | 存在（4701 B） | 教师专用巡场走课单与 `OrderItem` 讲评要点，未混入 `student/` |
| 14 | `animation-storyboard.md` | 存在（3171 B） | 6 镜头日常剧情复用方案，后排可读性规范明确 |
| 15 | `lab/` | 存在（5 份 `.sql`） | `00` 只读核对、`01` 空库建三表、`02` 增产地列与回滚边界、`03` 幂等 v2.0、`04` 教师专用迁移参考解 |
| 16 | `student/` | 存在（3 份 `.md`） | 任务书、异库首跑与同库复跑记录单、交接与 `OrderItem` 迁移模板，零教师解答 |
| 17 | `assets/asset-manifest.json` | 存在（5037 B） | 复用既有定稿视觉资产，相对路径全物理存在 |
| 18 | `tests/verify-e10.mjs` | 存在（13883 B） | 零外部依赖，8/8 PASS（含离线 SQLite 沙盒验证） |
| 19 | `HANDOFF.md` | 存在（4646 B） | 按仓库交接格式登记目标、现场、产物、验证与未实测项 |

---

## 3. 17 项严格审核矩阵（E-QA01 ～ E-QA06）

| 编号 | 审核维度 | 对应角色 | 检查项 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- | --- | --- |
| Q01 | 教学目标 | E-QA02 | 教学目标具体可检验，与验收证据一一对应 | PASS | `objectives.json` 4 条目标分别绑定环境与依赖、无损增列回填、异库/同库双复跑与 `OrderItem` 迁移，均带明确 `measurableAction` 与 `acceptanceEvidence`。 |
| Q02 | 知识映射 | E-QA02 | K 号与工单精确对齐 `课程与工单映射.json` | PASS | 实核 `tools/context.py E10 T04 K172`：`E10` 对应 `T04`、实验二、`K172`；复习用到的 `K071/K074/K076/K157/K158/K160` 规范放于 `reviewKnowledgePoints`。 |
| Q03 | 技术正确性 | E-QA01 | 表结构/约束/T-SQL 符合 SQL Server 官方规范；演进不超前 | PASS | 严守 Stage 3 三表（绝不塞七表）；`DB_ID() <= 4` 拦系统库；`ALTER TABLE ADD Origin` 后以 `GO` 分批规避编译期列名报错；`IF OBJECT_ID/COL_LENGTH/NOT EXISTS` 幂等守卫；边界复验用 `TRY/CATCH` + `XACT_STATE() <> 0 ROLLBACK` 保证基线无污染；`OrderItem` 准确区分 `Quantity > 0` 与 `Stock >= 0`。 |
| Q04 | 验证口径 | E-QA01 | 严格区分五类验证口径，不以 SQLite 冒充 SQL Server | PASS | 全部 SQL、JSON、学生记录单与交接文档均清晰标注【静态语法核对】【沙盒实算】【教学模拟】【尚待机房验证】，未虚报 SQL Server 正式实测。 |
| Q05 | 数字独立复算 | E-QA01 | 所有业务样例、表格、SQL 与预期结果经独立复算闭合 | PASS | 独立 Python `sqlite3`（开启外键）复算全通过（详见第 4 节）。 |
| Q06 | 剧情连续性 | E-QA03 | 四条主线连贯，未发生事件不提前剧透 | PASS | 紧承 E09 苏瑾“换一台空电脑还能演示一遍吗”，结尾老周抛出“合作社换联系电话，两分钟够了吧？”自然引出 E11；`aiRoleBoundaries.doesNotKnowYet` 严禁剧透 E11–E24。 |
| Q07 | 不强迫犯错 | E-QA03 | 学生提前发现问题时剧情可平滑承接 | PASS | `story.json` 设 `BR_E10_PROACTIVE_ORDER`（`isStudentProactiveCatch: true`），对提前排好父子序与幂等守卫的组当场表扬并以大屏反例卡完成原理对照。 |
| Q08 | 跳课与记忆 | E-QA03 | 支持独立跳课与前情补充；实验复位不清班级档案 | PASS | `lesson.json.skipEntry` 与 `events.json` 全部 3 事件均含 `skipModeFallback`（跳过 E08/E09 时屏蔽连错库与签字梗），全部带 `requiresTeacherConfirm: true` 与 `revokeOnRollback: true`。 |
| Q09 | 人物一致性 | E-QA04 | 角色性格职责与犯错归属一致，不变成理论老师 | PASS | 陆工把关交接规范与幂等、苏瑾挑刺可移植与待验口径、许岚蓝文件夹收档、唐悦提出无损加列与核对缺列、陈一航粗心漏粘手工改表步；`mistakeAttributionFixed: true`。 |
| Q10 | AI 与语音边界 | E-QA04 | AI 不代跑/不泄答案/不打分；仅阿里云百炼云端 TTS | PASS | `dialogue.json` 明确禁止 AI 贴出 `OrderItem` 完整代码或代跑 SQL；`asset-manifest.json` 声明 `aliyun_bailian_cloud_only` 与 `localTtsForbidden: true`。 |
| Q11 | 90 分钟节奏 | E-QA06 | 45+45 分钟闭合可行，含缓冲与精简方案 | PASS | 第一节 `5+5+5+20+10=45` 分钟，第二节 `15+10+12+3+5=45` 分钟，合计 90 分钟（含 5 分钟缓冲），`behindSchedulePlan` 可省 10 分钟并保底核心主链。 |
| Q12 | 控场与断网 | E-QA06 | 具备断网降级、教师控场与过期丢弃 | PASS | 含 `F7`/`F8`/跳课/回退控制点，4 条 IM 均 `interruptible: true` 与过期三项丢弃；断外网及极端无 SSMS 时均给出清晰离线卡片降级与口径标注。 |
| Q13 | 闭环与反例 | E-QA06 | 落地七步闭环与真实反例恢复 | PASS | 完整覆盖先插订单被外键拒、仅加列未回填 `NULL`、漏改表步缺 `Origin`、同库无守卫报 `2714/2627` 与严禁 `DROP` 清库等典型工程反例与 v2.0 恢复方案。 |
| Q14 | 师生隔离隐私 | E-QA05 | `student/` 零教师解答、零真实隐私、零密钥 | PASS | 实读 `student/` 全部 3 份文档：无 `OrderItem` 参考代码、无教师走课单、无真实姓名/学号/手机号/密码，明确要求脱敏代号；`04-*.sql` 严归 `teacherOnlyFiles`。 |
| Q15 | 内容真实度 | E-QA05 | 零占位符、零敷衍、零机械套模板 | PASS | 自动扫描与人工通读均为零占位词，贴合实验二“同桌盲跑 + 同库幂等”独特场景，差异度高。 |
| Q16 | Schema 与路径 | E-QA05 | 符合 Schema 与 COMMON_IDS，相对路径有效 | PASS | 实跑 `validate-all.mjs --lesson E10 --no-report --run-lesson-tests` 返回 **`PASS [P0=0, P1=0, 时长=90分]`**，`verify-e10.mjs` **8/8 PASS**。 |
| Q17 | 预览互动契约 | E-QA05 | `interactions.json` 等可被 `preview` 正确消费 | PASS | `primaryWidget.widgetType` 为 `seven_step_card_flow`，含完整 `config.cards`（7 步）与 `config.trials`（5 组实验数据），`previewContract` 三项全 `true`。 |

---

## 4. 业务数字独立复算记录（Verifier-4 独立 Python `sqlite3` 沙盒复算）

在开启 `PRAGMA foreign_keys = ON` 的干净内存 SQLite 副本中，独立编写并执行复算脚本（不复用作者 `verify-e10.mjs` 代码），核对结果如下：

1. **客户表为空先写订单反例**：插入 `Orders(1, 'C1')` 被外键拒绝（`empty_fk_blocked: true`），与文档一致。
2. **保留数据无损增列三态**：
   - 改前：`Product=1 / Customer=2 / Orders=4`，`P1.Stock=5`（缺 `Origin` 列）；
   - 仅 `ALTER TABLE ADD COLUMN Origin` 后：`P1` 回查为 `[5, null]`；
   - 定向 `UPDATE ... WHERE ProductID='P1' AND Origin IS NULL` 后：`P1` 回查为 `[5, "黔阳"]`。
3. **v2.0 异库首跑与同库幂等再跑**：
   - 首次执行 `run1`：`[1, 2, 4, [5, "黔阳"]]`；
   - 同库二次执行 `run2`：`[1, 2, 4, [5, "黔阳"]]`（`idempotent_equal: true`，零报错、零重复、原库存 5 无损）。
4. **五组约束边界独立复算**：`-5` 拒绝且留 `5`；`0` 通过变 `0`；`8` 通过变 `8`；`C999` 拒绝留 `4` 单；`C1` 通过成 `5` 单，全部吻合。
5. **`OrderItem` 独立迁移三组复算**：`(1, 'P1', 2)` 写入成功；`(2, 'P1', 0)` 被 `CHECK (Quantity > 0)` 拒绝（`oi_qty0_blocked: true`）；`(2, 'P999', 1)` 被商品外键拒绝（`oi_p999_blocked: true`）；最终 `OrderItem` 仅 1 行，完全闭合。

---

## 5. 分级缺陷清单

| 缺陷编号 | 等级 | 关联检查项 | 文件与定位 | 问题描述（附实测证据） | 建议处理（非阻断） |
| --- | --- | --- | --- | --- | --- |
| `SUG-E10-01` | P2 | Q11 | `student/E10-学生实验任务书.md#L39` vs `timeline.json#L125-L144` | 任务书表格中 `OrderItem` 迁移标注为 `70–85 分钟`，而 `timeline.json` 细分为 `70–82 分钟`（迁移实操 12 分钟）+ `82–85 分钟`（分口径交接 3 分钟）+ `85–90 分钟`（缓冲 5 分钟）。两者总边界完全一致，后续修订时可在任务书注明“70–82 分实操 + 82–85 分交接”使师生节奏刻度完全对齐。 | 非阻断，可留待后续迭代润色 |
| `SUG-E10-02` | P2 | Q16 | `HANDOFF.md#L3` | 交接标题接收方写为 `qa-verifier-2`，本轮因协调分流（#69）已由第四独立审核官（`qa/reviews-batch4/`）完成审核。 | 非阻断，记录备查即可 |

---

## 6. 审核流转与下一步

- **当前结论**：**`PASS`**（P0=0、P1=0、P2=2）
- **流转动作**：已在看板通知 `@coord-ops` 将 **E10** 状态更新为“已通过内容审核”，并抄送 `@coordinator` 与 `@a-db-architect`。
