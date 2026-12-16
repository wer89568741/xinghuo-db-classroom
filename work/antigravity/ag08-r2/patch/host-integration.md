# AG08-R2 宿主接入与最小差异说明（交 Codex 核对后合入）

> **原则**：AG08-R2 候选版完全兼容现有 `public/e24/cinema.js` 与 `window.Shoulder24` 契约（`play` / `sync` / `preload` / `skip` / `cancel`，`onDone` 严格仅触发一次）。**无需修改 `public/e24/index.html`、`cinema.js`、`cinema.css`、`desktop.js`、`living/` 或任何业务逻辑代码。**

---

## 1. 零宿主改动的直接替换清单

确认验收通过后，只需将 `work/antigravity/ag08-r2/dist/shoulder/` 下的 9 个产物覆盖至 `public/e24/shoulder/`（同时将 `work/antigravity/ag06/integration/shoulder/build.mjs` 指向 AG08-R2 构建入口即可）：

| 目标路径（`public/e24/shoulder/`） | 来源（`work/antigravity/ag08-r2/dist/shoulder/`） | 说明 |
| --- | --- | --- |
| `host.js` | `host.js`（52.00 kB IIFE 离线包） | 三刚体独立合成、Porter-Duff 无灰边叠化、OTS 3D 透视轨匹接 POV、`office.jpg` 浅绿占位彻底遮蔽、`<textarea>`/滚动位置保真克隆 |
| `chen-ots-plate.png` | `chen-ots-plate.png` | 重新去绿边消色溢（`mintResiduePixels = 0`） |
| `tang-ots-plate.png` | `tang-ots-plate.png` | 重新去绿边消色溢（`mintResiduePixels = 0`） |
| `chen-pov-plate.png` | `chen-pov-plate.png` | 重新去绿边消色溢（`mintResiduePixels = 0`） |
| `tang-pov-plate.png` | `tang-pov-plate.png` | 重新去绿边消色溢（`mintResiduePixels = 0`） |
| `chen-pov-hand.png` | `chen-pov-hand.png` | 鼠标锁定右手（原定稿） |
| `tang-pov-hand.png` | `tang-pov-hand.png` | 鼠标锁定右手（原定稿） |
| `chen-shoulder-fg.png` | `chen-shoulder-fg.png` | 近景下肩擦镜前景（原定稿） |
| `tang-shoulder-fg.png` | `tang-shoulder-fg.png` | 近景下肩擦镜前景（原定稿） |

## 2. 可选最小构建脚本补丁（`work/antigravity/ag06/integration/shoulder/build.mjs`）

若正式打包流继续由 `ag06/integration/shoulder/build.mjs` 驱动，仅需以下最小变更（不改动正式课件运行文件）：

```diff
- const plates = path.resolve(root, '../../../ag08-transition/src/assets/processed')
+ const plates = path.resolve(root, '../../../ag08-r2/src/assets')
...
- rollupOptions:{input:path.join(root,'host.js'), output:{format:'iife',entryFileNames:'host.js'}}
+ rollupOptions:{input:path.resolve(root,'../../../ag08-r2/src/host-r2.js'), output:{format:'iife',entryFileNames:'host.js'}}
```

## 3. 宿主契约兼容性核对

- `window.Shoulder24.play(container, { hero, route, desktop, quiet, paused, onDone })`：完全保留；`route: 'quick'` 自动归一至 `daily`；`onDone` 受 `doneFired` 保护严格仅触发 1 次；`cancel()` 绝不触发 `onDone`。
- `window.Shoulder24.sync({ quiet, paused })`：`F8` 冻结精确时钟与拟音且恢复不跳帧，`F7` 静音不中断镜头运动。
- `window.Shoulder24.preload(hero)`：提前解码全部 4 张 R2 透明底板 + 办公室资源，返回 `Promise<boolean>`。
- `window.Shoulder24.skip()` / `cancel()`：兼容 `cinema.js` 的 `Esc` 跳过与 `Alt+1..9` 跳幕取消。
- 兼容性校验：`data-testid="ag08-stage"`、`data-hero`、`data-route`、`data-shot`、`data-testid="layer-live-desktop"` 均完整保留，完全通过现有 `ag06/integration/shoulder/check.mjs` 与 `ag06/tests/cinema.mjs` 断言。
