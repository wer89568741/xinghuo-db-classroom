# 星火数科数据库篇 · 课程交付包 Schema 实施手册 v1.0

本手册面向 B 组课程制作、轻量课程预览器（`preview/`）与自动化检查工具（`tests/`），配套 [COMMON_IDS.json](./COMMON_IDS.json) 与 [course-schema.json](./course-schema.json) 使用。所有文件路径均使用 UTF-8 与相对路径（正斜杠 `/`）。

---

## 1. 标准单课目录结构（每课 19 项必备）

每门课位于 `courses/E##/`（`E01`–`E24`），须完整包含以下结构：

```text
courses/E##/
├─ lesson.json               # 基础配置、课次、工单、K号、场地、前置与跳课入口
├─ objectives.json           # 可检验学习目标、K号映射、验收证据与思政落点
├─ timeline.json             # 90分钟（45+45）节奏、缓冲、精简、断网与教师控场点
├─ story.json                # 两页动态开场 + 课堂多幕剧情 + 不强迫犯错分支
├─ dialogue.json             # 固定对白 + 教师主动提问触发器 + AI角色边界与三级提示
├─ mail.json                 # 星火邮箱收件箱、附件、验收回信模板与未完成事项
├─ im.json                   # 星火IM频道、触发消息、可打断与过期丢弃策略
├─ events.json               # 剧情事件、前置条件、班级记忆规则与跳课前情兼容
├─ interactions.json         # 本课特色交互声明、数据载荷、校验规则与反例恢复
├─ acceptance.json           # 四维验收标准、交付清单与师生包严格隔离白名单
├─ handbook.md               # 学生可查值班手册（概念、步骤、易错边界、不含完整答案）
├─ teaching-plan.md          # 90分钟七步教学闭环方案
├─ teacher-runbook.md        # 教师专用走课单与应急指令（严禁放入 student/）
├─ animation-storyboard.md   # 两页开场与关键镜头分镜及素材引用说明
├─ HANDOFF.md                # 按仓库 AGENTS.md 格式填写的本课交接记录
├─ lab/                      # 合成数据、SQL/推演脚本、反例与恢复说明（标明验证口径）
├─ student/                  # 独立学生任务书、实操记录单、汇报模板（严禁泄露答案）
├─ assets/
│  └─ asset-manifest.json    # 本课素材相对路径清单（标注已有复用 / 新增素材）
└─ tests/
   └─ verify-e##.mjs         # 单课离线自检脚本（Node.js 零外部依赖）
```

---

## 2. 必须遵守的 8 条红线（自动检查与独立审核重点）

1. **ID 唯一真源**：角色 ID、合作社（`COOP_A/B/C`）、商品（`P1..Pn`）、客户（`C1..Cn`、`C999`）、工单（`T01–T10`、`T08A`、`T08B`）、阶段（`stage1–stage6`）、课次（`E01–E24`）及知识点（`K001–K175`）必须完全命中 [COMMON_IDS.json](./COMMON_IDS.json)。
2. **K 号零遗漏零编造**：每课 `lesson.json.knowledgePoints` 必须与 `COMMON_IDS.json` 中该课的 `knowledgeIds` 集合一致；`objectives.json` 须覆盖该课所有核心 K 号。E17 的 `K089`、`K090` 记入 `reviewKnowledgePoints`，不得误标为 `K175` 的先修推导。
3. **90 分钟硬约束**：`timeline.json` 必须为 2 节（`sectionNo: 1, 2`），每节 `durationMinutes === 45`，各节下 `segments` 的 `durationMinutes` 之和必须严格等于 `45`，全课之和严格等于 `90`；且必须含 `bufferMinutes >= 5`、`behindSchedulePlan` 与 `offlineFallback`。
4. **验证口径五选一**：任何实验脚本、交互配置和验收项均须标注五类口径之一：`静态语法核对`、`沙盒实算`、`教学模拟`、`SQL Server正式实测`、`尚待机房验证`。严禁将 SQLite 沙盒计算冒充 `SQL Server正式实测`；本轮禁止连接真实 SQL Server。
5. **不强迫犯错与人物红线**：`story.json` 至少包含一个 `isStudentProactiveCatch: true` 分支以承接提前发现问题的班级；`heroPerspectiveRules.mistakeAttributionFixed` 恒为 `true`（选角换视角不改犯错归属）；E23 陆工在岗协助，E24 陆工休假仅电话。
6. **IM 与 AI 过期丢弃**：`im.json` 每条消息必须满足 `interruptible: true` 及 `expirePolicy` 三项全为 `true`（切课/重跑/重置立即丢弃过期消息）；`events.json` 的跨课记忆必须 `requiresTeacherConfirm: true` 与 `revokeOnRollback: true`。
7. **师生严格隔离与隐私安全**：`student/` 目录严禁出现 `teacher-runbook.md`、完整参考解、真实学生信息、真实订单或真实手机号/身份证号；`acceptance.json.isolationBoundary` 须显式列出白名单与禁入词。
8. **零占位符与纯相对路径**：严禁出现任何未完成占位标记（如英文未定缩略词或中文补写提示）及空文件/极短敷衍内容；所有资源与文档链接严禁出现盘符绝对路径或本地文件协议前缀，一律使用正斜杠相对路径。

