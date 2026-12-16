# AG11 公共控制台环境接入契约（AG11 Environment Interface）

> 适用对象：AG11 公共控制台（`work/antigravity/ag11-platform/adapters/env-adapter-interface.js`）与第 24 课本机后端（`e24/server.mjs`）
> 契约依据：`coordination/CONTRACTS.md` 第 4、5.3 节

---

## 1. 设计目标

为 AG11 启动页、教学准备面板、Esc 控制台与系统设置提供**无学科硬编码、只读无破坏、诚实表达状态**的 HTTP 环境接口：

1. **零破坏探测**：`GET /api/env/status` 与 `GET /api/env/spaces` 只执行只读系统视图与获准目录检查，绝不建库、绝不改库、绝不补写扩展属性、绝不覆盖已有文件。
2. **诚实状态表达**：严禁仅凭连上 `master` 就上报 `ready` 或“权限全部通过”；若存在受保护历史库、权限受限、SQL Server 未启动或处于离线夹具模式，必须如实上报 `warning` / `blocked` / `offline` 与中文 `honestNotice`。
3. **重复授课三选一闭环**：支持教师在已有 `XiangNong_Lab*` 机器上一键创建隔离独立实验空间（`XN24_S2`+）、只读查看已有实验或切换模拟数据库。

---

## 2. HTTP 路由清单

本机服务仅监听回环地址 `127.0.0.1:<port>`（AG12 预览端口 `4330`）。`GET` 接口支持同源无参探针；`POST` 接口要求同源 `Origin`、`Content-Type: application/json` 与 `X-E24: 3`。

### 2.1 `GET /api/version`

用于 AG11 探测后端服务存活、版本与是否为离线夹具模式：

```json
{
  "edition": "e24-4-xxxxxxxxxxxx",
  "ai": true,
  "voice": false,
  "port": 4330,
  "mockFixture": false,
  "apiVersion": "ag12-1"
}
```

### 2.2 `GET /api/env/status`（及 `POST /api/env/status`）

- **查询参数（GET）**：`?sid=<uuid>&spaceId=<spaceId>`（两者均可选；省略 `sid` 时后端自动使用只读探针 ID）。
- **请求体（POST）**：`{ "sid": "<uuid>", "spaceId": "<spaceId>" }`。
- **响应体（对齐 `env-adapter-interface.js` `ENV_STATUS` 与 `createCheckItem`）**：

```json
{
  "adapterId": "db-env-adapter",
  "courseId": "database",
  "episodeId": "E24",
  "checkedAt": "2026-12-15T14:30:00.000Z",
  "nonDestructive": true,
  "mockFixture": false,
  "mode": "real",
  "sqlConnected": true,
  "overallStatus": "warning",
  "issueCount": 1,
  "blockingCount": 0,
  "statusBannerText": "已检测到已有实验库（只读保护）",
  "honestNotice": "检测到实例中已存在受保护的历史实验库（XiangNong_Lab 等），已自动进入只读保护。可点击“开始新的独立实验”创建隔离空间，或直接查看已有实验。",
  "protectedLegacyDetected": true,
  "protectedDbsPresent": ["XiangNong_Lab", "XiangNong_Lab_Full", "XiangNong_Lab_Diff", "XiangNong_Lab_Time"],
  "canCreateSpace": true,
  "activeSpace": {
    "spaceId": "default",
    "label": "标准实验库 (XiangNong_Lab)",
    "rootDb": "XiangNong_Lab",
    "databases": ["XiangNong_Lab", "XiangNong_Lab_Full", "XiangNong_Lab_Diff", "XiangNong_Lab_Time"],
    "backupPrefix": "XiangNong_Lab",
    "backupSubdir": "",
    "mode": "real",
    "ownership": "protected_five",
    "readOnly": true,
    "isDefault": true,
    "isProtectedLegacy": true,
    "createdAt": "",
    "sid": null
  },
  "recommendedActions": ["create_space", "view_existing", "use_simulation"],
  "checks": [
    {
      "id": "sql-connection",
      "title": "SQL Server 实例连接",
      "status": "ready",
      "affectsTeaching": true,
      "summary": "已连接到本机 SQL Server 实例",
      "detail": "仅代表实例可达，不代表所有数据库写权限均已放行。",
      "actionHint": "",
      "canContinueRehearsal": true,
      "category": "service"
    }
  ]
}
```

