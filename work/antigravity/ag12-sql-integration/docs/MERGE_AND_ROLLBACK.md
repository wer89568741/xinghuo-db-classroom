# AG12 合入与回滚操作指南（MERGE_AND_ROLLBACK）

> 本文件供整合人（Codex / 仓库维护者）将 AG12 改动从隔离副本 `work/antigravity/ag12-sql-integration/` 审核并合入 `public/e24/` 时使用。

## 一、端口与隔离约定

| 环境 | 启动脚本 | 监听端口 | 用途 |
|---|---|---:|---|
| 生产/课堂正式目录（`public/e24/`） | `public/e24/启动第24课.cmd` | `4274` | 正式课堂与 AG06/既有流程，AG12 全程未改动 |
| AG12 隔离预览目录（`work/antigravity/ag12-sql-integration/`） | `work/antigravity/ag12-sql-integration/启动预览.cmd` | `4330` | AG12 独立预览与离线夹具/模拟验收，绝不触碰 `4274` |

- `server.mjs` 支持端口优先级：`--port <n>` > 环境变量 `PORT` > 位置参数 `<n>` > 默认 `4274`。
- 合入 `public/e24/` 后，`public/e24/启动第24课.cmd` 继续传入 `4274 --open`，课堂默认端口 `4274` 行为保持 100% 不变。

---

## 二、合入前检查与备份步骤

1. **确认当前分支与工作区**：
   ```powershell
   git status --short --branch
   ```
2. **备份当前 `public/e24/`（合入前必做）**：
   ```powershell
   $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
   Copy-Item -Path 'D:\DATA_BASE\public\e24' -Destination "D:\DATA_BASE\work\antigravity\ag12-sql-integration\backup-public-e24-$stamp" -Recurse
   ```
3. **预检统一补丁（零写入干跑）**：
   ```powershell
   git apply --check work/antigravity/ag12-sql-integration/patches/ag12-e24.patch
   ```
   - 预期结果：退出码 `0`，无冲突提示。

---

## 三、Codex 合入步骤（任选其一）

### 方式 A（推荐）：应用统一补丁 `ag12-e24.patch`
```powershell
git apply --stat work/antigravity/ag12-sql-integration/patches/ag12-e24.patch
git apply work/antigravity/ag12-sql-integration/patches/ag12-e24.patch
```
- 仅修改 `public/e24/` 下 17 个文件（见 [`docs/BASELINE_AND_CHANGES.md`](BASELINE_AND_CHANGES.md)），不增删任何文件，不触碰素材与 `lab/*.sql`。

### 方式 B：按清单逐文件覆盖 17 个已修改文件
若需分批合入（如先后端再前端），按以下顺序从 `work/antigravity/ag12-sql-integration/e24/` 复制到 `public/e24/`：
1. 后端：`bridge.mjs`、`engine.mjs`、`file-service.mjs`、`server.mjs`
2. 核心与模拟：`core.js`、`sql-lab.js`、`simulation.js`、`evidence.js`、`platform.js`、`app.js`
3. Web SSMS：`studio.js`、`dialogs.js`、`ssms.css`、`studio.css`
4. Win11 资源管理器：`explorer.js`、`explorer.css`、`desktop.js`

---

## 四、合入后回归验证命令

1. **语法快速体检**：
   ```powershell
   Get-ChildItem public/e24/*.mjs, public/e24/*.js | ForEach-Object { node --check $_.FullName }
   ```
2. **AG12 离线单元测试（24/24）**：
   ```powershell
   node work/antigravity/ag12-sql-integration/tests/unit-runner.mjs
   ```
3. **AG12 离线夹具 + 模拟模式浏览器 E2E（15/15）**：
   ```powershell
   node work/antigravity/ag12-sql-integration/tests/e2e-browser.mjs
   ```
4. **仓库资料索引检查**：
   ```powershell
   python -X utf8 tools/context.py check
   ```
5. **真机 SQL Server 2019 验收**：
   - 按 [`docs/UNVERIFIED_LIVE_SQL.md`](UNVERIFIED_LIVE_SQL.md) 逐项执行只读基线检查、`XN24_S2` 独立实验空间检查与 `node work/antigravity/ag06/check.mjs --live`。

---

## 五、回滚方案

### 情况 1：通过 `ag12-e24.patch` 合入且未做二次编辑
```powershell
git apply -R --check work/antigravity/ag12-sql-integration/patches/ag12-e24.patch
git apply -R work/antigravity/ag12-sql-integration/patches/ag12-e24.patch
```

### 情况 2：从合入前备份目录全量恢复
```powershell
# 将 <stamp> 替换为第二步生成的备份时间戳
Remove-Item -Path 'D:\DATA_BASE\public\e24' -Recurse -Force
Copy-Item -Path "D:\DATA_BASE\work\antigravity\ag12-sql-integration\backup-public-e24-<stamp>" -Destination 'D:\DATA_BASE\public\e24' -Recurse
```
- 恢复后可用 `work/antigravity/ag12-sql-integration/coordination/BASELINE_MANIFEST.json` 逐文件复核 356 个文件的 SHA256 与基线 100% 一致。