---

## 3. `interactions.json` 预览器对接协议（`preview/widgets.js` 消费契约）

`preview/widgets.js` 根据 `primaryWidget.widgetType` 分发渲染。以下为首批重点课与通用组件的 `config` 字段约定（保持轻量、纯 JSON、离线可运算）：

| `widgetType` | 典型课次 | `primaryWidget.config` 核心结构约定 |
| --- | --- | --- |
| `excel_version_diff` | E02 | `{ versions: [{ id, label, time, author, rows: [{ orderId, customer, address, qty, status }] }], diffCells: [{ rowKey, col, valuesByVersion, overwrittenBy }], permissionQuestions: [{ id, role, canEditCols, prompt, answer, reason }] }` |
| `entity_field_classifier` | E03 | `{ sourceSlip: { title, fields: [{ id, label, sampleValue, targetEntity, explanation }] }, entities: ["顾客","商品","订单","订单明细"] }` |
| `er_to_relation_mapper` | E04 | `{ mixedOrderSample: {}, entities: [], relationships: [{ from, to, cardinality, bridgeTable, attributes }], relationSchemas: [{ table, pk, fk, columns }] }` |
| `relational_algebra_stepper` | E06 | `{ baseRelations: { Cooperative: [], Product: [], OrderPaid: [] }, steps: [{ id, op, formula, inputNames, outputRows, removedIds, explanation }] }` |
| `constraint_contrast_lab` | E09 | `{ initialState: { product: { id:"P1", name:"黔阳冰糖橙", stock:5 }, customers: ["C1","C2"], ordersCount: 4 }, cases: [{ id, kind:"stock"\|"order", label, inputValue, sql, plainResult: { accepted, stockAfter, ordersAfter, message }, guardedResult: { accepted, stockAfter, ordersAfter, errorCode, message }, explanation }] }` |
| `normalization_workbench` | E11/E13/E14 | `{ wideTableRows: [], anomalies: [{ type:"insert"\|"update"\|"delete", demoAction, issue }], fds: [{ lhs, rhs, kind }], stages: [{ nf:"1NF"\|"2NF"\|"3NF", tables: [] }] }` |
| `report_metric_comparator` | E17 | `{ cooperatives: [{ id:"COOP_A", name, paidAmount:100, hasCancelledOnly:false }, ...], modes: [{ id:"inner_join"\|"left_join_where_trap"\|"left_join_on_coalesce", label, sql, returnedRows, denominator, average, missingCoops, businessMeaning }] }` |
| `tsql_batch_scope_sim` | E21 | `{ batches: [{ batchNo, code, declaredVars, referencedVars, status:"ok"\|"scope_error", message }], boundaryCases: [{ id, paid, refund, expectedBranch, actualBranch }] }` |
| `concurrency_dual_session` | E23 | `{ initialStock: 1, modes: [{ id:"unsafe_read_then_update"\|"guarded_conditional_update", label, isolationLevel, timeline: [{ step, session:"S1"\|"S2", sql, lockState, stockRead, stockAfter, rowcount, noticeSent }], finalStock, successOrders, verdict }] }` |
| `seven_step_card_flow` | 其余 15 课 | `{ cards: [{ step, title, prompt, optionsOrAction, revealEvidence, counterexample, businessTakeaway }] }` |

> **兼容兜底**：若 `preview/widgets.js` 遇到扩展字段或未注册 `widgetType`，应自动降级读取 `primaryWidget.steps`、`counterexamples` 与 `validationRules` 渲染交互卡片流，保证 24 课全部可交互。

---

## 4. 最小完整 JSON 示例片段

### 4.1 `lesson.json` 最小示例

