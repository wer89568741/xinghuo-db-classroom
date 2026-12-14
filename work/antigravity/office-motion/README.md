# AG01B · 星火数科常驻办公室视觉、人物动画与转场组件

**任务卡**：[AG01B.md](../AG01B.md)　｜　**输入基线**：[AG01 分层成果](../office-layers/README.md) + 仓库基线 `7dcd864`（0.2.0 工作区）　｜　**交付给**：课堂整合人　｜　**基准画布**：`1860 × 845`

本目录交付可独立复用、零外部网络依赖的 Vue 3 + TypeScript 常驻办公室动画组件 `OfficeStage`、演示用主角电脑接收页 `ComputerReceiver`、五位同事真实多帧透明 PNG 动作素材、独立离线预览产物、单元测试及离线浏览器端到端回归测试。本目录与 `phase3/` 完全隔离，互不导入。

---

## 1. 离线预览与本地运行

### 方式 A：直接双击离线打开（推荐，无需启服务）

1. 按 [根目录说明](../../../README.md) 安装依赖，在仓库根目录运行 `npx --no-install vite build --config work/antigravity/office-motion/vite.config.ts`。
2. 双击打开本模块生成的 `dist/index.html`。离线预览采用 IIFE 构建，可在 `file://` 下直接运行。

### 方式 B：使用仓库已有本机依赖启动开发 / 预览服务（无需安装依赖）

```powershell
# 预览已构建的离线包（仅绑 127.0.0.1）
npx --no-install vite preview --config work/antigravity/office-motion/vite.config.ts

# 或开发模式热更新
npx --no-install vite --config work/antigravity/office-motion/vite.config.ts
```

### 方式 C：复跑类型检查、单测、构建与离线浏览器回归

```powershell
# 1. TypeScript + Vue 严格类型检查
npx --no-install vue-tsc -p work/antigravity/office-motion/tsconfig.json --noEmit

# 2. 路径防穿桌、状态机不变量与 45 分钟确定性模拟（非真实计时）单测
node --disable-warning=ExperimentalWarning --test work/antigravity/office-motion/tests/motionEngine.test.ts

# 3. 离线 IIFE 构建（全部缓存与产物留在本目录 dist/ 与 .vite-cache/）
npx --no-install vite build --config work/antigravity/office-motion/vite.config.ts

# 4. 断外网 Chrome E2E 回归（1920x1080 + 1366x768、双主角各进出 10 次、过道/咖啡台/门后控制与 15s 实速观察）
npx --no-install playwright test --config work/antigravity/office-motion/playwright.config.ts
```

---

## 2. 可复用组件 `OfficeStage` 与接入约定

统一导出入口见 [src/index.ts](src/index.ts)，核心组件源码见 [src/components/OfficeStage.vue](src/components/OfficeStage.vue)，状态机见 [src/engine/motionEngine.ts](src/engine/motionEngine.ts)，几何与路线见 [src/engine/routes.ts](src/engine/routes.ts)。

### 2.1 必需 Props（严格对齐 AG01B 接入约定）

| Prop | 类型 | 默认值 | 行为约定 |
| --- | --- | --- | --- |
| `hero` | `'chen' \| 'tang'` | `'chen'` | 当前主角固定座位（`chen` = A 桌，`tang` = B 桌）。切换主角时若新主角恰在离座/摸鱼，会立刻召回工位并释放道具；点击主角工位触发 ~1s 推镜进电脑 |
| `paused` | `boolean` | `false` | 教师暂停课堂时**完全冻结**当前行走位置、计时、门角与动画；恢复后从断点继续；暂停时取消正在进行中的推镜且不触发过时 `enter-computer` |
| `reduced` | `boolean` | `false` | 减少动态模式：取消并停止后台生活动作、释放道具；进入主角电脑直接完成并仅发一次 `enter-computer(hero)` |
| `active` | `boolean` | `true` | 普通离开办公室（进入电脑或正式对话）由宿主切为 `false`，后台行走与计时**挂起不取消**；普通返回切回 `true` 后从离开处平滑继续 |
| `sceneKey` | `string` | `'default'` | 切班、切课、换视角或全局复位时由宿主更换 `sceneKey`：立即取消旧动作与在途推镜、释放咖啡杯/洗手间占用、关门并全员回座 |

