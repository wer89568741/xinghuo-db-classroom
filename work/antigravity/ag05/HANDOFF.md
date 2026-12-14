# AG05 · 首课接入主程序交接

## 2026-12-13 23:41 · E01 第一幕漫剧短片页面接入 · 已完成 · Antigravity → 用户 / 后续会话

- 目标与范围｜按用户指令“进入 E01 页面接入”，将已剪辑并配音（阿里云百炼 `qwen3-tts-flash` + 晨间 BGM + 拉门喜剧断音）的 E01 第一幕漫剧短片正式接入主程序 E01 页面，同时完整保留原有 `#comic` 可选插槽与离线无阻塞降级。仅改动 `public/media/e01-act1.mp4`、`src/components/e01/E01ComicTheater.vue`、`src/components/e01/E01Lesson.vue`、`src/e01.css`、`tests/e01.spec.ts` 及本交接，未改动 E02 及其他课次模块。
- 工作现场｜分支 `main`，HEAD `c190810` 加本机未提交工作区；未切换分支、暂存、清理或提交。
- 已完成｜
  - **Web 精简版视频入库**：将 `work/antigravity/sucai/E01_第一幕_有声配音BGM版.mp4` 转码为 `1280×720` H.264/AAC（`faststart`，14.94 MiB）落盘至 [e01-act1.mp4](../../../public/media/e01-act1.mp4)，Vite 与离线课包自动带入。
  - **E01 舞台影院组件**：新增 [E01ComicTheater.vue](../../../src/components/e01/E01ComicTheater.vue)，并在 [E01Lesson.vue](../../../src/components/e01/E01Lesson.vue) 与 [e01.css](../../../src/e01.css) 接入序章左上入口（`播放第一幕漫剧`）与办公室操作栏入口（`漫剧短片`）。支持 7 章节一键跳转、与顶栏静音/F8 全局暂停联动、`Esc` 退出回课堂、减少动态效果自动隐藏及素材 404 降级回原字幕。不推进剧情、不写班级存档。
  - **测试与截图证据**：在 [e01.spec.ts](../../../tests/e01.spec.ts) 新增端到端用例并输出实跑截图 [04-e01-comic-theater.jpg](./evidence/04-e01-comic-theater.jpg)。
- 关键决定｜
  - 保留原有 `#comic` 插槽默认不挂载（兼容既有测试及后续正式漫剧团队的逐幕替换），以独立影院弹层提供当前第一幕试看短片播放，后续团队交付正式成片时只需替换 `public/media/e01-act1.mp4` 或接入 `#comic` 即可。
  - 入口按钮置于序章左上角时间徽标下方（避开右上角 `skip-to-paper` 按钮）；视频容器设置 `overflow: hidden` + `object-fit: contain` 避免覆盖底部章节条。
- 验证｜
  - `npm.cmd run build`（`vue-tsc --noEmit` + `vite build`）：0 错误通过。
  - `$env:E01_THEATER_EVIDENCE = '1'; npx playwright test tests/e01.spec.ts`（Chrome）：5/5 全部通过（含新增漫剧影院加载、章节跳转、静音/F8 暂停协同、Esc 退出与减少动态隐藏），并已目视核验 `04-e01-comic-theater.jpg`。
  - `python -X utf8 tools/context.py check` 与 `git diff --check`：写完本交接后复跑通过。
  - **未实测项**：Edge 浏览器、真实教室大屏外放音画体验及新版离线课包打包（未覆盖 `交付/`）。
- 下一步｜可运行 `npm run dev` 或 `npm run start` 进入 `第 01 次课` 亲自试播第一幕漫剧短片；后续漫剧团队重做完成后直接替换 `public/media/e01-act1.mp4` 即可无感升级。

## 2026-12-13 21:06 · 0.3.0 正式离线课包发布（含 E01 首课） · 已完成 · Antigravity → 协调人 / 后续 E02 开发会话

