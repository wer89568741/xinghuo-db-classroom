# AG04 · 唐悦 B 桌转场与六人定妆序章 · 交接记录

## 2026-12-13 19:29 +08:00 · AG04 撤回 Live 空镜与抠图试水方案 · 已完成 · Antigravity → 用户与课堂整合人

- **目标与范围**｜用户否决“Live 路口空镜 + 透明抠图叠站立绘”方案，已彻底删除 `bg-commute-live.mp4`、`bg-commute-poster.jpg`、`src/art/cutouts/` 与 `tools/cutout_portraits.py`，回退至防遮挡修复后的原版 AG04（仅改动 `work/antigravity/ag04/`）。
- **验证**｜`vue-tsc`、`vite build` 与 Chrome 离线 `e2e.mjs` 复验通过，恢复 8 张截图与干净 `dist/`。
- **下一步**｜与用户讨论更适合的纯代码/漫画分镜驱动的漫剧镜头方案，待确认后再实施。

## 2026-12-13 19:05 +08:00 · AG04 预览壳状态提示防遮挡修复 · 已完成 · Antigravity → 用户与课堂整合人

- **目标与范围**｜用户反馈预览壳右下角状态条遮挡「下一幕 / 进入研发一组办公室」按钮。仅修改 `work/antigravity/ag04/src/App.vue`、重编 `dist/`、刷新截图并更新本交接，未改动其他目录或 Git 状态。
- **工作现场**｜同下（`main`，基线 `c190810` 加本机未提交成果）。
- **已完成**｜将预览壳状态提示移入顶部导航栏 `.ag04-brand` 内联显示（并增加 3.5 秒自动收起），彻底消除与舞台右下角按钮或 HUD 的任何重叠。
- **验证**｜`vue-tsc` 0 错误、`vite build` 通过（576ms）、Chrome 与 Edge 双分辨率（`1366×768`、`1920×1080`）`file://` 离线 `e2e.mjs` 4/4 全通过，人工读图核验 [07-prologue-handoff-1920.jpg](evidence/07-prologue-handoff-1920.jpg) 与 [08-dialogue-tutorial-1366.jpg](evidence/08-dialogue-tutorial-1366.jpg) 右下角完全无遮挡。
- **下一步**｜请刷新/重开 按 [独立预览说明](README.md) 生成的 `dist/index.html` 复核。

## 2026-12-13 19:01 +08:00 · AG04 唐悦 B 桌三种转场与六人定妆序章/选角/对话 · 已完成（待复核与后续整合） · Antigravity → 用户与课堂整合人

- **目标与范围**｜按用户指示与 [AG04.md](../AG04.md) 独立开发两项交付：① 唐悦 B 桌三种转场（`TangCut.vue` + 专属原画 + 专属音效函数）；② 使用 AG03 六人定妆立绘与头像的序章、选角与人物对话（`PrologueStage.vue`、`CharacterAvatar.vue` 及对话预览）。严格只写 `work/antigravity/ag04/`，未改动 `work/antigravity/e01-preview/`、主工程 `src/`、课包、共享文档、依赖与 Git 状态。依据 [PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) P2.4/P3/P5/P10、[AG02.md](../AG02.md)、[E01 数据](../phase3/src/data/e01.ts)、[陈一航确认记录](../living-office/chen-cut/HANDOFF.md) 与 [六人定妆清单](../living-office/src/assets/portraits/portraits.json)。
- **工作现场**｜分支 `main`，基线提交 `c190810` 叠加本机未提交成果（0.2.0 主程序、AG02、陈一航成片及 Codex 并行负责的 `work/antigravity/e01-preview/`）。本轮全部新增文件严格位于 `work/antigravity/ag04/`，未暂存、未提交、未推送。复用仓库根目录已有 Vue 3、TypeScript、Vite、Playwright，未安装新依赖。
- **已完成**｜
  - **独立可接入组件（`work/antigravity/ag04/src/`）**：
    - [TangCut.vue](src/TangCut.vue)、[tangSequence.ts](src/tangSequence.ts)、[tangFoley.ts](src/tangFoley.ts)：严格遵守 `mode`/`phase`/`elapsed`/`width`/`height` Props 与 `#office`/`#desktop` 双插槽约定，组件仅绘制、不自行计时/发声/存档，保持宿主实例连续。
    - [PrologueStage.vue](src/PrologueStage.vue)、[CharacterAvatar.vue](src/CharacterAvatar.vue)、[portraits.ts](src/portraits.ts)：与 AG02 同名组件 Props/Emits 100% 兼容，接入 6 人定妆竖版立绘与方形头像，样式全部 `<style scoped>`。
    - 统一导出入口 [index.ts](src/index.ts)。
  - **唐悦 B 桌原创分镜原画（`src/art/`，`1344×756`）**：[desk.jpg](src/art/desk.jpg)（B 桌橙色笔筒、直视无便签显示器、三层小抽屉与双摆件、木垫奶油杯、窗外江景）、[reach.jpg](src/art/reach.jpg)（米杏罗纹袖右手悬停）、[press.jpg](src/art/press.jpg)（原位编辑食指下压，全图平均像素差 3.73/255）、[eye.jpg](src/art/eye.jpg)（对标 `portrait-tang.jpg` 暖琥珀棕眼与珊瑚眼线特写）。详见 [ART.md](ART.md)。
  - **离线交互预览壳与说明**：[index.html](index.html)、[src/App.vue](src/App.vue)、[src/E01PreviewDesktop.vue](src/E01PreviewDesktop.vue)、[src/DialoguePreview.vue](src/DialoguePreview.vue)、[README.md](README.md)。离线构建入口：`work/antigravity/ag04/dist/index.html`（支持 `file://` 双击直接打开，不依赖外网）。
  - **测试与证据**：单元测试 [tests/unit.test.ts](tests/unit.test.ts)、离线 E2E 脚本 [tests/e2e.mjs](tests/e2e.mjs) 及 8 张代表性截图 [evidence/](evidence/)（`01`–`08`，已逐张人工读图核验）。
  - 全部属于**独立模块验证**，尚未合入 `e01-preview` 或主工程。