### 2.2 独立扩展 Props（可选，宿主按需接入）

| Prop | 类型 | 默认值 | 用途 |
| --- | --- | --- | --- |
| `taskTarget` | `PersonId \| null` | `null` | 当前工单任务对象，保持在座可用不自动离座；若切换为当前正在离座的同事会立即召回 |
| `visitorVisible` | `boolean` | `false` | 控制右下角入口老周独立来访位（沿用 [src/office.css](../../../src/office.css) 的 `.seat-zhou` 坐标），点击立即响应 |
| `quiet` | `boolean` | `false` | 一键安静工作：立刻取消所有离座与摸鱼，全员在座办公 |
| `showNames` | `boolean` | `false` | 教师临时展开全部同事姓名标签（默认仅显示主角、任务对象及悬停项） |
| `autoLife` | `boolean` | `true` | 是否启用空闲同事自动调度三种轻动作 |
| `speedScale` | `number` | `1` | 预览/测试倍速（仅作用于生活动作，不影响 ~1s 推镜真实时长） |
| `debugOverlay` | `boolean` | `false` | 叠加 A/B 屏中心十字、走廊路线与活动人物脚底锚点（供核对） |
| `compareOriginal` | `boolean` | `false` | 叠加原图 `office.png` 用于核对零漂移 |

### 2.3 事件（Emits）与实例方法（`defineExpose`）

- **`@enter-computer(hero: 'chen' | 'tang')`**：推镜完成（960ms）、点击「跳过转场」或 `reduced=true` 直达时**严格只触发一次**；连点、在途再点、点击跳过后再等待或切换 `sceneKey` 均不会重复或滞后触发。
- **`@select-person(person: ActorId)`**：点击非主角同事工位或老周入口时立即触发；若该同事正在在座摸鱼，会先立刻打断摸鱼回神再派发事件。
- **`@state-change(snapshot: OfficeRuntimeSnapshot)`**：输出只读运行快照（当前阶段、空椅列表、单人实景数、咖啡杯/门角占用、有效计时等）。
- **暴露方法**：`enterComputer(skip?: boolean)`、`skipTransition()`、`triggerAction(person, kind)`、`quietAll()`、`resetScene()`、`getSnapshot()`。

### 2.4 与主工程 `src/store/classroom.ts` 整合映射参考（供整合人参考，本轮未改主工程）

```vue
<OfficeStage
  :hero="c.ws.hero ?? preview"
  :paused="c.paused"
  :reduced="c.reduced"
  :active="c.ws.scene === 'office' && !c.talking"
  :scene-key="`${c.group}:${c.ws.scene}:${c.ws.step}`"
  :task-target="currentTaskTarget"
  :visitor-visible="showZhou"
  :quiet="c.quiet"
  :show-names="c.showNames"
  @enter-computer="() => c.go('lab')"
  @select-person="onSelectActor"
/>
```

---

## 3. 素材清单、分层设计与缺口说明

所有素材位于 [src/assets/](src/assets/)，以 `1860 × 845` 为基准画布，保持与 [AG01](../office-layers/README.md) 及原图 [office.png](../../../src/assets/office.png) 相同的轻俯视机位、2.5 头身手办比例与柔和白棚光向。