- 目标与范围｜按用户最新授权，先产出包含 E01（及原有 E09 / E10 / E12 / E17）的 `0.3.0` 正式离线课包到 `交付/`，升级版本并补齐第 01 次课投屏题面与教师走查表，保留原有 `0.1.0` 与 `0.2.0` 历史课包，随后再进入 E02 开发。
- 工作现场｜分支 `main`，HEAD `c190810` 加本机未提交工作区；未切换分支、暂存、清理或提交。
- 已完成｜
  - **版本与打包升级至 `0.3.0`**：同步更新 [package.json](../../../package.json)、[package-lock.json](../../../package-lock.json) 与 [workshop.ts](../../../src/lesson/workshop.ts)（`PACKAGE_VERSION = '0.3.0'`）；更新 [package.mjs](../../../scripts/package.mjs)（包目录更名为 `星火数科-课堂试讲`，打包并校验 `src/lesson/e01.ts` 与第 01 次课两份文本）及 [smoke-package.mjs](../../../scripts/smoke-package.mjs)（新增离线包内 E01 圈选、写草稿、交接、重启持久化与 B 班隔离实测）。
  - **补充首课随包文档**：新增 [第01次课-投屏题面.txt](../../../docs/课堂样板/第01次课-投屏题面.txt) 与 [第01次课-教师走查.txt](../../../docs/课堂样板/第01次课-教师走查.txt)，更新 [先读我.txt](../../../docs/课堂样板/先读我.txt) 至 `0.3.0` 五个入口与升级指引。
  - **正式离线压缩包（保留旧版）**：
    - `交付/星火数科-课堂试讲-0.3.0-Windows-x64.zip`（64.9 MiB，SHA-256 `5a7ab49d32ef7bd7ffc7ab102e8fa7f8c3b999dcc35d225e464fc97ff4145318`）
    - `交付/星火数科-E10-个人实验-0.3.0.zip`（9.5 KiB，SHA-256 `57b4052c44f3150937c6ac0378ac0c61fc940c1a273aa3ae40e8bf11f89bd73b`）
- 关键决定｜课包顶层目录与压缩包前缀升级为 `星火数科-课堂试讲-0.3.0-Windows-x64.zip`，明确涵盖 E01 + E09/E10/E12/E17 五次课，且与既有 `0.1.0`、`0.2.0` 压缩包并存不覆盖。
- 验证｜
  - `npm.cmd run verify`（`0.3.0`）：`vue-tsc --noEmit` + `vite build` 通过，43/43 单测通过，Chrome 25/25 端到端测试通过。
  - `node scripts/package.mjs`：两份 `0.3.0` 压缩包生成且包内结构与隐私禁入文件检查通过。
  - `node scripts/smoke-package.mjs`（Edge 实包解压）：中文路径、随包 Node 24（`--permission`）、重复启动检测、E01 首课交接、E09 归档、E10 离线导出、E12 复位、E17 实算、重启持久化及 A/B 班级隔离全部通过。
  - `python -X utf8 tools/context.py check`、`--local` 及 `git diff --check`：写完本交接后复跑确认退出 0。
  - **未实测项**：真实课堂现场授课、目标机房实装 SQL Server / SSMS 环境、外网云端语音服务。
- 下一步｜按用户授权继续开发并接入第 02 次课 **E02（《到底听谁的 Excel》· 数据管理与数据库系统，T01，2.1–2.3）**，沿用主程序统一 A–H 存档、顶栏教师控制与分课模块结构。

## 2026-12-13 20:51 · AG05 首课接入主程序 · 已完成（待真机课堂与目标机房验收） · Antigravity → 协调人 / 后续接入会话

