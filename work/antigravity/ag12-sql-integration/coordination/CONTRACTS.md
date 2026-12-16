# AG12 共享架构契约与数据模型（CONTRACTS）

> **权威单一信源**：`backend-sql`、`backend-fs-server`、`frontend-core-sim`、`frontend-ssms`、`frontend-explorer` 及 QA（`qa-unit` / `qa-e2e`）必须严格按本文定义的字段名、枚举值、API 路由与安全边界协同实现，严禁各自定义冲突字段。
>
> **向后兼容原则**：所有新增字段均附加在原有 `meta` / `database` / `history` / `disk` 对象上，保留原有键名以兼容现有课程脚本与证据模块，避免破坏 Living Office、双主角过肩切换、开场动画、DeepSeek 问答、F7 安静与 F8 暂停。

---

## 0. 全局安全红线（所有模块必须遵守）

1. **受保护历史库集合（常量）**：
   ```js
   export const PROTECTED_LEGACY_DBS = Object.freeze([
     'XiangNong_Lab',
     'XiangNong_Lab_Full',
     'XiangNong_Lab_Diff',
     'XiangNong_Lab_Time',
     'XN24_01'
   ])
   ```
   - 只要上述任一数据库在当前轮次开始前已存在，**绝不允许** `DROP`、`ALTER`、`BACKUP`、`RESTORE WITH REPLACE`、执行写脚本（01/02/05/06/08）或自动补写扩展属性（`sp_addextendedproperty`）。
   - 仅当干净机器上 `XiangNong_Lab` 原本不存在、且由当前活跃轮次（`sid`）亲手 `CREATE DATABASE` 并写入 `E24.Web = sid` 时，才归类为 `active_round`。
2. **禁止硬编码教师早班备份文件名**：文件发现必须基于获准目录真实扫描 + 安全命名/头校验规则。
3. **禁止默认勾选或自动执行 `WITH REPLACE`**：还原对话框 `replace` 永远默认 `false`，且对已有库/保护库强制拦截。
4. **真实文件只读**：文件资源管理器与后端接口严禁删除、重命名、移动真实备份文件；虚拟回收站仅作用于 `practice: true` 虚拟练习文件。
5. **诚实状态表达**：严禁仅凭连上 `master` 就宣告“全部权限通过”；严禁把模拟数据或离线测试夹具伪装成“真实 SQL Server”。

---

## 1. 数据库多级分类与能力模型（DB Classification & Capability Model）

### 1.1 四表结构探测规则（`schemaMatch`）

对所有 `ONLINE` 的候选课堂库执行**纯只读**系统视图检查（`sys.tables`、`sys.columns`、`sys.types`、`sys.key_constraints`、`sys.foreign_keys`）：

| 表名（`dbo`） | 必需列与基础类型 | 主键 | 外键 |
|-------------|----------------|------|------|
| `Product` | `ProductID`(varchar/nvarchar), `ProductName`(nvarchar/varchar), `Price`(decimal/numeric/money), `Stock`(int) | `ProductID` | 无 |
| `Customer` | `CustomerID`(varchar/nvarchar), `Name`(nvarchar/varchar), `Phone`(varchar/nvarchar), `City`(nvarchar/varchar) | `CustomerID` | 无 |
| `Orders` | `OrderID`(varchar/nvarchar), `CustomerID`(varchar/nvarchar), `OrderTime`(datetime/datetime2), `Status`(nvarchar/varchar) | `OrderID` | `CustomerID -> dbo.Customer(CustomerID)` |
| `OrderItem` | `OrderID`(varchar/nvarchar), `ProductID`(varchar/nvarchar), `Quantity`(int), `UnitPrice`(decimal/numeric/money) | `(OrderID, ProductID)` | `OrderID -> dbo.Orders`, `ProductID -> dbo.Product` |

