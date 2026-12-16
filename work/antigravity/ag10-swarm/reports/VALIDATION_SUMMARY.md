# AG10 蜂群自动化静态、结构与逻辑校验报告（VALIDATION_SUMMARY）

- **生成时间**：2026-12-15T11:06:45.813Z
- **执行命令**：`node work/antigravity/ag10-swarm/tests/validate-all.mjs`
- **检查范围**：全学期 24 课 (E01–E24)
- **课程映射真源**：24 课 / 48 学时 / 10 工单 / 175 知识点

## 一、严格分层验收口径（严禁混统）

| 验收层级 | 状态 | 实测范围与说明 |
|---|---|---|
| 1. 资源访问测试 | 见浏览器报告 | 由 `tests/e2e-browser.mjs` 实跑本地预览服务验证，详见 `reports/E2E_BROWSER_REPORT.md` |
| 2. 结构校验（本报告） | **PASS** | 已落盘 24/24 课，PASS=12 WARN=12 FAIL=0，K覆盖 175/175，全仓安全扫描 997 文件（命中 0） |
| 3. 逻辑计算测试（本报告） | **PASS (24/24)** | 执行各课 `tests/verify-e##.mjs` 独立逻辑复算脚本 |
| 4. 浏览器操作测试 | 见浏览器报告 | 由 `tests/e2e-browser.mjs`（Playwright + 本机 Edge/Chrome）执行三档分辨率与 24 课全交互，详见 `reports/E2E_BROWSER_REPORT.md` |
| 5. 人工视觉复核 | **未做** | 本自动化脚本不含真人视觉审片，留待人工抽检 `reports/e2e-screenshots/` |
| 6. 真实 SQL Server 验证 | **未实测** | 严禁连接真实 SQL Server 及保护五库；仅作静态护栏与离线脚本检查 |
| 7. 真实机房验证 | **未实测** | 尚未在真实高校机房与多学生并发环境下实测 |

## 二、结构与安全总体统计

| 指标 | 数值 |
|---|---|
| 检查课次总数 | 24 |
| 已落盘课次 | 24 |
| 尚未落盘课次 (MISSING) | 0 |
| 通过 (PASS) | 12 |
| 告警 (WARN, 仅 P1) | 12 |
| 阻断失败 (FAIL, 含 P0) | 0 |
| 全库已覆盖知识点数 | 175 / 175 |
| 全仓安全/API Key 扫描文件数 | 997（命中 0） |
| 跨课高相似度告警对数 (≥55%) | 0 |

## 五、24 课逐课结构与自检总览