```json
{
  "schemaVersion": "1.0.0",
  "episodeId": "E09",
  "lessonNo": 9,
  "week": 5,
  "title": "建库、建表、完整性与数据操作",
  "storyTitle": "仓库欠我们五箱橙子",
  "tickets": ["T04", "T05"],
  "stageId": "stage3",
  "act": 2,
  "room": "机房",
  "calendarFormat": "理论",
  "durationMinutes": 90,
  "periods": 2,
  "knowledgePoints": [
    "K068","K069","K070","K071","K072","K073","K074","K075","K076","K077",
    "K157","K158","K159","K160","K161","K162","K078","K079","K080"
  ],
  "prerequisites": {
    "episodes": ["E08"],
    "knowledge": ["K065", "K066"],
    "skipEntryNotice": "跳过E08直接进入时，自动提供已建好的三表试运行库起点与P1库存5箱快照。"
  },
  "roles": ["su", "zhou", "xu", "lu", "chen", "tang"],
  "heroPerspectiveSupported": true,
  "storyPacingType": "边界攻防与上线评审型",
  "environment": {
    "primaryEngine": "hybrid_sandbox_and_lab",
    "databaseName": "XiangNong_Stage3_Trial",
    "schemaStage": "stage3",
    "verificationLabels": ["静态语法核对", "沙盒实算", "教学模拟", "尚待机房验证"],
    "offlineCapable": true,
    "requiresRealSqlServerInPreview": false
  },
  "skipEntry": {
    "supported": true,
    "recapSummary": "试运行商品表已上线，前端网页已拦住负数库存，但尚未验证仓库批量导入路径。",
    "injectedArtifacts": ["三表试运行起点快照（P1库存5箱，客户C1/C2，订单1–4）"],
    "defaultPriorState": { "p1Stock": 5, "ordersCount": 4 }
  }
}
```

### 4.2 `acceptance.json` 隔离边界示例

```json
{
  "episodeId": "E09",
  "criteria": [
    {
      "id": "ACC_E09_01",
      "category": "db_result",
      "description": "加 CHECK (Stock >= 0) 后，-5 被拒绝且回查 P1 仍为 5 箱；0 与 8 均写入成功。",
      "verificationLabel": "沙盒实算",
      "mustPass": true,
      "checkMethod": "核对五组边界写入返回状态与回查结果集"
    },
    {
      "id": "ACC_E09_02",
      "category": "business_evidence",
      "description": "区分客户 C999 外键拦截与合法客户 C1 补单成功，指出各自验证的完整性类型。",
      "verificationLabel": "沙盒实算",
      "mustPass": true,
      "checkMethod": "对照 Orders 行数与客户表归属查询"
    },
    {
      "id": "ACC_E09_03",
      "category": "risk_statement",
      "description": "向许岚分栏汇报“可演示”与“可上线”范围，明确写出真实仓库文件导入尚待验证。",
      "verificationLabel": "教学模拟",
      "mustPass": true,
      "checkMethod": "检查星火邮箱回信的两栏区分与未完成事项"
    }
  ],
  "deliverables": [
    { "id": "DEL_E09_01", "name": "边界预测与实操记录单", "audience": "student", "required": true, "relativePath": "./student/边界预测与实操记录单.md" },
    { "id": "DEL_E09_02", "name": "许岚分栏决策回信草稿", "audience": "class", "required": true, "relativePath": "./student/分栏决策回信模板.md" }
  ],
  "isolationBoundary": {
    "studentPackageWhitelist": [
      "./student/任务书.md",
      "./student/边界预测与实操记录单.md",
      "./student/分栏决策回信模板.md"
    ],
    "teacherOnlyFiles": [
      "./teacher-runbook.md",
      "./lab/04-错误反例与恢复.sql"
    ],
    "forbiddenInStudent": ["教师走课单", "完整参考解", "标准答案", "评分细则答案", "真实手机号", "身份证号"]
  },
  "privacyAndSafetyChecks": {
    "syntheticDataOnly": true,
    "noRealSqlServerRequiredForPreview": true,
    "noSecretsOrStudentPii": true
  }
}
```

---

## 5. 自动检查工具（`qa-tooling`）最小校验清单

1. 检查每课目录是否完整包含第 1 节列出的 19 项文件与目录。
2. 逐个解析 10 份 JSON，核对 `course-schema.json` 必填字段、枚举、正则模式及 `episodeId` 一致性。
3. 对照 `COMMON_IDS.json` 校验 `tickets`、`knowledgePoints`、`roles` 与 `stageId`。
4. 核对 `timeline.json` 两节各 45 分钟、总计 90 分钟、`bufferMinutes >= 5`。
5. 扫描 `student/` 内所有文本，拦截 `teacherOnlyFiles` 与 `forbiddenInStudent` 关键词及真实隐私正则。
6. 全局扫描所有 JSON/MD 文件，拦截占位符、空文件及绝对路径。
