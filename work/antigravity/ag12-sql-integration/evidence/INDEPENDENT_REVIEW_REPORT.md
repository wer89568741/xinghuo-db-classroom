# AG12 独立数据库安全与教师体验复核报告（INDEPENDENT_REVIEW_REPORT）

- **复核角色**：`reviewer`（独立数据库安全专家 & 教师端 UX 复核员）
- **复核范围**：`work/antigravity/ag12-sql-integration/e24/`（`bridge.mjs`、`engine.mjs`、`file-service.mjs`、`server.mjs`、`core.js`、`sql-lab.js`、`simulation.js`、`evidence.js`、`platform.js`、`app.js`、`studio.js`、`dialogs.js`、`explorer.js`、`applications.js`）及 `启动预览.cmd`
- **对照基线**：`work/antigravity/ag12-sql-integration/coordination/CONTRACTS.md`（#10）与 AG12 安全/教学要求
- **复核方式**：全链路只读源码审计 + 跨模块接口核对 + 离线单元测试复验（**未连接也未写入真实 SQL Server**，严格遵守只读规则）
- **复核结论**：**通过（APPROVED — 0 遗留缺陷）**。首轮审计发现 5 组跨模块缺陷（含 1 项阻断干净机器/模拟环境还原的严重缺陷），全部已反馈责任方并在复核前完成修复与二次验证。

---

## 1. 数据库安全红线核验