| 类别 | 文件 | 规格与来源 | 用途 |
| --- | --- | --- | --- |
| 无人底图与五人坐姿 | `src/assets/layers/bg-empty.png`、`seat-{lu,su,xu,chen,tang}.png` | 复用 AG01 已验收图层（RGB 底图 + 5 张真 RGBA 坐姿） | 五人五桌基础合成，离座时隐藏对应坐姿露出空椅 |
| 咖啡杯取走补丁 | `src/assets/layers/coffee-cup-taken.png` | `77 × 84` RGBA，定位 `(210, 150)`；由内置生图局部擦除绿杯后精确羽化 | 拿杯到放杯期间覆盖原台面绿杯，放回后隐藏 |
| 洗手间门板 | `src/assets/layers/restroom-door-leaf.png` | `152 × 305` RGB，沿原图门缝 `(146, 463, 298, 768)` 精准切出 | 左铰链 3D 向内平开（`rotateY(0 → +64deg)`），门内仅见中性阴影凹槽，绝不呈现室内洁具 |
| 五人四态真实透明动作帧（20 张） | `src/assets/motion/{chen,tang,lu,su,xu}-{walk_a,walk_b,walk_back,coffee}.png` | 均由内置生图生成 2×2 原生 8-bit RGBA 精灵表后逐帧紧裁、去杂点并实测脚底锚点（详见 [motionManifest.ts](src/engine/motionManifest.ts)） | 50/50 双步态交替行走、向北真实背影行走、手持同款豆绿杯喝咖啡 |
| 站姿、阴影与对照 | `stand-chen.png`、`shadow-stand-chen.png`、`visitor.png`、`office-ref.png` | 复用 AG01 / 原素材副本（未改原图） | 拿放杯过渡站姿、动态缩放接地阴影、老周入口与原图对照 |

### 静态回退与已知美术局限（按任务卡如实列明）

1. **静态回退机制**：`OfficeStage.vue` 在解析帧表时按 `[当前动作帧 → stand → walk_a → coffee]` 顺序回退；若某一帧缺失也不会报错或出现隐形人。目前五位同事全部 20 张动作帧已补齐。
2. **局部动作细节局限**：
   - `chen / tang / lu` 的 `walk_a` 与 `walk_b` 腿部跨步有清晰交替，但手部摆动幅度差异较温和；运行时配合双峰重心起伏（`bobY` `-6.5px`）、身体微倾（`±1.8°`）与脚底阴影同步缩放（`0.89–1.00`）增强步态辨识度，避免单图僵硬平移。
   - 本轮未单拆独立前景椅背遮挡层，也未另绘“从椅面垂直起身/坐下”的中间过渡帧；同事离座与返座在工位外侧过道起点切换坐姿层与行走层，确保零穿椅背、零双人重影。
   - 摸鱼动作在原坐姿层上叠加轻柔靠背微倾（`-4.5°`）、呼吸微摆与柔和三点气泡提示，未另绘趴桌新图，保持全程不离座且点击工位即时回神。

---

## 4. 三种轻动作、路径防穿桌与推镜设计

1. **仅三种生活动作**：
   - **摸鱼（`slack`）**：仅在座进行（`slack_lean → slack_rest → slack_recover`），绝不离座；点击其工位瞬间打断。
   - **喝咖啡（`coffee`）**：从本人工位过道出口沿直角安全走廊（后排 `y=426`、前排 `y=836`、左侧纵向主廊 `x=436`、咖啡台拐点 `(436, 406)`）走到 `(304, 406)` → 拿杯（台面绿杯消失）→ 喝一口（附淡热气）→ 放回杯子（台面绿杯恢复）→ 原路返回原桌。
   - **去洗手间（`restroom`）**：沿同一主廊走到门外 `(234, 808)` → 门向内平开 → 背影步入门内淡出并合门（门内阶段实景数严格为 `0`，室内不可见）→ 门再开 → 走出关门 → 原路回原桌。
