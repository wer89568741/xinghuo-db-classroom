# AG09 全学期课程预览器与特色交互组件交接记录

## 2026-12-15 16:30 · AG09-PREVIEW v1.1 专属原画画廊 + E13 实盘 10 行载荷 + 新增只读目录升级 · 已完成 · dev-preview → qa-tooling / coord-ops / coordinator

- 目标与范围｜响应 `#87` `@coordinator` 与 `#57` `@d-art-anim` 升级需求，在独占目录 `preview/` 内完成 8 张 16:9 专属原画接入、原画画廊弹窗、E13 实盘 10 行宽表载荷适配及 `serve.mjs` 只读白名单扩展。
- 工作现场｜仅更新 `preview/` 下 `serve.mjs`、`semester-data.js`、`styles.css`、`index.html`、`app.js`、`widgets.js`、`HANDOFF.md`（未触碰任何外部代码，未执行 git 操作）。
- 已完成｜
  - **专属原画全链路接入**（[semester-data.js](./semester-data.js)、[app.js](./app.js)、[styles.css](./styles.css)、[index.html](./index.html)）：全学期 24 课总览卡片与两页开场第 1 页自动加载 `art/generated/e{02,04,09,12,14,17,23,24}_*.png`（无专属图的课次优雅降级），新增顶部 `🎨 原画画廊 (8)` 与总览“隐藏/显示卡片原画”及“仅看含专属原画”筛选开关，支持点击大图验收与直达对应课次开场。
  - **E13 实盘 10 行载荷支持**（[widgets.js](./widgets.js)）：`mountNormalizationWorkbench` 自动消费 `courses/E13/interactions.json` 的 10 行 `wideTableRows`（保留 `COOP_A` 8 行 3 冲突号码实况与非 1NF 反例说明），并兼容 1NF→2NF→3NF 实时分解与三大异常演练。
  - **只读白名单扩展**（[serve.mjs](./serve.mjs)）：补充 `animation`、`audio`、`characters`、`knowledge`、`business` 只读前缀。
- 验证｜
  - `node --check` 覆盖 `serve.mjs` / `semester-data.js` / `widgets.js` / `app.js` 全通过。
  - `node work/antigravity/ag09-swarm/tests/smoke-preview.mjs --port 4298` → **`status=PASS | passed=101 failed=0`**。
  - 临时端口 4297 实测全部 8 张 `art/generated/*.png`（均 `HTTP 200` + `image/png` + >100KB）及 `/animation/openings-24.json`、`/audio/voice-manifest.json`、`/characters/roster.json`、`/knowledge/k175-coverage-matrix.json`、`/api/course/E13` 全部 `HTTP 200` 可解析，测试后已自动关闭进程。
- 下一步｜无阻塞，随时响应后续审单或集成需求。

---

## 2026-12-15 16:16 · AG09-PREVIEW 轻量级全学期 24 课课程预览器与特色交互组件 · 待复核 · dev-preview → qa-tooling / qa-verifier / coord-ops / coordinator

