# 第三阶段 AG02 交接记录

## 2026-12-13 15:22 · AG02 第三阶段候选模块（双主角序章、选角与 E01 第一张工单） · 已完成（待整合人复核与合入） · Antigravity → 课堂程序整合人

- **目标与范围**｜按用户指示与 [AG02.md](../AG02.md) 在 `work/antigravity/phase3/` 内独立实现 E01 双主角序章、选角、与 `OfficeStage` 约定接口衔接的静态办公室占位、第一张工单（T01，K001–K002）交互组件、独立可运行的离线预览、单元测试、断外网端到端测试及代表性截图。依据 [PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) P2.4、P3、P5、P10（R1–R3、R6、R12），[课程与工单映射.json](../../../docs/星火数科_启动评审/课程与工单映射.json) E01/T01/K001–K002，[01_序章分镜与双主角脚本.md](../../../docs/星火数科_开发前准备/01_序章分镜与双主角脚本.md) 及 [DEVELOPMENT.md](../../../ai/DEVELOPMENT.md)。严格只写 `work/antigravity/phase3/`，未触碰主程序、0.2.0 课包、AG01 目录、共享文档、依赖与 Git 状态。
- **工作现场**｜分支 `main`，基线提交 `7dcd864`（叠加本地未提交 0.2.0 课堂程序与前序评审文件）。本会话所有新增文件均位于 `work/antigravity/phase3/`。另一会话并行负责办公室视觉、生活动作与推镜（AG01/AG01B），本会话未读取或导入其实现目录，仅按约定 Props/Emits 预留 `OfficeStage` 接入位。
- **已完成**｜
  - 独立可接入组件（`work/antigravity/phase3/src/components/`）：`FirstLessonModule.vue`（主入口）、`StaticOfficeStage.vue`（静态回退占位）、`PrologueStage.vue`（6 幕正常比例国漫序章与二次确认选角）、`E01Desktop.vue`（主角电脑桌面、邻座私信、对折附件展开、并排纸单圈选、三种判断与补查、事实/假设/待补字段、三问整理、许岚交接与未完成收课、陆工带教对话）、`CourseEnvChecklist.vue`（K001 目标与 K002 初始待验环境核对栏）、`CharacterAvatar.vue`、`index.ts`。
  - 领域模型与模拟宿主：`src/data/e01.ts`、`src/preview/hostStore.ts`、`src/preview/PreviewHost.vue`、`src/styles/phase3.css`、`src/main.ts`。
  - 原创离线剧情插画（内置生图）：`src/assets/encounter.jpg`、`src/assets/glass-door.jpg`、`src/assets/handoff.jpg`（办公室占位与头像复用只读 `src/assets/office.png` 与 `src/assets/team.png`）。
  - 离线构建产物：`dist/index.html` 与 `dist/assets/`（启动入口：`node work/antigravity/phase3/tests/server.mjs 4173` 或 `npx vite preview --config work/antigravity/phase3/vite.config.ts`）。
  - 文档与截图：[README.md](README.md) 及 `screenshots/01`–`07` 共 7 张 1280×720 验收截图。
  - 自动化测试：`tests/e01.test.ts`、`tests/preview.spec.ts`、`tests/server.mjs`。
  - 全部属于**独立模块验证**，尚未正式合入主程序。
- **关键决定**｜
  1. **防提前剧透冲突口径**：序章旧脚本第 4 节“先核对”分支曾提前写出“同一天有两位陈老师”，与 PRD P2.4/AG02 冲突；本模块按 PRD/AG02 保留悬念至 E02，在“先核对”中改为陆工开放式追问，并通过单测与 E2E 断言不含“两位陈老师”。
  2. **`OfficeStage` 生命周期**：选角后持久化挂载 `#office-stage` 槽位，普通进出主角电脑仅切换 `active: true <-> false` 且保持 `sceneKey` 不变；切班、切课返回或换视角时更新 `sceneKey`。
  3. **连点防穿透与防重复提交**：在 `StaticOfficeStage` 与 `FirstLessonModule` 中对主角屏幕进入加周期锁，并在 `E01Desktop` 的展开附件按钮上拦截 `event.detail > 1` 连点穿透（首次测试捕获并修复了双击屏幕误触展开附件的问题）；许岚交接采用内容指纹（fingerprint）去重，相同快照不可重复提交，修改后可补充新交接。
  4. **选角不改变补发归属**：陆工带教对话中提出“五减三，补两箱”的始终是陈一航，反问“是否是同一单”的始终是唐悦，选角仅切换“我”与“邻座”标签、座位（A/B 桌）及首条私信发件人。
  5. **零预填、不评分、无凭据**：所有学生分析与三问输入框初始为空；K002 核对栏四项初始全部“待验”，不连接真实数据库，检测到疑似 `password=`/`pwd=`/`sa` 凭据字样时给出提醒与一键清空。
- **验证**｜
  - 环境：Windows，Node `v24.14.0`，Chrome `157.0.8103.79`，Edge `158.0.4370.33`。
  - `npx vue-tsc --project work/antigravity/phase3/tsconfig.json --noEmit`：通过（0 错误）。
  - `npx vite build --config work/antigravity/phase3/vite.config.ts`：通过（0.53s，离线资源全部打包至 `phase3/dist/`）。
  - `node --disable-warning=ExperimentalWarning --test work/antigravity/phase3/tests/e01.test.ts`：5 / 5 通过。
  - `npx playwright test --config work/antigravity/phase3/playwright.config.ts`（Chrome 157，拦截一切非 `127.0.0.1` 请求）：5 / 5 通过（含双路线各进出 10 次、焦点恢复、连点、跳过、重看、三种判断、未完成收课、防重、三处暂停切班不串稿、1280×720 与 1920×1080 零横向溢出、静音与减少动态、宿主切课返回更新 `sceneKey`、导出 7 张截图）。
  - `$env:CLASSROOM_BROWSER="msedge"; npx playwright test --config work/antigravity/phase3/playwright.config.ts`（Edge 158）：5 / 5 通过。
  - `python -X utf8 tools/context.py check`：报告仓库已有基线外问题 `AGENTS.md L8 链接失效 work/coordination/HANDOFF.md`（非本任务修改）。
  - **未实测项**：主程序合入与 0.2.0 全量回归、与原会话动态 `OfficeStage` 的真实联调、教室投影与授课时长实测、机房 SQL Server/SSMS 实测、百炼语音与联网点评。
- **下一步**｜
  1. 整合人先阅读 [work/antigravity/phase3/README.md](README.md) 第 3–4 节的接口与最小接入方案，运行 `node work/antigravity/phase3/tests/server.mjs 4173` 在本地复核离线预览与 7 张截图。
  2. 待原会话交付真实 `OfficeStage` 后，将 `:office-stage`（或 `#office-stage` 插槽）接入 `FirstLessonModule.vue`，联调 `active` / `sceneKey` 切换、推镜与静态回退。
  3. 正式合入主程序时，在 `src/lesson/state.ts` 为 `workspaceSchema` 追加向后兼容的 `'e01'` 场景及可选 `e01` 字段，在 `src/App.vue` 与 `src/components/Panels.vue` 挂载入口并运行主工程 `npm run verify`。
  4. 任课教师复核 E01 序章台词、K001–K002 核对栏文案与真实教室试讲计时。
