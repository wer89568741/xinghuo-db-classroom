# AG11 游戏式 Esc 教师控制台与全平台公共系统设置指南

> 维护者：`ui-console`  
> 适用范围：`web/modules/esc-console.js`、`web/styles/esc-console.css`、`web/modules/system-settings.js`、`web/styles/system-settings.css`

---

## 1. 设计目标与严格红线

1. **高品质国漫剧情游戏暂停菜单气质**：
   - 采用全平台统一的「暮蓝晨光·影院叙事风」（对接 `web/styles/tokens.css`），按 `Esc` 或 `Alt+M` 平滑叠浮在当前课堂画面之上，保持原场景可见并优雅压暗与轻微虚化（`backdrop-filter`），无白屏、无黑屏、无整页重载。
   - 教室低配置机房电脑切换为「低配置兼容」或触发 `html.low-perf` 时，自动关闭模糊与重动效，降级为高对比纯深幕。
2. **全平台零学科硬编码**：
   - 公共控制台与系统设置中**严禁**写死任何具体学科、实验软件、课次或表结构。
   - 实验环境面板完全通过当前课程注册的 `envAdapter`（`getConsoleDescriptor` / `getRunModes` / `renderConsolePanel` / `renderSettingsPanel`）动态渲染，绝不出现旧版 A/B/C 路径术语。
3. **零明文密钥与安全重置边界**：
   - AI 问答与语音合成均由本机服务端托管，前端**仅只读展示托管状态**，不提供明文 API Key 输入框，不向 `localStorage` 写入任何密钥。
   - 「重新开始」严格区分**重新开始本课剧情**（保留实验数据与外部备份文件，二次确认）与**重置模拟实验环境**（仅清理模拟临时态，绝不清空真实环境或无确认覆盖正式存档）。

---

## 2. 快捷键分层与控场联动

由 `core/shortcut-manager.js` 统一调度，控制台严格遵守以下分层约定：

| 快捷键 | 行为说明 | 与控制台关系 |
| --- | --- | --- |
| `Esc` | 优先关闭当前内部弹窗、右键菜单、下拉层或过肩转场；无内部弹层时呼出/收起 Esc 教师控制台 | 控制台打开时按 `Esc` 安全收起并返回课堂 |
| `Alt + M` | 无论内部是否有弹层，直接呼出/收起 Esc 教师控制台 | 直接调用 `console.toggle()` |
| `F7` | 安静模式：静音角色语音并暂停主动弹窗打扰，不阻断正常操作 | 控制台「角色与互动」开关与底部状态条实时同步 |
| `F8` | 完全定格：冻结剧情/动画/时间线/交互，不自动弹菜单，不改变 F7 | F8 定格期间打开并关闭控制台，仍保持定格状态 |

---

## 3. 游戏式 Esc 教师控制台接口（`esc-console.js`）

### 3.1 导出签名

```js
import { mountEscConsole } from '/modules/esc-console.js';

const escConsole = mountEscConsole(containerEl, ctx);
// 返回控制器：
// { open(section?), close(), toggle(), isOpen(), setSection(id), update(partialCtx), destroy() }
```

### 3.2 一级主菜单（精简 7 项）

1. **继续授课 (`resume`)**：默认高亮主按钮，点击或按 `Esc` 收起菜单恢复授课；未展开二级面板时右侧展示当前主角定稿立绘、星火数科徽标与当前阶段概览。
2. **教学进度 (`progress`)**：读取 `ctx.getChapters()`，每个阶段展示剧情名称、教学任务、缩略图/序号徽标与当前所处状态；跳转前常驻并二次确认提示：**「跳转仅切换剧情节点，不会伪造已完成实验结果或修改真实数据。」**
3. **角色与互动 (`interaction`)**：双主角视角切换（如有）、角色主动互动开关（联动 F7）、字幕快捷开关、AI 服务只读状态卡。
4. **实验环境 (`environment`)**：完全由 `ctx.envAdapter` / `ctx.getEnvInfo()` 驱动，展示实际运行方式、诚实连接状态与适配器允许的操作入口。
5. **声音与画面 (`av`)**：主音量、人物对白、环境音效、字幕开关、画面质量、显示缩放、整平台全屏（带浏览器受限时按 `F11` 的优雅回退提示）以及跳转完整系统设置入口。
6. **重新开始 (`restart`)**：严格拆分「重新开始本课剧情」与「重置模拟实验环境」，均需显式二次确认。
7. **返回课程大厅 (`exit`)**：自动保存当前独立存档（预演不污染正式存档），提供「保存并返回启动页」与「保存并返回课程大厅」。

