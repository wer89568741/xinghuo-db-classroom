# AG11 全平台新课程接入规范（零公共源码改动指南）

> 适用范围：星火数科全平台教学内核（`ag11-platform`）  
> 核心原则：**公共壳零学科硬编码，专业能力插件化接入。**

## 1. 平台分层架构

| 层级 | 路径 | 职责 | 学科硬编码约束 |
| --- | --- | --- | --- |
| 公共内核 | `core/platform-bus.js`<br>`core/storage.js`<br>`core/plugin-registry.js`<br>`core/course-registry.js`<br>`core/shortcut-manager.js` | 事件总线、克制存档、插件/课程注册表、快捷键与暂停状态机 | **严禁**出现任何单一学科术语（如 SQL Server、数据库、第24课、四表、九幕） |
| 公共界面 | `web/modules/course-hall.js`<br>`web/modules/launch-screen.js`<br>`web/modules/teaching-prep.js`<br>`web/modules/esc-console.js`<br>`web/modules/system-settings.js`<br>`web/modules/classroom-shell.js` | 课程大厅、启动页、四入口教学准备、Esc 教师菜单、系统设置、统一课堂运行壳 | **严禁**硬编码学科专属文案或按钮；运行方式与环境操作全部由环境适配器驱动 |
| 环境适配层 | `adapters/env-adapter-interface.js`<br>`adapters/<discipline>-env-adapter.js` | 定义教师可理解的运行方式、无破坏环境检测、Esc 控制台环境面板描述 | 学科专属术语仅存在于各自的适配器中 |
| 本机服务 | `server/serve.mjs` | 课程索引发现、服务端师生资源隔离、只读静态资源托管、环境检测路由 | 按 `courseId` 路由到对应课程数据包与适配器 |

## 2. 接入一门新专业课程的标准步骤（5 步）

以本仓库已内置的开发验收样例 **Python 程序设计（`python-dev-sample`）** 为例，接入新课程无需修改任何一行 `core/*` 或公共 UI 模块代码：

### 第 1 步：实现环境适配器（`adapters/<course>-adapter.js`）
基于 `adapters/env-adapter-interface.js` 中的 `createEnvAdapter()` 实现：
- `id`、`courseId`、`displayName`、`defaultRunMode`
- `runModes`：使用普通教师能听懂的自然语言命名（例如数据库课为【真实数据库 / 模拟数据库】，Python 课为【本机解释器 / 教学沙盒】），**严禁使用 A/B/C 等内部代号**。
- `runChecks(context)`：执行安全、只读、无破坏性的课前检测，返回标准检查项数组；未接入真实环境时必须诚实返回离线/未接入说明。
- `getConsoleDescriptor(context)`：向 Esc 教师控制台与系统设置提供实验环境面板数据与安全操作项。

### 第 2 步：准备课程目录与元数据
每门课程按统一数据结构提供：
- 课程级：`id`、`pluginId`、`title`、`subtitle`、`companyWorld`、`status`（`open` / `planned` / `dev-sample`）、`recommendedEpisodeId`、`heroImage`、`stages`、`episodes`
- 课次级：`id`、`lessonNo`、`week`、`stageId`、`title`、`topic`、`subtitle`、`heroImage`、`launchHero`、`runtimeType`（默认 `unified-story`，若有独立高精运行器可扩展桥接器）、`cast`、`opening`（`page1` / `page2`）、`acts`

### 第 3 步：配置服务端师生资源隔离清单
所有课程资料必须明确区分教师区与学生区：
- **教师区（`view=teacher`）**：教案、教学指导、走课单、参考解、教师演示与清理脚本。
- **学生区（`view=student`）**：学生操作手册、任务单、脱敏样本与学生练习模板。
- 服务端 `GET /api/courses/:courseId/episodes/:epId/file?view=student&path=...` 对任何教师路径一律返回 **HTTP 403**。

### 第 4 步：注册插件与课程
- 浏览器侧通过 `pluginRegistry.registerPlugin(pluginDef)` 注册专业插件。
- 服务端在 `/api/platform/courses` 注册正式开放课程；规划中课程进入 `plannedCourses`（明确标注 `planned: true`）；开发验收样例进入 `devSamples`（明确标注 `devSample: true`，仅在 `?includeDevSamples=1` 下可见，严禁混入正式列表）。

### 第 5 步：验证清单
1. 不改 `core/*` 与公共 `web/modules/*` 源码，页面即可在课程大厅、启动页、教学准备、系统设置、Esc 控制台与课堂壳中完整流转。
2. 存档键自动隔离在 `ag11:save:official:<courseId>:<epId>` 与 `ag11:save:rehearsal:<courseId>:<epId>`，绝不与其他课程串档。
3. 预演模式绝不写入正式存档或最近授课指针（`ag11:last-official`）。
4. 通过 `?view=student` 与 `file` 接口 403 隔离验证。

## 3. 多课架构开发验收样例（Python）

- 实现文件：[adapters/python-sample-adapter.js](../adapters/python-sample-adapter.js)
- 触发方式：访问 `/api/platform/courses?includeDevSamples=1` 或在前端 URL 带 `?dev=1`（默认正式列表不可见）。
- 验收结论：证明了同一套公共大厅、启动页、四入口教学准备、Esc 菜单与统一课堂壳在**零公共源码修改**前提下可无缝切换至非数据库课程。
