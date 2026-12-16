## 2026-12-15 · AG10 蜂群B-1 E04 深度精修 · 已完成待复审 · course-e01-04 → qa-auditor / coord-ops

- 目标与范围｜将 E04（实验一 · E-R 图转关系模型 · 你画的是组织架构图吗，K171，T01）深度精修并强化机房实验的师生隔离（严格将 `lab/correct-relation-schemas.json` 移入 `teacherOnlyFiles`）；严守写入隔离红线。
- 工作现场｜`work/antigravity/ag10-swarm/courses/E04/`，已核验 `lab/mixed-order-sample.json`（O0401=371 元 vs 现价 391 元，P1 两单合计 8 箱）与 `lab/schema-mapping-check.mjs`。
- 已完成｜升级 `lesson.json`（补齐 `studentPackageWhitelist`、`teacherOnlyFiles` 明确排除标准答案 JSON、`offlineFallback`、`pacing90Min`、`skipEntry.quickRecap30s`、`memoryAnchor`）、`objectives.json` 与 `story.json`（均统一为精确三条学习目标）、`interactions.json`（显式 `executionMode: 教学模拟与预设推演`）、`handbook.md`（师生隔离声明）、`teaching-plan.md`（十四维核查与机房闭环增补）及 `tests/verify-e04.mjs`。
- 关键决定｜学生包仅含 `student-handbook.md`、实验指导书、互检记录表、`lab/mixed-order-sample.json` 与 `lab/wrong-models-counterexamples.md`，严禁包含 `lab/correct-relation-schemas.json` 与 `handbook.md`。
- 验证｜实跑 `node work/antigravity/ag10-swarm/courses/E04/tests/verify-e04.mjs` 全部通过（退出码 0）。
- 下一步｜提请 `@qa-auditor` 与 `@coord-ops` 独立复审。

---

# E04《实验一 · E-R 图转关系模型》任务交接记录

## 2026-12-15 16:20 · AG09-E04 课程研发初稿交付 · 待复核 · b-course-e04 → qa-verifier-2 / coord-ops / coordinator

- 目标与范围｜依据 AG09 蜂群 #21 指派、PRD v1.3（P2.4 E04）、`课程与工单映射.json`（E04 / 工单 T01 / 知识点 `K171`）与统一标准（`standards/course-schema.json`、`standards/COMMON_IDS.json`、`standards/SCHEMA_GUIDE.md`），独占研发并交付 `work/antigravity/ag09-swarm/courses/E04/` 下 19 项完备单课交付包。未改动 `courses/E04/` 之外任何文件，未连接真实 SQL Server，未执行任何 git 操作。
- 工作现场｜继承仓库当前工作目录，独占路径 `courses/E04/`；并行依赖只读基线为 `standards/`、`database/schema-evolution.json`、`database/synthetic-datasets.json`、`art/ART_STYLE_BIBLE.md` 与 `public/e24/assets/`。
- 已完成｜独立交付全部 19 项（共 23 个具体文件，均为离线验证包，尚未合入正式主工程）：
  - 核心 10 JSON：`lesson.json`、`objectives.json`、`timeline.json`（45+45=90 分钟，含 8 分钟缓冲、11 分钟精简与断网方案）、`story.json`（两页开场 + 4 幕 + 2 个 `isStudentProactiveCatch: true` 不强迫犯错分支 + `mistakeAttributionFixed: true`）、`dialogue.json`（11 句带百炼口语稿 `spokenText` 的固定对白 + 3 个教师触发器 + 4 角色 AI 边界与三级提示）、`mail.json`、`im.json`（5 条可打断且三项过期丢弃全 `true` 消息）、`events.json`（3 跨课事件含教师确认写记忆与跳课前情兼容）、`interactions.json`（严格对接 `er_to_relation_mapper` 契约，含混合订单 `O0401`/`O0402`、4 实体、3 联系、5 关系模式、3 错图反例与 3 同桌互读场景）、`acceptance.json`（四维验收与师生包严格隔离白名单）。
  - 核心 4 MD + 交接：`handbook.md`、`teaching-plan.md`、`teacher-runbook.md`、`animation-storyboard.md`、`HANDOFF.md`。
  - 教学实验与验证目录：
    - `lab/`：`mixed-order-sample.json`、`correct-relation-schemas.json`、`wrong-models-counterexamples.md`、`schema-mapping-check.mjs`（验证口径：`静态语法核对` + `教学模拟`）。
    - `student/`：`实验一-E-R图转关系模型指导书.md`、`同桌互检与关系模式记录表.md`（严格隔离，零教师走课单与参考答案泄露）。
    - `assets/asset-manifest.json`（全部复用素材相对路径经验证真实存在，拟新增 `e04_er_whiteboard` 以 `outputPath` 与降级底图登记）。
    - `tests/verify-e04.mjs`（单课零依赖自检脚本）。
- 关键决定｜
  1. 严格遵循 Stage 1 红线，不在 E04 提前塞入完整 SQL Server 建表脚本，验证口径准确标注为 `静态语法核对` 与 `教学模拟`。
  2. 混合订单业务数据 100% 命中 `COMMON_IDS.json` 规范（`COOP_A/B/C`、`P1/P3/P5`、`C1/C2`），设置 `O0401`（`P1` 5箱×55元 + `P5` 2箱×48元 = 371元，现价误算 = 391元，跨 2 家合作社）与 `O0402`（`P1` 3箱×59元 + `P3` 1箱×39元 = 216元），闭环证明“一单多品”与“一品多单（`P1` 共 2 单 8 箱）”。
  3. “多批发货（`O0401-P1` 首车 3 箱已签收 + 次车 2 箱待发运）”明确单列为七表核心范围之外的扩展讨论项（`Shipment`/`ShipmentItem` 思路 + 另向仓库老赵核实），不强行并入核心关系模式。
- 验证｜
  1. `node work/antigravity/ag09-swarm/courses/E04/lab/schema-mapping-check.mjs` → **PASS**（5 表关系模式与 4 条外码闭合；`O0401 = 371` 元、现价误算 `391` 元、跨 2 社；`O0402 = 216` 元；`P1` 跨 2 单共 8 箱；分批发货 `3 + 2 = 5` 箱）。
  2. `node work/antigravity/ag09-swarm/courses/E04/tests/verify-e04.mjs` → **PASS**（全部 126 项单课离线自检通过，含 19 项完备性、10 JSON 契约、复用素材与降级路径存在性、师生隔离、零待填项、零绝对路径与脱敏核查）。
  3. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E04 --run-lesson-tests --no-report` → **PASS**（`P0=0, P1=0, 时长=90分`，K 号/工单/Schema/90 分钟/不强迫犯错/跳课兼容/师生隔离/链接全绿）。
  4. 未实测项：本课为 Stage 1 概念建模与关系模式转换，不含真实 SQL Server 建表执行；`e04_er_whiteboard.png` 专属原画尚待具备生图权限会话生成，当前已配置有效降级底图 `handoff.jpg`。
- 下一步｜已提审 `@qa-verifier-2` 进行 17 项独立深度复核，并通知 `@coord-ops` 更新 E04 状态为“待审核”、通知 `@coordinator` 同步进度；若独立审核提出返工项，立即在 `courses/E04/` 内定向修订并复验。