- 目标与范围｜对照 [PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)（P2.4、P2.6、P3、P5、P6）、E01 / T01 / K001–K002（重点验 R1–R3、R6、R12、R15），参考 [第二阶段交接](../../../docs/课堂样板/第二阶段交接.md) 与 [AG05 任务说明](../AG05.md)，将 [首课独立预览](../e01-preview/HANDOFF.md) 正式接入主程序。范围限定主工程 `src/`、`server/`、`tests/`、`scripts/package.mjs`、`vite.config.ts`、`tsconfig.json` 与 `work/antigravity/ag05/`。不改动上游只读目录（`e01-preview/`、`phase3/`、`ag04/`、`living-office/`、`motion-comic/`、`docs/`、`ai/`、`archive/`、`交付/`），不接入新漫剧镜头、旧试镜或云服务，不导入独立预览浏览器缓存。
- 工作现场｜分支 `main`，HEAD `c190810`（`AG03 补充六人剧情立绘与头像入库交接记录`）加本机 0.2.0 与首课预览未提交成果；未切换分支、暂存、清理或提交，未触发与其它会话路径冲突。
- 已完成｜同一主程序正式合入首课并保留 `E09`、`E10`、`E12`、`E17` 全部入口与旧班默认启动状态：
  - **班级存档与服务端（A–H 八班统一）**：新增 [e01.ts](../../../src/lesson/e01.ts)，改造 [state.ts](../../../src/lesson/state.ts)、[storage.ts](../../../server/storage.ts)、[app.ts](../../../server/app.ts)、[archive.ts](../../../src/store/archive.ts) 与 [package.mjs](../../../scripts/package.mjs)。每班按 `group_id` 独立持久化 `e01` 状态与 `e01_receipts` 交接流水，升级旧 `0.1.0`/`0.2.0` 存档时仅初始化 `e01` 并保留原 `hero`、`scene`、SQL 与流水；客户端/服务端双端执行疑似凭据拦截；不读取浏览器本地演示档案。
  - **统一课次菜单、教师控制与桌面流程**：更新 [classroom.ts](../../../src/store/classroom.ts)、[App.vue](../../../src/App.vue)、[Panels.vue](../../../src/components/Panels.vue) 与 [src/components/e01/](../../../src/components/e01/E01Lesson.vue)（含 `E01Lesson.vue`、`LiveOffice.vue`、`MiniScreen.vue`、`DeskCut.vue`、`PaperBoard.vue`、`Actor.vue`、`useCamera.ts`、`useDeskDialog.ts`）。从 `第 01 次课` 进入 E01，共用顶栏、本班记录/导出（`e01Record`）、全局暂停（`inert` 冻结且保留桌面内部弹窗状态）、静音、减少动态、重看序章与切班。顶栏“投影对照”直控 [PaperBoard.vue](../../../src/components/e01/PaperBoard.vue)；`.save-warning` 改为顶栏下方粘性警示条（[base.css](../../../src/base.css)、[App.vue](../../../src/App.vue)），避免遮挡桌面标签页。
  - **可选 `#comic` 插槽与构建/样式隔离**：在 [E01Lesson.vue](../../../src/components/e01/E01Lesson.vue) 五个非选角幕保留 `#comic`（经 [App.vue](../../../src/App.vue) `#e01-comic` 透传 `{ lesson, beat, line, hero, paused, muted }`），默认留空；素材 404 或减少动态/选角时自动卸载且不阻断字幕、控制与存档。扩展 [vite.config.ts](../../../vite.config.ts) 与 [tsconfig.json](../../../tsconfig.json) 替换 `OfficeWorld.vue` 缩略屏与立绘头像并排除第二套模拟桌面；全部首课样式收敛至 `.e01-stage`（[e01.css](../../../src/e01.css)）。
  - **测试与证据**：新增后端与状态单测 [e01.test.ts](../../../tests/e01.test.ts) 及跨课/跨班/升级/插槽端到端用例 [e01.spec.ts](../../../tests/e01.spec.ts)；输出界面截图 [00-e01-prologue.jpg](./evidence/00-e01-prologue.jpg)、[01-e01-office.jpg](./evidence/01-e01-office.jpg)、[02-e01-desktop.jpg](./evidence/02-e01-desktop.jpg)、[03-e01-board.jpg](./evidence/03-e01-board.jpg)。
  - **统一程序启动入口**：开发环境 `npm run dev`（`http://127.0.0.1:5173` 代理 `/api`）或构建后执行 `npm run start`（`node --disable-warning=ExperimentalWarning server/index.ts`，默认服务 `dist/` 于 `http://127.0.0.1:4179`）；离线课包入口见 [启动课堂.cmd](../../../启动课堂.cmd)。
