# AG03 · 美术改向与"活办公室"小样 · 交接记录

## 2026-12-13 18:40 +08:00 · AG03 试镜确认 · 已完成 · Codex → 用户与课堂整合人

- 用户已认可陈一航三档组合转场。已核对 `main` 的 `c190810` 和六人立绘、头像。现场、验证与下一步见[确认记录](chen-cut/HANDOFF.md)。后续建议先独立串联 E01。此次未分派后续开发，未接入主工程。

## 2026-12-13 18:35 +08:00 · AG03 陈一航组合转场 · 小样已完成，待看片 · Codex → 用户和课堂整合人

- 用户确认先做独立小样，暂不接入主工程。先看[有声对比片](chen-cut/陈一航-转场对比.mp4)，再用 `chen-cut/dist/index.html` 对比首次、日常和剧情三档。请保留原小样用于对照。
- 现场、交付、决定、实测与下一步见[独立交接](chen-cut/HANDOFF.md)。并行提交 `5f3b861` 中的转场为早期版，完整效果以当前工作区为准。

## 2026-12-13 18:33 +08:00 · AG03 六人剧情立绘与方形头像定妆入库 · 已完成 · Antigravity → Codex / 课堂整合人

- 目标与范围｜用户按 [prompts/PROMPTS.md](prompts/PROMPTS.md) 第 ⑨ 节生成全部 6 位角色的《时光代理人》风格 4K 竖版立绘（`3504×4672`），本轮完成验收、打包入库与交接，未改动 `chen-cut/` 或主工程 `src/`。
- 工作现场｜分支 `main`，资产与打包脚本已提交于 `5f3b861`（注：该提交也一并纳入了并行会话当时在 `living-office/` 中已落盘的 `chen-cut/` 与复核文件，均原样保留未改）。6 张 4K 原图保留在本机 `src/assets/raw/hires/portrait-{chen,tang,su,lu,xu,zhou}.png`（已被 `.gitignore` 排除）。
- 已完成｜
  - 打包脚本：[tools/pack_portraits.py](tools/pack_portraits.py)。
  - 6 张剧情立绘：`src/assets/portraits/portrait-{chen,tang,su,lu,xu,zhou}.jpg`（`900×1200`）。
  - 6 张方形头像：`src/assets/portraits/avatar-{chen,tang,su,lu,xu,zhou}.jpg`（`320×320`）。
  - 清单 [src/assets/portraits/portraits.json](src/assets/portraits/portraits.json) 与 6 人定妆合集留证 [evidence/portraits-cast.jpg](evidence/portraits-cast.jpg)。
- 验证｜`python -X utf8 tools/pack_portraits.py` 通过；人工读图核验 6 人合集与 6 张头像：画风高度统一、光影通透、人脸居中、识别色块与 4K 活办公室 Q 版 100% 对应。
- 下一步｜由 Codex / 课堂整合人直接取用 `src/assets/portraits/` 接入对话立绘与 `phase3/` 序章；转场方案继续按 Codex 上一条记录推进。

## 2026-12-13 18:19 +08:00 · AG03 接手与转场复核 · 待讨论 · Codex → 用户与课堂整合人

