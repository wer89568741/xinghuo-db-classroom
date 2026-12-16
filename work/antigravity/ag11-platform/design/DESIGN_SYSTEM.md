# 星火数科全平台公共界面 · 视觉设计系统（DESIGN_SYSTEM）

> 版本：v1.0（AG11 全平台统一基线）  
> 维护者：art-design  
> 落盘样式表：
> - 令牌层：[tokens.css](../web/styles/tokens.css)
> - 基础与组件层：[base.css](../web/styles/base.css)
> - 克制动效层：[animations.css](../web/styles/animations.css)

---

## 1. 设计理念与平台通用性原则

星火数科交互式教学平台服务于**多学科剧情交互课程**（首期承载《数据库原理与应用》24 课，并预留 Python 及未来课程扩展）。因此设计系统坚持三条底层铁律：

1. **零学科硬编码**：所有样式类名与令牌以 `ag-` / `--ag-` 为统一命名空间，不包含任何具体课程、数据库或特定课次名称。
2. **复杂留给开发者，简单留给老师**：视觉层级一眼分辨主次——每个核心页面仅允许 1 个琥珀金主行动按钮（`.ag-btn-primary` 或 `.ag-menu-item.is-primary`），其余功能以克制次级态承载。
3. **电影构图 + 教室投影友好**：全站底色固定为深暮靛蓝 `#0D1826` / `#122234`，杜绝切页白闪与黑块；正文基线 `17px` 起步并支持 `--ui-scale` 全局无级缩放。

---

## 2. 色彩系统（Color Palette）

| 令牌名 | 色值 | 语义用途 | 教室投影对比要求 |
|---|---|---|---|
| `--ag-bg-deep` | `#0d1826` | HTML/Body 底层防白闪画布 | 暗部沉稳不发死黑 |
| `--ag-bg-canvas` | `#122234` | 平台主界面底色 | 与主文字对比度 `>= 13.8:1` |
| `--ag-surface-glass` | `rgba(16, 31, 49, 0.76)` | 标准毛玻璃卡片与主菜单 | 低配模式下自动降级为 `#142538` |
| `--ag-surface-glass-strong` | `rgba(13, 25, 40, 0.88)` | Esc 教师控制台与弹窗 | 低配模式下自动降级为 `#0f1d2d` |
| `--ag-surface-paper` | `#faf6ee` | 教案/讲义长文阅读纸面 | 配 `--ag-ink-on-paper` (`#162638`) |
| `--ag-accent-amber` | `#f5a64a` | 湘江晨光主强调色（占比 <= 12%） | 主按钮配深墨蓝字 `#111f30`（对比度 `>= 8.6:1`） |
| `--ag-accent-teal` | `#1fa688` | 就绪 / 通过 / 模拟环境安全绿 | 须配 `✓` 图标与中文说明 |
| `--ag-accent-blue` | `#4a8cd4` | 学科标签 / 章节大纲辅助色 | 严禁大面积荧光科技蓝 |
| `--ag-status-danger` | `#ef6363` | 退出确认 / 异常警告 | 仅用于危险操作或故障提示 |
| `--ag-text-primary` | `#faf6ee` | 标题与主正文（暖象牙白） | 缓解长时间暗教室盯屏疲劳 |
| `--ag-text-secondary` | `#d2deeb` | 次级描述与列表说明 | 对比度 `>= 10.2:1` |
| `--ag-text-muted` | `#93a8bf` | 元数据、快捷键、弱提示 | 仅用于非关键辅助信息 |

---

## 3. 排版与投影缩放规范（Typography & Scaling）

- **字体栈**：`HarmonyOS Sans SC`, `MiSans`, `PingFang SC`, `Microsoft YaHei UI`, `Noto Sans SC`, `sans-serif`（零外部网络字体依赖，离线机房开箱即用）。
- **动态缩放契约**：
  - `--ui-scale`（默认 `1`，系统设置支持 `0.9` / `1.0` / `1.15` / `1.25` 四档）。
  - `--subtitle-size`（默认 `1.25rem`，系统设置支持 `1.0rem` / `1.25rem` / `1.5rem` 三档）。
