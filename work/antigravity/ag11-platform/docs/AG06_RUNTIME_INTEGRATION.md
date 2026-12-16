# AG06 E24 精细版运行期桥接与集成说明（AG11）

> 责任角色：`runtime-bridge`  
> 涉及文件：`web/modules/e24-bridge.js`、`web/modules/ag11-e24-injected.js`、`web/modules/classroom-shell.js`、`web/modules/audio-fx.js`、`web/index.html`、`web/app.js`

---

## 1. 零修改原则与动态注入机制

1. **严禁修改 `public/e24/` 任何源码**。AG06 E24 独立成品保持只读原貌，随时可独立运行。
2. AG11 独立服务（`server/serve.mjs`）将 `/runtime/e24/*` 只读映射到 `public/e24/`，仅在返回 `/runtime/e24/index.html` 时在 `</body>` 前动态追加：
   ```html
   <script src="/modules/ag11-e24-injected.js"></script>
   ```
3. `ag11-e24-injected.js` 仅在 URL 携带 `ag11=1` 或处于 `window.parent !== window` 的嵌入式环境中激活，确保独立打开 `/runtime/e24/index.html` 不受影响。
4. 宿主 `e24-bridge.js` 始终以 `/runtime/e24/index.html?practice=simulation&ag11=1` 加载 E24，注入脚本进一步锁死 `S.path = 'C'`（独立教学模拟），**严禁连接或修改任何真实 SQL Server 实例**。
5. 注入样式隐藏 E24 旧版顶部控制条（`#controls`）、顶部呼出热区（`#edge`）及旧版暂停遮罩（`#freeze`），彻底避免双套顶部栏、旧版 A/B/C 路径字样与重复暂停层。

---

## 2. 双向 `postMessage` 契约（`ag11:e24:*`）

所有消息严格校验 `event.origin === window.location.origin` 且校验 `event.source === iframe.contentWindow`。

### 2.1 宿主 → E24 iframe

| 消息类型 | 负载字段 | 语义说明 |
| --- | --- | --- |
| `ag11:e24:ping` | — | 握手探测，请求 iframe 回传 `ag11:e24:ready` |
| `ag11:e24:start-from-opening` | `{ hero, rehearsal }` | 在模拟模式下从第 1 页电影开场（`cover`）启动 |
| `ag11:e24:resume-snapshot` | `{ snapshot }` | 按安全快照恢复 `phase`、`step`、`hero`、`seconds`、`quiet` |
| `ag11:e24:set-pause` | `{ paused }` | 同步 F8 完全暂停：冻结 `R.paused`、`#app.inert`、镜头与音频，保持 `#freeze` 隐藏由宿主统一展示定格遮罩 |
| `ag11:e24:set-quiet` | `{ quiet }` | 同步 F7 安静模式：静音并停止主动打扰，不阻断操作 |
| `ag11:e24:jump-act` | `{ step, phase }` | 跳转至第 1–9 幕或开场/目标/办公室阶段，保留模拟数据 |
| `ag11:e24:switch-hero` | `{ hero }` | 切换主角（`chen` / `tang`）并刷新舞台 |
| `ag11:e24:set-settings` | `{ volume, voice, font, lowPerf }` | 同步音量、语音模式、投影字号与低配兼容模式 |
| `ag11:e24:restart-story` | `{ resetLab }` | `resetLab=false` 仅重置剧情至开场；`resetLab=true` 重置模拟实验环境 |
| `ag11:e24:exit-cleanup` | — | 停止语音、取消转场定时器并回传退出前最终快照 |

### 2.2 E24 iframe → 宿主

| 消息类型 | 负载字段 | 语义说明 |
| --- | --- | --- |
| `ag11:e24:ready` | `{ snapshot }` | E24 运行期与注入脚本已就绪 |
| `ag11:e24:state` | `{ snapshot }` | 切幕、切阶段、切主角或定时回传当前安全快照，写入 AG11 `storage.js`（严格区分正式课堂存档 vs 预演存档） |
| `ag11:e24:esc-menu` | — | iframe 内已确认无内部弹层，请求宿主打开/关闭游戏式 Esc 控制台 |
| `ag11:e24:toggle-menu` | — | 用户在 iframe 内按下 `Alt+M`，请求宿主开关 Esc 控制台 |
| `ag11:e24:key` | `{ key: 'F7' \| 'F8' }` | 将 F7 / F8 上报宿主单源状态机统一切换，避免双端重复翻转 |
| `ag11:e24:exited` | `{ snapshot }` | 清理完成回执 |

---

## 3. 快捷键分层与焦点防丢设计

`ag11-e24-injected.js` 在 `window` 捕获阶段（`addEventListener('keydown', ..., true)`）注册监听，早于 E24 `app.js` 的 `document` 捕获监听执行：

1. **`Esc` 分层消费栈**：
   - 若宿主 Esc 控制台已打开：由宿主消费并关闭控制台，随后调用 `bridge.focusFrame()` 恢复焦点。
   - 若处于 F8 完全暂停状态：直接上报 `ag11:e24:esc-menu`，允许在定格状态下呼出或关闭 Esc 控制台，关闭后仍维持 F8 暂停状态。
   - 若 E24 内部存在未关闭弹层（`R.transition` / `#crossing` 过肩转场、`R.dialog` / `R.filePopup` / `#layer` SSMS 对话框、`R.popup` / `R.fsMenu` / `#popover` 右键菜单、`R.startMenu` 开始菜单、`R.talk` / `R.note` / `S.phone >= 0`）：**放行给 E24 原生 Esc 优先关闭**，不弹宿主菜单。
   - 若无任何内部弹层：拦截 E24 原生 `back()`，上报 `ag11:e24:esc-menu` 呼出 AG11 游戏式 Esc 控制台。
2. **`Alt+M`**：直接拦截并上报 `ag11:e24:toggle-menu`，彻底禁用 E24 旧版控制菜单。
3. **`F7`（安静模式）**：仅静音与关闭主动发言，不阻断操作；宿主更新状态后下发 `ag11:e24:set-quiet`，单源同步。
4. **`F8`（完全暂停）**：冻结剧情、动画、时间线与交互，不自动弹菜单，不改变 F7；宿主统一渲染定格遮罩并下发 `ag11:e24:set-pause`。

---

## 4. 全平台统一课堂壳（`classroom-shell.js`）

- **课程配置驱动，零学科硬编码**：`classroom-shell.js` 通过 `episode.runtimeType` 或插件注册表分派运行器：
  - 当课次声明 `runtimeType === 'e24-iframe'`（仅 E24 插件配置）时，挂载 `e24-bridge.js`；
  - 其余全部课次（包括数据库 E01–E23 与开发验收用 Python 最小样例课程）均由统一的通用剧情课堂运行器驱动：
    1. **两页电影式开场**（读取课次 `opening` 数据：封面页 → 学习目标页，支持键盘与按钮翻页、跳过与重播）；
    2. **章节剧情舞台**（读取课次 `acts` / `stages` / `characters` / `tasks`：角色立绘展示、对话推进、教学任务卡、模拟工单/代码/沙盒预览、阶段切换与自动存档）；
    3. **统一控场联动**：完整响应 Esc 控制台、Alt+M、F7 安静角标、F8 定格遮罩、投影字号缩放与低配模式。