- 关键决定｜
  - **多源响应式侦听修复桌面光标跳尾**：[E01Lesson.vue](../../../src/components/e01/E01Lesson.vue) 中 `watch(() => [stage, ...])` 因返回新数组引用会在桌面每次更新时触发 `restoreFocus()` 调用 `setSelectionRange(end, end)`，进而打断选区清空。改为多 getter 数组侦听 `[stage, () => ...]` 后消除该回归。
  - **模态弹窗与顶部菜单焦点协同**：打开桌面 `inert` 时随 `c.panel` 隔离背景（[App.vue](../../../src/App.vue)），并在切入首课及关闭模态弹窗后通过 `restore()` 将焦点移回 `.e01-view`（[E01Lesson.vue](../../../src/components/e01/E01Lesson.vue)），防止 `<dialog>` 归还焦点到顶栏后 `Space` 误重开选课菜单。
  - **只读 `AG04` 台词同步与只读 `E01Desktop` 状态切片**：不改动只读目录，[E01Lesson.vue](../../../src/components/e01/E01Lesson.vue) 仅将 `e01_receipts` 合并传入桌面并在写回 `c.ws.e01` 时剥离；序章逐句序号通过点击同步 `.ag04-line-chip.active`。
  - **避免重复踩坑**：`tests/e01.spec.ts` 中自建 Vite `#comic` 测例改由虚拟模块插件 + `transformIndexHtml` 提供，不直接硬编码 `.vite/deps/` 缓存文件名；`E09` 跑过语句切向 `E01` 时遵循主程序切课保护弹窗先确认“保留草稿并切换”。
- 验证｜本轮以下校验均使用合成班级与临时 SQLite 测试库在代码最后一次修改后全量通过：
  - `npm.cmd run verify`（Chrome `157.0.8103.79`）：
    - `vue-tsc --noEmit` + `vite build`：0 类型错误，单包产物构建通过（仅一份 SQL wasm 与 Monaco worker）。
    - `npm test`：43/43 通过（含 [e01.test.ts](../../../tests/e01.test.ts) 与原 `lesson` / `service` / `workshop` 回归）。
    - `npm run test:ui`（`tests/classroom.spec.ts`、`tests/phase2.spec.ts`、`tests/e01.spec.ts`）：25/25 通过，覆盖 `1280×720`（默认）、`1366×768`、`1920×1080`、`1024×768`、`960×540`、`390×844` 无溢出、旧档升级、服务重启、`A/H` 无串档、重看序章与 `#comic` 插槽。
  - `$env:CLASSROOM_BROWSER = 'msedge'; npm.cmd run test:ui`（Microsoft Edge `158.0.4370.33`）：25/25 全部通过。
  - `$env:AG05_EVIDENCE = '1'; npx playwright test tests/e01.spec.ts -g "A 班选陈一航"`：通过并已逐张目视核对 4 张实跑截图。
  - `node scripts/package.mjs --test && node scripts/smoke-package.mjs --test`：写入 `.local/` 完成随包 Node 24（`--permission`）及中文路径离线启动与旧课回归冒烟通过（未覆盖 `交付/`）。
  - `python -X utf8 tools/context.py check` 与 `--local` 及 `git diff --check`：写完本交接后复跑均退出 0，零行尾空白与断链。
  - **未实测项**：真实课堂多人投屏授课时段、目标机房实装 SQL Server / SSMS 环境、以及云端语音合成服务（首课严格遵守离线可用）。
- 下一步｜无阻塞项。待正式发布新版离线课包时由整合人统一检查版本并决定是否重新执行不带 `--test` 的打包（切勿在未授权时直接覆盖 `交付/`）；后续接入 E02 时可直接参考 [App.vue](../../../src/App.vue)、[e01.ts](../../../src/lesson/e01.ts) 与 [E01Lesson.vue](../../../src/components/e01/E01Lesson.vue) 的分课模块模式。
