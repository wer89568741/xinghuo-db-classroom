# AG02 · 第三阶段候选模块｜双主角序章、选角与 E01 第一张工单

- **任务卡**：[AG02.md](../AG02.md)
- **基线**：`main` 分支 `7dcd864`（`ready-for-agents-v1`）叠加本地 0.2.0 工作区
- **覆盖范围**：E01《差一分钟》· T01 · K001–K002；PRD v1.3 P2.4、P3、P5、P10（R1–R3、R6、R12 相关部分）
- **交付边界**：全部源码、离线构建产物、测试、临时输出与截图均限定于 `work/antigravity/phase3/`，未修改主程序、0.2.0 课包、共享文档、依赖或 Git 状态，不访问主程序存档、外部原稿或密钥。

## 1. 离线预览入口与启动方式

构建后的离线静态包位于 `dist/index.html`（已内联/相对路径打包全部样式、脚本与图片素材，运行时零外网请求）。

### 启动离线构建版（推荐）

在仓库根目录 `D:\DATA_BASE` 执行任一命令（均仅监听 `127.0.0.1`）：

```powershell
# 方式 A：零依赖 Node 静态服务（直接提供已构建的 dist/）
node work/antigravity/phase3/tests/server.mjs 4173
# 浏览器打开 http://127.0.0.1:4173/

# 方式 B：使用项目已有 Vite 预览已构建产物
npx vite preview --config work/antigravity/phase3/vite.config.ts --host 127.0.0.1 --port 4173
```

### 开发模式与重新构建

```powershell
# 启动开发服务器（仅本地）
npx vite --config work/antigravity/phase3/vite.config.ts

# 类型检查与离线打包
npx vue-tsc --project work/antigravity/phase3/tsconfig.json --noEmit
npx vite build --config work/antigravity/phase3/vite.config.ts
```

> 注：由于现代浏览器对本地 `file://` 协议下的 ES Module 存在 CORS 限制，离线查看请通过上方本地回环地址 `http://127.0.0.1:4173/` 打开，无需外网连接。

## 2. 文件清单

| 路径 | 职责说明 |
| --- | --- |
| [index.html](index.html) / [vite.config.ts](vite.config.ts) / [tsconfig.json](tsconfig.json) / [playwright.config.ts](playwright.config.ts) | 独立于主工程的构建、类型检查与端到端测试配置，构建与测试输出全部收束在本目录内 |
| [src/data/e01.ts](src/data/e01.ts) | 纯 TypeScript 领域数据与状态逻辑：角色映射、序章 6 幕双路线脚本、陆工带教对话、两张原始纸单与可圈选证据、三种判断追问（无 E02 剧透）、K001–K002 目标与环境核对栏、完整/未完成交接判定、防重复提交指纹及文本导出 |
| [src/components/FirstLessonModule.vue](src/components/FirstLessonModule.vue) | **可接入主程序的顶层入口组件**：编排序章、常驻 `OfficeStage` 插槽与主角电脑工单 01，仅通过 Props/Emits/Slot 与宿主通信 |
| [src/components/StaticOfficeStage.vue](src/components/StaticOfficeStage.vue) | `OfficeStage` 静态回退实现：使用现有静态 [office.png](../../../src/assets/office.png) 与可点主角屏幕，严格实现 `OfficeStage` 接口约定 |
| [src/components/PrologueStage.vue](src/components/PrologueStage.vue) | 正常比例现代都市国漫序章：通勤相遇、无倒计时定格预览与教师二次确认选角、双路线接续、玻璃门「推」、前台领工牌、许岚派发实体纸单、跳过直进纸单与不重置进度的重看 |
| [src/components/E01Desktop.vue](src/components/E01Desktop.vue) | 主角电脑桌面与工单 01 工作区：橙叶壁纸风格、邻座首条私信、对折同单附件展开、并排两张纸单圈选证据、三种判断与补查、事实/假设/待补字段、三问整理、许岚蓝文件夹交接（含未完成收课与防重）及教师手动触发的陆工带教对话 |
| [src/components/CourseEnvChecklist.vue](src/components/CourseEnvChecklist.vue) | K001 课程交付目标（V1.0–V4.0 全学期路线）与 K002 连接环境核对栏（初始全项「待验」、无真实数据库连接、不评分、疑似凭据提醒与一键清空） |
| [src/components/CharacterAvatar.vue](src/components/CharacterAvatar.vue) | 复用现有 [team.png](../../../src/assets/team.png) 角色立绘裁切，仅用于剧情、选角、对话与交接卡片（常驻 Q 版办公室不出现正常比例立绘） |
| [src/components/index.ts](src/components/index.ts) | 可接入组件与类型统一导出入口 |
| [src/preview/hostStore.ts](src/preview/hostStore.ts) / [src/preview/PreviewHost.vue](src/preview/PreviewHost.vue) / [src/main.ts](src/main.ts) | 离线预览模拟宿主（内置 A/B/C/D 四个虚构班级、独立隔离状态、暂停/静音/减少动态、宿主事件日志及 E09/E10/E12/E17 交还宿主占位页） |
| [src/styles/phase3.css](src/styles/phase3.css) | 沿用主程序色彩与排版口径的独立样式表，适配 `1280×720` 与 `1920×1080` 及减少动态效果 |
| [tests/e01.test.ts](tests/e01.test.ts) / [tests/preview.spec.ts](tests/preview.spec.ts) / [tests/server.mjs](tests/server.mjs) | 单元测试、Playwright 断外网端到端测试及静态预览脚本 |
| `dist/` | 离线构建产物（`dist/index.html` 与 `dist/assets/`） |
| `screenshots/` | 7 张代表性界面验收截图（`01` 至 `07`） |