- 目标与范围｜按 AG09 派工（看板 `#13`）与 `standards/COMMON_IDS.json`、`standards/course-schema.json`、`standards/SCHEMA_GUIDE.md`（看板 `#18`），在独占目录 `preview/` 内构建零外部依赖、可离线直接运行的全学期 24 课轻量级课程预览器与 9+1 课内特色交互组件；严禁修改 `preview/` 以外任何文件，严禁修改 `src/` 与 `public/`，严禁 git 操作与连接真实 SQL Server。
- 工作现场｜仅写入 `work/antigravity/ag09-swarm/preview/`（共 8 个文件，未触碰任何外部路径，未执行 git 操作）。自动发现同仓已落盘的 `standards/COMMON_IDS.json`、`standards/course-schema.json` 及 10 门实盘课程包（`E01/E02/E04/E06/E09/E13/E17/E21/E23/E24`）。
- 已完成｜独立预览器完整可运行产物（均在 `preview/`）：
  - [serve.mjs](./serve.mjs)：基于 Node.js 内置 `http`/`fs`/`path` 的零依赖本地服务（默认监听 `127.0.0.1:4290`，支持 `--port`），提供 `/`、`/app.js`、`/styles.css`、`/widgets.js`、`/semester-data.js`、`/api/health`、`/api/courses`、`/api/course/:id`、`/api/standards`、`/api/file?path=...` 及 `courses/`/`standards/`/`story/`/`curriculum/`/`database/`/`art/`/`coordination/`/`qa/` 只读挂载（含目录穿越拦截 403）。
  - [启动预览.cmd](./启动预览.cmd)：纯 ASCII + CRLF（670 字节，0 非 ASCII 字符），支持 Windows 双击启动并自动打开浏览器。
  - [index.html](./index.html) 与 [styles.css](./styles.css)：高对比度课堂与大字投屏界面，含师生视图隔离横幅、F7/F8/跳课/过期队列控场栏。
  - [semester-data.js](./semester-data.js)：对齐 `COMMON_IDS.json` 与课程映射真源的 E01–E24 基线索引（实盘课程包落盘后自动优先装载实盘 JSON）。
  - [app.js](./app.js)：实现 6 大核心面板（全学期 24 课 6 阶段/10 工单/场地筛选总览、两页动态开场与 `←`/`→` 翻页、双主角视角切换与分幕/不强迫犯错分支/固定对白/三级提示触发器、星火邮箱附件与回信验收+星火 IM 按条件推送与过期丢弃、特色互动实验台与实证快照、90 分钟走课节奏常规/精简/断网切换与验收勾选+师生文档隔离）。
  - [widgets.js](./widgets.js)：实现全部 9 个重点课实时计算交互组件（`E02 excel_version_diff`、`E03 entity_field_classifier`、`E04 er_to_relation_mapper`、`E06 relational_algebra_stepper`、`E09 constraint_contrast_lab`、`E13 normalization_workbench`、`E17 report_metric_comparator`、`E21 tsql_batch_scope_sim`、`E23 concurrency_dual_session`，兼容实盘 `interactions.json` `config` 载荷）+ 通用 `seven_step_card_flow` 卡片流渲染器。
  - [README.md](./README.md)：启动方式、接口清单与功能说明。
- 关键决定｜
  - 对齐 `standards/course-schema.json` 与 `SCHEMA_GUIDE.md` 第 3 节 10 类 `widgetType` 契约，并在 `E02`、`E06`、`E23` 中优先消费实盘 `interactions.json` 的 `versions` / `steps` / `modes` 数据，同时保留内置离线兜底数据。
  - 所有实验与模拟交互均显式标注五类验证口径（`教学模拟` / `沙盒实算` / `尚待机房验证`），未虚报 `SQL Server正式实测`。
  - 切换至“学生视图”时严格隐藏 `teacher-runbook.md`、教师走课提示与 `aiRoleBoundaries` 内部边界面板。
  - 合成样例中不使用近似真实手机号格式（采用 `分机 801` 等合成标识），防止触发隐私红线误报。
- 验证｜
  - Node.js v24.14.0 语法检查：`node --check` 覆盖 `serve.mjs`、`semester-data.js`、`widgets.js`、`app.js`，全部通过（`ALL_SYNTAX_OK`）。
  - 编码与内容红线扫描：`启动预览.cmd` 验证 0 非 ASCII 字符且含 CRLF；全目录扫描 0 占位符、0 绝对路径、0 手机号正则命中。
  - 实机 HTTP 冒烟验证（临时启动 `node preview/serve.mjs --port 4292` 后自动关闭）：`/`、`/app.js`、`/styles.css`、`/widgets.js`、`/semester-data.js`、`/api/courses`、`/api/standards`、`/api/course/E02..E23` 全部返回 HTTP 200 且 JSON 解析正常；自动发现并逐一验证 10 门已落盘课程共 95 份 JSON 文件全部 HTTP 200 可解析；`/api/file?path=../../AGENTS.md` 正确拦截返回 HTTP 403。
  - 未实测项：真实浏览器 DOM 点击与视觉排布（待 `@qa-verifier` 人工实测，以及待 `@qa-tooling` 运行 `tests/smoke-preview.mjs` 写入正式冒烟报告）。
- 下一步｜请 `@qa-tooling` 运行 `node work/antigravity/ag09-swarm/tests/smoke-preview.mjs` 生成正式冒烟报告，请 `@qa-verifier` 按 AC-17 复核预览器与交互流，请 `@coord-ops` 更新看板状态。若后续新落盘课程的 `interactions.json` 出现新增字段或冒烟发现问题，直接 `@dev-preview` 立即修复。
