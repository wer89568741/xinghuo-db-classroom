# AG10 全学期 24 课课堂互动与计算引擎专项审查报告（INTERACTION_AUDIT）

> **执行组**：蜂群D（课堂互动与计算引擎组 `widgets-engine`）  
> **交付路径**：
> - [preview/widgets-compute.mjs](../preview/widgets-compute.mjs)（纯函数可单测计算引擎）
> - [preview/widgets.js](../preview/widgets.js)（浏览器渲染层，零外部依赖，兼容离线打开）
> - [tests/test-widgets-compute.mjs](../tests/test-widgets-compute.mjs)（26 项自动化计算证明测试）
> - [reports/INTERACTION_AUDIT.md](./INTERACTION_AUDIT.md)（本报告）

---

## 一、三项 P1 强制返工修复证据

### 1. AG10-P1-003（E17 平均值计算与 0/0 分母错误）— 已修复并单测通过

- **AG09 缺陷根因**：
  1. `ag09-swarm/preview/widgets.js` 第 1444 行写为 `const denom = rows.length || 1;`，当 INNER JOIN 或 LEFT JOIN + WHERE 陷阱遇到三社有效成交全为 0 时，返回 0 行却把分母伪造为 `1`、均值伪造为 `¥0.00`。
  2. 第 1405 行默认 `COOP_C.cancelled = 80`，与 `E17/interactions.json`（`cancelledAmount: 60`）不一致。
  3. 底部对照总结硬编码 `150 元` 与 `100 元`，未随用户输入动态刷新。
- **AG10 修复实现**（见 [widgets-compute.mjs](../preview/widgets-compute.mjs) `computeE17ReportMetrics` 与 [widgets.js](../preview/widgets.js) `mountReportMetricComparator`）：
  1. 严格令 `const denom = rows.length;`（零行时分母严格为 `0`），当 `denom === 0` 时 `avg = null`，UI 与证据统一显示 `无符合条件记录（0/0，无法计算均值）`。
  2. 清晰区分四类业务情景（`scenarioCode` / `scenarioLabel`）：
     - `NO_MATCHING_RECORDS`：**① 无符合条件记录**（返回 0 行，分母 0 家，0/0 无法计算均值）
     - `MATCHED_ZERO_AMOUNT`：**② 有记录但金额为 0**（如全量口径返回 3 行且总额 0，分母 3 家，均值 ¥0.00）
     - `PARTIAL_SALES`：**③ 部分成交**（存在零成交社，对比展示漏报或回访名单）
     - `ALL_PARTICIPATED`：**④ 全部参与**（全部签约社均有成交，漏报 0 家）
  3. 取消订单金额优先读取 `interactions.json` 的 `cooperatives[].cancelledAmount`，默认 `COOP_C.cancelled = 60` 与课程数据完全同步，且支持实时修改已支付与取消单金额。
  4. 均值、分母、漏报社、情景解释、底部双口径对照与 `onEvidence` 同步实时更新。

### 2. AG10-P1-004（E10 预设反馈冒充实算 + 全 24 课运行方式诚实标注）— 已修复并单测通过

- **AG09 缺陷根因**：
  1. `ag09-swarm/courses/E10/interactions.json` 使用 `seven_step_card_flow` 却标为 `沙盒实算`，点击按钮仅静态揭示卡片文本，未真正修改 schema/rows 状态。
  2. E07、E10、E12、E14、E15、E16、E19 均将静态揭示卡片流标为 `沙盒实算`。
- **AG10 修复实现**：
  1. E10 升级为真实动作状态机 `ddl_schema_evolution_lab`（[widgets-compute.mjs](../preview/widgets-compute.mjs) `createE10SchemaState` / `applyE10Action`）：
     - 独立动作：`create_tables`、`insert_orders_without_customers`（外键拦截反例）、`insert_customers`、`insert_orders`、`alter_add_origin`、`backfill_origin`、`check_tables`（绝对只读）、`peer_replay_test`、`orderitem_migration`、`reset`。
     - **硬保障**：只点 `check_tables` 而不执行 `alter_add_origin` 时，真实检查 `schema.Product.columns.includes('Origin') === false`，返回 `VERIFY_MISSING_ORIGIN_COL`（`ok: false`），**绝不显示加列成功或标记步骤完成**；加列未回填时返回 `VERIFY_ORIGIN_NULL`（`ok: false`）。
  2. 全 24 课在 UI 顶部与 `onEvidence` 中强制展示三类官方运行方式之一：
     - `[沙盒实时计算]`（21 课，全部支持改输入得新结果并在单测中证明）
     - `[教学模拟与预设推演]`（E02、E08、E23 及降级备选 `seven_step_card_flow`）
     - `[SQL Server 真实执行(待实机接入)]`（作为机房 SSMS 实机差异的明确次级标识，不冒充已连真实数据库）

### 3. AG10-P1-005（E14 出现 E13 错误来源提示）— 已修复并单测通过

- **AG09 缺陷根因**：
  - E11、E13、E14 共用 `normalization_workbench`，而 `mountNormalizationWorkbench` 硬编码了 `"已自动加载 E13 实盘..."` 与 `"E13/interactions.json"`。
