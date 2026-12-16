# AG12 验收矩阵（ACCEPTANCE_MATRIX）

> 覆盖全部 **13 个必测场景（A–M）** 与 **7 条工作流（WS1–WS7）**。
> 严格区分三类验证状态：
> - **离线单元测试 / Mock 适配器**：`node work/antigravity/ag12-sql-integration/tests/unit-runner.mjs`（**24/24 PASS**，详见 [`evidence/UNIT_TEST_REPORT.md`](../evidence/UNIT_TEST_REPORT.md)）
> - **真实浏览器 E2E（离线夹具 + 模拟模式）**：`node work/antigravity/ag12-sql-integration/tests/e2e-browser.mjs`（**15/15 PASS，20 截图**，详见 [`evidence/E2E_BROWSER_REPORT.md`](../evidence/E2E_BROWSER_REPORT.md)）
> - **真机 SQL Server 2019 实测**：**未实测**（遵循 AG12 安全红线零写入本机真实 SQL Server；合入后验收清单见 [`docs/UNVERIFIED_LIVE_SQL.md`](../docs/UNVERIFIED_LIVE_SQL.md)）

## 一、13 个必测场景总表（Scenarios A–M）

| 场景 | 场景名称与核心要求 | 离线单测 / Mock | 浏览器 E2E（夹具/模拟） | 真机 SQL Server 2019 | 证据与截图索引 |
|---|---|---|---|---|---|
| **A** | 干净机器首次授课完整四表流程（`00–08`、3→4→5 订单/155→152→148 库存、时间点还原、`08` 权限） | **PASS**（A-01, A-02） | **PASS**（#12 模拟建库+01+备份） | 未实测（待合入后） | `UNIT_TEST_REPORT.md` A-01/A-02；`screenshots/14-sim-ssms-backup-dialog.png` |
| **B** | 无 `E24FourTables` 扩展属性的已有四表库：允许只读展开/表列/前 1000 行/`03`/`04`/`07`/属性/备份历史，严禁写或补写扩展属性 | **PASS**（B-01） | **PASS**（#1 展开四表, #2 属性弹窗） | 未实测（待合入后） | `UNIT_TEST_REPORT.md` B-01；`screenshots/01-mock-db-properties-readonly.png` |
| **C** | 真实磁盘扫描原生 SSMS 4 个标准备份文件（零硬编码早班文件名，自动过滤 `XH24_T*`/系统库/无关文件） | **PASS**（C-01） | **PASS**（#5 Explorer 扫描与过滤） | 未实测（待合入后） | `UNIT_TEST_REPORT.md` C-01；`screenshots/04-mock-explorer-backup-dir.png` |
| **D** | `msdb` 有历史但物理磁盘文件缺失（`history_without_file` / `missing`） | **PASS**（D-01, D-02） | **PASS**（#4 备份历史 6 状态） | 未实测（待合入后） | `UNIT_TEST_REPORT.md` D-01/D-02；`screenshots/03-mock-backup-history-states.png` |
| **E** | 物理磁盘有合法备份文件但 `msdb` 历史不完整（`file_without_complete_history` / `history_incomplete`，未验链前不可标为可安全还原） | **PASS**（E-01） | **PASS**（#4 备份历史, #5 Explorer 状态徽章） | 未实测（待合入后） | `UNIT_TEST_REPORT.md` E-01；`screenshots/03-mock-backup-history-states.png` |
| **F** | 同名数据库表结构不匹配（`schema_mismatch` 拦截与清晰中文提示） | **PASS**（F-01） | 已通过离线单测与源码复核覆盖 | 未实测（待合入后） | `UNIT_TEST_REPORT.md` F-01；`INDEPENDENT_REVIEW_REPORT.md` |
| **G** | 重复授课独立实验空间（`XN24_S2` 独立四库/备份前缀/脚本适配/诚实显示真实库名/受保护 5 库零触碰 + AG11 `/api/env/*`） | **PASS**（G-01, G-02） | **PASS**（#7 三选一与 `XN24_S2` 创建） | 未实测（待合入后） | `UNIT_TEST_REPORT.md` G-01/G-02；`screenshots/08-mock-env-switcher-3choice.png`、`09-mock-independent-space-xn24s2.png` |
| **H** | 真实模式与模拟模式干净切换（【开始新的独立实验】/【查看已有实验】/【使用模拟环境】，绝不将模拟伪装成真实） | **PASS**（H-01, H-02） | **PASS**（#8 `XN24_S2` → `view_existing` → `simulation`） | 未实测（待合入后） | `UNIT_TEST_REPORT.md` H-01/H-02；`screenshots/08-mock-env-switcher-3choice.png` |
| **I** | 「此电脑」资源管理器与 SSMS 还原设备选择器共享完全一致的受限目录与文件清单，含面包屑/导航/排序/F5/属性与跨窗口联动刷新 | **PASS**（I-01, I-02） | **PASS**（#5 Explorer, #6 Device Picker, #12 联动刷新） | 未实测（待合入后） | `screenshots/04-mock-explorer-backup-dir.png`、`05-mock-explorer-properties.png`、`06-mock-ssms-device-picker.png` |
| **J** | 受保护 5 库与真实备份文件防写/删/改/移/`REPLACE` 保护 + 全控件清晰中文禁用原因 | **PASS**（J-01, J-02, J-03, J-04） | **PASS**（#3 备份禁用中文原因, #5 真实文件禁删与回收站隔离, #6 `REPLACE` 未勾选） | 未实测（待合入后） | `screenshots/02-mock-disabled-backup-reason.png`、`07-mock-ssms-restore-verified.png` |
| **K** | 权限不足、SQL 服务不可用、连接中断、目录拒绝访问诚实报错与脱敏（绝不谎报权限全通过） | **PASS**（K-01, K-02） | 已通过离线单测与独立复核覆盖 | 未实测（待合入后） | `UNIT_TEST_REPORT.md` K-01/K-02；`INDEPENDENT_REVIEW_REPORT.md` |
| **L** | 还原文件头/恢复链校验（错序、错差异基线、日志断链、多备份集、目标冲突）+ 既有功能零回归（开场/Living Office/越肩转场/DeepSeek/F7/F8/窗口管理）+ 三档分辨率 | **PASS**（L-01, L-02） | **PASS**（#6 验链, #9–#11 零回归与窗口管理, #13–#15 三档分辨率 0 溢出） | 未实测（待合入后） | `screenshots/07-mock-ssms-restore-verified.png`、`10`–`16` 系列截图 |
| **M** | 浏览器刷新与重连持久化保留 `spaceId`、`envMode`、`viewMode` 与实验归属 | **PASS**（M-01, M-02） | **PASS**（#7 刷新后完整保留 `XN24_S2`） | 未实测（待合入后） | `UNIT_TEST_REPORT.md` M-01/M-02；`screenshots/09-mock-independent-space-xn24s2.png` |