| 红线项 | 核验结果 | 源码证据与说明 |
|--------|---------|---------------|
| **5 个受保护库不可写/备/还原覆盖/改/删/补写扩展属性**（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`） | **通过** | `engine.mjs`（`PROTECTED_LEGACY_DBS`, `classifyDatabase`, `validatePerform`, `inspectBackup`, `restore`）、`core.js`（`PROTECTED_LEGACY_DBS`, `isWriteAllowed`, `validate`）、`studio.js`、`dialogs.js` 四层一致拦截；受保护库仅允许只读展开/查列/前 1000 行/`03`/`04`/`07` 对比/属性/备份历史。 |
| **绝不自动修改已有数据库用于识别** | **通过** | `detailsQuery()` 与 `evaluateSchemaMatch()` 为纯只读系统视图探测（`sys.objects`/`sys.columns`/`sys.key_constraints`/`sys.foreign_keys`）；`sp_addextendedproperty` 仅在 `op==='create'` 新建空库及本轮 `active_round` 的 `05`/`06` 写脚本中调用，绝不对已有库补写 `E24FourTables`。 |
| **零硬编码教师早班备份文件名/时间戳/大小** | **通过** | `file-service.mjs` 使用 `fs.readdirSync` 真实扫描授权目录 + `CLASSROOM_BACKUP_RE` 安全命名规则与 `msdb` 关联；全仓检索确认无硬编码早班备份时间戳或大小。 |
| **禁止任意危险 SQL、默认 `WITH REPLACE`、任意宿主机路径枚举与真实文件删改移** | **通过** | `core.js` `sqlId`/`readOnly` 严格限定 `00–08` 官方脚本与只读 `SELECT`；`dialogs.js` `replace` 永远默认 `false` 且提交强制 `replace:false`，`engine.mjs:1089,1101,1476` 服务端硬拦截 `REPLACE`；`file-service.mjs` 使用 `path.resolve` + `realpathSync` 收口授权根并拒绝 `..`/符号链接/硬链接；`server.mjs:158-162,188-190` 对 `/api/fs/*` 删改移返回 HTTP 403；`explorer.js` 仅允许虚拟回收站操作 `practice:true` 虚拟练习文件。 |
| **模拟/离线夹具绝不伪装成真实 SQL Server** | **通过** | `server.mjs`（`mockFixture:true`）、`engine.mjs`（`envStatus` 明确标注“离线夹具验证环境（未连接真实 SQL Server）”）、`simulation.js`、`sql-lab.js`（`modeLabel`）、`evidence.js`（`verifiedLabel` 与 `outcome:'只读核对'`）、`studio.js`、`dialogs.js` 全链路诚实标注运行模式与数据来源。 |

---

## 2. 教师端体验与 14 页四表操作手册对齐核验

1. **禁用原因清晰且面向教师（无内部变量名泄漏）**：
   - `studio.js`（`disabledReason()` + `popRender()` `.menu-reason` / `title`）与 `dialogs.js`（`modelDisabledReason()`、`dialogOkDisabledReason()`、`.foot-reason`、`.inline-reason`、`.win-banner`）对新建数据库、备份、还原、改恢复模式、查询执行、选择前 1000 行、只读文件删改移均给出统一中文原因，对齐 `CONTRACTS.md` §1.4 字典。
2. **备份历史完整区分 6 类状态**：
   - `engine.mjs` 与 `dialogs.js`（`HISTORY_STATES` / `historyView()`）准确区分 `current_round`、`prior_round`、`native_ssms`、`history_without_file`、`file_without_complete_history`、`chain_verified`，分别展示实际磁盘大小、逻辑备份大小、压缩备份集大小与恢复链状态，并支持按需调用 `/api/backup/inspect` 校验文件头与恢复链；当存在原生/历史/磁盘备份时不再笼统提示“本轮还没有备份记录”。
3. **还原设备选择器对齐中文 SSMS 路径并共享资源管理器目录模型**：
   - 保留 `右键数据库 → 任务 → 还原 → 数据库…` / `还原数据库…` → `源` → `设备(E)` → `…` → `添加(D)…` → `定位备份文件` 完整路径；直接共用 `Explorer24` 的 `tree`/`byPath`/`children`/`filesAt` 与 `mounts[]`/`disk[]` 授权清单，支持 `.bak`/`.trn` 筛选、多备份集（`位置`）、恢复链与目标冲突结构化报错。
4. **重复授课三选一入口精简清晰**：
   - `app.js` 在顶部环境胶囊与授课菜单提供轻量化三选一：**开始新的独立实验** / **查看已有实验** / **使用模拟环境**，直接委托 `/api/env/*`，未复制 AG11 平台完整控制台；独立空间（如 `XN24_S2`）在对象树、状态栏、对话框与回执中诚实显示真实库名，不伪装成 `XiangNong_Lab`。
5. **跨模块集成核验**：
   - 完整核对了 `server.mjs` ↔ `engine.mjs` ↔ `file-service.mjs` ↔ `sql-lab.js` ↔ `studio.js` ↔ `dialogs.js` ↔ `explorer.js` ↔ `core.js` ↔ `app.js` ↔ `platform.js` ↔ `evidence.js` ↔ `simulation.js` 的字段名、事件钩子（`e24:files-changed`）与持久化键（`spaceId`/`envMode`/`viewMode`/`envChosen`）。

---

## 3. 首轮审计发现的缺陷及修复闭环记录

| 编号 | 严重度 | 责任模块与文件 | 缺陷描述 | 修复与复验状态 |
|------|-------|--------------|---------|---------------|
| R-01 | **严重** | `@frontend-ssms` `dialogs.js:49-56` | `isProtectedTarget(target)` 对尚不存在的 `XiangNong_Lab_Full`/`_Diff`/`_Time` 在干净机器（`XiangNong_Lab` 为 `active_round`）与模拟模式（`S.path==='C'`）下误判为受保护目标，阻断还原按钮与提交。 | **已修复并复验**（#25）：区分模拟模式、已存在库只读态、`protectedDbsPresent` 与 `active_round` 归属。 |
| R-02 | **高** | `@backend-sql` `engine.mjs:1026` | `validatePerform` 调用 `C.sqlId(request.text, scripts)` 漏传第 3 参数 `base`（`before.root`），导致独立空间（`XN24_S2`）已适配脚本前端通过但后端被拒。 | **已修复并复验**（#24）：改为 `C.sqlId(request.text, scripts, base)`。 |
| R-03 | **中** | `@backend-sql` `engine.mjs:1080` & `@frontend-ssms` `dialogs.js:249-259` | 恢复模式锁定校验仅检查 `historyState==='current_round'`，遗漏已验链（`chain_verified`）的本轮备份。 | **已修复并复验**（#24、#25）：后端改为校验 `src.capabilities?.changeRecoveryModel?.allowed===true`，前端优先读取 `disabledReasons.changeRecoveryModel` 并涵盖 `chain_verified`。 |
| R-04 | **中** | `@backend-fs-server` `file-service.mjs:530-535` | `resolve`（`op==='restore'`）仅读取 `r.deviceFiles` 而 `sql-lab.js` 发送 `command.devices` + `deviceIds`。 | **已修复并复验**（#27）：兼容 `r.deviceFiles` 与 `r.devices`（均经 `locateRead` 收口），再回退 `r.deviceIds`。 |
| R-05 | **中** | `@frontend-core-sim` `app.js:107-161` | `switchEnvAction` 在 `await` 之前修改 `S.path`/`S.spaceId` 等状态，SQL 离线报错时会导致模拟态被污染为实连态。 | **已修复并复验**（#28）：改为先发请求再更新状态，并在 `catch` 中回滚 `prev` 快照。 |
| R-06 | **低** | `@frontend-explorer` `explorer.js:209` & `@frontend-ssms` `studio.js:352` | `explorer.js` `inspect()` 无条件调用 `provider.update(result)`（若传入非空 `files` 调用 `/api/backup/inspect` 可能清空 `S.meta.disk/mounts/history`）；`studio.js:352` `C.sqlId` 未传 `S.meta.root`。 | **已修复并复验**（#25、#26）：`explorer.js:209` 增加数组字段守卫；`studio.js:352` 传入 `S.meta.root`。 |

---

## 4. 工作区隔离与离线复验记录

- **Git 状态核验**：`git status --short --branch` 确认本轮未修改 `public/e24/`、AG11、AG06、PRD 或任何 `work/antigravity/ag12-sql-integration/` 之外的文件（原有 `M docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md` 与 `?? public/e24/` 等为任务开始前既定仓库状态）。
- **预览脚本核验**：`work/antigravity/ag12-sql-integration/启动预览.cmd` 为纯 ASCII + CRLF，固定使用 `--port 4330 --open`，不触碰端口 `4274`。
- **修复后离线单元测试复验**：执行 `node work/antigravity/ag12-sql-integration/tests/unit-runner.mjs`（离线模拟适配器，未连接真实 SQL Server），结果 **24/24 PASS，0 失败**。
- **未实测项声明**：本复核严格遵守只读规则，未连接本机真实 SQL Server 实例执行真实写入或实时备份还原；真机只读/实操验收需由教师在课前或验收阶段按手册确认。