- **关键决定**｜
  1. **唐悦专属镜位与分格（非陈一航简单镜像）**：办公室推镜指向前排右 B 桌显示器中心 `(795.5, 435)` 且四周不露边；B 桌近景显示器内沿经像素射线实测校准为 `(269, 158, 621×370)`，实时桌面与显示器 1:1 锁定并平滑铺满视口；剧情分镜采用左下向右上斜切与右入眼神条，贴合 B 桌右侧机位与唐悦定妆视觉。
  2. **离线零冗余体积**：`vite.config.ts` 对 `OfficeWorld` 间接引用的 `virtual:sql-wasm` 提供轻量空桩，使离线包 JS 仅 282.7 kB，并通过 `offlineFilePlugin` 转为 classic deferred IIFE 以支持 `file://` 双击。
  3. **人物演出口径**：每幕严格 2–3 人出场，绝不强行六人同场；按左右站位自动对齐视线朝向，逐句切换说话人高亮与听众压暗；旧 AG02 场景图经 `blur(10px) brightness(0.46)` 转为纯环境氛围景深，避免旧画风人脸与定妆立绘重影；选角不改变补发归属（始终由陈一航提出“五减三，补两箱”），绝不提前揭开 E02（断言不含“两位陈老师”）。
  4. **音频分离约定**：`TangCut.vue` 不发声，宿主按需调用 `tangFoley(mode | 'back', sampleRate)`，切点与 `clickAt`/`povAt`/`lengthMs`/`backMs` 严格对齐。
- **验证**｜环境：Windows，Node v24.14.0，Chrome 与 Edge，复用根目录 `node_modules`。
  - `.\node_modules\.bin\vue-tsc.cmd -p work/antigravity/ag04/tsconfig.json --noEmit` → 通过（0 错误）。
  - `.\node_modules\.bin\vite.cmd build --config work/antigravity/ag04/vite.config.ts` → 通过（527ms，生成 `dist/index.html` 与 `dist/assets/`）。
  - `node --disable-warning=ExperimentalWarning --test work/antigravity/ag04/tests/unit.test.ts` → 2/2 通过（覆盖 1366×768 / 1920×1080 边界、无 NaN、终帧满屏及 4 档确定性 PCM 峰值）。
  - Chrome 与 Edge 分别在 `1366×768`、`1920×1080` 下通过 `file://` 断外网运行 `tests/e2e.mjs` → 4/4 全通过（零控制台报错、零外网请求、零横向溢出；覆盖 3 档转场、0.4× 慢放、静音、跳过、减少动态、唐悦连续进出 10 次无残影且草稿/展开附件/圈选状态连续、A/B 双班隔离选角、暂停冻结、重看不重置进度、不剧透 E02、老周到访追问）。
  - 人工读图核验 `evidence/01`–`08`：显示器内沿 1:1 贴合无错边、手部按下无位移、剧情斜分格清晰、立绘明暗与字幕后排可读。
  - **未实测项**：真实教室投影与扩声、与 Codex `e01-preview` 或主工程 `src/` 的联合整合回归、真实授课计时、45 分钟长时运行、百炼语音。
- **下一步**｜
  1. 请用户双击 `work/antigravity/ag04/dist/index.html` 实机体验唐悦 B 桌三档转场与六人定妆序章，或先看 [evidence/](evidence/) 8 张关键截图确认构图、节奏与立绘明暗。
  2. 确认后，整合人可先读 [README.md](README.md) 与 [src/index.ts](src/index.ts)，直接将 `TangCut.vue`、`tangSequence.ts`、`tangFoley.ts` 接入双主角转场分发，并用 `PrologueStage.vue` 与 `CharacterAvatar.vue` 原位替换 AG02 同名组件（Props/Emits 完全兼容）。
