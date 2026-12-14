# 第 1、10 课投影演示

## 2026-12-14 19:05 +08:00 · E01 新版学生体验 · 已打开 · Codex → 试讲人

- 范围与现场｜d6fd 分离 HEAD `c190810`，沿用 19:01 的未提交构建。只在新标签打开 [第一课](http://127.0.0.1:4261/?demo=1)，未改程序或原进度。
- 验证与下一步｜服务返回 200，已确认停在“数据库课程导论”封面，授课栏和翻页栏已隐藏。按右方向键开始，由试讲人自行体验到下班。

## 2026-12-14 19:01 +08:00 · E01、E10 动态办公室与 24 次课设计 · 本机样板和教学设计已完成，现场待复核 · Codex → 试讲人、整合人

- 目标与范围｜保留 13:58 版实习流程，接回既有人物、开场漫剧、两组电脑转场并让办公室同事动起来。依据 [PRD v1.3](../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) P2、P3、P5、P6、P7、R1–R7、R11–R15，[课程与工单映射](../../docs/星火数科_启动评审/课程与工单映射.json) E01–E24、K001–K175、T01–T10，沿用下方教案技术校订版及教学日历的只读核对。E09、E15 跨工单，E20–21 为 T08A，E22 为 T08B。业务示例为合成数据。
- 工作现场｜d6fd 分离 HEAD `c190810`。现场带有未跟踪的主程序、测试、交付目录、AG04/05 和之前已修改的 living-office 等资源。分工的走动、转场和学期设计已交还，工作树整合须连同未跟踪依赖保留。未改原工作区、共享 PRD、原映射、主课包、服务端、密钥或既有素材。未暂存、提交或推送。
- 入口｜[第一课](http://127.0.0.1:4261/?demo=1) · [第十课](http://127.0.0.1:4261/?demo=10) · [全学期设计](http://127.0.0.1:4261/?semester=1) · [12 页 A4 打印版](湘农鲜达-24次课设计.pdf) · [26 秒办公室实录，静音](evidence/immersion/office.mp4)。服务停止后用 [启动两课.cmd](启动两课.cmd)。已有进度请保留旧页，在新标签打开新版。按两次右方向键翻过课题和目标，第一课可看完或按 Esc 跳过漫剧。选择主角后去工位，停留约 16 秒可看邻座走到咖啡台。点亮屏进电脑，Esc 回办公室，F8 暂停。鼠标触顶打开授课栏，目录中可静音、减少动态、切课及查看全学期设计。刷新会清空本页练习进度。
- 人物和镜头｜[Projection.vue](../../src/demo/Projection.vue)、[demo.css](../../src/demo/demo.css)、[Arrival.vue](../../src/demo/Arrival.vue)、[Conversation.vue](../../src/demo/Conversation.vue) 接入 [AG05](../antigravity/ag05/HANDOFF.md) 现有 [第一幕](../../public/media/e01-act1.mp4) 的完整约 38 秒音画与字幕、双主角选人、六人对话立绘。静音偏好保留，短片失败仍可报到。[DeskTransition.vue](../../src/demo/DeskTransition.vue) 和 [Workstation.vue](../../src/demo/Workstation.vue) 复用 [小陈原画](../antigravity/living-office/chen-cut/HANDOFF.md)、[小唐原画](../antigravity/ag04/src/TangCut.vue) 及既有拟音。第一课手部特写、第十课分格漫画、再次进桌面短推镜，均可跳过。修复退回办公室时小屏消失，缩小、推进、全屏只移动同一个桌面实例，保留窗口、草稿与沙盒。
- 办公室｜[OfficeScene.vue](../../src/demo/OfficeScene.vue)、[officeActivity.ts](../../src/demo/officeActivity.ts) 用原有分层图和步行动作实现错开打字、眨眼、端杯、伸展、同批实习生沿过道去咖啡台或短暂离开后返回。交谈时动作暂停，可点走动的同事。上课暂停、切到后台或桌面时人物时钟停止，减少动态时静态可用，窄屏裁掉过道时不离座。仅主角屏幕可操作。老周沿用远程联络。走路每方向两帧，起坐为姿态切换，仍有跳帧感。
- 全学期｜[main.ts](../../src/main.ts)、[SemesterView.vue](../../src/demo/SemesterView.vue)、[semester.ts](../../src/demo/semester.ts) 支持按场地、课题、角色或工单查课、直达课号、打印与进入两课工位。逐课给出学习目标、主管来信、预测、操作、证据、交付、课堂追问与剧情素材安排。24 次 48 学时，按用户 8 教室、16 机房建议 E01、02、03、05、06、07、11、13 在教室，余下在机房。场地分配独立于教学日历理论 38、实验 10 学时的口径。此版可完整实习的是 E01、E10，另 22 次是设计，不表示动画和软件已完成。
- 验证｜`npm.cmd run build -- --emptyOutDir=false` 类型检查和构建通过，保留旧标签可能需要的分块。`npm.cmd test` 88/88。Playwright Chrome 全套 49/49，Edge 的 [沉浸与设计](../../tests/immersion.spec.ts)、[桌面](../../tests/desktop.spec.ts)、[投影](../../tests/projection.spec.ts) 共 21/21。包含两课求助、退出再进、模拟回信下班、三关复跑、教师中断、关闭动态及短片失败。独立 Edge 内存服务检查 400、1024、1366、1920、2552 五档宽度共 [120 个课次布局](evidence/immersion/checks.json)，无横向溢出或页面异常。一次并行截屏错过 340 毫秒手部镜头，改为逐帧等待后复跑通过。打印版逐页解析 12 页，每页两课，抽看首尾。视频 1440×810、25 fps、650 帧。三个 4261 入口均返回 200。`python -X utf8 tools/context.py check` 与 `git diff --check` 通过。
- 现场截图｜[漫剧](evidence/immersion/arrival.jpg) → [选角](evidence/immersion/choose.jpg) → [陆工端杯](evidence/immersion/cup.jpg) · [交谈](evidence/immersion/mentor.jpg) · [主管伸展](evidence/immersion/stretch.jpg) · [过道](evidence/immersion/walk.jpg) · [咖啡台](evidence/immersion/coffee.jpg) → [手部](evidence/immersion/hand.jpg) → [推镜](evidence/immersion/screen.jpg) → [带着邮箱回办公室](evidence/immersion/inbox.jpg)。另见 [第十课小唐分格](evidence/immersion/comic.jpg)、[小唐桌面](evidence/immersion/tang.jpg)、[课程设计](evidence/immersion/term.jpg)。
- 边界与下一步｜本轮未重发云端提问，既有合成数据实连范围见 13:58 与 09:43 记录。邮件为教学模拟，表操作使用 SQLite 内存沙盒，SSMS 和建库界面为模拟。现场从第一课目标页试放漫剧，确认投影音画、字幕与后排视距，再依 [个人跟做单](第10课-个人跟做单.html) 在两台获准的 SQL Server 练习机互换脚本，核对新库首跑、原库复跑和脱敏反馈。真实硬件、外放、现场互换与 SQL Server 未实测。

## 2026-12-14 14:12 +08:00 · E01 学生体验入口 · 已打开 · Codex → 试讲人

- 工作现场与范围｜d6fd，分离 HEAD `c190810`，沿用下方 13:58 的未提交构建。仅打开 [第一课](http://127.0.0.1:4261/?demo=1)，未改程序、班级和进度。
- 验证与下一步｜本机服务返回 200，浏览器显示“数据库课程导论”封面，已保留标签页。由试讲人按右方向键开始，自行完成入职到下班。

## 2026-12-14 13:58 +08:00 · E01、E10 实习工位与邮件交付 · 已完成本机演示，机房待复核 · Codex → 任课教师、课堂整合人

- 目标与范围｜按用户最新要求，两页开场后进入实习工作，保留门口相遇、办公室对话、独立机房任务、教师暂停与跳课。对应 E01 / T01 / K001、K002 和 E10 / T04 / K172，沿用下方 09:43 的教案与 [PRD v1.3](../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) P2、P3、P5、P6、P7、R1–R4、R6、R7、R11、R12、R15。旧版“每课 14 页”的试讲路径仅作历史记录。
- 工作现场｜独立工作树 d6fd，分离 HEAD `c190810`。依赖未跟踪主程序、09:55 版和原有 AG04、phase3、living-office 资产。协作者的办公室和测试、SQL 沙盒、IM 和同事对话均已交还。未改原工作区、主课包、共享资料、服务端或密钥，未暂存、提交或推送。整合时须包含未跟踪源码和依赖资源。
- 入口｜[第 1 课](http://127.0.0.1:4261/?demo=1) 与 [第 10 课](http://127.0.0.1:4261/?demo=10) 共用当前构建。旧标签刷新一次。服务停止时双击 [启动两课.cmd](启动两课.cmd)。开场按右方向键两次，或移到底边点按钮。第一课选好主角后点“去工位”。只点亮着的屏幕进入电脑。Esc 或任务栏“办公室”离开，点屏幕继续。鼠标移到最上沿选课，F8 暂停。切课、切班可回到本页内原工位。刷新清空内存练习库、草稿与对话，重要脚本先在 SSMS 保存。
- 已完成｜[开场控制](../../src/demo/Projection.vue)、[版式](../../src/demo/demo.css)、[办公室](../../src/demo/OfficeScene.vue)、[工位](../../src/demo/Workstation.vue)、[桌面窗口](../../src/demo/DesktopShell.vue)、[星火邮箱](../../src/demo/Mailbox.vue)、[资料检索](../../src/demo/DeskReference.vue)、[首课文件](../../src/demo/IntroTask.vue)、[实验文件](../../src/demo/Experiment.vue)、[办公室对话](../../src/demo/Conversation.vue)、[星火 IM](../../src/demo/Messenger.vue)、[SSMS 教学窗口](../../src/demo/Studio.vue)、[沙盒](../../src/demo/workbench.ts)、[工作线程](../../src/demo/workbench.worker.ts)。回归用例在 [投影](../../tests/projection.spec.ts)、[桌面](../../tests/desktop.spec.ts)、[内存库](../../tests/workbench.test.ts)。
- 关键决定｜办公室小屏和大桌面共用同一实例。取消大按钮、常驻翻页、同事屏幕操作。窗口可拖动、最大化、最小化、关闭和从任务栏恢复。收到邮件再取附件，自主查资料、问陆工或与同批实习生交流。预设进度对话、本地模拟回信和在线 DeepSeek 回复分别标注。邮件和 SQL 文本不发送到外部。角色自由提问仍通过既有服务端，仅问合成案例。工作结束凭回执点“下班”，教师回看本次交付，按目标提问后点“下课”。
- 第 1 课｜[工位](evidence/desktop/1-office.jpg) → [桌面](evidence/desktop/1-desktop.jpg) → [岚姐来信](evidence/desktop/1-mail.jpg) → [两张单据](evidence/desktop/1-slips.jpg)。教师请学生举手，代选补发，回看[同一块屏幕](evidence/desktop/1-monitor.jpg)，点[陆工](evidence/desktop/1-mentor.jpg)或用 [IM 追问](evidence/desktop/1-mentor-im.jpg)。回查订单号缺失与发货批次，对比[台账覆盖](evidence/desktop/1-sheet.jpg)。可查数据管理手册、培训日程和验收标准，在 SSMS 演示首次查询。给主管[回复三个核实问题](evidence/desktop/1-reply.jpg)，看[模拟回执](evidence/desktop/1-sent.jpg)再[回课堂](evidence/desktop/1-class.jpg)。
- 第 10 课｜[来信](evidence/desktop/10-mail.jpg) → [任务书](evidence/desktop/10-files.jpg) → [检索资料](evidence/desktop/10-reference.jpg)。用客户表为空的情境预测、问[陆工](evidence/desktop/10-mentor-im.jpg)、做[独立对照](evidence/desktop/10-lab.jpg)。在 [SSMS](evidence/desktop/10-work.jpg) 按 F5 建库并切库，另开商品表示例，补客户和订单，给 P1 补产地，商家后台读取当前练习库。任务书的独立验证案例每次在新副本执行，不计入个人脚本。用“复跑”将当前标签里的建表、数据及改表脚本在另一空库连续执行两次，不包含建库和 USE。核实主键、样例、产地、库存及客户外键后[回信](evidence/desktop/10-reply.jpg)，凭[回执](evidence/desktop/10-sent.jpg)下班并[回课堂](evidence/desktop/10-class.jpg)。机房另发 [学生跟做单](第10课-个人跟做单.html)。
- 验证｜`npm.cmd run verify` 类型检查、构建、88 项单元及服务测试、44 项 Chrome 交互测试通过。Edge 单跑两个 Demo 的 16 项交互测试通过。另用 Edge 跑通两课回信、下班、下课，验证第十课仅建商品表时不能完成，补齐后两次复跑均为 1 / 2 / 4、无主订单 0，未保存完整解。1024×768、1280×720、1366×768、1920×1080、2552×1308 五种窗口复查，所测主画面、目录、邮件、任务和查询窗口无意外溢出。修复连续触摸时旧按钮失焦吞掉底栏、旧样式挤压桌面时钟和回信残留旧错误。两课各用合成提问和追问实连陆工一次，[4 次均返回 live](evidence/desktop/im-check.json)。六角色逐一实连见 09:43 的证据，未重复全部云端测试。离线和 AI 中断以测试拦截验证。`git diff --check` 与 `python -X utf8 tools/context.py check` 通过。
- 局限和下一步｜SSMS 外观、建库、切库及版本查询为教学模拟，表操作在 SQLite 内存库实算。仅支持课堂所需的 T-SQL 子集，包括三类单语句 IF。表类型、批处理、报错和完整 SQL Server 行为有差异。超时会重置内存库。自动复跑只验证本机独立副本。现场请用两台获准的 SQL Server 练习机互换脚本，保留脱敏反馈，复核首次连接、同版本再跑及投影后排可读性。真实触屏、换机和 Windows 课包未实测。

## 2026-12-14 09:55 +08:00 · E01、E10 投影上下栏自动隐藏 · 已完成 · Codex → 任课教师、课堂整合人

- 目标与范围｜按用户标注的两张截图，隐藏两课顶部授课栏和底部翻页栏，使课件占满浏览器内容区。沿用原有顺序、剧情、实验与教师控制。对应 P3、P5、R3、R6、R12。
- 工作现场｜独立工作树 d6fd，分离 HEAD `c190810`。基于下方 09:43 的未提交投影版。测试协作者只改投影测试，已收尾。未动原工作区、主课堂布局、共享资料及原课包，未暂存或发布。
- 已完成｜更新 [投影控制](../../src/demo/Projection.vue)、[版式](../../src/demo/demo.css)、[投影测试](../../tests/projection.spec.ts)。[第 1 课](http://127.0.0.1:4261/?demo=1) 和 [第 10 课](http://127.0.0.1:4261/?demo=10) 已重新构建，已有标签页刷新即可。服务关闭后可用 [启动两课](启动两课.cmd)。
- 关键决定｜默认收起，两栏分开唤出。鼠标移至上下边缘 20 像素内或触屏轻点边缘 32 像素内展开。移开、翻页或停用 3.5 秒收起。Tab 键聚焦时保留当前栏，方向键和 F8 可直接使用。底栏展开时抬高剧情字幕和对话输入，存档警告独立显示。修正关闭目录后旧按钮失焦误收起另一栏的问题。
- 验证｜`npm.cmd run build`、`git diff --check` 通过。Playwright 在 Chrome 与 Edge 分别运行 `tests/projection.spec.ts`，各 10/10 通过，包含模拟触摸、Tab、独立唤出及课内往返。另用 Edge 复验停留后收起及底栏与字幕、输入区无重叠。Chrome 检查 1024×768、1280×720、1366×768、1920×1080、2552×1308 共 190 个状态无页面溢出。新截图见 [封面](evidence/auto-hide/01-cover.jpg)、[门口相撞](evidence/auto-hide/01-encounter.jpg)、[上栏](evidence/auto-hide/01-tools.jpg)、[下栏](evidence/auto-hide/01-controls.jpg)、[办公室](evidence/auto-hide/01-office.jpg)、[第十课](evidence/auto-hide/10-cover.jpg)、[沙盒](evidence/auto-hide/10-lab.jpg)。旧截图保留为历史。真实投影与触摸硬件未实测，本轮未调用云端。
- 下一步｜本次界面改动已收尾。现场试讲时可按 F11 隐藏浏览器自身的地址栏，检查投影边缘能否正常唤出控件。

## 2026-12-14 09:43 +08:00 · E01、E10 投影及六角色问答 · 已完成本机演示，现场待复核 · Codex → 任课教师、课堂整合人

- 目标与范围｜只交付 E01 / T01 / K001、K002 和 E10 / T04 / K172。依据 [PRD v1.3](../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) P2、P3、P5、P6、P7、R1–R4、R6、R7、R11、R12、R15，[映射](../../docs/星火数科_启动评审/课程与工单映射.json)、[工单 04](../../docs/星火数科_开发前准备/02_工单04双课脚本与验收.md)及外部《全课程24次课教案_技术校订版.docx》表 1、10。用户指定 24 次 48 学时，教室 8 次、机房 16 次。场地次数和理论实验学时是不同统计口径。
- 工作现场｜d6fd 工作树，分离 HEAD `c190810`。依赖本机已有未跟踪主程序 0.3.0、AG04、AG05、phase3、living-office 及首幕视频。只读比对了原工作区，补齐已有依赖及两处资料链接指向的忽略目录 ag04/dist、office-motion/dist，未运行早期原型。原工作区、共享事实源和原课包未改。未暂存、提交、合并或推送。并行三组工作已收尾。
- 已完成｜[启动两课](启动两课.cmd) 使用本机 Node.js 24、端口 4261 和独立的 `.local/demo.sqlite`。直接打开 [第 1 课](http://127.0.0.1:4261/?demo=1) 或 [第 10 课](http://127.0.0.1:4261/?demo=10)。原课堂课次菜单也有投影入口。教师用方向键、翻页笔或“下一页”，课号或页码开目录，F8 暂停，Esc 收起对话。两课各 14 页。班级和选角沿用原服务，未选时默认小陈。演示选择、回查仅在当前网页按班暂存，刷新重置；不记录学生成绩。机房发放 [个人跟做单](第10课-个人跟做单.html) 和 [只读核对脚本](../../docs/课堂样板/第10次课-练习库核对.sql)。
- 关键决定｜沿用用户最新的电子邮件交单、职称昵称和按需求助。门口片段截取已有漫剧约 5 秒，静音字幕，减弱动态或媒体失败可继续。电脑是任务入口，点人只谈工作，老周通过白板来电头像参与。主管给业务要求，格子衫陆工提示验证方法。预设对话与在线接话已标明，不安排窥屏或遮挡。仅按教师点名接话，传递上一句公开回复。服务端读取已有环境变量，固定调用 [DeepSeek Chat](https://api-docs.deepseek.com/)，按角色、课页、选择生成合成摘要，附当前提问和最近两轮同角色问答。对话不落库，凭据等按规则拦截，不能识别一切私人文本。只问合成案例。可点击中断，离线明确显示预设提示。
- 教案适配｜首课以投影讲解首次连接，个体连接需在机房补验。第十课保留教案 8、30、25、20、7 分钟的节奏，将 SCT 的 6/5/12 行及加院长列迁移为湘农鲜达的 1/2/4 行及商品产地列。P1 库存 5 来自新盘点，不能由首课两张单据推导。按项目要求，同库重跑保留原行，未采用删除同名库做法。教师电脑采用固定 SQLite 内存副本实算。SQL Server 示例和机房反馈分开，AI 不执行 SQL 或判断是否过关。
- 验证｜构建和类型检查通过。70 项单元及服务测试、Chrome 原课堂 28 项与投影 6 项、Edge 投影 6 项通过。旧集成测试默认首页为 E09，原工作区复现新班已从 E01 打开，改为测试明确选择 E09，并更新淘汰的办公室画面定位。演示页四种尺寸共 [152 个状态](evidence/layout.json) 无页面溢出。两课六人各问一次，加每课陆工追问一次和点名同事接话一次，[16 次合成实连](evidence/online.json) 均返回 live。中断、离线、敏感输入以模拟上游、浏览器断路和本机连接关闭测试。未实测目标投影后排、课堂计时、机房 SQL Server、同桌真实换机、重打 Windows 课包或断外网的真实教室。
- 下一步｜任课教师先打开第 1 课第 6 页和第 10 课第 8 页走下列闭环，再在两个独立 SQL Server 练习库核对空库起点、三表、异常输入、改表保留和同版本重复执行，保留脱敏的原始反馈。整合时带入本次源码及其未跟踪依赖，不能只取基线提交。

### 试讲与截图

1. [第 1 课课题](evidence/1-cover.jpg) → [目标](evidence/1-goals.jpg) → [门口相撞](evidence/1-encounter.jpg) → [办公室](evidence/1-office.jpg) → [主管邮件](evidence/1-mail.jpg)。打开附件，圈共同订单号。请同学举手，教师代选“立即补发两箱”。回办公室点陆工看[预设线索](evidence/1-mentor.jpg)，自由[追问](evidence/1-live.jpg)后可请[小唐接话](evidence/1-reply.jpg)。退出并回电脑，[核对证据](evidence/1-proof.jpg)再看[小结](evidence/1-conclusion.jpg)。继续三问、台账覆盖、DBMS、[课程地图](evidence/1-map.jpg)、考核、连接和[目标回顾](evidence/1-review.jpg)。
2. [第 10 课课题](evidence/10-cover.jpg) → [目标](evidence/10-goals.jpg) → 办公室 → 邮件 → [任务书](evidence/10-brief.jpg)。核对库后看[建表示例](evidence/10-sample.jpg)。第 8 页代选“能写入”，回办公室点[陆工](evidence/10-mentor.jpg)，可[追问](evidence/10-live.jpg)和请[苏师姐接话](evidence/10-reply.jpg)。回电脑[先写订单](evidence/10-proof.jpg)，再[先写客户](evidence/10-conclusion.jpg)；比较 1/0/0 与 1/2/4。随后[补产地](evidence/10-origin.jpg)、试 −5、0 和 C999，[交换复跑](evidence/10-exchange.jpg)，最后[回顾目标](evidence/10-review.jpg)。

### 接手文件

- 最终复验｜`npm.cmd run verify` 返回 0，70 项测试和 34 项 Chrome 回归全过。Edge 两课另跑 6 项全过。两个投影地址及服务就绪接口均为 HTTP 200。已验证启动脚本能识别同目录运行中的实例。资料检查 `python -X utf8 tools/context.py check` 通过 827 处链接，按工具默认设置跳过 17 处外部路径。`git diff --check` 通过。
- [演示入口](../../src/main.ts)、[课次菜单](../../src/components/Panels.vue)、[投影](../../src/demo/Projection.vue)、[课页与目标](../../src/demo/outline.ts)、[版式](../../src/demo/demo.css)、[办公室](../../src/demo/OfficeScene.vue)、[对话](../../src/demo/Conversation.vue)、[首课任务](../../src/demo/IntroTask.vue)、[机房演示](../../src/demo/Experiment.vue)、[沙盒](../../src/demo/lab.ts)、[跟做单生成](../../src/demo/handout.ts)。
- [启动](../../server/index.ts)、[服务](../../server/app.ts)、[角色与安全边界](../../server/demo-ai.ts)、[打包清单](../../scripts/package.mjs)。本地复验用 `npm.cmd run verify`，Edge 设 `CLASSROOM_BROWSER=msedge` 后执行 `npm.cmd run test:ui -- tests/projection.spec.ts`。浏览器回归拦截模型请求，不消耗在线额度。
- [问答测试](../../tests/demo-ai.test.ts)、[沙盒测试](../../tests/demo-lab.test.ts)、[跟做单测试](../../tests/demo-handout.test.ts)、[两课回归](../../tests/projection.spec.ts)。原测试仅适配入口及画面定位，涉及 [共用环境](../../tests/classroom-fixture.ts)、[课堂](../../tests/classroom.spec.ts)、[首课](../../tests/e01.spec.ts)、[第二课](../../tests/e02.spec.ts)、[第二阶段](../../tests/phase2.spec.ts)。

## 2026-12-14 08:42 +08:00 · E01、E10 演示及角色问答 · 进行中 · Codex → 课堂整合人

- 目标与范围｜按最新授权只做 E01 / T01 / K001–002 和 E10 / T04 / K172。两课顺序投影，办公室人物可点，主角电脑接邮件，独立实验跟做。
- 工作现场｜独立工作树 d6fd，分离 HEAD c190810。已逐文件比对主程序、配置、测试和公共素材，与原工作区当时未提交版本一致。AG05、E02 已在代码中，早于两者的协调交接已过时。原目录只读。当前分工为主界面与整合、沙盒及测试、离线页及测试、服务端问答及测试，按路径隔离。
- 已完成｜核对技术校订版 DOCX 24 课和第 1、10 课正文。已有依赖离线复制。已确认教师机服务环境有配置，未读取输出密钥。
- 关键决定｜按用户要求发邮件代替纸质交单。教案 SCT 的三关迁移到湘农鲜达，合成数据沿用商品、客户、订单 1/2/4 行。保留现有主程序和各课入口。
- 验证｜[内存实验](../../src/demo/lab.ts)测试通过。界面、角色连通和机房未实测。
- 下一步｜整合演示入口、联测，补截图和交接。
