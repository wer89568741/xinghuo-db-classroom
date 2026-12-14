# AG04 · 唐悦 B 桌转场与六人定妆序章独立模块

本目录保留独立开发与验收入口。主程序和两课 Demo 会引用这里的人物素材、唐悦转场等源码。

## 离线预览入口

全新检出后先按 [根目录说明](../../../README.md) 安装依赖，再从仓库根目录运行 `npx --no-install vite build --config work/antigravity/ag04/vite.config.ts` 生成此模块的 `dist/`。主应用的构建不会生成这个目录。

1. **直接双击离线打开**：`work/antigravity/ag04/dist/index.html`（已通过 `offlineFilePlugin` 转为 classic deferred IIFE，支持 `file://` 双击离线运行，需保留同级 `dist/assets/` 目录）。
2. **本地静态预览服务器**：
   ```powershell
   & ".\node_modules\.bin\vite.cmd" preview --config work/antigravity/ag04/vite.config.ts
   ```
3. **开发模式**：
   ```powershell
   & ".\node_modules\.bin\vite.cmd" --config work/antigravity/ag04/vite.config.ts
   ```

### 预览操作说明

- **唐悦 B 桌转场**：按 `1` / `2` / `3` 切换 `首次进入 (1.3s)`、`日常快切 (0.6s)`、`剧情分镜 (0.9s)`；点击唐悦名牌、B 桌屏幕、`进入 B 桌电脑` 或按 `Space` 进入；转场中按 `Esc` 或点 `跳过` 立即落位；落位后可点开 E01 纸单附件、圈选证据并填写草稿；按 `Esc` 或点 `返回办公室` 返回（`0.46s`），连续进出 10 次保持桌面组件实例与状态连续。
- **序章与选角**：支持 `A 班` / `B 班` 独立切换、暂停、静音、减少动态、双主角预览与教师二次确认、跳过序章直进纸单、重看模式（不重置既有进度）。每幕按剧情出场 2–3 人，逐句切换说话人明暗与视线。
- **E01 人物对话**：展示陆工带教对话（选角不改变补发归属：始终由陈一航提出“五减三，补两箱”，唐悦反问“是同一单吗？”）及三种判断追问（含老周到访立绘，不提前揭开 E02）。

## 可接入组件接口与接入说明

统一导出入口见 [src/index.ts](src/index.ts)，所有组件样式均使用 `<style scoped>`，不污染宿主全局样式。

### 1. `TangCut.vue`（[src/TangCut.vue](src/TangCut.vue)）

组件**只负责逐帧绘制**，不自行换课、存档、计时或发声。

- **Props**：
  - `mode: 'first' | 'daily' | 'comic'`
  - `phase: 'office' | 'entering' | 'desktop' | 'returning'`
  - `elapsed: number`（本阶段毫秒数，由宿主 `requestAnimationFrame` 驱动）
  - `width: number`（舞台 CSS 像素宽）
  - `height: number`（舞台 CSS 像素高）
- **Slots**：
  - `#office`：宿主办公室组件（通过 `v-show` / `:inert` 始终保留同一实例）
  - `#desktop`：宿主真实桌面组件（始终保留同一实例）
- **时间常量与音效约定**：
  - 从 [src/tangSequence.ts](src/tangSequence.ts) 导入 `lengthMs`（`first: 1300, daily: 600, comic: 900`）、`backMs`（`460`）、`povAt`、`clickAt`。
  - 如需唐悦专属程序音效，宿主在触发进入/返回时调用 [src/tangFoley.ts](src/tangFoley.ts) 的 `tangFoley(mode | 'back', audioCtx.sampleRate)` 生成单声道 `Float32Array` PCM；静音或减少动态时跳过播放，慢放时同步设置 `source.playbackRate.value = 0.4`。

### 2. `PrologueStage.vue`（[src/PrologueStage.vue](src/PrologueStage.vue)）

与 AG02 `phase3/src/components/PrologueStage.vue` **Props 与 Emits 100% 兼容**，可直接替换接入：

- **Props**：`classId`, `hero`, `beatIndex`, `prologueCompleted`, `hasProgress`, `paused`, `muted`, `reduced`
- **Emits**：`update:beatIndex`, `confirm-hero`, `complete-prologue`, `skip-to-paper`, `return-to-office`
- **特性**：使用六人定妆竖版立绘与方形头像，按幕出场 2–3 人（不强行六人同场），自动按左右站位对齐视线朝向，逐句切换说话人高亮与听众压暗，底部高对比度大字字幕适配后排辨认。

### 3. `CharacterAvatar.vue`（[src/CharacterAvatar.vue](src/CharacterAvatar.vue)）

与 AG02 `phase3/src/components/CharacterAvatar.vue` 接口兼容：

- **Props**：`who: 'chen' | 'tang' | 'su' | 'lu' | 'xu' | 'zhou'`, `size?: 'sm' | 'md' | 'lg'`（默认 `'md'`）

## 验证命令

```powershell
# 1. 类型检查
& ".\node_modules\.bin\vue-tsc.cmd" -p work/antigravity/ag04/tsconfig.json --noEmit

# 2. 离线构建
& ".\node_modules\.bin\vite.cmd" build --config work/antigravity/ag04/vite.config.ts

# 3. 单元测试（时间曲线、显示器对齐与程序音效）
node --disable-warning=ExperimentalWarning --test work/antigravity/ag04/tests/unit.test.ts

# 4. Chrome & Edge 双分辨率离线端到端验证（file:// 断外网）
$env:CLASSROOM_BROWSER = 'chrome'; node work/antigravity/ag04/tests/e2e.mjs
$env:CLASSROOM_BROWSER = 'msedge'; $env:AG04_SHOTS = '0'; node work/antigravity/ag04/tests/e2e.mjs
```

代表性验收截图见 [evidence/](evidence/)（8 张，覆盖 1920×1080 与 1366×768）。素材来源与授权见 [ART.md](ART.md)。