2. **硬不变量**：
   - 主角与当前任务对象受保护不自动离座；全室同时至多 1 人处于活动状态；任意时刻单人实景数恒为 `0`（仅在关闭的洗手间门后）或 `1`，绝不同时出现坐姿与站/走姿。
   - `perspectiveScale(footY)`（`0.905–1.000`）与 `depthZIndex(footY)` 按脚底 `Y` 坐标联动缩放与前后遮挡排序，使后排人物在走廊行走时体型自然衔接后排坐姿，且前排工位始终压住中廊行走人物。
3. **~1 秒可跳推镜与演示接收页**：
   - 以 A 桌 `(41.5%, 61.8%)` 或 B 桌 `(67.2%, 61.8%)` 橙叶屏幕中心为缩放原点，960ms 缓动推进，不穿插正常比例写实立绘；右上角提供「跳过转场」。
   - [ComputerReceiver.vue](src/components/ComputerReceiver.vue) 仅作演示用接收页：以橙叶淡青底色承接视觉连续性，挂载后自动聚焦并显示“光标与输入焦点已就绪”，保留工作草稿，支持返回原桌继续办公室现场。

---

## 5. 验证结果、发现并修复的问题与代表性画面

### 5.1 实测命令与结果（2026-12-13，Windows，Node v24.14.0，Chrome 157.0.8103.79）

| 验证项 | 命令 / 条件 | 实际结果 |
| --- | --- | --- |
| 严格类型检查 | `npx --no-install vue-tsc -p work/antigravity/office-motion/tsconfig.json --noEmit` | **通过**（0 错误） |
| 路径防穿桌、状态机不变量与 45 分钟确定性模拟 | `node --disable-warning=ExperimentalWarning --test work/antigravity/office-motion/tests/motionEngine.test.ts` | **6 / 6 通过**（107.5ms）。覆盖五人全部咖啡/洗手间路线零穿桌、主角/任务对象锁定、同时至多 1 人离座、摸鱼不离座且点座即停、暂停冻结/`active=false` 挂起恢复/`sceneKey` 释放道具、推镜连点/跳过/减少动态/中途切场景单次触发，以及 `45 分钟`（2,700,000ms，步长 100ms）确定性状态机模拟（**非真实计时**，完成 >50 次动作无异常） |
| 离线生产构建 | `npx --no-install vite build --config work/antigravity/office-motion/vite.config.ts` | **通过**（232ms，0 警告，输出 `dist/index.html` + `115.56 kB` IIFE 脚本与本地图片资源） |
| 离线 `file://` Chrome E2E（已拦截一切外网请求） | `npx --no-install playwright test --config work/antigravity/office-motion/playwright.config.ts` | **3 / 3 通过**（总耗时 36.9s，零控制台报错、零 `pageerror`、零图片失败、零横纵溢出） |

#### Chrome 实测覆盖明细

1. **双视口 + 双主角各进出 10 次（6.1s）**：`1920 × 1080` 下陈一航（A 桌）10 轮、唐悦（B 桌）10 轮混合验证完整 ~1s 推镜+在途连点防重、点工位+跳过转场、`reduced` 直达，累计精确触发 20 次 `enter-computer`、接收页焦点就绪且返回原桌无错座；另验 `1366 × 768` 无溢出、屏幕中心与老周入口叠加正确。
2. **三动作全流程 + 过道/咖啡台/门后暂停、挂起、切班、复位（14.4s）**：
   - 摸鱼（许岚）：全过程 `emptySeats = []`，点击工位即刻打断。
   - 过道（唐悦去咖啡）：过道中暂停冻结脚底坐标不动；恢复后进电脑（`active=false`）挂起坐标不变，返回办公室继续走动。
   - 咖啡台（唐悦拿杯喝咖啡 + 陆工完整往返）：确认台面绿杯消失、对话挂起冻结、切班（换 `sceneKey`）立刻释放咖啡杯并回座；随后验证陆工一次完整无打断咖啡往返并归位。
   - 洗手间门后（陆工门后暂停+复位 + 许岚完整往返）：确认开门、步入、关门后 `visibleCounts.lu = 0`；门后暂停再全局复位，门角归 `0`、占用清空且人物回座；随后验证许岚完整无打断洗手间往返，验证推镜中途切班不发过时 `enter-computer`，验证一键安静立刻取消在途行走。
