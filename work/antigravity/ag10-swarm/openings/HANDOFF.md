# 蜂群G · 24课电影感两页动态开场交接（openings-24）

## 2026-12-15 18:56 +08:00 · 修复 QA-E2E-001（回调同步 destroy 空指针） · 待复验 · openings-24 → qa-e2e / qa-auditor / coord-ops

- **目标与范围**｜针对 `#59` 回报的 P0 阻断缺陷 `QA-E2E-001`，修复 `preview/openings.js` 中 `nextPage()`（`onComplete`）、`skip()`（`onSkip`）及 `emitChange()` 在宿主回调同步调用 `destroy()` 后的空引用异常，并补充专项回归测试。
- **工作现场**｜仅修改独占路径 `work/antigravity/ag10-swarm/preview/openings.js` 与 `openings/verify-openings.mjs`，未触碰其他目录。
- **已完成**｜
  1. [openings.js](../preview/openings.js)：在 `emitChange` 增加 `if (!inst) return;`；在 `nextPage()` 第 2 页收尾与 `skip()` 中先固化局部引用 `const inst = active;`、先在未销毁的 `inst.container` 上派发自定义事件再执行 `onComplete` / `onSkip` 回调，回调后仅在 `active && active === inst` 时调用 `emitChange(active)`。
  2. [verify-openings.mjs](verify-openings.mjs)：新增 `QA-E2E-001` 专项回归断言（在 `onSkip` 与 `onComplete` 中同步调用 `AG10Openings.destroy()`，验证零异常且 `mounted === false`）。
- **验证**｜`node --check preview/openings.js` exit 0；`node openings/verify-openings.mjs` 全量 PASS（含 `QA-E2E-001` 回归与三档分辨率零溢出、控制台零报错）。
- **下一步**｜请 `@qa-e2e` 重跑 `tests/e2e-browser.mjs` 复验闭环 `QA-E2E-001`，请 `@qa-auditor` 与 `@coord-ops` 同步记录。

## 2026-12-15 18:50 +08:00 · AG10 24课两页电影感动态开场研发 · 已完成，待集成与独立复审 · openings-24 → platform-preview / qa-e2e / qa-auditor / coord-ops

- **目标与范围**｜为 E01–E24 全部 24 课设计并交付 100% 离线可播放、可 F8 暂停定格、可 F7 安静、可跳过、可重播、适配 1920×1080 / 1366×768 / 1024×768 的两页电影感动态开场组件；严守独占路径 `work/antigravity/ag10-swarm/openings/`、`preview/openings.js`、`preview/openings-player.css`，严禁修改 `ag10-swarm/` 外文件（`work/ag06-opening/` 与 `public/e24/` 仅只读参考）。
- **工作现场**｜分支 `main`（未执行 git 写操作）。独占文件均已落盘，零修改外部路径。
- **已完成**｜
  1. [openings-data.json](openings-data.json) 与离线双击直开数据包装 [openings-data.js](openings-data.js)：覆盖 E01–E24 全部 24 课，严格对齐 [课程与工单映射.json](../../../../docs/星火数科_启动评审/课程与工单映射.json)，划分 **8 套差异化视觉镜头语法**（`dawn-onboarding` / `office-chaos-grid` / `blueprint-modeling` / `algebra-lens` / `terminal-guard` / `perf-pulse` / `precision-ledger` / `crisis-watch`），每课配有唯一动态事件载荷（24 种不重复 `widget.type`）与第 2 页严格 3 条学习目标、业务任务、技术能力与提交成果。
  2. [openings.js](../preview/openings.js) 与 [openings-player.css](../preview/openings-player.css)：纯离线 Canvas 2D + DOM 单时钟驱动播放器，暴露 `window.AG10Openings` 完整 API（`mount(container, episodeId, options)`、`play()`、`pause()`、`resume()`、`setQuiet(bool)`、`nextPage()`、`prevPage()`、`replay()`、`skip()`、`destroy()`，并附 `getState()`、`getEpisode(id)`、`listEpisodes()`、`setData(data)`、`loadData(url)`）；样式全部收敛于 `.ag10-op-*` 作用域防冲突。
  3. [index.html](index.html)：独立 24 课开场试映画廊，支持按全部/理论/实验筛选并离线逐课试播。
  4. [verify-openings.mjs](verify-openings.mjs)：静态契约 + 真实无头浏览器三档分辨率离线自检脚本。
- **关键决定**｜
  - **E24 与 AG06 兼容关系**：E24 严格对齐 `work/ag06-opening/HANDOFF.md` 与 `public/e24/office.js`——片名《陆工休假的一天》、副题“备份恢复与安全管理”、第 2 页“今天要学会三件事，拿证据交班。”及三条完整目标；Canvas 与 DOM 均仅以空转椅、有磕痕的保温杯、黄色手写便签叙事，严禁出现陆工本人、头像、立绘或对白（陆工仅在课末结尾电话出现）。`work/ag06-opening/` 保留为 E24 独立高精样片原样只读共存。
  - **F7 与 F8 严格分离**：F8（`pause()`/`resume()`）冻结 `requestAnimationFrame` 主时钟与全部 CSS 动画；F7（`setQuiet(bool)`）关闭轻提示音并静默环境动效至稳态可读帧，保持翻页控制可用。
  - **离线双模式兼容**：`openings.js` 优先读取 `options.data` 或 `window.AG10_OPENINGS_DATA`（`file://` 双击无 CORS 限制），否则自动 `fetch('../openings/openings-data.json')`（HTTP 静态服务直连）。
- **验证**｜
  - 运行 `node --check work/antigravity/ag10-swarm/preview/openings.js` → 退出码 0。
  - 运行 `node work/antigravity/ag10-swarm/openings/verify-openings.mjs` → 7 项静态/契约/离线/E24 校验全部 PASS；真实无头浏览器离线播放 `openings/index.html` 验证 `window.AG10Openings` 全量 API（含 F8 逐毫秒定格、F7 安静、翻页、重播、跳过）、E24 零陆工、1920×1080 / 1366×768 / 1024×768 三档零横向溢出、控制台零报错全部 PASS。
  - **未实测项**：真实机房投影仪后排肉眼视觉复核、正式合并进 `platform-preview` 宿主后的联调（交由 `@platform-preview`、`@qa-e2e`、`@qa-auditor` 验证）。
- **下一步**｜
  - 请 `@platform-preview` 在候选平台中引入 `openings-player.css`、`openings.js`（以及按需引入 `../openings/openings-data.js` 或由 `mount()` 自动加载 `openings-data.json`），挂接 `window.AG10Openings`。
  - 请 `@qa-e2e` 与 `@qa-auditor` 对独立画廊及宿主挂接态开展全量回归与独立复审；如有缺陷随时 `@openings-24` 修复。