```ts
interface SchemaMatchResult {
  matched: boolean           // 4 张表及必需列全部匹配即为 true（不依赖 E24FourTables 扩展属性）
  tablesFound: string[]      // 实际找到的 4 表子集，如 ['Product','Customer','Orders','OrderItem']
  missingTables: string[]    // 缺失表名
  columnMismatches: string[] // 缺失或类型不兼容的列说明
  hasPrimaryKeys: boolean
  hasForeignKeys: boolean
  summary: string            // 面向教师的中文简述，如 "四表结构已核验（无课堂扩展标记）"
}
```

### 1.2 归属分类枚举（`ownership`）与判定优先级

按以下严格顺序判定每个 `meta.databases[]` 条目：

1. **`active_round`**：当前活跃轮次亲手创建（`E24.Web === sid && E24.WorkspaceVersion === '4'`，或 `state === 'RESTORING'` 且经本轮还原记录与物理目标文件核实归属）。
   - `writeAllowed: true`（仅限原库及本轮未联机还原目标）
   - `readAllowed: state === 'ONLINE'`
   - `isProtectedLegacy: false`
2. **`protected_five`**：名称（大小写不敏感）属于 `PROTECTED_LEGACY_DBS`，且非 `active_round`。
   - `writeAllowed: false`
   - `readAllowed: state === 'ONLINE' && schemaMatch.matched`
   - `isProtectedLegacy: true`
3. **`legacy_verified_lab`**：非 `active_round`、非 `protected_five`，但 `schemaMatch.matched === true`（无论是否带有 `E24FourTables=StudentLab_v1`）。
   - `writeAllowed: false`
   - `readAllowed: state === 'ONLINE'`
   - `isProtectedLegacy: true`
4. **`schema_mismatch`**：属于当前空间或课堂命名范围，非空库但 `schemaMatch.matched === false`。
   - `writeAllowed: false`
   - `readAllowed: false`
   - `isProtectedLegacy: false`
5. **`foreign`**：其他非本课数据库。
   - `writeAllowed: false`
   - `readAllowed: false`
   - `isProtectedLegacy: false`

### 1.3 单库元数据对象（`meta.databases[]`）

```ts
interface DatabaseInfo {
  // 原有兼容字段
  name: string
  state: 'ONLINE' | 'RESTORING' | 'OFFLINE' | string
  model: 'FULL' | 'SIMPLE' | 'BULK_LOGGED' | string
  dbGuid: string | null
  family: string | null
  files: string[]            // 获准显示路径
  logical: string[]          // [dataLogical, logLogical]
  tables: string[]
  views: string[]
  columns: Record<string, string[]>
  principals: Array<{ principal: string; kind: string }>
  members: Array<{ roleName: string; memberName: string }>
  grants: Array<{ grantee: string; permission: string; state: string; obj: string }>
  storefront: Array<{ id: string; name: string; stock: number; price: number }>
  orders: Array<{ id: string; customer: string; time: string; status: string }>
  applied: string[]
  round: 'StudentLab_v1' | ''  // 保留原扩展属性值
  owned: boolean               // 仅 active_round 为 true
  safe: string
  before: string

  // AG12 新增契约字段
  exists: true
  hasExtendedProperty: boolean
  schemaMatch: SchemaMatchResult
  ownership: 'active_round' | 'legacy_verified_lab' | 'protected_five' | 'schema_mismatch' | 'foreign'
  writeAllowed: boolean
  readAllowed: boolean
  isProtectedLegacy: boolean
  disabledReasons: Record<ActionKey, string> // 仅包含被禁用操作的中文原因
  capabilities: Record<ActionKey, { allowed: boolean; reason: string }>
}

type ActionKey =
  | 'expand'
  | 'selectReadOnly'
  | 'compareScripts'
  | 'properties'
  | 'backupHistory'
  | 'backup'
  | 'restoreTo'
  | 'writeScripts'
  | 'changeRecoveryModel'
  | 'createDatabase'
```

