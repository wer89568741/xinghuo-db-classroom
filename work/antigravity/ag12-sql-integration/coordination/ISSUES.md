# AG12 问题追踪清单（ISSUES）

> 状态约定：`open`（未解）｜`tracing`（追踪中）｜`in_progress`（修复中）｜`verified_offline`（离线单测/浏览器 E2E 已验证，待真机 SQL Server 实测）｜`closed`（已闭环）

## 一、现场观察核心问题（I01–I10）

| ID | 现象 / 问题摘要 | 归属工作流 | 关联场景 | 状态 | 根因与修复闭环 |
|---|---|---|---|---|---|
| **I01** | 原生 SSMS 已创建的四表库（`XiangNong_Lab`、`_Full`、`_Diff`、`_Time`）缺少 `E24FourTables=StudentLab_v1` 扩展属性，被误判为不可识别/无权访问 | WS2, WS3, WS5 | B, C | `verified_offline` | `engine.mjs` 实现只读系统视图四表结构探测（`evaluateSchemaMatch`），无扩展属性自动归类 `legacy_verified_lab`/`protected_five`，开放只读浏览与核对、严禁写/补写扩展属性（单测 B-01、E2E #1/#2 PASS） |
| **I02** | 真实备份目录（`D:\SQLServer2019\Backup\`）已有 4 个真实 `.bak/.trn` 文件，但虚拟桌面「此电脑」显示为空文件夹 | WS2, WS4, WS7 | C, E | `verified_offline` | `file-service.mjs` 改为真实扫描授权备份目录并与 `msdb` 全外连接；`explorer.js` 接入统一 `mounts[]`+`disk[]` 清单展示真实元数据（单测 C-01/I-01、E2E #5 PASS） |
| **I03** | Web SSMS 备份历史笼统显示“本轮还没有备份记录”，未展示真实 `msdb` 历史及 6 种状态 | WS2, WS3, WS4, WS6 | D, E, F | `verified_offline` | `engine.mjs` + `dialogs.js` 完整区分 6 类状态（`current_round`、`prior_round`、`native_ssms`、`history_without_file`、`file_without_complete_history`、`chain_verified`），展示实际磁盘大小 vs 逻辑备份大小（单测 D-01/D-02/E-01、E2E #4 PASS） |
| **I04** | 运行 `07-四库对比.sql`（及 `03`/`04`）失败，报错“只允许核对带有四表课堂标记的数据库。” | WS2, WS3, WS5 | B | `verified_offline` | `engine.mjs` 与 `core.js` 移除只读核对对 `db.round`/`E24FourTables` 的过度限制，改为四表结构验证放行只读核对（单测 B-01 PASS） |
| **I05** | 对象树右键数据库 -> 任务 -> 备份灰显不可点，且无任何清晰原因提示 | WS2, WS3, WS6 | C, J | `verified_offline` | 全链路接入统一 `disabledReasons` 中文原因字典；`studio.js`/`dialogs.js` 在菜单、按钮与弹窗给出教师友好中文说明（单测 J-01/J-03、E2E #3 PASS） |
| **I06** | 已有 `XiangNong_Lab*` 的教室机重复授课受阻，无法便捷隔离开启新一轮实验 | WS2, WS3, WS4, WS5 | A, D, G, M | `verified_offline` | 实现独立实验空间（`XN24_S2`+）、`bridge.mjs` 白名单扩展、脚本动态适配、`app.js` 三选一入口及浏览器刷新持久化（单测 G-01/G-02/M-01/M-02、E2E #7/#8 PASS） |
| **I07** | 还原数据库设备选择器未对齐中文 SSMS 真实路径，且未与「此电脑」共享同一套受限真实目录模型 | WS2, WS4, WS6, WS7 | E, G, I | `verified_offline` | `dialogs.js` 完整对齐中文 SSMS 路径并直接复用 `Explorer24` 授权清单与目录树 API（单测 I-01/I-02、E2E #6 PASS） |
| **I08** | 还原前缺少 `RESTORE HEADERONLY / FILELISTONLY` 恢复链核验，且存在误勾 `REPLACE` 风险 | WS2, WS3, WS6 | C, H, L | `verified_offline` | 新增 `/api/backup/inspect` 校验多备份集、LSN 链、差异基准与目标冲突；前后端硬禁 `REPLACE`（单测 L-01/L-02、E2E #6 PASS） |
| **I09** | SSMS 执行真实备份或切换实验空间后，「此电脑」与备份历史未自动联动刷新 | WS4, WS6, WS7 | I | `verified_offline` | 建立 `e24:files-changed` 事件与 `Explorer24.onFocus()` 刷新钩子（E2E #12 PASS） |
| **I10** | 缺少面向 AG11 公共控制台的标准化环境管理接口（`/api/env/*`）与诚实能力状态回报 | WS2, WS4, WS5 | G, K, L | `verified_offline` | 冻结并落地 `/api/env/status`、`spaces`、`create-space`、`select-space`、`mode` 及 `docs/AG11_ENV_INTERFACE.md`（单测 G-02/K-02 PASS） |

## 二、独立复核与浏览器 E2E 阶段捕获并闭环的 7 项缺陷（R-01–R-06, E-01）

| ID | 来源 | 严重度 | 责任模块与文件 | 缺陷摘要 | 状态 | 修复与复验记录 |
|---|---|---|---|---|---|---|
| **R-01** | `reviewer` | **严重** | `frontend-ssms` `dialogs.js:49-56` | `isProtectedTarget(target)` 对干净机器与模拟模式下尚不存在的 `XiangNong_Lab_Full`/`_Diff`/`_Time` 误判为受保护目标，阻断还原 | `closed` | #25 修复：区分模拟模式、已存在只读态与 `active_round` 归属；复核 + 单测 24/24 + E2E 15/15 PASS |
| **R-02** | `reviewer` | **高** | `backend-sql` `engine.mjs:1026` | `validatePerform` 调用 `C.sqlId(request.text, scripts)` 漏传 `base` 参数，导致独立空间 `XN24_S2` 适配脚本被后端拒 | `closed` | #24 修复为 `C.sqlId(request.text, scripts, base)`；复核 + 单测 24/24 PASS |
| **R-03** | `reviewer` | **中** | `backend-sql` `engine.mjs:1080` & `frontend-ssms` `dialogs.js:249-259` | 恢复模式锁定校验遗漏 `historyState==='chain_verified'` 的本轮备份 | `closed` | #24/#25 修复为以 `capabilities.changeRecoveryModel` 与 `disabledReasons` 为准；复核 + 单测 PASS |
| **R-04** | `reviewer` | **中** | `backend-fs-server` `file-service.mjs:530-535` | `resolve(op==='restore')` 仅读 `r.deviceFiles`，未兼容 `sql-lab.js` 发送的 `r.devices` | `closed` | #27 修复兼容 `r.deviceFiles` 与 `r.devices` 并经 `locateRead` 收口；复核 + 单测 PASS |
| **R-05** | `reviewer` | **中** | `frontend-core-sim` `app.js:107-161` | `switchEnvAction` 在 `await` 前改写状态，SQL 离线报错时污染模拟态 | `closed` | #28 修复为先请求再提交并在 `catch` 回滚 `prev` 快照；复核 + 单测 PASS |
| **R-06** | `reviewer` | **低** | `frontend-explorer` `explorer.js:209` & `frontend-ssms` `studio.js:352` | `explorer.js` `inspect()` 无条件调用 `provider.update(result)` 存在清空 `mounts/disk` 风险；`studio.js` `C.sqlId` 漏传 `S.meta.root` | `closed` | #25/#26 修复数组守卫与 `S.meta.root` 传参；复核 + 单测 + E2E PASS |
| **E-01** | `qa-browser` | **高** | `frontend-core-sim` `simulation.js:56` | 新建空的 `active_round` 数据库在运行 `01` 前 `readAllowed` 被置 `false`，导致 `#queryDb` 无法选中该库执行 `01` | `closed` | #31 报告，#32 修复为 `d.state === 'ONLINE' && (ownership === 'active_round' || schemaMatch.matched)`；单测 24/24 + E2E 15/15 PASS |