| 课次 | 标题 | 结构状态 | P0 | P1 | 常规时长 | K号覆盖 | 学生白名单(缺失/总数) | verify-e## |
|---|---|---|---|---|---|---|---|---|
| E01 | 入职与工具准备 | **WARN** | 0 | 1 | 90 | 2/2 | 0/2 | PASS |
| E02 | 数据管理与数据库系统 | **WARN** | 0 | 1 | 90 | 7/7 | 0/3 | PASS |
| E03 | 数据模型、实体与联系 | **WARN** | 0 | 1 | 90 | 15/15 | 0/3 | PASS |
| E04 | 实验一 · E-R 图转关系模型 | **WARN** | 0 | 1 | 90 | 1/1 | 0/3 | PASS |
| E05 | 逻辑设计与物理设计 | **PASS** | 0 | 0 | 90 | 1/1 | 0/6 | PASS |
| E06 | 关系代数基本与组合运算 | **PASS** | 0 | 0 | 90 | 10/10 | 0/8 | PASS |
| E07 | 关系演算、安全性与等价性 | **PASS** | 0 | 0 | 90 | 4/4 | 0/4 | PASS |
| E08 | SQL Server 概述 | **PASS** | 0 | 0 | 90 | 8/8 | 0/6 | PASS |
| E09 | 建库、建表、完整性与数据操作 | **WARN** | 0 | 4 | 90 | 19/19 | 0/4 | PASS |
| E10 | 实验二 · 创建和管理数据库与表 | **WARN** | 0 | 6 | 90 | 1/1 | 0/5 | PASS |
| E11 | 设计异常与函数依赖 | **WARN** | 0 | 4 | 90 | 12/12 | 0/4 | PASS |
| E12 | 实验三 · 表的数据操作 | **WARN** | 0 | 5 | 90 | 4/4 | 0/4 | PASS |
| E13 | 范式与候选码 | **WARN** | 0 | 4 | 90 | 5/5 | 0/6 | PASS |
| E14 | 模式分解 | **WARN** | 0 | 5 | 90 | 3/3 | 0/5 | PASS |
| E15 | 简单查询、连接、子查询与统计 | **WARN** | 0 | 5 | 90 | 19/19 | 0/5 | PASS |
| E16 | 实验四 · 简单查询 | **WARN** | 0 | 5 | 90 | 1/1 | 0/6 | PASS |
| E17 | 实验五 · 高级查询 | **PASS** | 0 | 0 | 90 | 1/1 | 0/7 | PASS |
| E18 | 视图与索引 | **PASS** | 0 | 0 | 90 | 7/7 | 0/5 | PASS |
| E19 | 游标 | **PASS** | 0 | 0 | 90 | 2/2 | 0/4 | PASS |
| E20 | T-SQL 基础、数据类型与表达式 | **PASS** | 0 | 0 | 90 | 10/10 | 0/5 | PASS |
| E21 | 批处理、控制流与函数 | **PASS** | 0 | 0 | 90 | 11/11 | 0/5 | PASS |
| E22 | 存储过程与触发器 | **PASS** | 0 | 0 | 90 | 9/9 | 0/4 | PASS |
| E23 | 事务与并发控制 | **PASS** | 0 | 0 | 90 | 5/5 | 0/4 | PASS |
| E24 | 数据库维护与安全管理 | **PASS** | 0 | 0 | 90 | 21/21 | 0/4 | PASS |

## 六、已落盘课程缺陷明细（供返工修复）

### E01 · 入职与工具准备（WARN：P0=0, P1=1）

- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.widgetType: 值 "e01_onboarding_triage" 不在允许枚举 [excel_version_diff, entity_field_classifier, er_to_relation_mapper, relational_algebra_stepper, constraint_contrast_lab, normalization_workbench, report_metric_comparator, tsql_batch_scope_sim, concurrency_dual_session, seven_step_card_flow] 内（`courses/E01/interactions.json`）

### E02 · 数据管理与数据库系统（WARN：P0=0, P1=1）

- **[P1]** `schema` objectives.json Schema 不合规: $.objectives[2].bloomLevel: 值 "评价与综合" 不在允许枚举 [识记, 理解, 应用, 分析, 评价, 综合] 内（`courses/E02/objectives.json`）

### E03 · 数据模型、实体与联系（WARN：P0=0, P1=1）

- **[P1]** `schema` objectives.json Schema 不合规: $.objectives[2].bloomLevel: 值 "分析与评价" 不在允许枚举 [识记, 理解, 应用, 分析, 评价, 综合] 内（`courses/E03/objectives.json`）

### E04 · 实验一 · E-R 图转关系模型（WARN：P0=0, P1=1）

- **[P1]** `schema` objectives.json Schema 不合规: $.objectives[2].bloomLevel: 值 "分析与评价" 不在允许枚举 [识记, 理解, 应用, 分析, 评价, 综合] 内（`courses/E04/objectives.json`）

### E09 · 建库、建表、完整性与数据操作（WARN：P0=0, P1=4）

- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[0]: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E09/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[1]: 值 "[教学模拟与预设推演]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E09/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[2]: 值 "[SQL Server 真实执行(待实机接入)]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E09/lesson.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.verificationLabel: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E09/interactions.json`）

### E10 · 实验二 · 创建和管理数据库与表（WARN：P0=0, P1=6）

- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[0]: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E10/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[1]: 值 "[教学模拟与预设推演]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E10/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[2]: 值 "[SQL Server 真实执行(待实机接入)]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E10/lesson.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.widgetType: 值 "ddl_schema_evolution_lab" 不在允许枚举 [excel_version_diff, entity_field_classifier, er_to_relation_mapper, relational_algebra_stepper, constraint_contrast_lab, normalization_workbench, report_metric_comparator, tsql_batch_scope_sim, concurrency_dual_session, seven_step_card_flow] 内（`courses/E10/interactions.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.verificationLabel: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E10/interactions.json`）
- **[P1]** `schema` acceptance.json Schema 不合规: $.criteria[1].verificationLabel: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E10/acceptance.json`）

