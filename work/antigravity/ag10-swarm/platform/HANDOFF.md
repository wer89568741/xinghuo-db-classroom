# AG10 蜂群K+J（`platform-preview`）统一平台架构与全学期候选预览平台 · 交接记录

## 2026-12-15 19:01 · AG10 统一平台架构（蜂群J）与全学期候选预览平台（蜂群K） · 已完成（待真机实测） · platform-preview → qa-auditor / coord-ops / 用户

- **目标与范围**｜在独占路径 `work/antigravity/ag10-swarm/platform/`、`work/antigravity/ag10-swarm/preview/`（除 `widgets.js`、`widgets-compute.mjs`、`openings.js`、`openings-player.css` 外）与 `work/antigravity/ag10-swarm/tests/test-platform-contracts.mjs` 内，完成不硬编码数据库知识的统一插件化平台架构、契约测试与全学期 24 课候选预览平台（默认端口 `4310`）。严禁修改 `ag10-swarm/` 以外任何文件，严禁连接真实 SQL Server，严禁新增付费依赖。
- **工作现场**｜分支 `main`，全部改动均严格位于 `work/antigravity/ag10-swarm/` 内，未触碰 `public/e24/`、`ag06/07/08/09` 或共享文档。
- **已完成**｜
  1. **统一平台架构与接口核心（`platform/`）**：
     - [platform-contracts.mjs](platform-contracts.mjs)（`v2.0.0-ag10-candidate`）：11 大通用子系统契约，预置 `ssms`/`python-ide`/`java-ide`/`net-sim`/`os-lab` 扩展槽；严格分离 F7 安静模式与 F8 完全暂停；永久拦截每幕硬性倒计时；拦截直连真实 SQL Server 与学生隐私/API Key；语音仅规范阿里云百炼与离线字幕降级。
     - [course-loader.mjs](course-loader.mjs)：24 课磁盘扫描、服务端师生视图隔离过滤（`filterBundleForView`）与元数据加载。
     - [PLATFORM_ARCHITECTURE.md](PLATFORM_ARCHITECTURE.md)、[AG06_AG07_AG08_INTEGRATION_GUIDE.md](AG06_AG07_AG08_INTEGRATION_GUIDE.md)（明确 AG06/AG07/AG08 为独立演示，尚未正式合入）、[SCHOOL_SERVER_RESERVATION.md](SCHOOL_SERVER_RESERVATION.md)（明确不开发公网正式版与真实学生身份）。
     - [test-platform-contracts.mjs](../tests/test-platform-contracts.mjs)：10 项核心契约测试。
  2. **全学期候选预览平台（`preview/`，默认端口 `4310`）**：
     - [index.html](../preview/index.html)、[app.js](../preview/app.js)、[styles.css](../preview/styles.css)、[serve.mjs](../preview/serve.mjs)、[启动预览.cmd](../preview/启动预览.cmd)（纯 ASCII + CRLF）、[README.md](../preview/README.md)。
     - 完整挂接 24 课精修内容、`window.AG10Openings`（`openings.js`）、`window.AG10Widgets`（`widgets.js`）、`art/ASSET_REGISTRY.json`（49 项资产含 14 原画 + 24 动画页）、`story/JUMP_IN_RECAPS_24.json`、`audio/AUDIO_GENERATION_STATUS.json` 与全学期真实实现程度清单。
     - 闭环全部缺陷：`SIM-001/002/011`、`SIM-013`（30 秒前情速览字段对齐）、`SIM-014`（消除开场双套重复按钮）、`QA-E2E-003`（`/favicon.ico` 内联 SVG + 服务端 `204`）。
- **关键决定**｜
  - `openings.js` 为经典 IIFE 全局脚本，通过 `index.html` 同步 `<script src="./openings.js">` 载入并传 `bindKeyboard: false` 防止与宿主 F7/F8 双触发；`widgets.js` 为原生 ESM，通过 `app.js` 动态 `import` 挂接 `mountWidget`/`getWidgetMeta`/`resolveWidgetType`。
  - 切课与重置统一调用 `cleanupEpisodeContext()` 销毁开场与互动实例、清空本课定时器与事件作用域，确保零跨课状态污染。
- **验证**｜
  - `node work/antigravity/ag10-swarm/tests/test-platform-contracts.mjs`：**10/10 PASS**。
  - `preview/启动预览.cmd` 编码与换行符检查：`743 bytes, nonAscii: 0, hasBareLf: false`。
  - `serve.mjs` HTTP 冒烟：`/api/health` (`realSqlServerConnected: false`)、`/api/courses` (`24/24 loaded`)、学生视图访问 `teacher-guide.md` 返回 `403`、`/favicon.ico` 返回 `204`。
  - 经 `student-sim`（#68）与 `qa-e2e`（#66）真实 Playwright Chrome 复测：三档分辨率（`1920×1080` / `1366×768` / `1024×768`）零横向溢出、24/24 课交互与 Codex 5 项回归 PASS、`SIM-001`~`SIM-014` 14/14 闭环。
  - **未实测项**：真实 SQL Server 实例执行、真实教室投影后排目视复核、真实机房学生试讲、AG06/AG07/AG08 主干正式合入联调。
- **下一步**｜无（待 `@qa-e2e` 复跑 `QA-E2E-003` 确认 0 报错闭环，以及后续独立阶段安排真机与 AG06/AG07/AG08 正式合入）。