- 目标与范围｜已读 [任务卡](../AG03.md)、本交接及 [README](README.md)。用户明确两种转场都不满意，先讨论新镜头。用户已有定妆图，将提供文件或路径。不要自行生成替代立绘或批量扩图。
- 工作现场｜`main`，接手基线 `c6dfb24`，已核对最近八次提交。0.2.0 和 [AG02](../phase3/HANDOFF.md) 仍含本地未提交文件，见[协调交接](../../coordination/HANDOFF.md)。本次未改主程序、转场代码、PRD 或课包。
- 已完成｜更正 README 的底图和转场旧描述。核实本机 8 张 5440×3060 原图、3840×2160 底图、10 张坐姿层与 40 张动作精灵。留存 [屏幕展开实帧](evidence/review-chen-pop.jpg) 与 [绕肩实帧](evidence/review-chen-shoulder.jpg)，以模式名称区分本次取帧，旧截图文件名中的百分比不能证明进度或所用模式。
- 关键决定｜旧方案仅供对照。讨论稿建议让角色手部操作触发切镜，借 A 桌双色便签或 B 桌杯子衔接第一人称近景，最后让桌面铺满视口。禁止穿过头部或让坐姿人物离开椅子滑走。该分镜尚未获选。
- 验证｜从仓库根运行 `node_modules/.bin/vue-tsc.cmd -p work/antigravity/living-office/tsconfig.json --noEmit` 和 `node_modules/.bin/vite.cmd build --config work/antigravity/living-office/vite.config.ts --outDir evidence/_review-build` 均通过，内联 wasm 单包有体积提示。Playwright 在 1366×768、离线 file 下复核 Chrome、Edge 各两人两模式，主角在座时连点只进入一次、编辑器获焦、Esc 返回。两浏览器均验证 A 桌首次 F5 出现模拟 547、回查仍为 5。Edge 首轮过早点“消息”超时，等查询完成后再切页通过。延迟执行完成会自动选页，后续整合时注意。未实测连续 45 分钟、真实教室、机房 SQL Server 或整合后流程。
- 下一步｜先与用户选定第一人称切入方式及终帧，再做 A 桌短样。用户提供定妆图后核对人物、服装、比例、立绘与头像裁切。接入前对照 [FirstLessonModule](../phase3/src/components/FirstLessonModule.vue) 及 [课堂状态](../../../src/store/classroom.ts)，保持 E01 进入纸单、E09 进入 SQL。样板的 `world` 和 `desk` 是模块级单例，班级与课次切换须隔离，练习库不可代替课堂实算与教师确认。新旧规则冲突随获批方案再同步。

## 2026-12-13 18:15 · AG03 阶段收口交接 · 待复核（办公室与转场小样已成型，立绘待单人出图，移交下一 Agent） · Antigravity → GPT / 课堂整合人

- 目标与范围｜本会话完成美术方向重构（2D 日漫社畜剧 + 马维斯式“活办公室” + 仿 Windows/SSMS 模拟电脑 + 丝滑转场），全部产出严格隔离在 `work/antigravity/AG03.md` 与 `work/antigravity/living-office/`，**未改动**主工程 `src/`、共享 PRD、`docs/星火数科_开发前准备/00_常驻办公室视觉与角色切换规范.md` 或其他并行会话目录（`office-layers/`、`office-motion/`、`phase3/`）。
- 工作现场｜分支 `main`，本会话已在本地 Git 连续提交（见 `git log --oneline -6 -- work/antigravity/AG03.md work/antigravity/living-office`），**无未提交的 AG03 改动**，未推送远端。工作区中其余未暂存/未跟踪文件为先前 0.2.0 与并行会话产物，均保持原样未动。用户生成的 8 张 `5440×3060` 原始高清大图保留在本机 `src/assets/raw/hires/`（已被本目录 `.gitignore` 排除，处理后的 4K 底图与 2× 透明图层已入库）。
- 已完成｜
  - 用户已拍板的美术与交互总纲：[AG03.md](../AG03.md)。
  - 4K 活办公室小样与仿 Windows/SSMS 桌面（离线双击 `dist/index.html` 或 `npx --no-install vite --config work/antigravity/living-office/vite.config.ts`）：[README.md](README.md)、[App.vue](src/App.vue)、[OfficeWorld.vue](src/components/OfficeWorld.vue)、[engine.ts](src/scene/engine.ts)、[layout.ts](src/scene/layout.ts)、[Desktop.vue](src/desktop/Desktop.vue)、[SsmsApp.vue](src/desktop/SsmsApp.vue)、[sqlEngine.ts](src/desktop/sqlEngine.ts)。
  - 4K 底图与 2× 高清人物图层/精灵管线：[extract_layers.py](tools/extract_layers.py)、[slice_sprites.py](tools/slice_sprites.py)，双分辨率走查脚本 [shots.mjs](tests/shots.mjs) 与 26 张截图 [evidence/](evidence/)。
  - 进入电脑双转场模式：默认 **屏幕展开（`pop`）**（FLIP 从显示器框展开 + 办公室柔和景深虚化，主角保持 100% 不透明零鬼影）与备选 **绕肩推镜（`shoulder`）**（主角不透明侧滑 + 前景虚化）。
  - 剧情立绘提示词定稿方案（《时光代理人》风格、单人竖版 3:4 避坑版）：[prompts/PROMPTS.md](prompts/PROMPTS.md) 第 ⑨ 节。