## 3. 组件接口与 `OfficeStage` 衔接约定

### 3.1 `FirstLessonModule.vue`（对外主组件）

**Props**

| 属性名 | 类型 | 说明 |
| --- | --- | --- |
| `classId` | `string` | 当前教学班标识（切换班级时自动关闭瞬态弹窗并刷新 `OfficeStage` 的 `sceneKey`） |
| `classLabel?` | `string` | 展示用班名（缺省显示 `${classId} 班`） |
| `hero` | `'chen' \| 'tang' \| null` | 宿主维护的本班选定主角；未选定时固定停在序章/选角 |
| `paused` | `boolean` | 宿主暂停状态；暂停时冻结操作、保存焦点并在恢复时还原，同步透传给 `OfficeStage` |
| `muted` | `boolean` | 宿主静音状态；静音时字幕、时间与「推」字等视觉线索仍可独立读懂 |
| `reduced` | `boolean` | 宿主减少动态设置；同步关闭过渡动画并透传给 `OfficeStage` |
| `state` | `E01ClassState` | 本班 E01 工作状态与交接记录（由宿主按班隔离保存） |
| `officeStage?` | `Component` | 可选自定义办公室组件（如原会话交付的动态 `OfficeStage`），缺省使用 `StaticOfficeStage` |
| `externalSceneVersion?` | `number` | 宿主在切课后返回或重置场景时递增的计数器，用于强制更新 `OfficeStage` 的 `sceneKey` |

**Emits**

| 事件名 | 载荷 | 说明 |
| --- | --- | --- |
| `select-hero` | `{ hero: 'chen' \| 'tang'; previousHero: Hero \| null; jumpToPaper: boolean }` | 教师二次确认选角或切换视角时发出 |
| `enter-computer` | `{ hero: 'chen' \| 'tang'; sceneKey: string }` | 经 `OfficeStage` 点击屏幕或直进纸单进入主角电脑时发出（已防连点重复触发） |
| `leave-computer` | `{ hero: 'chen' \| 'tang'; sceneKey: string }` | 从主角电脑返回办公室时发出（普通离开仅切换 `active`，`sceneKey` 保持不变） |
| `switch-lesson` | `{ lesson: 'e09' \| 'e10' \| 'e12' \| 'e17' }` | 请求跳转到 0.2.0 已有课次，交还宿主路由处理 |
| `teacher-confirm` | `E01HandoffReceipt` | 教师确认向许岚交接（含完整交接与未完成保留收课；相同内容指纹防重复提交） |
| `update:state` | `E01ClassState` | 同步本班 E01 草稿、圈选证据、判断、三问与环境核对栏变更 |
| `notify` | `string` | 向宿主提示条发送轻量操作反馈 |

### 3.2 `OfficeStage` 插槽与 Props 约定

`FirstLessonModule.vue` 在选定主角后持久化挂载 `#office-stage` 区域，使普通进出主角电脑**只切换 `active` 而不改变 `sceneKey`**；切班、切课返回或切换视角时**更新 `sceneKey`**：

- 传入 Props：`hero: 'chen' | 'tang'`、`paused: boolean`、`reduced: boolean`、`active: boolean`、`sceneKey: string`
- 接收事件：`enter-computer(hero)`
- 接入方式二选一：通过 `:office-stage="RealOfficeStage"` 传入组件，或使用具名插槽 `#office-stage="{ hero, paused, reduced, active, sceneKey, onEnterComputer }"`。