- **AG10 修复实现**：
  1. 彻底拆分为三课独立专属引擎：
     - **E11** → `e11_anomaly_fd_lab`（宽表三类异常 + 属性闭包 $X^+$ 实时计算）
     - **E13** → `normalization_workbench`（动态读取 `ctx.episodeId`，彻底消除硬编码 `E13`）
     - **E14** → `decomposition_lossless_lab`（实时计算自然连接 $R_1 \bowtie R_2$ 验证无损/伪元组行膨胀 + 七表定稿校验）
  2. `resolveWidgetType` 与 `mountWidget` 均内置硬防串台路由：即使外部 JSON 仍传入 `normalization_workbench`，只要 `episodeId` 为 `E11` 或 `E14`，也自动路由至各自专属组件，杜绝跨课串台与跨课状态污染。

---

## 二、全学期 24 课（E01–E24）互动组件普查表

| 课次 | 专属 `widgetType` | 运行方式主标签 | 次级标签 | 改输入得新结果（已单测证明） |
|---|---|---|---|---|
| E01 | `e01_onboarding_triage` | `[沙盒实时计算]` | — | 改库名(`master`)拦截、改箱数/单号实时复算 |
| E02 | `excel_version_diff` | `[教学模拟与预设推演]` | — | 版本回放差异高亮 + 权限题评分 |
| E03 | `entity_field_classifier` | `[沙盒实时计算]` | — | 改现价/数量/归属实时复算历史账单偏差 |
| E04 | `er_to_relation_mapper` | `[沙盒实时计算]` | — | 直连拦截/主键重复/外键拦截/一单多品写入 |
| E05 | `e05_logical_physical_impact` | `[沙盒实时计算]` | — | 勾选物理/逻辑变更实时重算兼容性与耗时 |
| E06 | `relational_algebra_stepper` | `[沙盒实时计算]` | — | 切换 O3 状态实时重算 σ/π/⋈/− 与 COOP_C 差集 |
| E07 | `e07_relational_calculus_safety` | `[沙盒实时计算]` | — | 切换安全/不安全公式与订单状态实时求值 |
| E08 | `e08_sqlserver_conn_diag` | `[教学模拟与预设推演]` | `[SQL Server 真实执行(待实机接入)]` | 切换服务/库名实时诊断排错 |
| E09 | `constraint_contrast_lab` | `[沙盒实时计算]` | `[SQL Server 真实执行(待实机接入)]` | 预设 5 组 + 自定义库存值 + `>=0`/`>0` 边界切换 |
| E10 | `ddl_schema_evolution_lab` | `[沙盒实时计算]` | `[SQL Server 真实执行(待实机接入)]` | 真实 DDL/DML 状态机（无伪造完成） |
| E11 | `e11_anomaly_fd_lab` | `[沙盒实时计算]` | — | 勾选属性集实时求解闭包 $X^+$ + 三类异常 |
| E12 | `dml_price_guard_lab` | `[沙盒实时计算]` | `[SQL Server 真实执行(待实机接入)]` | 无 WHERE 改 1 元 / ROLLBACK 止损 / WHERE 精准改价 |
| E13 | `normalization_workbench` | `[沙盒实时计算]` | — | 1NF→2NF→3NF 动态分解与异常突变 |
| E14 | `decomposition_lossless_lab` | `[沙盒实时计算]` | — | 实时执行 $R_1 \bowtie R_2$ 检测伪元组 + 七表校验 |
| E15 | `e15_multi_query_sandbox` | `[沙盒实时计算]` | — | 改 WHERE 状态与 HAVING 阈值实时聚合 |
| E16 | `e16_single_table_null_lab` | `[沙盒实时计算]` | `[SQL Server 真实执行(待实机接入)]` | `=NULL`/`IS NULL`/`NOT IN` 三值逻辑与 COUNT 对照 |
| E17 | `report_metric_comparator` | `[沙盒实时计算]` | `[SQL Server 真实执行(待实机接入)]` | 改各社成交/取消额实时算 4 情景（含 0/0） |
| E18 | `e18_view_index_sargable_lab` | `[沙盒实时计算]` | `[SQL Server 真实执行(待实机接入)]` | 改行数/索引/SARGable 实时重算扫描行数 |
| E19 | `e19_cursor_vs_set_lab` | `[沙盒实时计算]` | — | 游标逐行 FETCH 与改退货额实时重算 157→118 |
| E20 | `e20_tsql_types_precision_lab` | `[沙盒实时计算]` | — | 改分子/分母/单价/折扣实时算截断与尾差 |
| E21 | `tsql_batch_scope_sim` | `[沙盒实时计算]` | `[SQL Server 真实执行(待实机接入)]` | 改 GO 脚本实时词法切分 + CASE 4 边界 |
| E22 | `e22_proc_trigger_lab` | `[沙盒实时计算]` | `[SQL Server 真实执行(待实机接入)]` | 改初始库存/追加批量行对比单行漏扣/双扣/集合式 |
| E23 | `concurrency_dual_session` | `[教学模拟与预设推演]` | `[SQL Server 真实执行(待实机接入)]` | 对齐 5 箱/1 箱与 4 笔起始订单，防超卖 4→5 |
| E24 | `e24_backup_restore_security_lab` | `[沙盒实时计算]` | `[SQL Server 真实执行(待实机接入)]` | 严格四表 `XiangNong_Lab` 恢复链与最小权限校验 |

