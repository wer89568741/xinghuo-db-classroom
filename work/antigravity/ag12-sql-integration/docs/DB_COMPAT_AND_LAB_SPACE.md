# AG12 数据库兼容识别、保护边界与独立实验空间设计说明

> **负责模块**：`e24/bridge.mjs`、`e24/engine.mjs`（`backend-sql`）  
> **契约基准**：`coordination/CONTRACTS.md`  
> **安全红线**：严禁对 5 个受保护历史库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）执行任何写入、删除、改属性、备份、覆盖还原或自动补写扩展属性。

---

## 1. 多级只读数据库识别与分类

### 1.1 结构化四表探测（不依赖 `E24FourTables` 扩展属性）

`engine.mjs` 对每个 `ONLINE` 候选库执行纯只读系统视图查询（`sys.extended_properties`、`sys.objects`、`sys.columns`、`sys.key_constraints`、`sys.foreign_key_columns`），由 `evaluateSchemaMatch()` 核验四张核心业务表与必需列及兼容类型：

- `dbo.Product`：`ProductID`、`ProductName`、`Price`、`Stock`（主键 `ProductID`）
- `dbo.Customer`：`CustomerID`、`Name`、`Phone`、`City`（主键 `CustomerID`）
- `dbo.Orders`：`OrderID`、`CustomerID`、`OrderTime`、`Status`（主键 `OrderID`，外键指向 `Customer`）
- `dbo.OrderItem`：`OrderID`、`ProductID`、`Quantity`、`UnitPrice`（联合主键 `(OrderID, ProductID)`，外键指向 `Orders`、`Product`）

即使原生 SSMS 建库未写入 `E24FourTables = StudentLab_v1`，只要四表及必需列匹配，`schemaMatch.matched` 即为 `true`，并在 `summary` 中诚实标注 `四表结构已核验（无课堂扩展标记）`，绝不自动向已有库补写任何扩展属性。

### 1.2 五级归属分类与权限矩阵

| `ownership` | 判定条件 | `readAllowed` | `writeAllowed` | `isProtectedLegacy` |
|-------------|---------|---------------|----------------|---------------------|
| `active_round` | 本轮亲手创建（`E24.Web === sid && E24.WorkspaceVersion === '4'`）或经本轮还原记录与物理文件核实的 `RESTORING` 目标 | `state === 'ONLINE'` | 仅原库与本轮 `RESTORING` 目标 | `false` |
| `protected_five` | 库名属于 `PROTECTED_LEGACY_DBS` 且非 `active_round` | `ONLINE && schemaMatch.matched` | `false` | `true` |
| `legacy_verified_lab` | 非 `active_round`、非 `protected_five`，且 `schemaMatch.matched === true` | `state === 'ONLINE'` | `false` | `true` |
| `schema_mismatch` | 在课堂命名范围内但四表结构不匹配 | `false` | `false` | `false` |
| `foreign` | 其他非课堂库 | `false` | `false` | `false` |

### 1.3 “识别成功 ≠ 拥有写权限”严格保护

- 对 `protected_five` 与 `legacy_verified_lab`：
  - **允许受限只读操作**：对象资源管理器展开表/列、查看数据库属性、查看真实备份历史、选择前 1000 行、受限只读 `SELECT`（继续走 `core.js` 白名单，禁止任意危险 SQL）、执行只读对比脚本 `03-两库对比.sql` / `04-三库对比.sql` / `07-四库对比.sql`。
  - **严格拦截所有写入操作**：`01`/`02`/`05`/`06`/`08` 写脚本、新建/覆盖数据库、更改恢复模式、发起备份、作为还原目标、补写扩展属性。每个禁用项均返回 `DISABLED_REASONS` 中的教师可读中文原因（如 `当前是已有实验数据库，已进入只读保护。`）。

---

## 2. 真实 `msdb` 备份历史与 6 态精准区分

`engine.mjs` 不再在读取 `msdb.dbo.backupset` 时静默丢弃原生 SSMS 备份或非默认文件名，而是将 `msdb` 真实历史与 `file-service.mjs` 的真实磁盘扫描结果做全外连接，精准区分全部 6 种状态：

1. `current_round`（`本轮新建备份`）：`msdb` 有记录、`ownerTag === 'E24-' + sid` 且物理文件正常存在。
2. `prior_round`（`先前轮次备份`）：`msdb` 有记录、`ownerTag` 为其他 `E24-*` 且物理文件正常存在。
3. `native_ssms`（`原生 SSMS 已有备份`）：`msdb` 有记录、无 `E24-*` 标记且物理文件正常存在。
4. `history_without_file`（`仅有历史（文件已缺失）`）：`msdb` 有记录，但物理文件缺失、移走或无权限。
5. `file_without_complete_history`（`仅有磁盘文件（历史不完整）`）：授权目录真实扫描发现合法 `.bak`/`.trn`，但 `msdb` 无完整记录；在通过文件头与恢复链核验前**不标记为安全可还原**。
6. `chain_verified`（`已通过恢复链校验`）：已通过 `inspectBackup()` 的只读 `RESTORE HEADERONLY` / `FILELISTONLY` 与完整 LSN 链校验。

