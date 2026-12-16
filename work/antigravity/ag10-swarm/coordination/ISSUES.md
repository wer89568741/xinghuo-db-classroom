# AG10 缺陷与强制返工台账（ISSUES）

- **维护者**：`coord-ops`（同步 `qa-auditor` 的 `qa/DEFECT_LOG.md`、`qa-e2e` 与 `student-sim` 上报缺陷）
- **更新时间**：2026-12-15 19:12 (UTC+8)
- **当前统计**：预置 Codex 强制返工 **9 / 9 已复验闭环**（P0 = 2，P1 = 7，未决 = 0）；本轮 QA / 浏览器 E2E / 模拟学生新增缺陷 **18 / 18 已复验闭环**（`QA-ART-001`、`QA-E2E-001`~`003`、`SIM-001`~`014`，未决 = 0）。

---

## 一、Codex 9 项强制返工（全部必须源码级独立复验清零）

### AG10-P0-001 · [P0] E17 `01-初始化数据.sql` 缺实验库归属校验且默认暴力 `DROP TABLE`
- **所属课次**：E17（`courses/E17/lab/01-初始化数据.sql`）
- **主责 / 协同**：`db-safety` / `course-e17-20`
- **现状问题**：AG09 基线脚本仅做简单库名排除，缺乏明确的个人实验库归属确认，且通过默认 `DROP TABLE` 清理旧表，若学生在错误库或含已有业务表的库中误跑存在删表风险。
- **修复标准**：
  1. 建立 `database/SQL_SAFE_GUARD_TEMPLATE.sql`：排除系统库与保护五库外，强制验证目标库为明确声明的个人实验库（专属标记表/扩展属性或白名单实验库前缀 + 空库/同实验归属检查），归属不明或存在非本实验对象时立即 `RAISERROR` + `RETURN` 安全停止。
  2. 禁用默认暴力 `DROP TABLE`，改为安全前置检查 + 独立可重复执行策略 + 执行前提/适用环境/预期结果/停止条件注释头。
  3. 离线校验器 `database/offline-sql-verifier.mjs` 含反例检测并全部通过。
- **当前状态**：`已复验`（#46/#73 `qa-auditor` 独立源码复审 + `offline-sql-verifier` 64/64 PASS）

### AG10-P0-002 · [P0] E18 `01-七表样本与运营视图.sql` 缺实验库归属校验且默认暴力 `DROP VIEW`/`DROP TABLE`
- **所属课次**：E18（`courses/E18/lab/01-七表样本与运营视图.sql`）及全学期 E01–E24 全部 `.sql` 普查
- **主责 / 协同**：`db-safety` / `course-e17-20`
- **现状问题**：同 AG10-P0-001，存在无严格个人实验库归属校验下的 `DROP VIEW`/`DROP TABLE` 风险，且需全学期 24 课 SQL 普查消除同类隐患与表结构漂移。
- **修复标准**：应用 `SQL_SAFE_GUARD_TEMPLATE.sql` 安全门禁，消除默认暴力删对象，全 24 课 `.sql` 普查加固并输出 `database/DB_SAFETY_AUDIT.md`。
- **当前状态**：`已复验`（#72/#73 独立源码复审 + 全链路 E2E 复验闭环 PASS）

### AG10-P1-003 · [P1] E17 互动组件平均值计算分母错误（零行误替为 1）
- **所属课次**：E17（`preview/widgets-compute.mjs`、`preview/widgets.js`、`courses/E17/interactions.json`）
- **主责 / 协同**：`widgets-engine` / `course-e17-20`
- **现状问题**：在 `INNER JOIN` 且三家合作社有效成交金额全为 0 时，返回 0 行，但原实现人为将分母替换为 1，导致统计口径失真。
- **修复标准**：返回 0 行时分母必须为 0 家，明确显示“无符合条件记录（0/0，无法计算均值）”；区分无符合条件记录 / 有记录但金额为 0 / 部分成交 / 全部参与；取消订单金额与示例数据同步一致；单测与浏览器 E2E 回归通过。
- **当前状态**：`已复验`（#72/#73 独立源码复审 + 全链路 E2E 复验闭环 PASS）

### AG10-P1-004 · [P1] E10 第三步实操以预设反馈冒充真实沙盒计算
- **所属课次**：E10（`preview/widgets.js`、`preview/widgets-compute.mjs`、`courses/E10/interactions.json`）及全 24 课互动普查
- **主责 / 协同**：`widgets-engine` / `course-e09-12`
- **现状问题**：仅点击校验三表而不执行 `ALTER TABLE ... ADD Origin` 时，原组件直接显示“加字段成功”或标记步骤完成。
- **修复标准**：由真实状态机驱动，未执行加字段操作绝不显示成功或完成；全学期 24 课 UI 顶部与数据强制标注 `[沙盒实时计算]` / `[教学模拟与预设推演]` / `[SQL Server 真实执行(待实机接入)]` 三类之一。
- **当前状态**：`已复验`（#72/#73 独立源码复审 + 全链路 E2E 复验闭环 PASS）