- **字阶规范**（随 `--ui-scale` 等比联动）：
  - `.ag-title-hero`：`48px`（`1366px` 屏自动收敛至 `40px`，`1024px` 屏收敛至 `34px`）
  - `.ag-title-xl`：`34px`（页面/控制台大标题）
  - `.ag-title-lg`：`24px`（卡片组区块标题）
  - `.ag-title-md`：`19px`（启动页主菜单项、课程卡标题）
  - `.ag-body`：`17px`（标准正文，行高 `1.72`）
  - `.ag-caption`：`15px`（辅助说明）
  - `.ag-eyebrow` / `.ag-badge`：`13px`（眉标与状态徽章，禁止低于 `12px`）

---

## 4. 核心公共组件契约（各模块共用）

| 模块 | 推荐组合类名 | 视觉要点 |
|---|---|---|
| **课程大厅 (`ui-hall`)** | `.ag-screen` + `.ag-topbar` + `.ag-card.ag-card-interactive` + `.ag-badge` | 顶部简洁品牌栏；正式课程使用宽幅封面图卡，规划中课程使用低饱和灰态 + `.ag-badge-muted` 明确标识“规划中” |
| **课程启动页 (`ui-launch`)** | `.ag-screen` + `.ag-vignette-left` + `.ag-warm-sunlight` + `.ag-menu-list` / `.ag-menu-item` + `.ag-portrait-frame` | 左侧严格 5 入口（`开始授课` 带 `.is-primary`），右侧展示当课合规主角定稿立绘，严禁杂乱参数面板 |
| **教学准备 (`ui-prep`)** | `.ag-glass` + `.ag-card.ag-card-interactive` + `.ag-paper-card` + `.ag-badge-teal` | 严格 4 入口（教学资料 / 学生资料 / 环境检测 / 课堂预演）；长文资料用 `.ag-paper-card`，严禁出现 ABC 路径术语 |
| **Esc 教师控制台 (`ui-console`)** | `.ag-backdrop` + `.ag-glass-strong` + `.ag-btn-primary` + `.ag-kbd` | `z-index` 使用 `--ag-z-console (100)`；主按钮为「继续上课（Esc）」，快捷键区展示 `Esc / F7 / F8 / Alt+M` |
| **运行时浮层 (`runtime-bridge`)** | `.ag-subtitle-bar` + `.ag-toast` + `.ag-badge-amber` | F7 安静与 F8 定格浮层使用 `--ag-z-overlay (120)`，半透克制不遮挡核心代码区 |

---

## 5. 人物防变形、防裁头与分场铁律

1. **容器约束**：所有成年国漫立绘（`900×1200` / 3:4）必须放入 `.ag-portrait-frame` 或等效 `aspect-ratio: 3 / 4` 容器，强制 `object-fit: cover; object-position: center 12%`（或 `center 15%`），严禁拉伸变形、严禁裁切人物头顶与五官。
2. **双比例分场**：常驻办公室保持 Q 版手办体系；平台公共界面（启动页、Esc 控制台、人物介绍卡）统一使用定稿成年国漫立绘，严禁在同一卡片内混排 Q 版与写实立绘。
3. **E24 专项红线**：第 24 课《陆工今天休假》启动页与课堂画面中**严禁出现陆工本人立绘、头像或剪影**。

---

## 6. 克制动效与机房低配降级（Low-Perf & High-Contrast）

- **动效边界**：仅允许页面入场淡入上浮（`240–420ms`）、按钮轻按压（`scale(0.98)`）、菜单项右移（`translateX(6px)`）与背景极慢镜头呼吸（`24s`）。严禁粒子雨、霓虹扫光、剧烈弹跳。
- **低配兼容模式（`html.low-perf`）**：
  - 彻底关闭所有 `backdrop-filter`（防老旧核显 GPU 合成掉帧）；
  - 所有玻璃面切换为高对比实色基底；
  - 所有 CSS 动画与 `will-change` 清零。
- **强光投影模式（`html.high-contrast`）**：
  - 加深背景对比度至 `#0A1421`，主文字提升至纯白 `#FFFFFF`，边框不透明度提高至 `0.38`，适应白天未拉窗帘教室。
