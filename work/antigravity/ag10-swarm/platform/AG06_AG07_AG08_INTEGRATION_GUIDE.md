# AG06 / AG07 / AG08 模块对接与集成指南（诚实状态声明）

> **重要状态声明（严禁误导）**：  
> 截至 AG10 候选版本，**AG06（第 24 课虚拟办公桌面与网页 SSMS）、AG07（2.5 头身 Q 版动态办公室 `LivingOfficeCanvas`）与 AG08（双主角电影级过肩推镜转场 `CinematicTransitionStage`）均保持为独立交付的可运行演示产物，尚未正式合入 AG10 全学期预览平台主干代码**。  
> 本指南定义三者在统一平台（`platform/platform-contracts.mjs`）下的接口适配契约、边界分工与后续正式合入验收标准；AG10 不修改三者源码目录。

---

## 1. 三大独立模块现状盘点

| 模块 | 所在独立目录（AG10 只读） | 当前状态 | 核心导出/入口 | 与 AG10 的关系 |
| --- | --- | --- | --- | --- |
| **AG06** | `public/e24/`、`work/antigravity/ag06/` | 独立交付（E24 四表 + 网页 SSMS + 本机实训） | `Platform24`、`Explorer24`、`Studio`、`server.mjs` | AG10 平台架构继承其 `snapshot/restore` 三域分区与插件注册思想；E24 教学口径严格对齐其四表 `XiangNong_Lab` |
| **AG07** | `work/antigravity/ag07-living-office/` | 独立可运行演示（Vue3 + Canvas 2688×1512） | `LivingOfficeCanvas.vue`、`OfficeCourseConfig`、`StoryDirective` | 未来作为统一平台的“办公室日常视图层”接入；AG10 不重复造 Q 版办公室轮子 |
| **AG08** | `work/antigravity/ag08-transition/` | 独立可运行演示（Vue3 + 9 层 Z 序透视转场） | `CinematicTransitionStage.vue`、`TransitionBridgeAPI`、`window.__AG08_BRIDGE__` | 未来作为“办公室 ↔ 虚拟电脑桌面”之间的无缝推镜转场层接入，承载 `#desktop` 常驻插槽 |

---

## 2. AG06（虚拟桌面与网页 SSMS）接口适配

AG06 位于 `public/e24/platform.js` 的 `Platform24` 与 AG10 `platform/platform-contracts.mjs` 一一映射如下：

| AG06 接口（`Platform24`） | AG10 统一平台契约（`host`） | 正式合入时的适配动作 |
| --- | --- | --- |
| `Platform24.apps.add(app)` | `host.software.register(descriptor)` | 将 `studio.js` 注册进 `ssms` 扩展槽，`accepts: ['.sql', '.bak', '.trn']` |
| `Platform24.registerLab('sqlserver', adapter)` | `host.labs.registerAdapter('sqlserver', adapter)` | 保留 `simulation` 与 `local` 双模式；仅在教师机显式授权后开启 `allowRealSqlServer: true` |
| `Platform24.snapshot` / `restore`（`schema:4`） | `host.records.createSnapshot` / `load`（`schema:5`） | 编写 `v4 -> v5` 迁移器，保留 `story`/`practice`/`view` 三域结构 |
| `Explorer24.configure(files)` | `host.resources.filterForView` | 统一由 `course-loader.mjs` 按课次提供白名单文件，学生视图自动剔除 `08`/`99` 与教师指南 |

---

## 3. AG07（动态办公室 `LivingOfficeCanvas`）接口适配

正式合入时，AG07 作为平台主舞台的 `office` 视图挂载，严禁直接读取数据库脚本或业务逻辑，仅通过 props / API 接收平台指令：

1. **课次与在岗配置注入（`OfficeCourseConfig`）**：
   - 平台从 `host.roles.isRolePresentInOffice(episodeId, roleId)` 计算在岗表传入 AG07。
   - **E24 强约束**：传入 `lesson: 'e24'` 与 `absentRoles: ['lu']`，确保陆工工位仅留空位、交接便签与保温杯（符合 E24 陆工休假、仅结尾电话口径）。
2. **双主角视角与显示器点击**：
   - `host.bus.on('roles:hero-changed')` 同步聚焦陈一航（A座）或唐悦（B座）。
   - 点击主角显示器时，触发 AG07 暂停回调并向 AG08 发出 `enterDesktop(hero)` 请求。
3. **教师控场联动（F7 / F8）**：
   - `host.bus.on('teacher:quiet-changed')` → 同步 AG07 静音状态（不停止人物走动）。
   - `host.bus.on('teacher:pause-changed')` → 同步 AG07 `F8` 暂停（定格画面且恢复时不补跳时间差）。

---

## 4. AG08（电影级过肩推镜 `CinematicTransitionStage`）接口适配

正式合入时，AG08 作为外层转场容器，同时包裹 AG07（背景办公室层）与 AG06/AG10（`#desktop` 常驻实时桌面插槽）：

```text
CinematicTransitionStage（AG08 9层舞台）
├── slot="office"  ←── AG07 LivingOfficeCanvas（Q 版动态办公室）
└── slot="desktop" ←── AG06 / AG10 Win11 虚拟桌面（常驻 DOM，切回办公室零状态丢失）
```

1. **桥接调用**：通过 `window.__AG08_BRIDGE__` 对接 `playRoute(hero, routeType)`（`first-enter` / `quick-enter` / `major-story` / `exit-to-office`）。
2. **状态零丢失验收标准**：从虚拟桌面切回办公室再切回桌面，已打开的 SQL 脚本草稿、互动计算器输入与窗口位置 100% 保留。
3. **低配机房降级**：检测核显掉帧或教师勾选“低配流畅模式”时，向 AG08 传入 `lowPerfMode: true`。

---

## 5. 正式合入前的前置验收清单（待后续独立整合阶段执行）

- [ ] 确认主工程构建管线统一（Vue3 编译产物与原生 ESM 模块共存策略）。
- [ ] 完成 `AG07 → AG08 → AG06/AG10 桌面` 三层联调，并通过 1920×1080 / 1366×768 / 1024×768 离线 E2E 零报错验证。
- [ ] 验证 F7 安静与 F8 暂停在三层叠加时的严格分离（F7 不冻动画，F8 冻结全部层且恢复零补跳）。
- [ ] 验证 E24 全链路中陆工在办公室、过肩镜头、开场画面中均不出现本人/立绘/对白。