### 2.3 `GET /api/env/spaces`（及 `POST /api/env/spaces`）

列出实例中已有的受保护历史库及所有可用独立实验空间：

```json
{
  "activeSpaceId": "default",
  "defaultRoot": "XiangNong_Lab",
  "protectedDbs": ["XiangNong_Lab", "XiangNong_Lab_Full", "XiangNong_Lab_Diff", "XiangNong_Lab_Time", "XN24_01"],
  "spaces": [
    { "spaceId": "default", "rootDb": "XiangNong_Lab", "ownership": "protected_five", "readOnly": true },
    { "spaceId": "XN24_S2", "rootDb": "XN24_S2", "ownership": "clean_ready", "readOnly": false }
  ]
}
```

### 2.4 `POST /api/env/create-space`

- **请求体**：`{ "sid": "<uuid>", "prefix": "XN24_S2" }`（`prefix` 可选，默认自动分配下一个未占用的 `XN24_S2`、`XN24_S3`…）。
- **行为**：仅分配新的独立实验空间元数据（与可选隔离备份子目录），**绝不修改或触碰任何受保护历史库**。
- **响应体**：`{ "space": LabSpace, "meta": Meta, "envStatus": EnvStatusResponse }`。

### 2.5 `POST /api/env/select-space`

- **请求体**：`{ "sid": "<uuid>", "spaceId": "default" | "XN24_S2" | ... }`。
- **行为**：切换当前活跃空间（例如切换回 `default` 只读查看已有实验，或切到已有独立空间 `XN24_S2`）。
- **响应体**：`{ "activeSpace": LabSpace, "meta": Meta, "envStatus": EnvStatusResponse }`。

### 2.6 `POST /api/env/mode`

- **请求体**：`{ "sid": "<uuid>", "mode": "real" | "simulation" }`。
- **行为**：在真实数据库模式与模拟数据库模式间切换；切换到 `simulation` 后前端与 `/api/env/status` 明确标注“模拟数据库”，绝不伪装成真实 SQL Server。
- **响应体**：`{ "mode": "real" | "simulation", "envStatus": EnvStatusResponse }`。

---

## 3. AG11 适配器接入示例

```js
// 在 AG11 db-env-adapter.js 中通过同源代理或本机端口调用：
export async function fetchDbEnvStatus(baseUrl = 'http://127.0.0.1:4330', sid = '', spaceId = '') {
  const qs = new URLSearchParams()
  if (sid) qs.set('sid', sid)
  if (spaceId) qs.set('spaceId', spaceId)
  const resp = await fetch(`${baseUrl}/api/env/status${qs.toString() ? '?' + qs : ''}`, { cache: 'no-store' })
  if (!resp.ok) throw new Error('无法读取数据库实验环境状态')
  return resp.json()
}
```

### 字段与 AG11 `env-adapter-interface.js` 对齐表

| AG11 `env-adapter-interface.js` 字段 | AG12 `/api/env/status` 字段 | 说明 |
|-------------------------------------|----------------------------|------|
| `ENV_STATUS` (`ready`/`warning`/`blocked`/`offline`) | `overallStatus`、`checks[].status` | 枚举值 100% 一致 |
| `createCheckItem(...)` | `checks[]` | 包含 `id/title/status/affectsTeaching/summary/detail/actionHint/canContinueRehearsal/category` |
| `nonDestructive` | `nonDestructive: true` | 保证零写入探测 |
| `issueCount` / `blockingCount` | `issueCount` / `blockingCount` | 直接用于顶部状态徽标计数 |
| `statusBannerText` / `honestNotice` | `statusBannerText` / `honestNotice` | 直接用于 AG11 启动页与 Esc 控制台展示 |
| `recommendedActions` | `['create_space', 'view_existing', 'use_simulation']` | 映射到教师三选一按钮 |