3. **实速 1× 连续在线观察（15.7s，真实墙钟时长 `15.125s`）**：在 `1920 × 1080` 离线页面以 `1×` 真实速率连续运行 **15.1 秒**（`wallMs=15125, uptimeMs=15195`），自动调度自然完成 `all_seated → walk_to_target → coffee_pickup → coffee_sip → coffee_putdown → walk_back` 阶段，全程 `maxVisibleCount = 1`、0 报错。

### 5.2 本轮发现并修复的真实问题记录

| # | 问题现象 | 根因 | 修复与复验 |
| --- | --- | --- | --- |
| 1 | 咖啡路线在 `(362.6, 418.2)` 处切入洗手间墙角 2.2px（单测抓出） | 从主廊顶点 `(436, 426)` 直连咖啡台 `(304, 412)` 形成斜线段，轻微擦过 `restroom-box` 右上角 | 在 [routes.ts](src/engine/routes.ts) 新增直角拐点 `HUB_COFFEE_TURN (436, 406)` 并定咖啡台站位 `(304, 406)`；五人全路线单测零碰撞通过 |
| 2 | 默认 Vite 构建在直接双击 `file://` 打开时因 ES Module CORS 报错 | 浏览器禁止 `file://` 下 `<script type="module">` 跨源加载 | 在 [vite.config.ts](vite.config.ts) 改为 `format: 'iife'` 并用 `offlineFilePlugin` 去除 `type="module"` 与 `crossorigin`；断外网 `file://` 零报错 |
| 3 | 洗手间开门视觉检查发现门顶轻微高出门框外沿 | `rotateY(-angle)` 在 CSS 3D 右手坐标系中令门把手端向镜头外翻（`+Z` 放大） | 在 [OfficeStage.vue](src/components/OfficeStage.vue) 改为 `rotateY(+angle)` 向门洞内平开（`-Z` 透视收缩）并加 `overflow: hidden` 与内开阴影；截图复验门扇严丝合缝留在门框内 |
| 4 | 4× 速检模式下推镜被一同加速至 ~240ms，导致“跳过转场”与中途切班窗口过短 | 渲染循环用 `speedScale` 统一放大了所有 `engine.tick` | 在 [OfficeStage.vue](src/components/OfficeStage.vue) 当 `snapshot.transitioning` 为真时强制按 1× 真实 `rawDt` 推进推镜；复验 4× 速检下中途切班稳定取消且不触发 `enter-computer` |
| 5 | 预览页“任务对象”下拉框 `<option :value="null">` 渲染为文本值导致无法按空串选中 | Vue 在原生 `<select>` 上省略 `null` 的 `value` 属性 | 在 [App.vue](src/App.vue) 改用 `taskTargetRaw` + `<option value="">无锁定</option>`；手动与 E2E 选择正常 |

### 5.3 代表性留存画面

- 全员在座默认态（`1920 × 1080`）：[01-office-seated-1920x1080.png](evidence/01-office-seated-1920x1080.png)
- 许岚在座摸鱼（不离座 + 气泡提示）：[02-slack-in-seat-1920x1080.png](evidence/02-slack-in-seat-1920x1080.png)
- 唐悦离座沿走廊前往咖啡台（B 桌空椅 + 多帧迈步 + 接地阴影）：[03-corridor-walk-coffee-1920x1080.png](evidence/03-corridor-walk-coffee-1920x1080.png)
- 唐悦咖啡台拿杯喝咖啡（台面绿杯消失 + 热气）：[04-coffee-sip-1920x1080.png](evidence/04-coffee-sip-1920x1080.png)
- 陆工洗手间门向内平开（后排左空椅 + 门内仅中性阴影无洁具）：[07-restroom-door-open-1920x1080.png](evidence/07-restroom-door-open-1920x1080.png)
- 唐悦 B 桌 ~1s 推镜中段（对准橙叶屏 + 右上「跳过转场」）：[08-zoom-transition-tang-1920x1080.png](evidence/08-zoom-transition-tang-1920x1080.png)
- 陈一航电脑演示接收页（橙叶淡青承接 + 焦点就绪）：[05-computer-receiver-chen-1920x1080.png](evidence/05-computer-receiver-chen-1920x1080.png)
- `1366 × 768` 视口 + 屏幕中心/走廊路径调试 + 老周独立入口：[06-debug-visitor-1366x768.png](evidence/06-debug-visitor-1366x768.png)