- 关键决定｜
  - 全面采用 **2D 日漫社畜剧**（弃用 3D 手办），保留“办公室 Q 版 + 剧情正常比例”双画法。
  - 保留日式岛型工位：前排主角屏幕实时映射模拟电脑桌面，后排三人改用头顶状态图标；洗手间只画门；允许 2–3 人同时离座。
  - SQL Server 首期采用 **方案 A**（仿 SSMS 界面与报错 + 浏览器内 sql.js + T-SQL 子集翻译），所有页面标“教学模拟”。
  - **踩坑结论（不要重复）**：① 坐姿图层在推镜时绝不能做原地半透明淡出，否则会出现“幽灵穿脑”；② 剧情立绘绝不能用 `3×2` 六宫格或传 Q 版参考图出图，否则颜值会降级为廉价设定稿/教材画风，必须**单人竖版 3:4 纯文字**先定画风锚点，再以锚点图统一其余五人。
- 验证｜`vue-tsc`、`vite build`（4K 底图 + 2× 精灵离线单包）与 Chrome `file://` 断网双分辨率走查（`1920×1080`、`1366×768`）均已通过，零控制台报错；新版双转场已截中途帧人工读图确认无鬼影。未实测：真实教室投影、Edge/Firefox、45 分钟实时连续运行、正式剧情立绘成品、合入主工程 `src/` 后的端到端回归。
- 下一步（给接手的 GPT / 整合人）｜
  1. **先读**：[AG03.md](../AG03.md) → 本文件 → [README.md](README.md)，并让用户确认新转场（`pop` 屏幕展开 vs `shoulder` 绕肩推镜）二选一。
  2. **剧情立绘**：等用户按 [prompts/PROMPTS.md](prompts/PROMPTS.md) 第 ⑨ 节单人竖版 3:4 出《时光代理人》风格定妆照后，生成其余角色并切出对话立绘/头像。
  3. **正式合入与规范同步**：由整合人决定将 `docs/星火数科_开发前准备/00_常驻办公室视觉与角色切换规范.md` 与 PRD 第 3 节按 AG03 决议更新，并把 `living-office` 的活办公室 + 模拟电脑/仿 SSMS 组件接入主工程 `src/`（对接 `useClassroom()`、`src/lesson/` 实算引擎与 `phase3/` 序章）。

## 2026-12-13 17:58 · AG03 进入电脑转场重构 · 待复核（消灭半透明鬼影，新增“屏幕展开”与“绕肩推镜”双模式） · Antigravity → 用户

- 目标与范围｜用户反馈旧版推镜“从主角后脑勺半透明穿过去，不丝滑不好看”。重构 [App.vue](src/App.vue) 与 [OfficeWorld.vue](src/components/OfficeWorld.vue) 的进入/返回电脑转场。仅改动 `work/antigravity/living-office/`。
- 已完成｜
  - **彻底移除主角半透明淡出（鬼影）**。
  - **默认模式 `屏幕展开（pop）`**：点击主角屏幕或“进入电脑”时，主角保持 100% 不透明不动；办公室轻推至 `1.42×` 工位特写并柔和景深虚化压暗；清晰 DOM 桌面使用 FLIP 动画，直接从主角显示器在视口中的精确矩形丝滑展开至全屏（560ms，`cubic-bezier(0.22, 1, 0.36, 1)`），返回时原路缩回显示器。全程无穿脑、无鬼影、无闪烁。
  - **备选模式 `绕肩推镜（shoulder）`**：底部控制栏可切换对比。主角保持不透明，带轻微前景虚化（`blur(4px)`）向侧下方视差滑出镜头边缘（陈一航向左下、唐悦向右下），镜头推进对齐显示器（780ms）。