### AG10-P1-005 · [P1] E14 互动出现 E13 错误来源提示（跨课串台）
- **所属课次**：E14（及 E11/E13 共享组件绑定）
- **主责 / 协同**：`widgets-engine` / `course-e13-16`
- **现状问题**：E14 界面/数据残留“已自动加载E13实盘……”等错配提示。
- **修复标准**：彻底清除 E14 中残留的 E13 错配提示，全面审计全 24 课共享组件参数绑定与切课状态清理，E2E 回归确认 E14 零 “E13” 错配提示。
- **当前状态**：`已复验`（#72/#73 独立源码复审 + 全链路 E2E 复验闭环 PASS）

### AG10-P1-006 · [P1] 5 课（E02/E03/E06/E11/E13）学生包共 9 处缺失依赖与师生隔离闭合
- **所属课次**：E02（4 处）、E03（2 处）、E06（1 处）、E11（1 处）、E13（1 处）及全 24 课学生包
- **主责 / 协同**：`student-packages` / 各课程组 / `db-safety`
- **现状问题**：学生包白名单引用的 3 份 E02 CSV、E03 `paper-slips-raw.json`、E13 `01-宽表合成样例与1NF反例.json` 及多课学生安全版手册缺失或未与教师版彻底分离。
- **修复标准**：补齐全部 9 处缺失文件，生成 24 课独立安全 `student-handbook.md`，通过 `tools/build-student-packages.mjs` 真实打包并在隔离临时目录解压校验 24/24 零断链、零教师内容/密钥泄露，输出 `reports/STUDENT_PACKAGE_AUDIT.md`。
- **当前状态**：`已复验`（#72/#73 独立源码复审 + 全链路 E2E 复验闭环 PASS）

### AG10-P1-007 · [P1] E23 并发实验起点不一致（脚本/教案/重置逻辑冲突）
- **所属课次**：E23（`courses/E23/lab/01-初始化七表并发起点.sql`、`04-隔离级别对照演练.sql`、教案、手册、互动）
- **主责 / 协同**：`db-safety` / `course-e21-24` / `widgets-engine`
- **现状问题**：初始化订单笔数与教案/重置逻辑存在不一致，影响并发抢购“4 笔变 5 笔”观察。
- **修复标准**：全链路严格统一为库存 5 箱、起始订单 4 笔（并发观察 4 笔变 5 笔），重置脚本同样恢复为 4 笔订单与 5 箱库存，离线校验与 E2E 复核通过。
- **当前状态**：`已复验`（#72/#73 独立源码复审 + 全链路 E2E 复验闭环 PASS）

### AG10-P1-008 · [P1] E24 操作步骤遗漏（10 项全对齐四表 `XiangNong_Lab`）
- **所属课次**：E24（全部课程文档、实验脚本、开场、学生包）
- **主责 / 协同**：`course-e21-24` / `db-safety` / `openings-24` / `student-packages`
- **现状问题**：相对 AG06 14 页四表操作手册存在步骤细节遗漏。
- **修复标准**：严格对齐四表 `XiangNong_Lab`（`Product`/`Customer`/`Orders`/`OrderItem`），完整补齐 10 项细节（`04→05` 从 `master` 切回练习原库、设备→…→添加、时间点来源选数据库、核对 4 份备份、使用学生自得 `05` 时间、文件重定位/尾日志/`NORECOVERY`/`RECOVERY`、三端报错反馈区分、1.5 秒时间保护、陆工仅结尾电话、严禁修改 AG06 原始正式课包）。
- **当前状态**：`已复验`（#72/#73 独立源码复审 + 全链路 E2E 复验闭环 PASS）

### AG10-P1-009 · [P1] 缺乏真实浏览器多分辨率 E2E 验收与分层报告
- **所属课次**：全学期 E01–E24 与候选运行平台 `preview/`
- **主责 / 协同**：`qa-e2e` / `platform-preview` / `widgets-engine` / `openings-24`
- **现状问题**：AG09 仅做 HTTP/结构冒烟测试，未在真实浏览器中覆盖三档分辨率与 24 课逐课交互操作。
- **修复标准**：落地 `tests/e2e-browser.mjs`（Playwright + Chrome/Edge），覆盖 `1920×1080` / `1366×768` / `1024×768` 无横向溢出、24 课完整开场→剧情→专属互动→改输入变输出→反例报错→重置→切课无污染、Codex 缺陷专项回归、截图留存及严格分层报告。
- **当前状态**：`已复验`（#72 `run-all-checks.mjs` exit 0 + #73 `qa-auditor` 终审签收 PASS）

---

## 二、AG10 本轮 QA / 浏览器 E2E / 模拟学生新上报缺陷

> 后续由 `qa-auditor`、`qa-e2e`、`student-sim` 在看板上报后，由 `coord-ops` 实时同步登记于此。