---

## 6. 未实测项（诚实边界）

1. **45 分钟连续真实计时常驻验收：未实测。** 本轮仅执行了 **15.1 秒** 真实墙钟 1× Chrome 连续观察（外加 `motionEngine.test.ts` 中 107ms 完成的 45 分钟确定性状态机模拟）。完整一节课 45 分钟连续真实计时内存/帧率稳定性须在整机集成前或教室现场连续跑满 45 分钟核验。
2. **Edge 158 / Firefox 浏览器兼容性：未实测**（本轮仅在系统 Chrome 157.0.8103.79 实测）。
3. **正式合入主工程 `src/components/Office.vue` 与 `phase3/` 联合流程：未实测**（按任务边界本轮未改动主程序且未读写 `phase3/`）。
4. **真实教室大屏 / 投影仪亮部反差与后排辨认度：未实测。**

---

## 7. 岗位交接摘要（按 `ai/BOARD.md` 格式）

| 填写项 | 说明 |
| --- | --- |
| 基线与范围 | 任务 `AG01B`，基线 `7dcd864` + 0.2.0 工作区 + [AG01](../office-layers/README.md)；唯一输出目录 `work/antigravity/office-motion/`；涉及 PRD P3、P5、R1、R3、R6、R8、R12 及办公室规范 |
| 已核实 | 核对 `AGENTS.md`、`ai/BRIEF.md`、`ai/BOARD.md`、`00_常驻办公室视觉与角色切换规范.md`、`src/components/Office.vue`、`src/office.css`、`src/store/classroom.ts`；确认 `work/antigravity/office-layers/`、`work/antigravity/image-test/chen_yihang_chibi_standing.png` 与主工程原文件零改动 |
| 建议与例外 | 整合人可直接引入 `OfficeStage.vue`（保持 `hero/paused/reduced/active/sceneKey` 五个核心输入与单次 `enter-computer(hero)` 事件）；普通进电脑或打开正式对话仅切 `active=false`，切班/切课/复位更换 `sceneKey`；如合入时希望进一步减小包体，可按需压缩 `motion/*.png` 分辨率或将对照用的 `office-ref.png` 设为开发期可选 |
| 交叉依赖 | 交付给课堂整合人，与另一会话的 `phase3/` 零互相导入、零路径冲突；未改动 `src/`、`docs/`、`ai/`、`AGENTS.md` 及 Git 状态 |
| 验证 | `vue-tsc` 0 错；状态机单测 6/6 通过（含防穿桌与 45 分钟确定性非实时模拟）；`vite build` 0 警告；Chrome 157 断外网 `file://` E2E 3/3 通过（总计 36.9s，含 15.1s 实速 1× 连续观察与 8 张实景截图）；45 分钟连续真实计时常驻、Edge、投影仪与主工程合入标“未实测” |
| 待决定 | 整合入 `src/components/Office.vue` 时由整合人决定：① `taskTarget` 按哪条工单字段自动绑定（如 E09 默认锁定苏瑾/许岚）；② 是否在正式版关闭 `speedScale` 与 `debugOverlay` 入口仅留给开发模式 |