- 验证｜`vue-tsc` 通过，`vite build` 通过（2.40s）；Chrome 断网 `file://` 截取两种模式中途帧并人工读图确认（[1920-05-zoom-30pct.jpg](evidence/1920-05-zoom-30pct.jpg)、[1920-06-zoom-65pct.jpg](evidence/1920-06-zoom-65pct.jpg)），均无鬼影、无硬切。
- 下一步｜请用户双击 `dist/index.html` 对比两种转场模式，确定保留哪一种作为正式默认。

## 2026-12-13 17:48 · AG03 高清素材接入与验证 · 待复核（4K 底图 + 2× 人物已接入并实测通过，等用户看样） · Antigravity → 用户 / 美术评审 / 课堂整合人

- 目标与范围｜将用户用 nano banana 3 网页版生成的 1–8 号 `5440×3060` 高清图接入活办公室小样，替换原低分辨率底图与精灵。仅改动 `work/antigravity/living-office/`，未碰主工程与其他会话目录。
- 工作现场｜分支 `main`，上一提交 `bad0860`，本轮新提交见 `git log -- work/antigravity/living-office`。用户提供的 8 张原始 `5440×3060` 原图（共 ~50 MB）保留在本机 `src/assets/raw/hires/`，已通过本目录 `.gitignore` 排除出 Git，避免仓库膨胀；处理后的 4K 底图、2× 坐姿图层与 2× 精灵帧均已提交。
- 已完成｜
  - 核验 8 张 `5440×3060` 原图：新旧底图相位偏移仅 `(-0.02, 0.07)` 逻辑像素，工作/摸鱼编辑图相对底图偏移 `< 0.04` 像素，两块前排薄荷屏位置与原逻辑坐标几乎像素级一致；5 张 4×2 精灵表纯洋红底完整。
  - 更新 [tools/extract_layers.py](tools/extract_layers.py)：在 `5440×3060` 原分辨率下做多边形差分抠图，输出 `3840×2160` 4K 底图（[bg-empty.jpg](src/assets/layers/bg-empty.jpg)，约 1.13 MB）与 2× 超采样坐姿图层（10 张 RGBA），`layers.json` 保持 `1344×756` 逻辑坐标系。
  - 更新 [tools/slice_sprites.py](tools/slice_sprites.py)：从 `5440×3060` 精灵表抠像切帧，输出 2× 超采样 40 张透明精灵，`sprites.json` 保持 `1344×756` 逻辑宽高。
  - 重新构建离线包 `dist/index.html`，重跑全套自动走查并更新 [evidence/](evidence/) 全部 26 张截图（`1920-*`、`1366-*`）。人工读图确认：推镜 30%/65% 画面清晰度大幅提升，前排屏幕边无薄荷色杂边，人物线条锐利。
- 验证｜环境：Windows，Node 24.14.0，本机 Chrome，复用根目录 `node_modules`。
  - `python -X utf8 tools/extract_layers.py` & `tools/slice_sprites.py` → 通过（4K 底图 + 10 张 2× 坐姿 + 40 张 2× 精灵，全部身高对齐）。
  - `npx --no-install vue-tsc -p work/antigravity/living-office/tsconfig.json --noEmit` → 通过（0 错误）。
  - `npx --no-install vite build --config work/antigravity/living-office/vite.config.ts` → 通过（2.54s）。
  - `node work/antigravity/living-office/tests/shots.mjs`（`file://` 断网）→ 1920×1080 与 1366×768 全部达标：同时离座 3/3、暂停定格、一键安静 0/3、连点只进入 1 次、焦点在 SQL 编辑器、F5 报错 547 且 P1 库存仍为 5、切唐悦可进入、4× 速跑 40s 离座峰值 3、控制台 0 报错。
  - 未实测：真实教室投影、Edge/Firefox、45 分钟实时连续运行、正式剧情立绘（⑨ 尚未生成）。
