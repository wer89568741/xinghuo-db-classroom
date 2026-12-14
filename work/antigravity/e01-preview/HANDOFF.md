# E01 首课独立预览

## 2026-12-13 20:16 +08:00 · E01 漫剧预留接口 · 已完成 · Codex → Google Antigravity

- 范围与现场｜用户暂停镜头制作。按 [AG02](../AG02.md)、[AG04](../AG04.md) 的 E01 / T01、R1–R3、R12 约定，基于 `main` 的 `c190810` 与下条记录中的未提交预览。仅改本预览 [Lesson.vue](src/Lesson.vue)、[story.css](src/story.css) 和本交接，未改 AG04、主程序和原 dist、ZIP。
- 接口｜可在父组件用 `<Lesson><template #comic="cue"><MyVisual v-bind="cue" /></template></Lesson>`，其中 MyVisual 由后续素材方提供。参数为 lesson 固定 E01、beat 取 [原幕 ID](../phase3/src/data/e01.ts) 中除 select 外的五幕、line 从 0 计、hero 可空、paused 和 muted 为布尔值。插槽只展示画面，跟随暂停与静音，媒体组件负责卸载清理和失败时不渲染。选角、减少动态、离开序章时不挂载，换幕、切班和重置换实例。默认不传插槽，字幕和教学操作始终由宿主保留。
- 验证｜在本目录用已有 vue-tsc 检查，Vite 单独构建到 `_artifacts/slot-off`，Chrome 离线 `node tests/controls.mjs _artifacts/slot-off/index.html` 1280×720 通过。另用临时 Vite 入口注入纯色 div，Chrome 离线 1366×768 验证逐句、暂停静音、切班卸载、减少动态、选角、唐悦视角、交单幕与退出，均通过。未接真实媒体，未测媒体解码、Edge 或正式整合。
- 下一步｜见 [AG05](../AG05.md)。不继续旧试镜，不用等待素材。

## 2026-12-13 20:08 +08:00 · E01 / T01 课堂操作与投影 · 独立版已完成 · Codex → 用户及整合人

- 目标与范围｜用户决定自行重做漫剧，已停止该方向并[留存记录](../../motion-comic/HANDOFF.md)。按 [AG02](../AG02.md)、[AG03](../AG03.md) 与 [AG04](../AG04.md) 继续独立首课，覆盖 K001–K002 及 R1–R3、R6、R12 相关课堂操作。不改谷歌目录下的其他模块、主工程或 0.2.0 课堂包。
- 工作现场｜`main`，HEAD `c190810`。依赖工作区的 phase3、ag04、living-office 和 chen-cut 的现有未提交文件。所有交付仍在本机，未暂存、提交或推送。此目录下的 dist、压缩包和解压复核目录由本地忽略规则排除，单独检出 Git 提交没有这些文件。
- 已完成｜双击 `dist/index.html`，或把 `星火数科-E01-首课独立预览.zip` 完整解压后打开 index.html。见[试讲路线与复建方法](README.md)。[Lesson.vue](src/Lesson.vue) 和[班级进度](src/session/HANDOFF.md) 支持切班、刷新后恢复到本幕具体台词，旧快照默认首句。直进纸单时切回工单页，保留已填的环境核对记录。[对话框适配](src/useDeskDialog.ts) 在带教和清单打开时隔离底层表单，关闭后聚焦原按钮，教师仍能暂停或切班。
- 关键决定｜不替换原来的逐句字幕、选角、办公室与双主角转场。展开附件后才显示「投影对照」。[PaperBoard.vue](src/PaperBoard.vue) 与[教师栏样式](src/lesson.css) 将两张单据逐行对齐，保留原始缺项，引用同一份课堂证据。圈选即时回写当前班。Esc 返回工单，切班退出投影。见[投影截图](evidence/12-board.jpg)。展示状态不写入教学记录。
- 验证｜本目录下 vue-tsc、Vite 构建、8 项班级存储单测通过。Edge 在受限环境中曾因启动管道关闭而失败，改用隔离临时会话复核。Edge 断网运行 [classroom](tests/classroom.mjs)、[controls](tests/controls.mjs)、[journey](tests/journey.mjs)、[repeat](tests/repeat.mjs) 通过，主流程 1366×768 和 1920×1080，陈一航与唐悦各连续进出 10 次。Chrome 复验投影与解压版 1280×720 控件通过。投影在两款浏览器验证 1024×768、1280×720、1366×768、1920×1080。ZIP 内 76 个文件解压后逐一与 dist 校验哈希一致，压缩包 SHA-256 为 `7858116D91C2541F75B9F96A1C90953515A8DAF62630BE392BEEDFAFF8FCE553`。
- 最终复验｜Chrome 再跑两档分辨率的全流程及双主角连续进出均通过。两款浏览器合计 40 轮，焦点、草稿、圈选和办公室缩略屏均符合预期。说明及交接路径检查、仓库资料检查和 `git diff --check` 通过。
- 下一步｜真实教室后排辨认、授课时长、机房环境及主工程整合均未实测。先沿[试讲路线](README.md)打开「投影对照」，从后排核对两张单据和圈选提示的可读性。正式合入需另行安排。

## 2026-12-13 19:39 +08:00 · 首课串联 · 待复核 · Codex → 用户及整合人

- 目标与范围｜按[AG02](../AG02.md)、[AG03](../AG03.md)、[AG04](../AG04.md) 做第 01 次课独立预览。主工程与课包保持原样。最新追加的动态漫画另在独立目录试镜，不修改本预览的序章。
- 工作现场｜`main`，`c190810` 加本地未提交的 phase3、ag04、陈一航小样最新修正及本目录，不可单独检出提交后假设它们已经存在。
- 已完成｜本机双击 `dist/index.html`。本目录的 [Lesson.vue](src/Lesson.vue) 串起 AG04 逐句序章和选角、[办公室](src/office/HANDOFF.md)、[陈一航转场](src/DeskCut.vue) 与唐悦 TangCut、AG02 的私信、纸单、环境核验和交接，提供[分班本机记录](src/session/HANDOFF.md)、暂停、重看和重置。样式和头像适配见 src 下三个 CSS 与 Actor.vue，时间控制见 [useCamera.ts](src/useCamera.ts)。[构建配置](vite.config.ts) 仅对本预览替换办公室缩略屏，避开工单 04 和 SQL 引擎。见[选角](evidence/03-select.jpg)、[办公室](evidence/05-office.jpg)、[纸单](evidence/07-paper.jpg)。
- 关键决定｜首次完整推镜，重复进入快切，剧情分镜可单独点。远景采用 AG02 画面，AG04 负责选角、逐句控制和唐悦镜头。演示班在当前浏览器本地保存，切班恢复台词，刷新恢复到幕次。无真实登录、语音或课堂存档。
- 验证｜在本目录用已有依赖跑 vue-tsc、vite build、`node --test src/session/session.test.ts`（5 项）、`node tests/controls.mjs`、`node tests/screens.mjs`。Chrome `node tests/journey.mjs` 1366×768 与 1920×1080 通过，首次并发运行 1080p 唐悦返回曾超时，单独重跑通过。Edge 最后一次复验启动时管道关闭，该轮未完成。未实测真实课堂、机房、正式合入。参见[回归说明](tests/HANDOFF.md)。
- 下一步｜先按用户最新要求独立对比 E01 动态漫画，未经授权不替换本版、不改主工程。后续复核 Edge 两种分辨率和课堂读屏。

