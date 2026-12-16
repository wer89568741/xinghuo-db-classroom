# AG11 全平台重构合入主线方案（MERGE_TO_MAIN_PLAN）

> 维护人：`coord-ops` · 日期：`2026-12-15`
> 当前基线：`main @ 68dc696` · AG11 独占目录：`work/antigravity/ag11-platform/`
> 说明：本方案仅作主线合入规划与准入清单，**本轮不执行任何 git 写操作或主线修改**。正式合入须由项目维护者/整合人在完成真机与人工审美确认后实施。

## 一、合入目标与边界

将 `work/antigravity/ag11-platform/` 中已通过自动化验证、实图审查与独立源码审查的全平台公共壳（4320 服务、公共内核 `core/`、环境适配层 `adapters/`、统一设计系统 `web/styles/`、四大公共 UI 模块、24 课统一运行壳与 E24 非侵入动态注入桥接）以**零破坏、可回滚**的方式合入仓库主线，同时保持：

1. **零破坏既有资产**：`public/e24/`、`work/antigravity/ag07-living-office/`、`work/antigravity/ag08-transition/` / `ag08-r2/`、`work/antigravity/ag10-swarm/`、既有 `0.3.0` 教师包与独立机房材料保持兼容或只读引用，不因合入导致旧入口失效。后续 AG07/AG08 的活办公室与转场资产可通过 `runtimeType` 与课程元数据注册平滑挂载至 `classroom-shell.js`，无需改动 AG11 公共内核。
2. **严守 D-001~D-008 红线**：合入后继续确保 0 真实 SQL Server 自动直连、0 明文 API Key 落盘、师生资料服务端/前端双重 403 强隔离、教师界面零 ABC 术语、Python 最小样例默认隐藏（仅 `?includeDevSamples=1` / `?dev=1` 可见）。
3. **并行目录互不干扰**：合入时只处理 `work/antigravity/ag11-platform/`（及其批准迁移的公共目录），不混入同目录其他并行会话产物（如 `work/antigravity/ag12-sql-integration/` 等）。

## 二、合入前必须完成的人工与真机前置闸门

以下项在 AG11 本轮自动化与独立审查中已诚实标为 **【尚待人工审美确认】** 或 **【尚待真机验证】**，建议在正式合入主线或对外交付前逐一确认：

| 闸门 | 类别 | 检查内容 | 验收标准 |
| --- | --- | --- | --- |
| **G-01** | 尚待人工审美确认 | 审阅三套视觉方案截图（`evidence/concepts/concept-a/b/c-*.png`）与 E24 启动页/Esc 控制台实图（`evidence/e24-journey/02-*.png`、`12-*.png`） | 人类项目负责人书面拍板确认“方案 B 暮蓝晨光融合暖白阅读卡”为正式主线视觉基线 |
| **G-02** | 尚待真机验证 | 真实教室投影仪（含白天拉帘/开灯）与 8 米后排可读性实测 | 主菜单、大字号标题、字幕、SQL 代码与结果表在 8 米外清晰无泛白 |
| **G-03** | 尚待真机验证 | 真实机房低配置核显电脑（Win10/Win11、受限学生/教师账户）双击 `启动预览.cmd` 与 `.low-perf` 低配模式 90 分钟稳定性实测 | 端口 4320 正常拉起、无权限弹窗拦截、连续切课无内存泄漏或掉帧 |
| **G-04** | 尚待真机验证 | 物理断网环境下全流程授课 + E24 模拟链路 + 离线 WAV 语音播放验证 | 0 外网依赖阻塞、0 异常白屏 |
| **G-05** | 尚待真机验证 | 如需在主线启用真实 SQL Server 或百炼 TTS，须在独立隔离测试机按 `docs/ENV_ADAPTER_AND_REAL_CAPABILITY_CHECKLIST.md` 接入服务端代理，严禁前端直连或存密钥 | 密钥仅存本机服务端环境变量；只读检测不改动五库 |
| **G-06** | 选做收口 | 具备 `ffmpeg` 环境时补录一段 E24 完整主链路 WebM 演示视频（本轮离线缺 `ffmpeg-win64.exe`，已用 17 张 1920×1080 关键帧替代） | 生成完整 WebM 归档 |

## 三、合入前顺手收口的小项（非阻断 P2 与架构演进）

1. **`DEFECT-QA-03`（P2）资产路径洁癖清理**：将 `web/modules/esc-console.js` 中未传入 `ctx.brandLogo`/`ctx.heroes` 时的默认兜底路径从 `/assets/e24/assets/*` 迁至独立的平台通用目录 `/assets/platform/`，使公共模块连兜底字符串也彻底脱离具体课次路径。
2. **多班同课快速切换 UI 预留**：`core/storage.js` 已预留 `classId`/`term`/`schoolServer` 字段；后续给连续带多个班的教师提供“班级切换槽位 UI”时，可直接复用现有存档结构与 `schemaVersion` 迁移钩子（见 `qa/TEACHER_PERSONA_SIMULATION.md` 画像④）。
3. **资源引用解耦**：当前 `server/serve.mjs` 只读映射 `work/antigravity/ag10-swarm/` 与 `public/e24/`；正式合入主线前，建议由整合人决定将 AG10 24 课数据与定稿素材归档至正式 `data/courses/` 与 `public/assets/` 目录，并只更新 `server/serve.mjs` 的目录配置映射即可（零改业务前端）。

## 四、推荐分阶段合入步骤（由项目整合人执行）

1. **阶段 1 · 独立分支与基线核验**
   - 从干净 `main` 拉取独立整合分支（如 `feat/ag11-platform-shell`），避免直接在含多会话未提交文件的根工作区操作。
   - 核对 `work/antigravity/ag11-platform/` 文件清单，排除临时测试缓存，保留 `server/`、`core/`、`adapters/`、`web/`、`design/`、`docs/`、`tests/`、`qa/`、`reports/`、`coordination/`、`启动预览.cmd`、`HANDOFF.md`。
2. **阶段 2 · 回归闸门复跑**
   - 在独立整合分支运行：
     - `node tests/api-and-isolation.mjs`（要求 12/12 PASS，24/24 课学生视图 0 泄露）
     - `node tests/e2e-playwright.mjs`（要求 12/12 PASS，0 `console.error` / 0 `pageerror`）
     - `python -X utf8 tools/context.py check`（资料与链接检查通过）
     - `git diff --check`（无空白符与换行异常，确认 `启动预览.cmd` 为 ASCII + CRLF）
3. **阶段 3 · 入口挂载与文档同步**
   - 经项目维护者授权后，将主线入口（如 `README.md`、`ai/BOARD.md`、`work/coordination/HANDOFF.md`）指向新平台启动入口，并保留旧版入口的兼容说明与回退路径。
4. **阶段 4 · 回滚预案**
   - 因 AG11 全程采用独立目录与动态注入（未改 `public/e24/` 与旧包源码），若合入后在真实教室遇到突发异常，只需切回旧版入口或 `git revert` 对应合入提交，即可在 1 分钟内无损回退，不影响任何既有存档与教学资料。
