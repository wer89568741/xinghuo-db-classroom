# 星火数科 · 实习生的一学期

## 2026-12-16 · 课程大厅与第 24 课《陆工休假的一天》

[下载 AG13 教师整合包、学生实验包和讲台速查表](https://github.com/wer89568741/xinghuo-db-classroom/releases/tag/2026.12.16-ag13) · [整合交接](work/antigravity/ag06/integration/platform/HANDOFF.md)

教师在 Windows 解压整合包，双击根目录的“双击启动课程大厅.cmd”。已检出源码的协作者使用 Node.js 24，在仓库根目录运行 `node public/platform/server/serve.mjs --port 4326`，打开 [本机课程大厅](http://127.0.0.1:4326/)。第 24 课的“教学准备”里有教师讲稿、讲台速查表、学生资料和环境检测。

大厅收录 24 次课的内容。第 24 课已接入双主角办公室、虚拟电脑、九幕教学模拟和教师机 SQL Server 实训。其余 23 次课在大厅提供内容预览。正式授课默认使用模拟，实库演示需手动检测并选择环境。学生只接收学生包。F7 安静，F8 暂停课堂并阻止新提交，已提交的 SQL 继续执行。

## 原有课堂体验与开发入口

**《数据库原理与应用》｜课堂试讲版 0.3.0**

在星火数科研发一组实习一个学期。全班选定陈一航或唐悦，接手「湘农鲜达」的电脑，把第一天的纸单做成同事能够复跑、核验和接手的数据库项目。课堂由教师主持，学生在机房独立交付。

![实习生在工位查看自己的电脑，同事从过道走向咖啡台](work/lesson-demo/evidence/immersion/walk.jpg)

## 第一次运行

准备 Node.js 24 和 npm。首次加入的协作者请先接受 [私有仓库](https://github.com/wer89568741/xinghuo-db-classroom) 邀请，用获授权的 GitHub 账号克隆项目。已经有本地副本的同事可以跳过前两行，在项目根目录安装依赖并启动。首次安装需要访问 npm 仓库或已缓存的依赖。课堂体验无需账号或模型密钥。

```sh
git clone https://github.com/wer89568741/xinghuo-db-classroom.git
cd xinghuo-db-classroom
npm ci --ignore-scripts --no-fund --no-audit
npm run dev
```

Windows PowerShell 如果限制运行脚本，可将命令里的 `npm` 写成 `npm.cmd`。保留终端，在**本机**浏览器打开下列入口。按 Ctrl+C 停止服务。

| 入口 | 可以体验的内容 |
| --- | --- |
| [第 1 课 · 入职](http://127.0.0.1:5173/?demo=1) | 从课题、学习目标到门口漫剧。选主角，点工位上亮着的屏幕，查邮件和单据，问同事，回信后下班 |
| [第 10 课 · SQL Server 建库建表](http://127.0.0.1:5173/?demo=10) | 在仿 SSMS 的窗口完成三关，核对库存和订单归属，再交换脚本复跑 |
| [24 次课设计](http://127.0.0.1:5173/?semester=1) | 按场地、角色、课题或工单查课。第 1、10 课提供完整实习流程，其余 22 次在此展示设计。可直接读 [打印版 PDF](work/lesson-demo/湘农鲜达-24次课设计.pdf) |
| [教师主程序](http://127.0.0.1:5173/) | 选择班级，使用 E01、E02、E09、E10、E12、E17 的课堂模块与实验材料 |
| [第 23 课 · 事务并发与隔离级别](work/courseware/事务并发与隔离级别.html) | 克隆后直接用浏览器打开这个独立 HTML，比较两个会话争抢最后一箱的结果 |

开场用 → 翻页，鼠标移到顶边可切课，F8 暂停，Esc 可从电脑回办公室。两课 Demo 的草稿、对话和练习库只保留在当前页面，刷新会丢失。邮件是教学模拟。表操作由 SQLite 内存沙盒实算，SSMS 外观、建库和部分语法为模拟，真实机房需另用 SQL Server 验证。

## 参与开发

请从 [贡献指南](CONTRIBUTING.md) 了解模块边界、分支协作、测试命令、素材和隐私约定。角色对话可离线使用预设提示。在线功能仅由服务端读取可选配置。请只使用合成课堂数据。

## 试讲与打包

先运行 `npm run build`，再运行 `npm start` 或在 Windows 双击 [启动课堂.cmd](启动课堂.cmd)。生产版默认访问 `http://127.0.0.1:4179/`，可沿用上表查询参数。[启动两课.cmd](work/lesson-demo/启动两课.cmd) 单独使用 4261 端口，默认打开第一课。若修改源码后使用启动脚本，请先重新构建。

Windows x64 可运行 `npm run pack:classroom` 生成教师课包和第十课个人材料，详见 [贡献指南](CONTRIBUTING.md)。教师主程序的本机存档在 `.local/`，请停服后单独备份。课堂试讲和学生独立复跑的边界见 [两课交接](work/lesson-demo/HANDOFF.md)。

[第二阶段交接与试讲指南](docs/课堂样板/第二阶段交接.md) · [教师走查表](docs/课堂样板/第二阶段-教师走查.txt) · [材料核对](docs/课堂样板/第二阶段材料核对.md) · [第一阶段指南](docs/课堂样板/第一阶段交接.md)

## 从这里开始

| 你要做的事 | 先打开 |
| --- | --- |
| 掌握用户已经拍板的需求 | [当前 PRD v1.3](docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) 的 2.1、2.4、6、7、8、10 节 |
| 开一个新的 Agent 会话 | [AGENTS.md](AGENTS.md) → [一页交接](ai/BRIEF.md) → [任务板](ai/BOARD.md) 中指派的那一行 |
| 调度多个 Agent 或合并结果 | [分工、分支与交接模板](ai/BOARD.md) |
| 找某集、工单、知识点或验收项 | [索引说明](ai/INDEX.md) · [课次](ai/index/episodes.jsonl) · [工单](ai/index/tickets.jsonl) · [知识点](ai/index/knowledge.jsonl) · [验收](ai/index/reviews.jsonl) |
| 准备一次试讲 | [工单 04 双课脚本](docs/星火数科_开发前准备/02_工单04双课脚本与验收.md) · [备课对照表](docs/星火数科_启动评审/课程与工单对照.md) · [评审清单](docs/星火数科_开发前准备/03_开发前准备与评审清单.md) |
| 核对人物与画面 | [办公室规范](docs/星火数科_开发前准备/00_常驻办公室视觉与角色切换规范.md) · [序章](docs/星火数科_开发前准备/01_序章分镜与双主角脚本.md) · [轻量素材计划](docs/星火数科_开发前准备/04_轻量Demo关键图提示词与短视频镜头表.md) |

## 首轮纸面评审

围绕第 9 次课的 12 分钟片段，五份岗位稿分别核对课程、数据、故事、交互和 AI。第 10 次课检验个人复跑，第 17 次课用于复核统计口径。具体差异、失败条件和待实测项见[交叉验收表](work/qa/review.md)。24 集、10 张工单的规划与已实施内容分开记录在[开发清单](ai/DEVELOPMENT.md)。

## 快速检索

普通文本编辑器即可查阅全部资料。以下命令在仓库根目录运行，仅用 Python 标准库，无需安装依赖。依次查看 D1 的任务卡与验收问题、第 9 集及对应资料、PRD 的课堂走查，最后核对资料一致性。

```powershell
python -X utf8 tools/context.py D1
python -X utf8 tools/context.py E09 T04 K160 K158 R4
python -X utf8 tools/context.py P6.6
python -X utf8 tools/context.py check
```

## 资料与恢复

- `docs/` 包含现行 PRD、教学日历、课程映射、办公室规范、序章、试讲与素材计划。教师的 Obsidian 原稿和其他课程保持独立。
- `ai/` 提供协作规则和检索索引，`work/` 按岗位隔离各自的文档。索引由 [本地资料工具](tools/context.py) 生成，不参与课堂运行。
- [archive/](archive/README.md) 收藏旧稿和早期原型。原型缺少入口源码，不能视作当前应用。
- 原始 25 份文件对应维护者本地的 Git 标签 `migration-original`。迁移记录及恢复办法见 [MIGRATION.md](ai/MIGRATION.md)。