- 下一步｜
  1. 请用户双击 `dist/index.html` 查看高清版小样（画风、推镜清晰度、动作频率、仿 SSMS 手感）。
  2. 确认后可继续生成 ⑨ 号正常比例剧情立绘，并由整合人评估规范修订与主工程合入方案。

## 2026-12-13 17:17 · AG03 高清素材生成清单 · 受阻（等用户用 nano banana 3 网页版出 2K/4K 图） · Antigravity → 用户

- 目标与范围｜用户可用 nano banana 3 网页版出 2K/4K 图，要求给原始参考图和提示词。新增 [prompts/PROMPTS.md](prompts/PROMPTS.md) 和 [prompts/refs/](prompts/refs/)（9 张参考图，按编号命名）。成品放到 `src/assets/raw/hires/`。
- 关键决定｜① 底图做"高清重制"，保持原构图；② ③ 必须在 ① 的成品上编辑，以保证差分抠图对齐；④–⑧ 精灵表做高清重制；⑨ 正常比例立绘是新设计，建议放在最后。
- 下一步｜用户放图后：先核对构图，再按新分辨率重标 `layout.ts` 坐标和 `extract_layers.py` 多边形，重新抠图、切帧、构建、走查，最后更新本交接。用户尚未反馈对小样本身的意见。

## 2026-12-13 17:06 · AG03 活办公室小样 · 待复核（小样可运行，等用户看样） · Antigravity（美术讨论会话） → 用户 / 美术评审 / 课堂整合人

- 目标与范围｜同下一条。本轮把小样做到可运行：活办公室、屏幕联动、推镜进入仿 Windows + 仿 SSMS 的模拟电脑。只写 `work/antigravity/living-office/`、`../AG03.md`。
- 工作现场｜分支 `main`。上一提交 `9dfcebf`，本轮新提交见 `git log -- work/antigravity/living-office`。其他会话未提交的 0.2.0 改动仍未触碰。`dist/`、`.vite-cache/`、`evidence/_*` 已在本目录 `.gitignore` 中排除；`evidence/` 下的正式截图会提交。
- 已完成｜
  - 入口与说明：[README.md](README.md)。构建后双击 `dist/index.html` 即可离线打开，开发预览端口 4185。
  - 素材：5 人 × 8 帧行走精灵 [src/assets/sprites/](src/assets/sprites/)，切帧工具 [tools/slice_sprites.py](tools/slice_sprites.py)。坐姿图层改为低阈值差分，并对屏幕区做严格掩码（脸部不再半透明，屏幕边不再有薄荷色描边）。
  - 场景：[layout.ts](src/scene/layout.ts)（坐标、走廊寻路、透视缩放）、[engine.ts](src/scene/engine.ts)（工作 / 摸鱼 / 咖啡 / 洗手间 / 串门状态机，最多 3 人离座，咖啡机和洗手间各一人，工单中的人不离座，暂停，一键安静，叫回主角）、[OfficeWorld.vue](src/components/OfficeWorld.vue)（分层渲染、开门动画、头顶状态图标、漫符、主角屏幕嵌入迷你桌面）。
  - 模拟电脑：[Desktop.vue](src/desktop/Desktop.vue)、[SsmsApp.vue](src/desktop/SsmsApp.vue)、[ShopApp.vue](src/desktop/ShopApp.vue)、[ChatApp.vue](src/desktop/ChatApp.vue)、[WindowFrame.vue](src/desktop/WindowFrame.vue)、[store.ts](src/desktop/store.ts)、[sqlEngine.ts](src/desktop/sqlEngine.ts)。迷你实例与全屏实例共用一个状态。
  - 推镜：[App.vue](src/App.vue)。约 1 秒的 CSS transform 推镜，主角背影下沉淡出，末帧切换为同一位置的清晰全屏桌面加深色边框，焦点落在编辑器。Esc 反向返回。H 键显隐控制栏。
  - 走查脚本 [tests/shots.mjs](tests/shots.mjs)，截图在 [evidence/](evidence/)（`1920-*`、`1366-*` 各 13 张）。