> **重要**：`detailsQuery` 在读取 `storefront` / `orders` 时，只要 `OBJECT_ID('dbo.Product','U') IS NOT NULL AND OBJECT_ID('dbo.Orders','U') IS NOT NULL` 且该库通过四表结构校验即可只读查询，**不再要求** `E24FourTables` 扩展属性；`03`/`04`/`07` 对比脚本与只读 `SELECT`（含“选择前 1000 行”）对所有 `readAllowed === true`（即 `active_round`、`protected_five` 且结构匹配、`legacy_verified_lab`）的库放行；写脚本 `01`/`02`/`05`/`06`/`08`、备份、还原、改恢复模式仍严格要求 `writeAllowed === true`（`active_round`）。

### 1.4 统一中文禁用原因字典（教师可读，严禁出现内部标识/变量名）

| 场景 | 标准中文提示 |
|------|-------------|
| 已有/受保护库禁止写入/备份/改恢复模式 | `当前是已有实验数据库，已进入只读保护。` |
| 当前独立实验空间尚未新建数据库 | `本次实验尚未创建独立数据库。` |
| 非原库（`_Full`/`_Diff`/`_Time`）禁止发起备份 | `仅允许对本轮原练习库执行备份。` |
| 原库尚未初始化四表，不能备份 | `请先在原练习库完成建表与初始化，再执行备份。` |
| 简单恢复模式禁止事务日志备份 | `当前为简单恢复模式，不支持事务日志备份。` |
| 首次备份后锁定恢复模式 | `首次备份后已建立日志链，为保护日志链已锁定恢复模式。` |
| 目标数据库已存在（含 5 个保护库） | `目标数据库已经存在，请使用新的实验环境。` |
| 备份文件存在但尚未验证恢复链 | `该备份文件存在，但尚未验证恢复链。` |
| 磁盘文件缺失或被移走 | `备份文件已缺失或被移走，无法用于还原。` |
| 目录或文件无读取权限 | `当前账号缺少备份目录读取权限，请检查目录权限。` |
| 真实备份文件禁止在资源管理器删除/重命名/移动 | `真实备份文件已进入只读保护，不能在此删除、重命名或移动。` |

---

## 2. 受限真实文件系统清单模型（Explorer "此电脑" 与 SSMS 设备选择器完全共享）

### 2.1 授权目录根与安全边界