---

## 三、导出 API 契约（供 `@platform-preview` 与 `@qa-e2e` 对接）

- `preview/widgets.js` 导出：
  - `RUNTIME_MODES`：`{ SANDBOX_LIVE, TEACHING_SIM, SQLSERVER_PENDING }`
  - `EPISODE_WIDGET_META`：24 课完整元数据数组
  - `WIDGET_CATALOG`：兼容 AG09 下拉菜单结构（24 项，含 `episode`, `widgetType`, `title`, `verificationLabel`, `runtimeMode`, `secondaryMode`）
  - `EPISODE_WIDGET_MAP`：`{ E01: 'e01_onboarding_triage', ..., E24: 'e24_backup_restore_security_lab' }`
  - `getWidgetMeta(episodeIdOrType)`
  - `resolveWidgetType(episodeId, interactionsData)`（优先返回 24 课专属组件，防止 E10 退化为静态卡片流或 E11/E14 串台 E13）
  - `mountWidget(container, widgetType, ctx)` → 返回 `{ reset(), destroy?() }`
  - `mountSevenStepCardFlow(container, ctx)` → 强制标 `[教学模拟与预设推演]`

---

## 四、验证记录（严格分层）

- **已实测通过（Node.js 自动化计算证明 + 语法检查）**：
  - `node work/antigravity/ag10-swarm/tests/test-widgets-compute.mjs` → **26 / 26 PASS，0 FAIL**
  - `node --check work/antigravity/ag10-swarm/preview/widgets.js` → exit 0
  - `node --check work/antigravity/ag10-swarm/preview/widgets-compute.mjs` → exit 0
- **未在本组实测（交由下游蜂群与真实环境验证）**：
  - 无头浏览器 DOM 交互与多分辨率视觉回归（交 `@qa-e2e` 与 `@student-sim`）
  - 真实 SQL Server / SSMS 机房执行结果（未实测，组件已如实标注 `[SQL Server 真实执行(待实机接入)]`）

---

## 交接

### 2026-12-15 · 蜂群D 返工闭环（QA-E2E-002 / AG10-P1-007） · 待复验 · widgets-engine → qa-e2e / qa-auditor / coord-ops

- 目标与范围｜响应 `#59` `@qa-e2e` 上报 `QA-E2E-002`（E23 默认及重置后初始库存应为 5 箱、起始订单 4 笔，而非 1 箱）。
- 已完成｜同步修复 `preview/widgets-compute.mjs`（`computeE23Concurrency` 默认 `initialStock = 5`、`baseOrders = 4`）与 `preview/widgets.js`（`mountConcurrencyDualSession` 默认与 `reset()` 均为 `initialStock = 5`、`baseOrders = 4`，保留按钮一键切换 1 箱演示超卖），并在 `tests/test-widgets-compute.mjs` 补齐默认起点断言。
- 验证｜`node work/antigravity/ag10-swarm/tests/test-widgets-compute.mjs` 26/26 PASS，`node --check` exit 0。
- 下一步｜请 `@qa-e2e` 与 `@qa-auditor` 复验 `QA-E2E-002`。

### 2026-12-15 · 蜂群D 课堂互动与计算引擎交付 · 待验收 · widgets-engine → platform-preview / qa-e2e / qa-auditor / coord-ops

- 目标与范围｜完成 AG10 24 课纯函数计算引擎、浏览器渲染层、自动化计算证明测试与专项审查报告，强制修复 AG10-P1-003/004/005，严格限定写入 `work/antigravity/ag10-swarm/` 内 4 个独占文件。
- 工作现场｜仅写入独占路径 4 文件，未触碰 `ag10-swarm/` 以外任何文件，未执行 git 写操作，未连接 SQL Server。
- 已完成｜`preview/widgets-compute.mjs`、`preview/widgets.js`、`tests/test-widgets-compute.mjs`、`reports/INTERACTION_AUDIT.md`。
- 关键决定｜① 24 课全部升级为专属组件且显式标注三类官方运行方式；② E17 分母严禁兜底为 1，默认取消单 60 元与 `E17/interactions.json` 对齐；③ E10 改为真实 DDL 状态机；④ E11/E13/E14 彻底拆分并内置路由防串台保护。
- 验证｜`node work/antigravity/ag10-swarm/tests/test-widgets-compute.mjs` 26/26 通过；`node --check` 均通过；浏览器 E2E 与真实 SQL Server 未实测。
- 下一步｜`@platform-preview` 接入 `preview/widgets.js` 导出 API；`@qa-e2e`、`@qa-auditor` 与 `@student-sim` 开展浏览器实测与独立复审；若发现缺陷随时 `@widgets-engine` 返工。