### 3.3 `ctx` 上下文字段约定

| 字段 / 回调 | 类型 | 说明 |
| --- | --- | --- |
| `course` / `getCourseInfo()` | `Object \| Function` | `{ title }` 当前课程元数据 |
| `episode` / `getEpisodeInfo()` | `Object \| Function` | `{ id, code, title }` 当前课时元数据 |
| `isRehearsal` | `boolean \| Function` | 是否处于课堂预演模式（顶部与退出区明确提示） |
| `chapters` / `getChapters()` | `Array \| Function` | `[{ id, index, title, task, thumbnail, status }]` |
| `currentStageIndex` / `getCurrentStageIndex()` | `number \| Function` | 当前所处阶段索引 |
| `heroes` / `getHeroes()` | `Array \| Function` | `[{ id, name, role, portrait, avatar }]` |
| `activeHeroId` / `getActiveHeroId()` | `string \| Function` | 当前激活主角 ID |
| `envAdapter` / `getEnvInfo()` | `Object \| Function` | 当前课程环境适配器或状态描述对象 |
| `prefs` / `getPrefs()` | `Object \| Function` | 平台偏好（与 `core/storage.js` `DEFAULT_PREFS` 字段一致） |
| `updatePrefs(patch, next)` | `Function` | 持久化并广播偏好变更 |
| `getRuntimeFlags()` | `Function` | 返回 `{ quiet, paused, elapsedSeconds }` |
| `getAiStatus()` | `Function` | 返回只读 `{ configured, modeLabel, detail }` |
| `jumpToStage(stage, idx)` | `Function` | 切换剧情阶段 |
| `switchHero(heroId)` | `Function` | 切换当前主角 |
| `setQuietMode(bool)` / `toggleQuietMode()` | `Function` | 联动 F7 安静模式 |
| `restartStory()` | `Function` | 仅重开本课剧情 |
| `resetSimulatedEnv()` | `Function` | 仅重置模拟实验环境 |
| `saveBeforeExit()` / `exitToLaunch()` / `exitToHall()` | `Function` | 安全保存与退出 |
| `openSystemSettings()` | `Function` | 打开全平台系统设置 |
| `playSfx(type)` | `Function` | 触发克制微音效（`hover`/`click`/`open`/`close`） |

---

## 4. 全平台公共系统设置接口（`system-settings.js`）

### 4.1 导出签名

```js
import { mountSystemSettings } from '/modules/system-settings.js';

const settings = mountSystemSettings(containerEl, ctx);
// 返回控制器：
// { setGroup(groupId), refresh(partialCtx), destroy() }
```

### 4.2 五大分组与能力清单

1. **常规设置 (`general`)**：整平台全屏（带 F11 回退提示）、界面全局缩放（`100% / 115% / 125%`）、鼠标点击高亮、强光投影高对比模式、**投影可读性测试（内嵌教室后排 8 米模拟对比预览卡片）**。
2. **声音与画面 (`av`)**：主音量 / 角色对白音量 / 环境音效音量、字幕开关、字幕字号（`sm/md/lg/xl`）、代码字号（`14–20px`）、结果字号（`13–18px`）、画面质量（`high/standard/low`）、动画效果开关。
3. **AI 与语音 (`ai-voice`)**：只读展示本机服务端托管状态（严禁明文密钥输入）、百炼在线语音合成诚实标注「离线模式/待接入」、**离线语音试听**（复用 `/assets/e24/voice/chenStart.wav`、`tangCall.wav`、`suStart.wav`）。
4. **实验环境 (`environment`)**：完全由课程环境适配器渲染，支持只读环境检测按钮（`ctx.runEnvCheck`）。
5. **高级设置 (`advanced`)**：存档空间只读概览、仅清理预演存档（二次确认，绝不动正式存档）、恢复默认 UI/音量偏好（二次确认，绝不动存档）、快捷键分层速查。

---

## 5. 自检清单

- 静态零硬编码核查：`esc-console.js` 与 `system-settings.js` 均未硬编码具体学科名称、数据库引擎或 A/B/C 路径术语。
- 语法校验：使用 `node --check` 校验两个 ESM 模块无语法错误。
- 多分辨率与低配适配：支持 `2560×1440`、`1920×1080`、`1366×768`、`1024×768` 及 `125%/150%` 缩放；`html.low-perf` 下无 `backdrop-filter` 与过渡动画。