## 二、7 条工作流交付验收汇总（WS1–WS7）

| WS | 关键交付物 | 覆盖场景 | 交付与复核状态 |
|---|---|---|---|
| **WS1** (`coord-setup`) | `e24/` 基线副本、`启动预览.cmd`（4330，ASCII+CRLF）、`BASELINE_MANIFEST.json`、`BOARD.md`、`ISSUES.md`、`ACCEPTANCE_MATRIX.md`、`patches/ag12-e24.patch`、`docs/BASELINE_AND_CHANGES.md`、`docs/UNVERIFIED_LIVE_SQL.md`、`docs/MERGE_AND_ROLLBACK.md`、`HANDOFF.md` | 全流程隔离与合入就绪 | **已完成** |
| **WS2** (`tracer`) | `docs/ROOT_CAUSE_ANALYSIS.md`、`coordination/CONTRACTS.md` | A–M（调用链与共享契约） | **已完成** |
| **WS3** (`backend-sql`) | `e24/engine.mjs`、`e24/bridge.mjs`、`docs/DB_COMPAT_AND_LAB_SPACE.md` | A, B, D, F, G, H, J, K, L, M | **已完成（复核通过）** |
| **WS4** (`backend-fs-server`) | `e24/file-service.mjs`、`e24/server.mjs`、`docs/FS_AND_BACKUP_HISTORY.md`、`docs/AG11_ENV_INTERFACE.md` | C, D, E, G, I, J, K, L, M | **已完成（复核通过）** |
| **WS5** (`frontend-core-sim`) | `e24/core.js`、`e24/sql-lab.js`、`e24/simulation.js`、`e24/evidence.js`、`e24/platform.js`、`e24/app.js` | A, B, G, H, J, K, L, M | **已完成（复核+E2E 通过）** |
| **WS6** (`frontend-ssms`) | `e24/studio.js`、`e24/dialogs.js`、`e24/ssms.css`、`e24/studio.css` | A, B, D, E, G, H, I, J, L | **已完成（复核+E2E 通过）** |
| **WS7** (`frontend-explorer`) | `e24/explorer.js`、`e24/explorer.css`、`e24/desktop.js` | C, E, I, J, L | **已完成（复核+E2E 通过）** |