## 4. 最小接入改动与静态回退方案（供整合人参考）

正式合入主程序时，可保持现有 0.2.0 的 SQL 沙盒、既有存档字段（E09/E10/E12/E17）和课包结构不变，仅做以下最小增量：

1. **类型与存档扩展（向后兼容）**：
   - 在 `src/lesson/state.ts` 的 `workspaceSchema.scene` 中追加 `'e01'`，并新增可选字段 `e01: e01StateSchema.optional()`（旧存档缺省时按 `createInitialE01State()` 懒初始化，不破坏现有 0.2.0 存档校验与回放）。
2. **宿主视图挂载**：
   - 在 `src/App.vue` 新增 `v-else-if="c.ws.scene === 'e01'"` 分支挂载 `<FirstLessonModule />`：
     - 传入 `classId=c.group`、`hero=c.ws.hero`、`paused=c.paused`、`muted=c.muted`、`reduced=c.reduced`、`state=c.e01State`、`externalSceneVersion=c.e01SceneVersion`；
     - `@select-hero` 调用现有 `c.choose(hero)`；
     - `@switch-lesson` 映射到现有 `c.requestSwitch({ scene: 'office' | 'assignment' | 'price' | 'monthly' })`；
     - `@teacher-confirm` 写入独立 E01 交接数组（不与 E09 `receipts` 或 E12/E17 `records` 混写）。
   - 在 `src/components/Panels.vue` 的“选择课次”面板顶部追加「第 01 次课 · 双主角序章与工单 01」入口。
3. **静态回退方案**：
   - 若动态 `OfficeStage` 尚未合入、加载失败，或目标教室设备需要关闭动画时，直接省略 `:office-stage`（或由宿主按 `reduced` / 异常标记切回 `StaticOfficeStage.vue`），立即回退至 `src/assets/office.png` + 可点 A/B 桌屏幕，全部 E01 流程、选角、附件展开、三问交接与 K001–K002 核对均零损耗运行。

## 5. 素材来源与版权边界

| 素材 | 来源与用途 |
| --- | --- |
| `src/assets/encounter.jpg` | 本会话使用 Antigravity 内置生图工具原创生成的 16:9 现代都市国漫分镜（转角相遇与选角定格，对应陈一航左/唐悦右外观设定），打包至离线 `dist/assets/` |
| `src/assets/glass-door.jpg` | 本会话使用内置生图工具原创生成的 16:9 现代都市国漫分镜（公司玻璃门外同时拉门与「推」字贴纸） |
| `src/assets/handoff.jpg` | 本会话使用内置生图工具原创生成的 16:9 现代都市国漫分镜（许岚持蓝文件夹派发折页纸单、陆工与苏瑾在侧、两位实习生佩戴临时工牌） |
| `../../../src/assets/office.png` | 复用项目已有白色微缩办公室 Q 版静态图，仅用于 `StaticOfficeStage.vue` 占位与静态回退 |
| `../../../src/assets/team.png` | 复用项目已有六角色立绘雪碧图，用于 `CharacterAvatar.vue` 对话与卡片头像 |

全程未使用外部原稿、外部图床、在线字体或付费云服务，所有图标来自项目已有 `@lucide/vue`。

## 6. 代表性验收截图

- [01-prologue-select.png](screenshots/01-prologue-select.png)：转角定格选角（预览陈一航 A 桌，教师二次确认按钮首屏可见）
- [02-prologue-glass-door.png](screenshots/02-prologue-glass-door.png)：玻璃门「推」字与静音字幕可读界面
- [03-prologue-handoff.png](screenshots/03-prologue-handoff.png)：许岚派发实体纸单与研发一组交接（现代都市国漫五人全员）
- [04-office-static-stage.png](screenshots/04-office-static-stage.png)：Q 版静态办公室（`StaticOfficeStage` 占位与主角 A 桌可点入口、宿主角课跳转条）
- [05-desktop-folded-dm.png](screenshots/05-desktop-folded-dm.png)：陈一航的电脑桌面、邻座唐悦首条私信与待展开对折工单附件
- [06-ticket01-slips-handoff.png](screenshots/06-ticket01-slips-handoff.png)：合作社 5 箱 vs 仓库 3 箱「本车已发完」并排纸单、圈选证据、判断追问、事实/假设/待补字段、三问与许岚交接面板
- [07-course-env-k001-k002.png](screenshots/07-course-env-k001-k002.png)：K001 课程交付目标与 K002 连接环境核对栏（初始全部「待验」与无真实数据库连接声明）

## 7. 测试命令与实测结果