每条记录同时返回实际磁盘字节数 `diskBytes`、压缩/实际备份集大小 `size`、逻辑备份大小 `logicalSize`、起止时间与完整 LSN 字段。

---

## 3. 还原文件头与恢复链核验（`inspectBackup`）

`inspectBackup({ sid, engineKey, spaceId, files, selectedPositions, target, point })` 对指定获准介质执行纯只读校验：

- **文件头与多备份集**：执行 `RESTORE HEADERONLY`，按 `Position` 解析同一媒体文件内的全部备份集（支持 `.bak`、`.trn` 及多备份集媒体）。
- **逻辑文件清单**：对首个完整备份执行 `RESTORE FILELISTONLY`，核验双文件（`D` + `L`）布局。
- **恢复链核验**：
  - 起点必须为非 `COPY_ONLY` 的常规完整备份（否则返回 `INVALID_START` / 3118 提示）；
  - 校验 `DatabaseName`、`FamilyGUID`、`RecoveryForkID` 一致性与未损坏；
  - 差异备份必须位于完整备份之后、日志之前，且 `CheckpointLSN === DatabaseBackupLSN === DifferentialBaseLSN` 与 `DifferentialBaseGUID` 匹配（`DIFF_BASE_MISMATCH`）；
  - 事务日志连续性校验 `FirstLSN <= prevLastLSN < LastLSN`，准确区分缺口（`LOG_GAP_4305`）与过早（`LOG_TOO_EARLY_4326`）；
  - 可选 `STOPAT` 时间点覆盖与大容量日志（`STOPAT_BULK_4327`）校验。
- **目标库与物理文件冲突校验**：
  - 拦截目标为 `PROTECTED_LEGACY_DBS`（`PROTECTED_TARGET`）或已联机库（`TARGET_DB_EXISTS`）；
  - 通过 `sys.dm_os_file_exists` 核查目标 `.mdf` / `.ldf` 是否已存在冲突（`TARGET_DATA_FILE_CONFLICT` / `TARGET_LOG_FILE_CONFLICT`）；
  - **严禁默认勾选或自动执行 `WITH REPLACE`**（`validatePerform` 与 `restore` 双重强制拒绝 `r.replace === true`）。

---

## 4. 重复授课独立实验空间（Independent Lab Space）

- **干净机器**：实例中无 `XiangNong_Lab*` 时，默认激活 `spaceId: 'default'`（`rootDb: 'XiangNong_Lab'`）。
- **已有实验库的机器**：
  - 已有 `XiangNong_Lab*` 与 `XN24_01` 保持只读保护，绝不触碰。
  - 调用 `createSpace(sid)` 自动分配实例中未占用的安全前缀 `XN24_S2`、`XN24_S3`…（`^XN24_S[1-9]\d{0,3}$`），独立拥有 `<rootDb>`、`<rootDb>_Full`、`<rootDb>_Diff`、`<rootDb>_Time` 与对应前缀备份文件。
  - `bridge.mjs` 库名白名单已扩展为：
    ```js
    /^(?:master|(?:XiangNong_Lab|XN24_01|XN24_S[1-9]\d{0,3}|XH24_T[A-F0-9]{12})(?:_Full|_Diff|_Time)?)$/
    ```
  - **脚本自动适配与诚实命名**：当 `root !== 'XiangNong_Lab'` 时，`engine.mjs` 执行 00–08 课内脚本时将 `XiangNong_Lab` 替换为当前真实 `root`，同时所有返回元数据与回执均诚实展示真实库名（如 `XN24_S2`）。
  - **AG11 对齐环境接口**：`listSpaces`、`createSpace`、`selectSpace`、`setMode`、`envStatus` 输出完整的非破坏性状态诊断，永不凭连上 `master` 谎报“全部权限通过”。

---

## 5. 离线可测性注入与验证说明

- `engine({ qa, query, io, fixture, instanceName })` 支持注入自定义 `query` / `io` 或 JSON `fixture`（`mockFixture: true`），供 `qa-unit` 与 `--fixture` 离线确定性验证场景 A–M，零真实 SQL Server 写入。
- **本轮验证（纯离线 Mock 冒烟测试，未连接真实 SQL Server）**：
  - 验证 `bridge.mjs` 白名单放行 `master` / `XiangNong_Lab*` / `XN24_01` / `XN24_S2*` 且拦截非法库名；
  - 验证无 `E24FourTables` 扩展属性的四表库被准确识别为 `protected_five`、`readAllowed: true`、`writeAllowed: false`，允许受限只读 `SELECT` 并拦截写操作（返回 `当前是已有实验数据库，已进入只读保护。`）；
  - 验证 `native_ssms`、`history_without_file`、`file_without_complete_history` 历史状态分类；
  - 验证 `inspectBackup` 正确通过合法 `Full + Diff` 链、拦截 `PROTECTED_TARGET` 冲突、检出 `LOG_GAP_4305` 日志断链；
  - 验证 `createSpace` 分配 `XN24_S2` 且不触碰已有保护库。