### E11 · 设计异常与函数依赖（WARN：P0=0, P1=4）

- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[0]: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E11/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[1]: 值 "[教学模拟与预设推演]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E11/lesson.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.widgetType: 值 "e11_anomaly_fd_lab" 不在允许枚举 [excel_version_diff, entity_field_classifier, er_to_relation_mapper, relational_algebra_stepper, constraint_contrast_lab, normalization_workbench, report_metric_comparator, tsql_batch_scope_sim, concurrency_dual_session, seven_step_card_flow] 内（`courses/E11/interactions.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.verificationLabel: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E11/interactions.json`）

### E12 · 实验三 · 表的数据操作（WARN：P0=0, P1=5）

- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[0]: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E12/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[1]: 值 "[教学模拟与预设推演]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E12/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[2]: 值 "[SQL Server 真实执行(待实机接入)]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E12/lesson.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.widgetType: 值 "dml_price_guard_lab" 不在允许枚举 [excel_version_diff, entity_field_classifier, er_to_relation_mapper, relational_algebra_stepper, constraint_contrast_lab, normalization_workbench, report_metric_comparator, tsql_batch_scope_sim, concurrency_dual_session, seven_step_card_flow] 内（`courses/E12/interactions.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.verificationLabel: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E12/interactions.json`）

### E13 · 范式与候选码（WARN：P0=0, P1=4）

- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[0]: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E13/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[1]: 值 "[教学模拟与预设推演]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E13/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[2]: 值 "[SQL Server 真实执行(待实机接入)]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E13/lesson.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.verificationLabel: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E13/interactions.json`）

### E14 · 模式分解（WARN：P0=0, P1=5）

- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[0]: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E14/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[1]: 值 "[教学模拟与预设推演]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E14/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[2]: 值 "[SQL Server 真实执行(待实机接入)]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E14/lesson.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.widgetType: 值 "decomposition_lossless_lab" 不在允许枚举 [excel_version_diff, entity_field_classifier, er_to_relation_mapper, relational_algebra_stepper, constraint_contrast_lab, normalization_workbench, report_metric_comparator, tsql_batch_scope_sim, concurrency_dual_session, seven_step_card_flow] 内（`courses/E14/interactions.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.verificationLabel: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E14/interactions.json`）

### E15 · 简单查询、连接、子查询与统计（WARN：P0=0, P1=5）

- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[0]: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E15/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[1]: 值 "[教学模拟与预设推演]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E15/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[2]: 值 "[SQL Server 真实执行(待实机接入)]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E15/lesson.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.widgetType: 值 "e15_multi_query_sandbox" 不在允许枚举 [excel_version_diff, entity_field_classifier, er_to_relation_mapper, relational_algebra_stepper, constraint_contrast_lab, normalization_workbench, report_metric_comparator, tsql_batch_scope_sim, concurrency_dual_session, seven_step_card_flow] 内（`courses/E15/interactions.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.verificationLabel: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E15/interactions.json`）

### E16 · 实验四 · 简单查询（WARN：P0=0, P1=5）

- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[0]: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E16/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[1]: 值 "[教学模拟与预设推演]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E16/lesson.json`）
- **[P1]** `schema` lesson.json Schema 不合规: $.environment.verificationLabels[2]: 值 "[SQL Server 真实执行(待实机接入)]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E16/lesson.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.widgetType: 值 "e16_single_table_null_lab" 不在允许枚举 [excel_version_diff, entity_field_classifier, er_to_relation_mapper, relational_algebra_stepper, constraint_contrast_lab, normalization_workbench, report_metric_comparator, tsql_batch_scope_sim, concurrency_dual_session, seven_step_card_flow] 内（`courses/E16/interactions.json`）
- **[P1]** `schema` interactions.json Schema 不合规: $.primaryWidget.verificationLabel: 值 "[沙盒实时计算]" 不在允许枚举 [静态语法核对, 沙盒实算, 教学模拟, SQL Server正式实测, 尚待机房验证] 内（`courses/E16/interactions.json`）