- **唯一授权根**：SQL Server 实例默认备份目录 `SERVERPROPERTY('InstanceDefaultBackupPath')`（以及可选配置的 `E24_BACKUP_DIR`），外加授权的独立实验空间子目录（最多 1 层子目录，如 `<backupDir>\<spaceId>\`）。
- **路径收口**：后端必须用 `path.resolve` + `fs.realpathSync` 校验目标路径严格位于授权根之内；拒绝 `..`、符号链接、目录联接、硬链接（`nlink > 1`）、任意宿主机路径枚举。
- **物理磁盘扫描与安全过滤**（`file-service.mjs`）：
  1. 使用 `fs.readdirSync` 扫描授权根及授权空间子目录（**绝不依赖 `m.history` 反向决定文件是否存在**）。
  2. 仅纳入扩展名为 `.bak` 或 `.trn`（大小写不敏感）的普通文件。
  3. **合法课堂文件筛选规则（无硬编码文件名）**：
     - 匹配当前/历史课堂库命名：`^(?:XiangNong_Lab|XN24_01|XN24_S[1-9]\d{0,3})(?:[._-][A-Za-z0-9._\-\u4e00-\u9fff]{1,64})?\.(?:bak|trn)$`（大小写不敏感），**或**已在 `msdb` 中确认为受识别课堂库的备份介质且位于授权根内。
     - **明确排除**：QA 临时残留（`^XH24_T[A-F0-9]+`）、系统库（`master`/`model`/`msdb`/`tempdb`）备份、其他无关业务库备份与私有/非介质文件。
  4. 将真实磁盘扫描结果与 `msdb` 历史做**全外连接（Full Outer Join）**：
     - 磁盘有 + `msdb` 有 → `status: 'ok'`
     - 磁盘无 + `msdb` 有 → `status: 'missing'`（若检测到原路径不可达/已移走则 `missing` 或 `moved`）
     - 磁盘有 + `msdb` 无完整记录 → `status: 'history_incomplete'`（可见、可查看属性、可手动触发头校验，但在验链通过前不得标记为安全可还原）
     - 目录或文件 `EACCES`/`EPERM` → `status: 'permission_denied'`

### 2.2 统一文件条目契约（`meta.disk[]` & `/api/fs/list` `files[]`）

```ts
interface DiskFileEntry {
  id: string                 // 规范显示全路径，如 "D:\\SQLServer2019\\Backup\\XiangNong_Lab_Full.bak"
  file: string               // 同 id（向后兼容旧代码）
  name: string               // 文件名（含扩展名）
  dir: string                // 所在授权目录（以 \ 结尾）
  mountId: string            // 对应 mounts[].id，如 "backup-0"
  ext: '.bak' | '.trn'
  fileType: string           // "数据库备份 (.bak)" | "事务日志备份 (.trn)"
  bytes: number | null       // 实际磁盘字节数；缺失/无权时为 null
  modified: string           // "YYYY-MM-DD HH:mm:ss.SSS" 或 ""
  mtimeMs: number | null
  attributes: string         // "只读 · 真实备份文件" | "模拟备份文件"
  readOnly: true
  source: 'real_disk' | 'msdb_only' | 'simulation' | 'mock_fixture'
  status: 'ok' | 'missing' | 'moved' | 'permission_denied' | 'history_incomplete'
  statusLabel: string        // 中文状态徽标，如 "正常" / "文件缺失" / "权限不足" / "历史不完整"
  error: string              // 存在异常时的清晰中文提示，正常为空串
  historyState: HistoryState
  historyIds: string[]       // 关联的 msdb backup_set_id 列表
  databaseName: string       // 关联库名（未知为空串）
  backupType: 'D' | 'I' | 'L' | ''
  chainVerified: boolean
  spaceId: string            // 所属实验空间 ID，如 "default" 或 "XN24_S2"
}
```

### 2.3 统一挂载点契约（`meta.mounts[]`）

```ts
interface MountPoint {
  id: string                 // "backup-0", "backup-0/XN24_S2" 等
  path: string               // 获准显示路径，以 \ 结尾
  parentPath?: string        // 若为子目录，指向父授权目录
  label: string              // 目录显示名
  readOnly: true
  error: string              // 目录不可达或权限错误时的中文提示，正常为空串
  status: 'ok' | 'missing' | 'permission_denied'
}
```

> Explorer（“此电脑”）与 SSMS 还原设备选择器（`源 → 设备 → … → 添加 → 定位备份文件`）**必须共用同一份 `mounts[]` 与 `disk[]` 数据与目录树构建函数**，禁止两处维护不同的文件清单。

---

## 3. 真实 `msdb` 备份历史与头/链校验模型

### 3.1 六类历史状态（`HistoryState`）

严禁将以下 6 种状态混为一谈或笼统显示“本轮还没有备份记录”：

| `historyState` 枚举值 | 中文标签（`historyStateLabel`） | 判定条件 |
|----------------------|-------------------------------|---------|
| `current_round` | `本轮新建备份` | `msdb` 有记录、`ownerTag === 'E24-' + sid`、磁盘文件正常存在 |
| `prior_round` | `先前轮次备份` | `msdb` 有记录、`ownerTag` 为其他 `E24-*`、磁盘文件正常存在 |
| `native_ssms` | `原生 SSMS 已有备份` | `msdb` 有记录、无 `E24-*` 标记、磁盘文件正常存在 |
| `history_without_file` | `仅有历史（文件已缺失）` | `msdb` 有记录，但磁盘 `ENOENT`/移走/无权读取 |
| `file_without_complete_history` | `仅有磁盘文件（历史不完整）` | 磁盘扫描发现合法 `.bak`/`.trn`，但 `msdb` 无记录或不完整 |
| `chain_verified` | `已通过恢复链校验` | 已执行 `RESTORE HEADERONLY`/`FILELISTONLY` 且 LSN/基线/连续性核验通过 |

### 3.2 备份历史条目契约（`meta.history[]`）

```ts
interface BackupHistoryEntry {
  // 原有兼容字段
  id: string                 // msdb backup_set_id 字符串；纯磁盘文件用 "disk:<hash8>"
  type: 'D' | 'I' | 'L' | ''
  copy: boolean
  label: string
  file: string               // 规范显示全路径
  position: number           // 媒体集内备份集位置（1-based，支持多备份集）
  size: number | null        // compressed_backup_size（备份集压缩/实际占用字节）
  logicalSize: number | null // backup_size（逻辑备份字节）
  start: string              // backup_start_date
  finish: string             // backup_finish_date
  first: string              // first_lsn
  last: string               // last_lsn
  checkpoint: string         // checkpoint_lsn
  base: string               // database_backup_lsn
  diffBase: string | null    // differential_base_lsn
  baseGuid: string | null    // differential_base_guid
  guid: string               // backup_set_uuid
  fork: string               // last_recovery_fork_guid
  family: string             // family_guid
  bulk: boolean
  damaged: boolean
  checks: boolean
  dbGuid: string

