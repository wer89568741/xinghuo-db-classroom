# AG12 受限真实文件系统映射与备份历史校验设计（FS & Backup History）

> 对应实现：`e24/file-service.mjs`、`e24/server.mjs`、`e24/engine.mjs`
> 契约依据：`coordination/CONTRACTS.md` 第 2、3、5 节

---

## 1. 受限真实文件系统映射（Restricted Real FS Mapping）

### 1.1 授权根目录与路径收口

- **唯一授权根**：
  - 主根来自 SQL Server 实例属性 `SERVERPROPERTY('InstanceDefaultBackupPath')`（典型值如 `D:\SQLServer2019\Backup\`）。
  - 可选附加根目录来自环境变量 `E24_BACKUP_DIR`。
  - 获准子目录：仅允许授权根下最多 **1 层**独立实验空间子目录，命名严格匹配 `^XN24_S[1-9]\d{0,3}$`（大小写不敏感）。
- **路径收口校验（`isStrictlyInside`）**：
  - 使用 `path.win32.resolve` 与 `fs.realpathSync` 双重校验目标路径严格位于授权根之内。
  - 拒绝 `..`、符号链接（`isSymbolicLink()`）、目录联接、硬链接（`nlink > 1`）与非普通文件。
  - 若路径包含宿主机用户目录（`\Users\` 或 `\Documents and Settings\`），显示路径自动映射为虚拟别名 `V:\星火实训\backup-0\`，物理路径仅保留在后端内存 `WeakMap` 中，永不序列化到浏览器。

### 1.2 真实磁盘扫描与安全过滤规则（无硬编码文件名）

`localFiles().inventory(m)` 直接通过 `fs.readdirSync` 扫描授权根及获准 1 层空间子目录，**不再依赖 `m.history` 反向推导磁盘文件是否存在**：

1. **合法课堂文件识别（`isClassroomBackupName`）**：
   - 仅允许扩展名为 `.bak` 或 `.trn`（大小写不敏感）的普通文件。
   - 匹配受识别课堂命名：`^(?:XiangNong_Lab|XN24_01|XN24_S[1-9]\d{0,3})(?:[._-][A-Za-z0-9._\-\u4e00-\u9fff]{1,64})?\.(?:bak|trn)$`，或与 `msdb` 中已确认的课堂数据库备份物理路径一致。
   - **严禁硬编码**教师早班或任何固定日期/自定义备份文件名。
2. **明确排除范围**：
   - QA 回归残留：`^XH24_T[A-F0-9]+`（仅 `--qa` 模式对当前 QA 临时库放行）。
   - 系统库备份：`master`、`model`、`msdb`、`tempdb`、`resource`、`distribution`。
   - 其他无关业务库备份、教师私人文件、非 `.bak`/`.trn` 文件（如 `.txt`、`.zip`、`.mdf`、`.ldf`）。

### 1.3 真实文件只读保护

- `file-service.mjs` 与 `server.mjs` 对真实备份文件严格只读。
- 任何对 `/api/fs/*` 发起的 `DELETE`、`PUT`、`PATCH`，或访问 `/api/fs/delete`、`/api/fs/rename`、`/api/fs/move`、`/api/fs/rm`、`/api/fs/unlink`，或在请求体传入 `op: 'delete' | 'rename' | 'move'`，一律返回 `HTTP 403` 与标准中文提示：
  `真实备份文件已进入只读保护，不能在此删除、重命名或移动。`
- 虚拟回收站仅作用于前端 `practice: true` 虚拟练习文件，绝不触碰真实磁盘。

---

## 2. 磁盘扫描与 `msdb` 历史全外连接（Full Outer Join）

`inventory(m)` 将真实磁盘扫描结果与 `msdb.dbo.backupset` 历史记录进行全外连接，输出统一 `DiskFileEntry[]`，由 Windows 11 文件资源管理器（“此电脑”）与 SSMS 还原设备选择器（`源 → 设备 → … → 添加`）**共用同一份数据与目录树**：

| 磁盘存在 | `msdb` 历史 | `DiskFileEntry.status` | `statusLabel` | `historyState` | 可否直接标记安全可还原 |
|---------|------------|------------------------|---------------|----------------|----------------------|
| 是（可读非空） | 有（本轮 `E24-<sid>`） | `ok` | `正常` | `current_round` | 需通过恢复链校验 |
| 是（可读非空） | 有（其他 `E24-*`） | `ok` | `正常` | `prior_round` | 需通过恢复链校验 |
| 是（可读非空） | 有（无 `E24-*`） | `ok` | `正常` | `native_ssms` | 需通过恢复链校验 |
| 是（可读非空） | 无或不完整 | `history_incomplete` | `历史不完整` | `file_without_complete_history` | **否**（必须先执行 `HEADERONLY` 验链） |
| 否（`ENOENT`） | 有 | `missing` | `文件缺失` | `history_without_file` | **否** |
| 否（已移出授权目录） | 有 | `moved` | `文件已移走` | `history_without_file` | **否** |
| 无权（`EACCES`/`EPERM`） | 有或无 | `permission_denied` | `权限不足` | `history_without_file` / `file_without_complete_history` | **否** |
| 是（已通过 `HEADERONLY` + 链核验） | 有或已解析头 | `ok` | `正常` | `chain_verified` | **是**（仍需满足目标库无冲突且非保护库） |

---

## 3. HTTP 文件与备份校验接口

所有 `POST /api/*` 接口仅接受 `127.0.0.1` / `localhost` 同源请求，并要求 `Content-Type: application/json` 与 `X-E24: 3`：

| 路由 | 方法 | 请求体 | 响应要点 |
|------|------|--------|---------|
| `/api/fs/list` | `POST` | `{ sid, spaceId?, path? }` | `{ mounts, currentPath, folders, files: DiskFileEntry[], readOnly: true }` |
| `/api/fs/properties` | `POST` | `{ sid, spaceId?, file }` | `{ entry: DiskFileEntry, history: BackupHistoryEntry[], readOnlyNote }` |
| `/api/files` | `POST` | `{ sid, engineKey, spaceId?, ids?, files?, dir? }` | `{ root, engineKey, mounts, disk, history, checked, backupSets? }` |
| `/api/backup/history` | `POST` | `{ sid, spaceId?, db? }` | `{ root, history: BackupHistoryEntry[], disk: DiskFileEntry[], counts }` |
| `/api/backup/inspect` | `POST` | `{ sid, engineKey, spaceId?, files, selectedPositions?, target?, point? }` | `{ root, engineKey, files, backupSets, fileList, chainValid, chainStatus, chainErrors, targetConflicts, checked }` |

---

## 4. 启动端口与离线夹具验证模式

- **端口解析优先级**（`server.mjs`）：
  1. `--port <num>` 或 `--port=<num>`（AG12 预览脚本 `启动预览.cmd` 使用 `--port 4330`，绝不触碰线上 `4274`）
  2. 环境变量 `PORT`
  3. 位置纯数字参数
  4. 默认 `4274`
- **离线夹具模式**：
  - 通过 `--fixture <jsonPath>` 或 `E24_FIXTURE=<jsonPath>` 启动。
  - `/api/version` 返回 `mockFixture: true`；`/api/env/status` 返回 `mockFixture: true` 并在 `honestNotice` 明确提示“离线夹具验证环境（未连接真实 SQL Server）”，绝不伪装成真实 SQL Server。