**测试环境**：Windows，Node `v24.14.0`，Chrome `157.0.8103.79`，Edge `158.0.4370.33`。所有 Playwright 端到端测试均拦截并拒绝非本机 `127.0.0.1` 的一切网络请求，断言外部请求数为 `0`。

```powershell
# 1. 严格 TypeScript 与 Vue 模板类型检查
npx vue-tsc --project work/antigravity/phase3/tsconfig.json --noEmit

# 2. 生产离线构建
npx vite build --config work/antigravity/phase3/vite.config.ts

# 3. 领域逻辑单元测试（5 项）
node --disable-warning=ExperimentalWarning --test work/antigravity/phase3/tests/e01.test.ts

# 4. Chrome 断外网端到端回归（5 项，含双路线各进出 10 次、连点、三种判断、未完成收课、三处暂停切班、双视口与截图导出）
npx playwright test --config work/antigravity/phase3/playwright.config.ts

# 5. Edge 断外网端到端回归（5 项）
$env:CLASSROOM_BROWSER="msedge"; npx playwright test --config work/antigravity/phase3/playwright.config.ts
```

**实测结果**：
- `vue-tsc --noEmit`：通过（0 错误）
- `vite build`：通过（生成 `dist/index.html` 及本地静态资源，0.53s）
- 单元测试（`e01.test.ts`）：**5 / 5 通过**
- Chrome `157.0.8103.79` 断外网回归（`preview.spec.ts`）：**5 / 5 通过**（含双路线各 10 次进出、焦点恢复、连点防误触、`sceneKey` 稳定性、三种判断无 E02 剧透、未完成收课、防重复提交、选角/开附件/三问三处暂停切班无串稿、`1280×720` 与 `1920×1080` 零横向溢出、静音与减少动态、宿主切课返回刷新 `sceneKey`）
- Edge `158.0.4370.33` 断外网回归（`preview.spec.ts`）：**5 / 5 通过**

> 附：在仓库根目录只读运行 `python -X utf8 tools/context.py check` 时，工具报告基线外已有问题 `AGENTS.md L8 链接失效 work/coordination/HANDOFF.md`；本任务严格遵守只写 `work/antigravity/phase3/` 边界，未修改 `AGENTS.md`。

## 8. 未验证项（均标“未实测”）

- **主程序合入与 0.2.0 全量回归**：未实测（本任务禁止修改主程序 `src/`、`server/` 与课包，待整合人合入后运行主工程 `npm run verify`）
- **原会话动态 `OfficeStage`（分层、生活动作与推镜）联调**：未实测（当前仅用 `StaticOfficeStage.vue` 验证接口 Props/Emits、`active` 切换与 `sceneKey` 变更）
- **真实教室投影仪/后排远距辨认与实堂授课时长（8 分钟入职与首问预算）**：未实测
- **机房 SQL Server 与 SSMS 环境核验**：未实测（K002 核对栏仅提供离线人工登记入口，不连接真实数据库）
- **阿里云百炼语音合成及线上 AI 点评联调**：未实测（本阶段按要求完全离线，采用静音可读字幕与预写追问）

## 9. 资料冲突与处理说明

1. **E01“先核对”分支是否提前揭示“同一天有两位陈老师”**
   - **冲突来源**：[01_序章分镜与双主角脚本.md](../../../docs/星火数科_开发前准备/01_序章分镜与双主角脚本.md) 第 4 节“先核对”分支中模拟客户回电已提到“同一天有两位陈老师”；而 [PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) P2.4（第 02 集留给下一集）、[ai/DEVELOPMENT.md](../../../ai/DEVELOPMENT.md)、[work/story/review.md](../../story/review.md) 及任务卡 [AG02.md](../AG02.md) 明确要求 **E01 保留共同订单号缺失，不在 E01 提前揭示，留待 E02 回电确认两位陈老师**。
   - **本模块处理**：严格按 PRD v1.3 与 AG02 口径实施。E01“暂缓处理，先核对”分支改由陆工发出开放式核对追问（“如果当天还有别的同名收货人、或同一人下了不止一单，你准备补问哪些字段？”），不确认也不出现“两位陈老师”结论，并通过单元测试与端到端测试断言防止提前揭示。
2. **实物纸单与电子附件的先后关系**
   - **依据**：按 [ai/DEVELOPMENT.md](../../../ai/DEVELOPMENT.md) 与 [AG02.md](../AG02.md) 口径，在序章第 6 幕先明确呈现“许岚递交对折实体纸单”，进入主角电脑后再以“对折同单电子附件”方式点击展开两张并排纸单，避免重复派单。