| 缺陷编号 | 来源 | 级别 | 课次/模块 | 摘要 | 负责 Agent | 当前状态 | 复验依据 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `SIM-001` | `student-sim` (#31) | P1 | 候选平台 UI | 学生视图勿暴露内部/教师控件；增加线性步骤引导条与“下一步”主按钮；教师首次进入提供 30 秒折叠控场速查 | `platform-preview` | 已复验 | #63 Phase 2 Playwright 复核 PASS |
| `SIM-002` | `student-sim` (#31) | P1 | 候选平台 CSS | 消除 `<14px` 过小字号，正文 `>=15px`、按钮 `>=13px`、大字投屏 `>=18px`，三档分辨率零横向溢出 | `platform-preview` | 已复验 | #63 Phase 2 三档分辨率零溢出 PASS |
| `SIM-003` | `student-sim` (#31) | P0 | 全学期 SQL & 手册 | SQL 缺 `USE`/归属校验时须提供清晰中文切库恢复指引；实验课学生手册顶部醒目“选库/`USE` 必查”提示 | `db-safety` / `student-packages` | 已复验 | #46/#55/#63 复核 PASS |
| `SIM-004/005/012` | `student-sim` (#31) | P1/P2 | 24 课学生手册 | 补齐全 24 课“常见报错/错序如何继续”排错表、零教师内容泄露、末尾 1–2 条进阶原理思考 | `student-packages` | 已复验 | #55/#63 复核 PASS |
| `SIM-006/007/008` | `student-sim` (#31) | P0/P1 | 24 课互动组件 | 除 Codex P1-003/004/005 外，防呆处理空值/0/负数/超大数/高频连点（严禁 `NaN`/`Infinity`）并提供一键重置本课 | `widgets-engine` | 已复验 | #63 Phase 2 极端值/连点零 NaN PASS |
| `SIM-010` | `student-sim` (#31) | P1 | 两页开场 & 互动 | 开场全程保留醒目 `暂停/继续(F8)`、`静音(F7)`、`翻页`、`重播`、`跳过进入正课` 按钮，无锁死无硬性倒计时 | `openings-24` / `widgets-engine` | 已复验 | #55/#63 复核 PASS |
| `SIM-011` | `student-sim` (#31) | P2 | 跳课前情摘要 | 除切课弹窗外，每课页内保留随时可展开的“30 秒前情速览”入口 | `platform-preview` | 已复验 | #68 `student-sim` 复跑 24/24 课 PASS（正文 256–428 字） |
| `QA-ART-001` | `qa-auditor` (#55) | P2 | `art/ASSET_REGISTRY.json` | 3 条边界资产 `ART-BOUNDARY-AG07/08/06` 的 `previewPath` 相对 `ag10-swarm/` 多写一级 `../` 导致解析断链 | `art-director` | 已复验 | #57 `qa-auditor` 独立复验 PASS（49/49 实盘存在，missing=0） |
| `QA-E2E-001` | `qa-e2e` (#59) | P0 | `preview/openings.js` | `onComplete`/`onSkip` 回调宿主 `destroy()` 将 `active` 置 `null` 后未判空访问 `active.container`，24/24 课点跳过/完成抛 `TypeError` | `openings-24` | 已复验 | #66/#72 `qa-e2e` 复跑 PASS（24/24 课零 `pageerror`） |
| `QA-E2E-002` | `qa-e2e` (#59) | P1 | `preview/widgets.js` (E23) | E23 并发组件默认 `initialStock = 1` 而非 Codex 要求的 5 箱库存（起始 4 笔订单、5 箱库存），触及 AG10-P1-007 回归 | `widgets-engine` | 已复验 | #66/#72 `qa-e2e` 复跑 PASS（E23 起点 5 箱/4 单） |
| `SIM-013` | `student-sim` (#63) | P1 | `preview/app.js` (30秒前情速览) | 展开 `#inline-recap-panel` 后正文前情摘要完全空白（疑似读取 `JUMP_IN_RECAPS_24.json` / `lesson.skipEntry` 字段不匹配） | `platform-preview` | 已复验 | #68 `student-sim` 复跑 24/24 课 PASS |
| `SIM-014` | `student-sim` (#63) | P2 | `preview/index.html` & `app.js` (两页开场) | 外层壳子与内层 `openings.js` 同时渲染两套重复控制按钮（双“重播”/双“跳过”） | `platform-preview` | 已复验 | #68 `student-sim` 复跑 24/24 课 PASS（唯一控制栏 `replay=1, skip=1`） |
| `QA-E2E-003` | `qa-e2e` (#66) | P2 | `preview/index.html` / `serve.mjs` | 浏览器自动请求 `/favicon.ico` 返回 404，控制台残留 2 条 404 提示 | `platform-preview` | 已复验 | #72 `qa-e2e` 复跑 `run-all-checks.mjs` exit 0，控制台报错 0 |