  // AG12 新增契约字段
  databaseName: string
  diskBytes: number | null   // 物理磁盘文件实际大小（字节），缺失为 null
  fileStatus: 'ok' | 'missing' | 'moved' | 'permission_denied' | 'history_incomplete'
  historyState: HistoryState
  historyStateLabel: string
  chainStatus: 'unverified' | 'chain_verified' | 'chain_broken' | 'missing_file'
  chainReason: string        // 中文说明（如 "尚未执行文件头与恢复链校验" / "差异基线 LSN 不匹配"）
  source: 'msdb' | 'disk_header' | 'simulation' | 'mock_fixture'
}
```

### 3.3 还原文件头与恢复链校验契约（`POST /api/backup/inspect`）

- 后端对请求的物理文件列表执行纯只读 `RESTORE HEADERONLY` 与 `RESTORE FILELISTONLY`（允许在 `msdb` 历史不完整时直接校验物理文件）。
- 校验维度（全部必须返回结构化结果与清晰中文错误）：
  1. 物理文件存在且可读、非空、非链接；
  2. 多备份集支持（按 `Position` 返回每个文件内的全部备份集）；
  3. 数据库身份（`DatabaseName` / `FamilyGUID` / `RecoveryForkGUID`）；
  4. 还原顺序（必须以非 `COPY_ONLY` 完整备份 `type=1` 起始，不能单独还原差异或日志到新库）；
  5. 差异基线匹配（`DifferentialBaseLSN === full.CheckpointLSN` 且 `DifferentialBaseGUID === full.BackupSetGUID` 且 `DatabaseBackupLSN === full.CheckpointLSN`）；
  6. 日志 LSN 连续性（`FirstLSN <= prevLastLSN < LastLSN`，识别缺口 4305 与过早 4326）；
  7. 目标库冲突检查（目标库是否已存在、是否属于 `PROTECTED_LEGACY_DBS`、是否为本轮可继续前滚的 `RESTORING` 库）；
  8. 目标物理文件（`.mdf`/`.ldf`）路径冲突检查；
  9. **严禁默认勾选或建议 `WITH REPLACE`**。

```ts
interface BackupInspectRequest {
  sid: string
  engineKey: string
  spaceId?: string
  files: string[]            // 获准显示路径数组
  selectedPositions?: Array<{ file: string; position: number }>
  target?: string            // 目标数据库名（可选，提供时检查目标库与 .mdf/.ldf 冲突）
  point?: string             // STOPAT 时间点（可选）
}

