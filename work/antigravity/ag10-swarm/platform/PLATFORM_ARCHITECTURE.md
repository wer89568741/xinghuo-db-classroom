# 星火数科统一虚拟实习平台架构说明（AG10 候选架构）

> 版本：`2.0.0-ag10-candidate`  
> 适用范围：以《数据库原理与应用（D7310260）》24 课（湘农鲜达项目）为首门试点课程的通用插件化虚拟实习平台架构，面向未来多学科（Python / Java / 计算机网络 / 操作系统 / 软件工程）复用而设计。  
> 现状声明：本架构在 `platform/platform-contracts.mjs` 与 `platform/course-loader.mjs` 中已落地核心接口与零依赖加载器，并接入 `preview/` 全学期候选运行平台；**真实 SQL Server 执行、学校服务器部署与多课程扩展均处于预留/待实机接入状态，不虚构已完成**。

---

## 1. 设计原则与四层解耦架构

平台核心代码（`platform/platform-contracts.mjs`）**严禁硬编码任何具体学科知识**（例如不得在核心层写死 SQL Server、表名、备份链或数据库错误码）。所有学科内容、专业软件与实验执行器均通过插件槽注入：

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ 层 1：统一平台内核（platform-contracts.mjs / course-loader.mjs）        │
│ 课程生命周期 | 事件总线 | 角色系统 | 虚拟桌面壳 | 教师控场(F7/F8)       │
│ 师生隔离过滤 | 学生实验记录(schema:5) | 动画播放槽 | 语音与离线降级槽   │
├─────────────────────────────────────────────────────────────────────────┤
│ 层 2：通用专业软件扩展槽（software registry）                            │
│ [ssms] 数据库 | [python-ide] Python | [java-ide] Java | [net-sim] 网络  │
│ [os-lab] 操作系统 | 任意第三方课程自定义软件（id/accepts/mount/openFile）│
├─────────────────────────────────────────────────────────────────────────┤
│ 层 3：课程内容包（courses/E01..E24 + openings + art + audio + pedagogy） │
│ 仅含学科数据与教学逻辑：剧情/对话/邮件/IM/互动配置/学生安全手册/实验脚本 │
├─────────────────────────────────────────────────────────────────────────┤
│ 层 4：实验运行适配层（lab adapters）                                     │
│ sandbox-compute（离线沙盒实算）| teaching-simulation（教学推演）        │
│ real-env-pending（本机/机房真实环境，AG10 候选期严禁直连真实 SQL Server）│
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. 十一大核心子系统契约

| 编号 | 子系统 | 核心实现位置 | 关键契约与不可违反红线 |
| --- | --- | --- | --- |
| 1 | 课程加载与生命周期 | `host.courses` + `course-loader.mjs` | 支持任意跳课；切课触发 `cleanupActiveEpisode()`，彻底销毁上一课插件、定时器与事件监听，确保零跨课状态污染 |
| 2 | 剧情事件与消息队列 | `host.story` | 维护待播消息队列与 24 课跳课前情摘要；重跑/切课时调用 `dropExpiredQueue()` 清理旧轮次滞留消息 |
| 3 | 角色与双主角视角 | `host.roles` | 支持陈一航（A座）/ 唐悦（B座）视角切换；支持课次级在岗约束（如 `E24` 陆工休假，办公室不出现本人与立绘，仅结尾电话） |
| 4 | 虚拟桌面壳层 | `host.desktop` | Win11 风格窗口栈（`openWindow`/`focusWindow`/`closeWindow`）、任务栏与文件关联派发，不含学科逻辑 |
| 5 | 专业软件注册表 | `host.software` | 预置 `ssms`/`python-ide`/`java-ide`/`net-sim`/`os-lab` 扩展槽；按文件后缀自动路由至对应软件 |
| 6 | 实验运行适配层 | `host.labs` | 诚实区分 `sandbox-compute`、`teaching-simulation`、`real-env-pending`；AG10 候选期默认拦截直连真实 SQL Server |
| 7 | 文件资源与师生隔离 | `host.resources` + `filterBundleForView` | 学生视图严格隐藏 `teacher-guide.md`、`teaching-plan.md`、`teacherOnlyFiles`、参考答案与内部评分标准 |
| 8 | 学生实验记录 | `host.records` | `schema:5` 按 `story`/`practice`/`view` 三域分区存档；强制执行 `assertNoSensitiveData()`，严禁写入学生姓名/学号/真实成绩/API Key |
| 9 | 教师控场栏 | `host.teacherControl` | **F7 安静模式**与 **F8 完全暂停**严格分离；强制执行 `assertNoHardCountdown()`，永久禁止每幕硬性倒计时 |
| 10 | 动画与双页开场播放 | `host.animation` | 统一对接 `window.AG10Openings`（`mount`/`play`/`pause`/`resume`/`setQuiet`/`nextPage`/`prevPage`/`replay`/`skip`/`destroy`） |
| 11 | 语音播放与离线降级 | `host.audio` | 仅遵循阿里云百炼 TTS 规范，严禁本地语音推理或接入其他 TTS；无网或未合成音频时自动降级为字幕（`subtitle-offline-fallback`） |

---

## 3. F7 安静模式 vs F8 完全暂停（严格分离规范）

1. **F7 安静模式（Quiet Mode）**：
   - 作用：仅静音角色语音、音效与 IM 提示音，将播放自动转为静默字幕显示。
   - 不阻断：教师翻页、学生互动计算、切课、查看手册、实验提交与动画正常播放均不受影响。
   - 典型场景：教室音响异常、老师正在口头讲解需要静音、或晚自习静默演示。
2. **F8 完全暂停（Full Pause）**：
   - 作用：立即冻结双页动态开场、所有课堂动画、自动对白流转与后台队列消费，并弹出全屏半透明定格遮罩。
   - 独立性：开启或关闭 F8 不会篡改 F7 的静音开关状态；恢复后从当前帧继续，不补跳进度。
3. **永久禁止硬性倒计时**：
   - 依据 PRD v1.3 与 D-003，每课 90 分钟（45+45）仅提供**弹性参考节奏**，平台内核 `assertNoHardCountdown()` 会在代码层拒绝任何 `hardCountdown: true` 或 `autoAdvanceOnTimeout: true` 配置。

---

## 4. 新增第二门专业课程的接入方式

在不修改 `platform/` 核心代码的前提下，新增如《Python 程序设计》或《计算机网络》只需四步：
1. 按统一目录结构提供课程包 `courses/E01..En/` 与课程清单，通过 `host.courses.registerPackage(pkg)` 注册。
2. 通过 `host.software.register({ id: 'python-ide', domain: 'python', accepts: ['.py', '.csv'], mount, openFile })` 接入本学科专业软件。
3. 通过 `host.labs.registerAdapter('python-sandbox', adapter)` 接入沙盒或受控实验执行器。
4. 复用统一的虚拟桌面、双主角/角色系统、F7/F8 教师控场、两页开场播放器和离线字幕降级机制。

---

## 5. 契约验证

核心契约测试位于 [test-platform-contracts.mjs](../tests/test-platform-contracts.mjs)，可直接运行：

```bash
node work/antigravity/ag10-swarm/tests/test-platform-contracts.mjs
```