- 关键决定｜
  - 用户追加：保留岛型工位，后排屏幕改用头顶图标；洗手间只画门；允许 2–3 人同时离座；SQL Server 用方案 A。
  - 只有前排和岛头三人接受串门（后排背靠窗，访客没有合理站位）。
  - Rolldown（Vite 8）不支持对 wasm 使用 `?inline`，改用 vite 配置里的 `virtual:sql-wasm` 插件内联 base64。
  - 主角屏幕上加了一层透明点击层，因为人物热区会挡住屏幕点击。
- 验证｜环境：Windows，Node 24.14.0，本机 Chrome，复用根目录 `node_modules`，未安装新包。
  - `npx --no-install vue-tsc -p work/antigravity/living-office/tsconfig.json --noEmit`：通过。
  - `npx --no-install vite build --config work/antigravity/living-office/vite.config.ts`：通过（JS 约 1.1 MB，含内联 wasm）。
  - `node work/antigravity/living-office/tests/shots.mjs`（`file://` 打开，拦截外网）在 1920×1080 和 1366×768 下各跑一次，全部达标：同时离座 3/3；暂停后 0.8 秒内位置不变；一键安静后离座 0/3；按钮加两次脚本调用只进入电脑 1 次；进入后焦点在 SQL 编辑器；F5 返回消息 547 CHECK 冲突，商家后台 P1 仍为 5；切唐悦后点屏幕可进入；4× 速度连跑 40 秒，离座峰值 3；控制台错误 0。
  - 未实测：真实教室投影、Edge 和 Firefox、45 分钟实时连续运行、触屏、真实 SQL Server 对照、配音。H 键和"返回"按钮的最后两处小改只做了类型检查和构建，没有重跑走查。
- 下一步｜
  1. **等用户看样**：构建后双击 `dist/index.html`，或运行开发预览。请用户确认画风、Q 版萌度、动作频率和推镜手感。
  2. 用户认可后，美术方面需要：更高分辨率的底图（或矢量重绘）、逐帧起身和坐下、走廊避让、老周来访精灵，以及正式剧情立绘（正常比例）。
  3. 整合方面：把规范修订提议交给整合人。原规范中"3D 手办、最多一人离座、全员背影、洗手间门内不可见"等条目，将由 AG03.md 第 1–7 条替代。还要评估 `OfficeWorld` 与 AG01B `OfficeStage` 接口（hero、paused、reduced、active、sceneKey）的对齐方式，以及仿 SSMS 与主工程 `src/lesson/` 中 sql.js 运行器的合并方式。

## 2026-12-13 16:41 · AG03 美术改向与活办公室小样 · 进行中 · Antigravity（美术讨论会话） → 美术评审 / 课堂整合人

