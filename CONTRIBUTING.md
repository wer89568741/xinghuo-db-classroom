# 参与星火数科数据库篇

先按 [README](README.md) 运行第一课。看完目标后进入办公室，点亮屏，读一封信，再按 Esc 回办公室。这个往返能快速确认视觉素材、前端和本机服务都在工作。

## 找到要改的地方

| 工作 | 入口 | 验收重点 |
| --- | --- | --- |
| 两课实习体验 | [Projection.vue](src/demo/Projection.vue)、[Workstation.vue](src/demo/Workstation.vue)、[交接](work/lesson-demo/HANDOFF.md) | 只在开场翻页。回办公室后草稿、窗口和练习库还在 |
| 课程设计 | [semester.ts](src/demo/semester.ts)、[课程映射](docs/星火数科_启动评审/课程与工单映射.json) | 说明 E 课次、T 工单、K 知识点，核对学习目标、提交证据与课堂复盘 |
| 教师主程序 | [App.vue](src/App.vue)、[课堂状态](src/lesson/state.ts)、[本机服务](server/app.ts) | 验证切课、切班、暂停、恢复，保护原有班级存档 |
| 对话与练习 | [角色服务](server/demo-ai.ts)、[练习窗口](src/demo/Studio.vue)、[测试](tests/) | 区分预设回复、在线回复、沙盒实算和 SQL Server 实测。中断后不能接收过期回复 |
| 角色与镜头 | [办公室](src/demo/OfficeScene.vue)、[进电脑转场](src/demo/DeskTransition.vue)、[美术目录](work/antigravity/) | 两位主角都试一次，检查静音、跳过、减少动态、资源缺失 |
| 第 23 课单文件课件 | [交接](work/courseware/HANDOFF.md) | 直接打开成品即可试讲。重制单文件还需该交接所述的外部内联工具和资源 |

主应用直接引用 `work/antigravity/` 下的 `ag04/src`、`phase3/src`、`living-office/src` 和 `living-office/chen-cut/src`。请完整检出。运行时视频是 [第一幕](public/media/e01-act1.mp4)。本地剪辑母版、渲染缓存、打包输出不随仓库分发。新增人物、音乐、字体或视频时请交代来源及允许使用的范围。

## 从一个小改动开始

1. 先看 [任务板](ai/BOARD.md) 和对应模块最近一条交接。用 Issue 说明要解决的问题、涉及路径和可复现的验收步骤，避免和他人同时改同一批文件。
2. 在干净的本地副本从最新 `main` 建分支，例如 `git switch -c feature/e10-validation`。不同任务尽量分开。共享工作目录有未提交改动时，保留原现场并另用独立检出。
3. 只暂存本轮文件。用 `git diff --cached --stat` 和 `git diff --cached --check` 检查范围。用合成案例补充自动测试或可重复的手工步骤。
4. 提交到自己的分支，发起面向 `main` 的拉取请求。按 [模板](.github/pull_request_template.md) 说明影响、证据和未验证项。使用 Agent 时遵循 [AGENTS.md](AGENTS.md)，在本任务目录更新交接。

## 本机检查

在普通开发目录检出，避开 `.local/`、`archive/`、`.git/` 等本机服务禁止访问的目录。开发用 Web 端口 5173、API 端口 5174，构建版默认 4179。都只监听 127.0.0.1。PowerShell 可先运行 `$env:CLASSROOM_DB='.local/dev.sqlite'` 隔离开发存档。

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run build
npm test
npm run test:ui
python -X utf8 tools/context.py check
```

- Node.js 24 自带的 npm 可以按锁文件安装。构建包含类型检查。前三项构建与测试也可一次执行 `npm run verify`。资料检查另需 Python。
- UI 测试读取构建后的 `dist/`，默认使用本机 Chrome。若只有 Edge，在 PowerShell 中先运行 `$env:CLASSROOM_BROWSER='msedge'`。测试使用临时服务。修改程序后先构建再单跑浏览器测试。
- Windows x64 的 `npm run pack:classroom` 生成课包到 `交付/`。需要 Python 及当前 Node 版本的许可证，打包脚本在本机缺少许可证时会尝试联网读取。随后用 `npm run test:package` 检查课包。
- [GitHub 检查](.github/workflows/check.yml) 在拉取请求中运行构建、单元测试和资料核对，也可手动触发。页面交互、机房和投影效果请在本机另外验证。

## 数据与权限

默认无需模型密钥。使用在线对话时，服务端从进程环境读取 `DEEPSEEK_API_KEY`，不会自动加载普通 `.env` 文件。禁止把密钥写入前端、示例配置、截图、工单、日志或提交。参与者可在无密钥环境完成开发和测试。

只用合成的订单、身份和提问。不要提交或向模型发送学生记录、真实业务数据、教师整库笔记或完整参考解。演示邮件在本机模拟。不要把本地存档、个人导出或依赖目录放进拉取请求。未确认再分发许可前，请把含原稿、人物、音画的材料限制在获准的协作范围内。
