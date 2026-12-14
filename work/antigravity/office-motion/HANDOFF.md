# AG01B · 办公室视觉与人物动画交接记录

## 2026-12-13 15:43 · AG01B 办公室视觉与人物动画 · 已完成（待课堂整合人复核与合入） · Antigravity（办公室视觉与动画会话） → 课堂整合人

- 目标与范围｜依据 [AG01B.md](../AG01B.md)、[PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)（P3、P5、R1、R3、R6、R8、R12）与[常驻办公室视觉与角色切换规范](../../../docs/星火数科_开发前准备/00_常驻办公室视觉与角色切换规范.md)，以 [AG01](../office-layers/README.md) 分层成果为输入，交付可复用 Vue 3 + TypeScript 组件 `OfficeStage`、五人真实多帧透明动作素材、演示用主角电脑接收页、独立离线预览、自动化测试与说明文档。本轮严格只写入 `work/antigravity/office-motion/`；保留 `work/antigravity/office-layers/`、`work/antigravity/image-test/` 及全部主工程源码、文档与 Git 状态；未执行 AG02，未读写 `work/antigravity/phase3/`，未安装依赖，未启用额外付费服务。
- 工作现场｜分支 `main`，基线提交 `7dcd864`（含 0.2.0 本地工作区改动）。本会话独占目录 `work/antigravity/office-motion/`；并行会话负责 `work/antigravity/phase3/`（未触碰）。说明：`AGENTS.md` 第 8 行由其他并行会话引入指向尚未创建的 `work/coordination/HANDOFF.md`，故 `tools/context.py check` 仅在该既有行报错，本会话未改 `AGENTS.md`。原测试图 `work/antigravity/image-test/chen_yihang_chibi_standing.png`（SHA-256 `56B4CF540A119A1FFDA0641AECDAD0E2F24C5BA02613302FA52038B90194D78D`）与 `work/antigravity/office-layers/layers.json`（SHA-256 `14DCBA1D02F9D2D58BB444FE1C9C4687AB9AD4C6279B16732FCAE4D0025E6C17`）均保持原样未动。
- 已完成｜
  - 可复用组件与引擎：[src/index.ts](src/index.ts)、[src/components/OfficeStage.vue](src/components/OfficeStage.vue)、[src/components/ComputerReceiver.vue](src/components/ComputerReceiver.vue)、[src/engine/motionEngine.ts](src/engine/motionEngine.ts)、[src/engine/routes.ts](src/engine/routes.ts)、[src/engine/motionManifest.ts](src/engine/motionManifest.ts)、[src/types/office.ts](src/types/office.ts)。
  - 独立离线预览宿主与产物：[src/App.vue](src/App.vue)、[index.html](index.html)、[vite.config.ts](vite.config.ts)、[tsconfig.json](tsconfig.json)，以及可直接双击离线打开的 [dist/index.html](dist/index.html)（也可通过 `npx --no-install vite preview --config work/antigravity/office-motion/vite.config.ts` 本地预览）。
  - 动作与道具素材（`src/assets/`）：复用 AG01 无人底图与五人坐姿；新增咖啡杯取走补丁 `layers/coffee-cup-taken.png`（`77×84` RGBA）、洗手间门板 `layers/restroom-door-leaf.png`（`152×305` RGB），以及内置生图生成并裁切校准脚底锚点的五位同事 × 四帧共 20 张真实 RGBA 动作图 `motion/{chen,tang,lu,su,xu}-{walk_a,walk_b,walk_back,coffee}.png`。
  - 测试、留证与文档：[tests/motionEngine.test.ts](tests/motionEngine.test.ts)、[tests/officeMotion.spec.ts](tests/officeMotion.spec.ts)、[playwright.config.ts](playwright.config.ts)、8 张代表性截图 [evidence/](evidence/) 与说明文档 [README.md](README.md)。全部产物属独立验证交付，尚未合入主工程 `src/`。
- 关键决定｜
  - 组件契约严格遵循 AG01B：`OfficeStage` 接收 `hero: 'chen' | 'tang'`、`paused`、`reduced`、`active`、`sceneKey`，普通离开仅切 `active=false` 挂起并在返回后恢复，切班/切课/复位更换 `sceneKey` 立即清场释放道具；`enter-computer(hero)` 无论正常完成、跳过或 `reduced` 均只触发一次，且推镜始终按 1× 真实时间（~960ms）推进，不受生活动作倍速影响。
  - 走廊采用直角无碰撞折线（增设 `HUB_COFFEE_TURN (436, 406)` 消除最初单测检出的 2.2px 洗手间墙角斜切问题）；洗手间门改用 `rotateY(+angle)` 向门洞内平开配合 `overflow: hidden`，避免最初 `rotateY(-angle)` 外翻露边问题，且门内仅见中性阴影绝无洁具。
  - 构建采用 Vite IIFE + `offlineFilePlugin` 去掉 `type="module"` 与 `crossorigin`，保证 `dist/index.html` 在 Windows `file://` 双击断网直开零 CORS 报错。
  - 本目录与 `phase3/` 零互相导入；未单拆前景椅背层与垂直起身帧，离座/回座在工位外走廊起点切换坐姿与行走层以避免双人重影或穿椅背。
- 验证｜环境：Windows，Node v24.14.0，Chrome 157.0.8103.79，复用根目录 `node_modules`（未安装新包）。
  - `npx --no-install vue-tsc -p work/antigravity/office-motion/tsconfig.json --noEmit` → **通过**（0 错误）。
  - `node --disable-warning=ExperimentalWarning --test work/antigravity/office-motion/tests/motionEngine.test.ts` → **6 / 6 通过**（107.5ms，含五人全路线防穿桌、核心不变量与 45 分钟确定性状态机非实时模拟）。
  - `npx --no-install vite build --config work/antigravity/office-motion/vite.config.ts` → **通过**（232ms，0 警告）。
  - `npx --no-install playwright test --config work/antigravity/office-motion/playwright.config.ts` → **3 / 3 通过**（36.9s，拦截全部外网请求、本地 `file://` 加载）：覆盖 `1920×1080` 与 `1366×768` 零溢出零报错、双主角各进出 10 次、过道/咖啡台/门后暂停+挂起+切班+复位、咖啡与洗手间完整往返，以及 **15.125s 真实墙钟 1× 连续自动运行观察**；8 张截图均已人工读图核验（详见 [README.md](README.md) 第 5 节）。
  - **未实测项**：45 分钟真实连续计时常驻验收（上述 45 分钟为确定性非实时模拟，浏览器实速仅连续跑 15.1s）、Edge 158 / Firefox 兼容性、正式合入 `src/components/Office.vue` 及与 `phase3/` 联调、真实教室投影仪观感。
- 下一步｜待课堂整合人接手：先双击 [dist/index.html](dist/index.html) 并阅读 [README.md](README.md) 第 2 节与 [OfficeStage.vue](src/components/OfficeStage.vue)；确认合入方案后将 `OfficeStage` 与所需 `src/assets/` 资源接入主工程 `src/components/Office.vue`（映射 `useClassroom()` 的 `hero/paused/reduced/active/sceneKey` 并绑定工单 `taskTarget`），再与 `phase3/` 联合跑通主工程回归、Edge 兼容及 45 分钟连续真实计时教室常驻验收。本任务卡本身无阻塞未完项。