interface BackupInspectResponse {
  root: string
  engineKey: string
  files: DiskFileEntry[]
  backupSets: BackupHistoryEntry[] // 解析自 HEADERONLY，含 position 与 historyState
  fileList: Array<{ logicalName: string; physicalName: string; type: 'D' | 'L'; size: number }>
  chainValid: boolean
  chainStatus: 'chain_verified' | 'chain_broken' | 'missing_file'
  chainErrors: Array<{ code: string; message: string; file?: string }>
  targetConflicts: Array<{ code: string; message: string }>
  checked: string[]          // 通过校验的 backupSet id 列表
}
```

---

## 4. 重复授课独立实验空间模型（Repeat-Teaching Independent Lab Space）

### 4.1 命名与隔离规则

- **干净机器（实例中不存在 `XiangNong_Lab*`）**：默认激活标准空间 `spaceId: 'default'`，`rootDb: 'XiangNong_Lab'`，副本为 `XiangNong_Lab_Full` / `_Diff` / `_Time`。
- **已有 `XiangNong_Lab*` 的机器**：
  - 原有 `XiangNong_Lab*` 与 `XN24_01` 保持只读保护（`ownership: 'protected_five'`），**绝不修改或覆盖**。
  - 教师点击 **【开始新的独立实验】** 时，后端自动分配一个实例中尚不存在的安全前缀：`XN24_S2`、`XN24_S3`、...（正则 `^XN24_S[1-9]\d{0,3}$`），其完整四库名为：
    - 原库：`<rootDb>`（如 `XN24_S2`）
    - 完整副本：`<rootDb>_Full`
    - 差异副本：`<rootDb>_Diff`
    - 时间点副本：`<rootDb>_Time`
  - 备份文件命名以 `<rootDb>` 为前缀（如 `XN24_S2.bak`、`XN24_S2_diff.bak`、`XN24_S2_Log1.trn`），可选使用获准子目录 `<backupDir>\XN24_S2\`。
- **`bridge.mjs` 库名白名单正则（必须更新）**：
  ```js
  /^(?:master|(?:XiangNong_Lab|XN24_01|XN24_S[1-9]\d{0,3}|XH24_T[A-F0-9]{12})(?:_Full|_Diff|_Time)?)$/
  ```
- **脚本适配与诚实显示**：
  - 当活跃空间 `rootDb !== 'XiangNong_Lab'` 时，`engine.mjs` 在执行 00–08 官方脚本时自动将脚本文本中的 `XiangNong_Lab` 替换为当前真实 `rootDb`（保持四表结构与业务语义 100% 一致）。
  - 前端对象资源管理器、数据库下拉框、状态栏、备份/还原对话框、操作记录与实验回执**必须诚实展示真实库名**（如 `XN24_S2`），绝不伪装成 `XiangNong_Lab`。

### 4.2 空间对象契约（`LabSpace`）

```ts
interface LabSpace {
  spaceId: string            // "default" | "XN24_S2" | "XN24_S3" | "simulation"
  label: string              // "标准实验库 (XiangNong_Lab)" | "独立实验空间 XN24_S2" | "模拟数据库"
  rootDb: string             // "XiangNong_Lab" | "XN24_S2" | ...
  databases: string[]        // [rootDb, rootDb+'_Full', rootDb+'_Diff', rootDb+'_Time']
  backupPrefix: string       // 同 rootDb
  backupSubdir: string       // "" 或 "XN24_S2\\"
  mode: 'real' | 'simulation'
  ownership: 'active_round' | 'protected_five' | 'legacy_verified_lab' | 'clean_ready' | 'simulation'
  readOnly: boolean
  isDefault: boolean
  isProtectedLegacy: boolean
  createdAt: string
  sid: string | null
}
```

### 4.3 教师端三选一入口（UI 动作契约）

当检测到已有 `XiangNong_Lab*` 或教师点击环境状态条时，前端（`platform.js` / `app.js`）提供清晰、精简的三选一操作：

| 按钮文案 | 动作标识 | 对应后端/前端行为 |
|---------|---------|-----------------|
| **开始新的独立实验** | `create_space` | 调用 `POST /api/env/create-space`，切换到新独立空间（如 `XN24_S2`），可从 `00 → 新建数据库 → 01` 完整实操 |
| **查看已有实验** | `view_existing` | 调用 `POST /api/env/select-space { spaceId: 'default' }`，进入受保护只读浏览态（可展开表列、前 1000 行、03/04/07 对比、看属性与备份历史/真实文件） |
| **使用模拟环境** | `use_simulation` | 调用 `POST /api/env/mode { mode: 'simulation' }`，切换到内置四表模拟沙盒（诚实标注“模拟数据库”） |

### 4.4 浏览器刷新持久化契约（Scenario M）

- 前端 `S` 状态新增并持久化以下字段（归入 `Platform24.localArchive` 的 `practice` 分区）：
  - `S.spaceId: string`（当前活跃空间 ID）
  - `S.envMode: 'real' | 'simulation'`
  - `S.viewMode: 'active_space' | 'view_existing' | 'simulation'`
- 页面刷新后，`app.js` 读取 `S.spaceId` 与 `S.sid` 传给 `POST /api/connect { sid, spaceId }`，由服务端重新核验真实实例状态、库归属、磁盘文件与历史，不丢失当前实验空间与归属权。

---

## 5. HTTP API 路由总表（含 AG11 公共环境管理接口 `/api/env/*`）

所有 `/api/*` 路由继续严格限制于 `127.0.0.1` / `localhost` 同源访问；`POST` 请求必须携带 `Content-Type: application/json` 与 `X-E24: 3`。

### 5.1 核心实验路由（向后兼容扩展）

| 方法与路径 | 请求体 | 响应体 | 责任方 |
|-----------|--------|--------|-------|
| `GET /api/version` | 无 | `{ edition, ai, voice, port, mockFixture, apiVersion: 'ag12-1' }` | `backend-fs-server` |
| `POST /api/connect` | `{ sid, spaceId? }` | `{ meta, envStatus, spaces, ai, voice, busy }` | `backend-fs-server` + `backend-sql` |
| `POST /api/files` | `{ sid, engineKey, spaceId?, files?, ids?, dir? }` | `{ root, engineKey, mounts, disk, history, checked, backupSets? }` | `backend-fs-server` + `backend-sql` |
| `POST /api/submit` | `{ sid, job, spaceId?, request }` | `202 { accepted: true, job }` | `backend-fs-server` + `backend-sql` |
| `POST /api/progress` | `{ sid, job }` | `{ done, result }` | `backend-fs-server` |

### 5.2 AG12 新增文件系统与备份检验路由

| 方法与路径 | 请求体 | 响应体 | 说明 |
|-----------|--------|--------|------|
| `POST /api/fs/list` | `{ sid, spaceId?, path? }` | `{ mounts, currentPath, folders, files: DiskFileEntry[], readOnly: true }` | “此电脑”与设备选择器共用 |
| `POST /api/fs/properties` | `{ sid, spaceId?, file }` | `{ entry: DiskFileEntry, history: BackupHistoryEntry[], readOnlyNote: string }` | 真实文件属性详情 |
| `POST /api/backup/history` | `{ sid, spaceId?, db? }` | `{ root, history: BackupHistoryEntry[], disk: DiskFileEntry[], counts: Record<HistoryState, number> }` | 完整 6 状态备份历史 |
| `POST /api/backup/inspect` | `BackupInspectRequest` | `BackupInspectResponse` | 只读 `HEADERONLY` + `FILELISTONLY` + 链与冲突校验 |

> 任何尝试通过 `/api/fs/*` 删除、重命名、移动真实文件的请求（若被构造），服务端一律返回 `HTTP 403` 及 `{ error: '真实备份文件已进入只读保护，不能在此删除、重命名或移动。' }`。

### 5.3 AG11 公共环境管理接口（`/api/env/*`）

与 `work/antigravity/ag11-platform/adapters/env-adapter-interface.js`（`ENV_STATUS` 与 `createCheckItem`）字段完全对齐：

| 方法与路径 | 请求参数/体 | 响应体 | 说明 |
|-----------|------------|--------|------|
| `GET /api/env/status` | query: `?sid=&spaceId=` | `EnvStatusResponse` | 只读无破坏环境检测（AG11 控制台与本页均可调用） |
| `POST /api/env/status` | `{ sid, spaceId? }` | `EnvStatusResponse` | 同上（POST 形式） |
| `GET /api/env/spaces` | query: `?sid=` | `{ activeSpaceId, defaultRoot: 'XiangNong_Lab', spaces: LabSpace[], protectedDbs: string[] }` | 列出已有保护库与全部独立实验空间 |
| `POST /api/env/create-space` | `{ sid, prefix? }` | `{ space: LabSpace, meta, envStatus }` | 分配新的独立实验空间（绝不触碰已有库） |
| `POST /api/env/select-space` | `{ sid, spaceId }` | `{ activeSpace: LabSpace, meta, envStatus }` | 切换查看已有实验或指定独立空间 |
| `POST /api/env/mode` | `{ sid, mode: 'real' \| 'simulation' }` | `{ mode, envStatus }` | 切换真实数据库 / 模拟数据库模式 |

```ts
interface EnvStatusResponse {
  adapterId: 'db-env-adapter'
  courseId: 'database'
  episodeId: 'E24'
  checkedAt: string
  nonDestructive: true
  mockFixture: boolean       // true 时严禁伪装成真实 SQL Server
  mode: 'real' | 'simulation'
  sqlConnected: boolean
  overallStatus: 'ready' | 'warning' | 'blocked' | 'offline'
  issueCount: number
  blockingCount: number
  statusBannerText: string   // 如 "已检测到已有实验库（只读保护）" / "独立实验空间 XN24_S2 已就绪"
  honestNotice: string       // 诚实的中文环境说明（绝不谎报权限全通过）
  protectedLegacyDetected: boolean
  protectedDbsPresent: string[]
  canCreateSpace: boolean
  activeSpace: LabSpace
  recommendedActions: Array<'create_space' | 'view_existing' | 'use_simulation'>
  checks: Array<{
    id: string
    title: string
    status: 'ready' | 'warning' | 'blocked' | 'offline'
    affectsTeaching: boolean
    summary: string
    detail: string
    actionHint: string
    canContinueRehearsal: boolean
    category: 'service' | 'lab' | 'storage' | 'permission' | 'media' | 'ai'
  }>
}
```

---

## 6. 后端可测性钩子与启动参数契约

1. **`engine.mjs` 依赖注入钩子**：
   ```js
   export function engine({ qa = false, query: customQuery, io: customIo, fixture = null, instanceName } = {})
   ```
   - 默认不传参数时行为与真机一致（使用 `bridge()` 与真实 `node:fs`）。
   - `qa-unit` 与 `--fixture` 模式可注入内存/夹具 `query` 与 `io`，离线确定性覆盖场景 A–M，零真实 SQL 写入。
2. **`server.mjs` 启动参数**：
   - 端口解析优先级：`--port <num>` > `process.env.PORT` > 纯数字位置参数 > 默认 `4274`（`work/antigravity/ag12-sql-integration/启动预览.cmd` 传 `--port 4330`，绝不触碰 `4274`）。
   - 夹具开关：`--fixture <jsonPath>` 或 `E24_FIXTURE=<jsonPath>`，启用后 `meta.mockFixture = true`，界面与 `/api/env/status` 明确提示“离线夹具验证环境（未连接真实 SQL Server）”。

---

## 7. 前端跨模块刷新事件契约

- `window.dispatchEvent(new CustomEvent('e24:files-changed', { detail: { reason: 'backup' | 'restore' | 'space-switch' | 'mode-switch', spaceId, file } }))`
  - **触发方**：`studio.js`（备份/还原完成后）、`app.js`（切换实验空间或模式后）。
  - **监听方**：`explorer.js`（收到事件且“此电脑”处于挂载目录时自动刷新文件列表，保持当前排序与选中体验）。