- 目标与范围｜按用户在本会话的决定（汇总见 [AG03.md](../AG03.md)）把办公室美术改为 2D 日漫社畜剧风格，并做一个"活办公室"小样：人物分层会动、屏幕随状态变化、点击主角屏幕推镜进入仿 Windows 桌面加仿 SSMS。只写本目录和 `../AG03.md`。不改 PRD、[办公室规范](../../../docs/星火数科_开发前准备/00_常驻办公室视觉与角色切换规范.md)、主工程 `src/`，也不碰其他会话的 `office-layers/`、`office-motion/`、`phase3/`。
- 工作现场｜分支 `main`，基线 `7dcd864`。工作区里有大量其他会话未提交的 0.2.0 改动，本会话没有暂存或修改它们。本会话只提交 `work/antigravity/AG03.md` 和 `work/antigravity/living-office/`，提交号见 `git log -- work/antigravity/living-office`。
- 已完成｜
  - 第一轮风格样图存档：[style-round1/](style-round1/)，包括 A 明亮萌系、B 成年暖色、C 群像职场，每组一张办公室、一张人物对照。用户选定"A 的布局与亮度 + C 的生活小物件"。
  - 新无人办公室底图：[src/assets/raw/bg-empty.jpg](src/assets/raw/bg-empty.jpg)（1344×756），岛型工位，前排屏幕正对镜头。前排屏幕区域实测为 A 桌 `(469,400,111,71)`、B 桌 `(739,400,113,70)`。
  - 同机位加人编辑图：[seated-work.jpg](src/assets/raw/seated-work.jpg)（全员工作）、[seated-slack.jpg](src/assets/raw/seated-slack.jpg)（全员摸鱼）。
  - 坐姿分层工具：[tools/extract_layers.py](tools/extract_layers.py) 逐座位多边形差分，输出 10 张 RGBA 坐姿图层和 [layers.json](src/assets/layers/layers.json)。全员合成与编辑原图的平均色差为：工作 1.29/255，摸鱼 1.94/255。混搭合成（部分人在、部分人离座）已人工读图，未见串人。
  - 仿 SSMS 引擎草稿：[src/desktop/sqlEngine.ts](src/desktop/sqlEngine.ts)。基于 sql.js 内联 wasm（离线），翻译 T-SQL 子集（USE、GO、PRINT、N''、[]、dbo.、TOP、GETDATE、ISNULL、LEN、IDENTITY），并把 SQLite 报错映射为 SQL Server 风格消息（547、2627、515、208、207、2714、102）。尚未编译、未运行。
- 关键决定｜
  - 2D 描线平涂，弃用 3D 手办。保留"办公室 Q 版、剧情正常比例"双画法。保留岛型工位：后排与岛头三人屏幕不可见，改用头顶状态图标；前排两位主角屏幕嵌入真实桌面的缩略画面。
  - 洗手间只画门。允许 2–3 人同时离座。SQL Server 采用方案 A（仿 SSMS 界面加 SQLite 底层），所有画面标"教学模拟"。
  - 分层方法：先出无人底图，再让生图在同一张底图上加人，最后差分提取。遮挡关系天然正确。相邻人物必须用多边形切开，矩形会串人。
  - 离座和回座在工位外的过道交接（淡出坐姿、淡入行走），不做原地起身，避免穿桌。
  - 生图工具只能出约 1344×756 的 JPG，推镜放大约 12 倍时背景会糊。终帧计划用深色显示器边框加清晰的 DOM 桌面盖住。
- 验证｜`python -X utf8 tools/extract_layers.py` 能正常运行，合成色差数据见上。前端尚未编写，未构建、未测试。
- 下一步｜
  1. 等行走精灵表回来（陈一航、唐悦已在生成，陆工、苏瑾、许岚待生成）。洋红底抠像后切成 8 帧：正面站立、正面走 ×2、喝咖啡、背面走 ×2、侧面走 ×2。
  2. 编写前端：`OfficeScene`（分层、状态机、最多 3 人离座、暂停、全员回座、派单）、`Desktop`（仿 Windows、仿 SSMS、聊天、湘农鲜达后台，迷你实例与全屏实例共用一个状态）和推镜转场。
  3. 构建离线预览，截图留证，再更新本交接。
  4. 小样被用户认可后，把规范修订提议交给整合人。原规范中"3D 手办、最多一人离座、全员背影"三条将被替代。
