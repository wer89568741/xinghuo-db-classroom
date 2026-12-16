# AG06 · 第 24 课《备份恢复与安全管理》交接

## 2026-12-16 08:44 +08:00 · AG06 / AG11–13 当日试讲整合 · 已完成 · Codex → 任课教师

- 目标与范围｜整合 AG13 最终课件和教师资料，修正 F8，另打教师包。main 68dc696 领先 2，保留原 PRD 单行修改和各未跟踪工作目录，未提交或推送。
- 使用入口｜[新版教师整合包](https://github.com/wer89568741/xinghuo-db-classroom/releases/tag/2026.12.16-ag13) 全部解压后双击根目录“双击启动课程大厅.cmd”，或使用已重启的 http://127.0.0.1:4326/ 。选第 24 课 → 教学准备 → 教学资料；教师资料文件夹中有单页 PDF、Markdown 速查表、90 分钟讲稿和应急手册。[学生包](../../../交付/第24课-备份恢复与安全管理-AG13版-学生SQL实验包-20261216.zip) 单独分发。保留 00:25 老整合包。
- 已完成｜[大厅服务](../../../public/platform/server/serve.mjs) 接入 AG13 教师材料与学生下载；[打包](integration/platform/package.py)、[单页打印版生成](integration/platform/quickref.py)、[整合测试](integration/platform/verify.mjs) 同步更新。修订 [AG13 速查表](../ag13-classroom-polish/docs/AG13-一页纸教师讲台速查表.md) 及交付副本。F8 暂停画面和计时，阻止新 SQL，已提交的 SQL 继续执行。未改 public/e24 或 SQL。
- 验证｜967 个文件解压逐件校验，独立包的 362 项课程及运行时文件全部相同，仅用大厅入口和说明替代独立启动器及说明。168809233 字节，SHA256 a8e21d659c7fb23bdcbce34e7cb783063972b12c2cb478e3c970be3ce8181f7d。随包 Node 和 Edge 通过教师资料、学生隔离、F8 文案、连接失败回退、Esc/F7/F8、续讲、办公室转场和预演隔离回归。PDF 经 Poppler 渲染检查为单页 A4。实库沿用 AG13 00:40 的 [50 项回归](evidence/v5/live-report.json)，本轮未连接实库。
- 下一步｜今天使用名称含“AG13教师整合版”的包。历史中止测试资源仍沿用 00:27 的保护说明，未作清理。

## 2026-12-16 00:27 +08:00 · AG06 / AG11 + AG12 第 24 课整合 · 已接入，旧 QA 轮次待复核 · Codex → 任课教师、整合人

- 目标与范围｜按教师指令把 AG11 通用大厅、启动页和 Esc 控制台接入 AG12 实训及 E24 现有办公室、双主角过肩转场。入口 [启动课程大厅.cmd](../../../public/platform/启动课程大厅.cmd)，本机 http://127.0.0.1:4326/ 。选择第 24 课，别把 4320、4330 预览入口当整合版。
- 工作现场｜main 68dc696 领先 2。保留既有 PRD 单行改动、public/e24 与各未跟踪工作目录。AG13 并行负责 E24 的界面、剧情、音效和文档，本轮没有覆盖这些文件。未改共享资料或提交、推送。
- 已完成｜新增 [public/platform](../../../public/platform)（AG11 所需 web、core、adapters、server 与启动器），同源调用 E24 原服务，保留 AG12 环境检测、已有库只读和独立实验空间。正式课堂默认模拟，实库由教师在教学准备或课中实验环境明确切换。预演与正式课分档。学生资料为四表 PDF、记录页、00–07 和学生包。其余 23 课沿用内容预览。
- 关键决定｜[engine.mjs](../../../public/e24/engine.mjs) 修复有本轮完整基线的 RESTORING 库续接差异误报 3118。需验证归属、文件头与完整链，单独差异不能建新库。更新 [main.mjs](tests/main.mjs)、[workstation.mjs](tests/workstation.mjs) 适配界面、分辨本轮和历史介质并核对其他文件未变化，保留未签收直接收课断言。[package.mjs](package.mjs) 加齐七项入口依赖及清单断言。
- 验证｜node work/antigravity/ag06/check.mjs --live 50 项通过，含离线与 SQL Server 2019 九幕、双步骤差异、时间点恢复及权限回收。[实测报告](evidence/v5/live-report.json) 末轮 XH24_T825D66AF9163 四库已按归属回收，五个保护库元数据不变且在线。node work/antigravity/ag06/package.mjs 双包解压与启动通过，[独立包报告](evidence/v5/package-report.json)。20261214 包未动。
- 交付｜教师整合 ZIP（本机 `../../../交付/星火数科-课程大厅与第24课-教师整合版-20261216.zip`） 168588400 字节，SHA256 15861997817838A75E3B67B79D7D40A0A1FF444786DC4E5B60AB5B74E2F8E9E7。[打包脚本](integration/platform/package.py) 963 项逐件校验，解压后双击“双击启动课程大厅.cmd”。[Edge 验证](integration/platform/verify.mjs) 参数为解压根目录，唐悦另加 --tang。使用包内 Node 和本机替身验证手动连接失败回退、F7/F8、续讲、预演隔离以及两人进入桌面，实库验证由上面的独立课回归负责。截图见 [控制台](integration/platform/console.png)、[实验环境](integration/platform/env.png)、[陈一航](integration/platform/chen-desktop.png)、[唐悦](integration/platform/tang-desktop.png)。
- 待复核｜此前 3118 失败轮次 XH24_T47CE85CB23F3、_Full、_Diff 由 fixture 保护停留原状，_Diff 当时仍在还原，见 失败画面（本机 `tmp/preview/live-failed.png`）。后续成功轮次不会接管旧资源，未越过归属保护，不得把它们当课堂库或手工强删。python -X utf8 tools/context.py check 报 AG13 的 docs/VOICE_AND_ART_AUDIT.md 第 40 行相对路径多退一级，留给该并行组修正。未进行真人投影、线上 AI 或全学期实训验收。
- 下一步｜实训环境维护者单独复核上述遗留 QA 资源，整合包冻结在 00:25，00:26 AG13 仍更新 ssms-layout.js、story-ag13.js，4326 读取当前磁盘。AG13 完工后按需再出快照。教室直接从 4326 进入 E24，独立授课与预演的存档均限同浏览器同地址。

## 2026-12-15 23:32 +08:00 · AG06 E24 / T10 九幕试走与逐步截图讲稿 · 已完成 · Codex → 任课教师

- 目标与范围｜接手教师差异备份后的 Edge 教学模拟，走到下班，按四表手册、00–08、邮件和角色对话制作 12 月 16 日 45 + 45 分钟教师用稿。main 68dc696 领先 2，沿用既有 PRD 单行改动与未跟踪课件。AG11 / AG12 独立占用。本轮未写课件、共享资料、学生包或教师 ZIP，未连接实库、提交或推送。
- 入口｜单文件离线讲稿和图册（本机 `../../../交付/第24课-逐步截图讲稿-20261216.html`） · 14 页 A4 教师讲稿（本机 `../../../交付/第24课-教师讲稿-20261216.pdf`） · 251 页分步投影图册（本机 `../../../交付/第24课-分步投影图册-20261216.pdf`）。源稿与校样在 [试讲-1216](试讲-1216/)，按 [图注](试讲-1216/图注.txt) 串联连续截图，图号按放映顺序重排。
- 验证｜原轮 C 走至玻璃门，交接导出到本机下载目录，开场预判未记录。_Full 3/4/155，_Diff 4/6/152，_Time 5/8/148 且原价和王五 185 元均保留。08 六项返回 0、229、229、0、229、229，身份恢复 dbo。另起离线模拟逐步补拍，图中时钟与教师原轮不同，均不可照抄。见 补拍记录（本机 `试讲-1216/extra.log`）。
- 成品复核｜排版（本机 `试讲-1216/build.py`）、Edge 出稿及交互检查（本机 `试讲-1216/render.mjs`）、PDF 核对（本机 `试讲-1216/proof.py`） 已运行。14 页无溢出，HTML 251 张全部解码，抽测放大、跳图、返回与翻图。投影 PDF 251 页逐页核图号与图像，另看 讲稿总览（本机 `试讲-1216/teacher.png`） 及 投影抽样（本机 `试讲-1216/show.png`）。111 和 128 为两次还原选项，162 与 211 为恢复时间，221、228 为验收。
- 下一步｜12 月 16 日课前打开讲稿第 1 页，教师 C 模拟开新一轮。真人 90 分钟、机房后排投影、学生实机未测，课前留意并行开发造成的界面差异。无需清理或重建既有库。

## 2026-12-15 23:19 +08:00 · AG06 E24 / T10 试讲备课 · 进行中 · Codex → 任课教师

- 范围与现场｜main 68dc696 领先 2。教师委托从差异备份后接手原 Edge C 模拟轮次，完成九幕并制作 90 分钟逐步截图讲稿。AG11、AG12 独立开发中，未写其路径。
- 已完成｜本轮 03、04、05、06、Log2、时间线、07、08、模拟交接、通话和下班已完成。Edge 课堂停在玻璃门。Downloads 中有 值班交接-XiangNong_Lab-C.txt。原轮 05 时间 23:14:31。未实连 SQL，未改课件。
- 关键决定与验证｜以课堂原轮模拟为准，另由 离线图册采集（本机 `试讲-1216/capture.py`） 复用项目离线测试补拍全流程，补拍时钟不可借给学生。资料检查通过。图册与讲稿正整理，下一步完成排版及逐页复检。

## 2026-12-15 21:37 +08:00 · AG06 E24 / T10 窗口标题栏 · 已完成 · Codex → 任课教师

- 目标与范围｜按教师截图移除七个应用的独立全屏按钮，保留最小化、最大化或还原、关闭和四边四角缩放。
- 工作现场｜main 68dc696 领先 2，原 PRD 及其他会话目录未动，未提交或推送。
- 已完成｜更新 public/e24 的 desktop.js、desktop-icons.js、desktop.css、app.js、先读我.txt 及 [窗口测试](tests/windows.mjs)。还原状态（本机 `evidence/v5/window-small.jpg`） · 最大化状态（本机 `evidence/v5/window-maximized.jpg`）。
- 关键决定｜取消单应用全屏及其 Esc 分支，只在授课控制栏保留整页全屏。此条取代 21:29 的单窗口全屏说明。
- 验证｜[七窗口三键及 56 个缩放点](evidence/v5/windows.json)、[只读回归 39/39](evidence/v5/read-report.json)、[双包解压启动](evidence/v5/package-report.json) 通过。教师包 SHA256 为 3AB267E763E935579AEC9D28679AC5EBC56D23A9198294491C5EAB67A680061F，学生包不变。SQL 逻辑未变，未做实库写入。
- 下一步｜已打开的网页刷新生效。目标机房投屏和真人试讲仍待现场核对。

## 2026-12-15 21:29 +08:00 · AG06 联机问答、窗口与开场修订 · 已完成，转场精修仅交委托 · Codex → 教师 / Google AG08-R2

- 目标与范围｜E24 / T10，修复唐悦自我介绍误回退、七个应用的窗口操作和开场黑块。按教师要求只给 Google 写 [AG08-R2 双主角过肩镜头精修提示词](AG08-R2-双主角过肩镜头精修委托.txt)，本轮不替换镜头。
- 工作现场｜main 68dc696 领先 2，PRD 既有改动与各并行目录保留。仅写 public/e24、当前 AG06、两份当日交付件及摘要。回退件见 21:17（本机 `rollback/20261215-2117/`） 和 21:23（本机 `rollback/20261215-2123/`）。未提交或推送。
- 已完成｜修改 agents.mjs、app.js、story.js、先读我.txt、desktop.js/css、desktop-icons.js、index.html、cinema.js/css，更新 tests/main.mjs，新增 [角色测试](tests/role-dialogue.mjs)、[窗口测试](tests/windows.mjs)。教师包（本机 `../../../交付/第24课-陆工休假的一天-教师离线课包-20261215.zip`） 137017622 字节，SHA256 95BF7959D1CA8F00CE024CFEDF45FDE38ADA199869BFBE82A12B708E940D306C。学生包内容及校验值不变。
- 关键决定｜纯文件模式只用本地对白，启动本机服务后可在服务地址追加 ?practice=simulation 进入 C 模拟并使用 DeepSeek。只对回复开头同一虚构角色自报姓名做窄范围识别，用户输入保护不变。窗口还原时拖四边四角，最大化保留任务栏，全屏隐藏任务栏，退出恢复。浏览器不支持原生全屏时填满网页。湘江底片提前加载，画布在首帧就绪前隐藏。
- 验证｜DeepSeek 联机用两个合成问题实测连续两轮收到 deepseek 回复，无 SQL 请求，见 联调截图（本机 `evidence/v5/deepseek-role.jpg`）。延迟开场解码（本机 `evidence/v5/loading.jpg`） 无黑块。[七窗口 56 个缩放点](evidence/v5/windows.json)、全屏、最大化、还原、刷新尺寸通过。[check.mjs --read](evidence/v5/read-report.json) 39/39，SQL 只读 00，未修改数据库逻辑或重跑实库写入。[打包复验](evidence/v5/package-report.json) 357+10 件，解压和双模式启动通过。
- 下一步｜教师刷新联机排练页，换机请解压新版并双击启动第24课.cmd，在 Alt+M 检查新电脑的 DeepSeek 配置。真实机房仍待核。过肩穿帮问题未修，Google 仅在独立目录制作候选版，回交后再核对正式接入。

## 2026-12-15 21:17 +08:00 · AG06 第 24 课试讲整合 · 本机已完成，机房待核 · Codex → 任课教师

- 目标与范围｜12 月 16 日 90 分钟，E24 / T10，K144–156、K163–170。只合入适用于本课的开场、AG07、AG08 和 AG09 玻璃门原画。保留 AG06 四表手册与九幕，未接入 AG09 实验脚本及 AG10。
- 工作现场｜D 盘项目 main 68dc696 领先 2。PRD 既有修改和其他并行目录原样保留。未改共享资料、未暂存、提交、推送。先前 18:25 双包及报告留在 回退目录（本机 `rollback/20261215-1825/`），13:18 及 20261214 旧版也已验哈希。
- 已完成｜61 秒无声演示（本机 `evidence/v5/E24-preview.mp4`） 前约 43 秒为课件实录，后 18 秒为九幕模拟截图选段。[本机排练](../../../public/e24/index.html) · 两页走课单（本机 `evidence/v5/走课单.pdf`） · 机房检查（本机 `evidence/v5/机房检查与应急方案.pdf`） · 教师 ZIP（本机 `../../../交付/第24课-陆工休假的一天-教师离线课包-20261215.zip`） · 学生 ZIP（本机 `../../../交付/第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip`）。
- 修改文件｜public/e24 下 index.html、app.js、office.js、story.js、cinema.js/css、server.mjs、先读我、走课单、assets/epilogue.png、opening、living、shoulder。适配见 [开场](integration/opening/HANDOFF.md)、[办公室](integration/living/HANDOFF.md)、[过肩转场](integration/shoulder/host.js)。本目录 package.mjs、tests 下 main、package-check、cinema、preview-integrated 和 [v5 证据](evidence/v5/)。
- 关键决定｜课堂按页停住，S 跳至终画，R 重播。进电脑完整推镜一次，之后短镜头往返，Esc 可跳过。F7 安静仍可操作，F8 定格，未改变已提交任务跟踪。初次实连切模拟时发现两个来源标签，现仅保留底栏的一个，复验通过。学生仍使用 14 页手册、SQL 00–07 和记录单。04 后做 05 前切回原库，时间点还原改选数据库源和四份备份。
- 验证｜[check.mjs --read](evidence/v5/read-report.json) 38/38，含离线九幕、三档分辨率、23 句解码、SQL Server 2019 只读 00 和路径隔离。[双主角宿主测试](evidence/v5/cinema.json) 实测两人开场、暂停、静音、进退镜头、SQL 草稿及跳幕。integration/shoulder/check.mjs 独立 file 与 HTTP 六路通过。[双包](evidence/v5/package-report.json) 解压逐件核对及 Edge 离线、本机 HTTP 启动通过，最终 SHA256 与交付旁文件一致。教师 357 项 137014498 字节，学生 10 项 810342 字节，学生摘要不变。未改 SQL 逻辑，未运行 --live 或重做实库写入，上一版实库证据另见 v4（本机 `evidence/v4/live-report.json`）。
- 下一步｜教师完整解压，用启动第24课.cmd，核对当前模式、00、两台学生机的独立实例及备份还原权限、投屏和音量。有同名库或权限不明时避免写入，可从 index.html 排练。现场机房和真人 90 分钟全程尚未实测。

## 2026-12-15 21:13 +08:00 · AG06 第 24 课试讲整合 · 进行中 · Codex → 任课教师

- 目标与范围｜E24 / T10，将两页开场、AG07 动态办公室、AG08 双主角转场、AG09 玻璃门原画接回四表九幕正式课件，排除 AG10。
- 工作现场｜main 68dc696 领先 2。原 PRD 和并行目录保留，另见 AG10 并行目录。已将 18:25 双包、校验及报告校验留存在 回退目录（本机 `rollback/20261215-1825/`）。
- 已完成｜[整课入口](../../../public/e24/index.html)、[镜头控制](../../../public/e24/cinema.js)、[双主角测试](tests/cinema.mjs)。开场、办公室及过肩镜头适配源码在 [integration](integration/)。
- 关键决定｜教师手动翻页。主角、剧情与 SQL 状态仍由 AG06 管理，菜单可直接跳幕。原课件的模拟和实测隔离，未改 SQL 逻辑。
- 验证｜离线九幕及两位主角 F7、F8、草稿、跳幕通过。首次只读回归因重复运行模式标识停在路径切换，已合并提示，正在重跑。
- 下一步｜复验 [v5 证据](evidence/v5/)，刷新两包、校验摘要和解压双模式，真机房与 90 分钟真人课待教师现场核验。

## 2026-12-15 18:25 +08:00 · AG06 第 24 课第二轮升级 · 已完成 · Codex → 任课教师及接手人

- 目标与范围｜[12 月 15 日虚拟电脑与 SSMS 委托](20261215-虚拟电脑与SSMS开发委托.txt)、[全项目方向](全项目开发方向-虚拟办公电脑.md) 及用户两项架构补充。E24 / T10，K144–K156、K163–K170。只交付数据库第 24 课。保留四表手册、九幕、教师单屏、F7/F8、23 句音频及既有成果。
- 工作现场｜D:/DATA_BASE，main 68dc696，领先 origin/main 2。原有 PRD 单行改动与未跟踪 public/e24、work/antigravity/ag06 仍在，另有 work/ag06-opening 与 work/antigravity 下 ag07-living-office、ag08-transition、ag09-swarm，均未介入。未修改共享任务板、索引或其他课次，未暂存、提交、推送或部署。
- 交付入口｜教师 ZIP（本机 `../../../交付/第24课-陆工休假的一天-教师离线课包-20261215.zip`） · SHA256（本机 `../../../交付/第24课-陆工休假的一天-教师离线课包-20261215.zip.sha256.txt`） · 学生 ZIP（本机 `../../../交付/第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip`） · SHA256（本机 `../../../交付/第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip.sha256.txt`）。先看 [先读我](../../../public/e24/先读我.txt) 和 [走课单](../../../public/e24/走课单.html)。教师包解压后本机实训用 `启动第24课.cmd`，独立教学模拟用 `index.html`。同名库已存在时优先用 C，不重置已有环境。
- 已完成｜回归与交付报告（本机 `evidence/v4/回归与交付报告.md`） 含修改文件、手册对照、截图、4 份真实介质元数据及完整哈希。企业桌面（本机 `evidence/v4/live-00-desktop.png`） → 备份文件（本机 `evidence/v4/live-19-compare-bak.png`） → 定位设备（本机 `evidence/v4/live-21-locate-backup.png`） → 另库计划（本机 `evidence/v4/live-23-restore-plan.png`） → 回查邮件（本机 `evidence/v4/live-33-result-mail.png`）。上线边界、四层关系和其他课程扩展见 [平台架构与未来部署说明](星火数科虚拟实习平台架构与未来部署说明.md)。
- 关键决定｜仅从后端核准的课堂介质清单显示路径，按文件头与历史复核。确认设备后仍须核对目标、文件和选项。未归属本轮的原库或副本仅供对照，不出具回执。缺项登记待办，只有同轮证据齐全才正式签收。学校登录、选课、资源分配、云存储及新课程另立项目，当前没有学校连接。
- 验证｜独立 `node work/antigravity/ag06/check.mjs --read` 37/37（本机 `evidence/v4/read-report.json`）、`--live` 48/48（本机 `evidence/v4/live-report.json`）。最终 XH24_TC36432A38542 及副本共 4 库由原隔离流程核对收回，5 个保护库保持 ONLINE 且元数据一致。保留每轮生成的 .bak 和 .trn，不单独运行 99。`node work/antigravity/ag06/package.mjs` 双包验收（本机 `evidence/v4/package-report.json`），解压 101 + 10 个文件逐一验哈希，启动脚本 ASCII / CRLF，20261214 和 13:18 回退件（本机 `rollback/20261215-1318/`） 不变。正式教师包解压后 Edge 离线 34/34（本机 `evidence/v4/offline-report.json`），追加仅测试代码的交接下载核验后 Chrome 离线 35/35（本机 `evidence/v4/chrome-offline-report.json`）。随附 Python 运行 `tools/context.py check` 和 `git diff --check` 通过。
- 下一步｜开发与打包无待办。12 月 16 日按 [机房检查与应急方案](../../../public/e24/机房检查与应急方案.html) 现场复核独立实例、00、文件和数据库权限、中文版 SSMS、投影与声音。教师原版手工演练、网页实测、模拟分别记载。尚未在目标机房完整走课，未调用付费模型或接入学校服务器。

## 2026-12-15 16:33 +08:00 · AG06 第二轮最终实库回归 · 进行中 · Codex → 任课教师及接手人

- 目标与范围｜E24、T10 四表九幕，按机房委托与平台架构补充。共享区域和课次范围不变。
- 工作现场｜main 68dc696 领先 2，未提交状态同 16:22。两份 20261215 ZIP 正在临时区校验及替换，未出具最终哈希前以最终交接为准。
- 已完成｜[平台架构与未来部署说明](星火数科虚拟实习平台架构与未来部署说明.md) 九节完成。补齐 00 前置检查、非本轮只读数据不生成回执、同轮刷新续课、系统报错隐去个人路径、本机 AI 设置与 QA 隔离。
- 关键决定｜整个 UI 实测在 --qa 下执行，同轮重新加载第 8 幕时不重复提交，文件属性和备份集分别记录。仅查看手册和原版截图，不接管原版软件。
- 验证｜独立运行 node work/antigravity/ag06/check.mjs --read 37/37（本机 `evidence/v4/read-report.json`） 和 --live 48/48（本机 `evidence/v4/live-report.json`）。本次 XH24_TC36432A38542，05 返回 16:32:45，4 库已由原 fixture 核验收回，5 个受保护库的原有元数据一致且 ONLINE。两份 .bak 和两份 .trn 留存。走课单、应急、学生记录分别 2、1、1 页。
- 下一步｜核实解压包、源文件、校验值、旧包、资料检查和 git diff --check，写最终报告和交接。

## 2026-12-15 16:22 +08:00 · AG06 第二轮离线与跨课程架构 · 进行中 · Codex → 任课教师及接手人

- 目标与范围｜E24、T10 和用户两项架构补充。只写 public/e24、AG06 开发与证据、交付中两份 20261215 ZIP 及其校验。当前还未替换正式包。
- 工作现场｜D:/DATA_BASE，main 68dc696，领先 2。保留预先修改的 PRD、未跟踪 public/e24 与本目录。现场另有 work/ag06-opening、work/antigravity 下 ag07-living-office、ag08-transition、ag09-swarm，不参与其他目录写入。
- 已完成｜[注册入口](../../../public/e24/applications.js)、[课程配置](../../../public/e24/course.js)、[实验适配器](../../../public/e24/sql-lab.js)、[桌面与文件窗口](../../../public/e24/explorer.js)、[剧情](../../../public/e24/story.js) 及教师资料联调。04、07、08 依据同轮结果形成回查邮件，失败不签收。[平台说明](星火数科虚拟实习平台架构与未来部署说明.md) 正在补充。
- 关键决定｜按课程选择软件和实验执行器，按机房条件选模式。无需安装新依赖。13:18 两份旧包及校验保存在 回退目录（本机 `rollback/20261215-1318/`），先在本目录临时区完成解压与内容校验再复制到交付。
- 验证｜离线 31 项（本机 `evidence/v4/offline-report.json`） 已过，包含三档分辨率、150% 长路径、故障模拟、交接与续课、23 句音频。package.mjs --verify-only 早一版预打包通过。上次实库通过情况见下，最新修改仍待复跑。
- 下一步｜完成路径隐私、未归属库证据与 00 校验，补齐平台说明，再独立执行 --read、--live、打包与资料复核。

## 2026-12-15 16:00 +08:00 · AG06 第二轮实库闭环 · 进行中 · Codex → 任课教师及接手人

- 目标与范围｜E24、T10 四表真实 SQL Server、桌面与网页 SSMS 逐层对照。仅走已授权隔离流程，保留所有实盘备份。未接学校服务器。
- 工作现场｜main 68dc696，其他未提交路径同前。教师说明和学生实验记录已更新，尚未重新打包。
- 已完成｜首次完整实测报告（本机 `evidence/v4/live-report.json`） 37 项通过。含两份备份（本机 `evidence/v4/live-19-compare-bak.png`）、设备文件选择（本机 `evidence/v4/live-21-locate-backup.png`）、时间线（本机 `evidence/v4/live-27-timeline.png`）、暂停跟踪（本机 `evidence/v4/live-31-pending-f8.png`）、交接（本机 `evidence/v4/live-10-handoff-ack.png`）。
- 关键决定｜首次 --live 在读取“内容”时测试未等待主窗异步状态，已由原 fixture 核验收回 XH24_T82FB0088D9D0，新生成的完整备份保留。补主窗进度及等待逻辑后单独重跑。未单独执行清理脚本，不对备份文件做收尾操作。
- 验证｜node work/antigravity/ag06/check.mjs --live，全程使用全新 QA 前缀 XH24_T20947B24BFE4，按文件核对时间与字节，原流程核验并收回 4 库，5 个保护库的编号、文件标识、路径和在线状态前后一致。恢复时间取自该轮 05。此为本机网页 SSMS 实测，不代表机房原版客户端。
- 下一步｜完成三档分辨率长路径、界面异常和续课等补测，同步走课单、应急、手册、架构文档与打包脚本。按最终版本再执行独立 --read 及 --live 后交付。

## 2026-12-15 15:57 +08:00 · AG06 第二轮九幕及只读回归 · 进行中 · Codex → 任课教师及接手人

- 目标与范围｜E24、T10，按[委托](20261215-虚拟电脑与SSMS开发委托.txt)开发网页 SSMS、真实文件联动，加两项平台扩展要求。五个现有库和旧成果保护不变。
- 工作现场｜main 68dc696，领先 2。另见 work/ag06-opening/、work/antigravity/ag07-living-office/、work/antigravity/ag08-transition/ 未跟踪目录，均在授权范围外，不动。旧双包与 13:18 副本尚在。
- 已完成｜[对话框](../../../public/e24/dialogs.js)、[对象树](../../../public/e24/studio.js)、[实训引擎](../../../public/e24/engine.mjs)、[证据](../../../public/e24/evidence.js)、[交互回归](tests/workstation.mjs)、[边界回归](tests/services.mjs) 已接通。缺项只登记待办，正式签收独立。旧版本已有库只读。本机浏览器与 SQL 之间只传目录编号、课内文件名或备份集 ID。
- 关键决定｜停用自动换名，文件冲突须核对。设备列表确定时只核验备份集，还原前还要核对目标和文件。QA 测试默认不载入教师的语音、对话配置。
- 验证｜首轮 file:// 22 项、第一次 --read（本机 `evidence/v4/read-report.json`） 24 项通过，Edge 可播放 23 句音频。服务映射和故障注入新增 3 组通过，更新后全套待重跑。首次 --live 隔离回归正在执行，切勿同时另跑实库测试。
- 下一步｜先看 evidence/v4 的 live-report.json 与运行结果。补低分辨率长路径、故障、暂停、续课和应急测试，更新讲义和架构说明，重跑后再验包。

## 2026-12-15 15:35 +08:00 · AG06 第二轮桌面和课程接口 · 进行中 · Codex → 任课教师及接手人

- 目标与范围｜原委托加两项补充。首期只做 E24，预留同源部署、其他专业课程、公共桌面、存档和实验服务。学校服务器不接入，不改共享 PRD。
- 工作现场｜main 68dc696，既有改动不动。新增未跟踪的 work/ag06-opening/ 是本轮范围之外的独立目录，不做写入。研发仅在此目录与 public/e24。13:18 双包已留存。公共桌面和服务已接入，SSMS 对话框与现有自动化尚未配套，暂勿打包。
- 已完成｜新增 [课程清单](../../../public/e24/course.js)、[注册与存档](../../../public/e24/platform.js)、[实验适配器](../../../public/e24/sql-lab.js)、[本机文件适配器](../../../public/e24/file-service.mjs)、[桌面](../../../public/e24/desktop.js)、[应用装配](../../../public/e24/applications.js)、[资源管理器](../../../public/e24/explorer.js)、图标、样式与原创湘江壁纸。界面依据（本机 `evidence/v4/界面与测试依据.md`）。
- 关键决定｜窗口栈与文件关联按应用注册，课程和运行模式分开。文件清单按挂载点和已筛选的历史定位，真实写入补本轮归属检查，模拟独立虚拟文件。不执行 99，不手动收回任何资源。
- 验证｜[模型](tests/model.mjs) 7 组通过，node work/antigravity/ag06/tests/preview.mjs 通过 1366×768 模拟桌面、回收站还原、00 和双击 01。第二轮实连与完整回归未实测。
- 下一步｜从 dialogs.js 做原版备份和还原逐层确认，补 tests/main.mjs 测试与架构文档，按委托两次独立回归后验包。

## 2026-12-15 15:15 +08:00 · AG06 第二轮虚拟电脑与 SSMS · 进行中 · Codex → 任课教师及接手人

- 目标与范围｜已获教师授权，按[本轮委托](20261215-虚拟电脑与SSMS开发委托.txt)落地 E24、T10、K144–156、K163–170。仅写 public/e24、当前交付目录及 20261215 双包与校验文件。
- 工作现场｜D:\DATA_BASE 的 main 68dc696，领先 2 个提交。原 PRD 第 62 行、未跟踪的 public/e24 与本目录保留。其他会话暂停写入。任务板中“尚待开发”早于现行九幕四表版。
- 已完成｜核对 14 页手册与 v3 截图，13:18 双包及校验文件已原样复制到 rollback/20261215-1318（本机 `rollback/20261215-1318/`），逐个哈希相符，12 月 14 日旧包未动。新证据落在 evidence/v4。
- 关键决定｜现行目标列表自动换路径、设备直接勾选历史、磁盘属性未读取，需逐项改。后端先做本轮归属、只读文件清单和文件头核对，界面共用同一份课堂目录。
- 验证｜已确认提交号及三包 SHA256，随附 Python 运行 tools/context.py check 通过，Poppler 查看手册第 3–6、8、10–11 页。第二轮程序和实库尚未实测。
- 下一步｜从 engine.mjs、core.js 和 tests/main.mjs 着手。五库只保护，实库写入仅运行 check.mjs --live 的原隔离流程。

## 2026-12-15 15:10 +08:00 · AG06 虚拟电脑与网页 SSMS 开发委托 · 已完成（委托已写，待新会话开工） · Codex 讨论会话 → 新开发会话

- 目标与范围｜教师请新会话先开发第 24 课，原会话继续讨论其他细节。新会话收到教师启动指令后，先读[本轮完整开发委托](20261215-虚拟电脑与SSMS开发委托.txt)与[全项目方向](全项目开发方向-虚拟办公电脑.md)。新会话独占委托所列开发路径及本交接，原会话自本条起不再写入这些文件。
- 工作现场｜D:\DATA_BASE，main 68dc696，领先 origin/main 2 个提交。既有 PRD 第 62 行及未跟踪的 public/e24/ 和 work/antigravity/ag06/ 保留。Google Antigravity 已暂停写入。实物以当前磁盘为准，勿重克隆。
- 已完成｜仅新增委托原文和本条记录。优先打通 Windows 11 风格虚拟桌面、星火数科自有壁纸、此电脑、虚拟回收站、网页 SSMS 按设备逐层选回真实课堂备份并另库还原、依据回查交接。教学步骤对照四表手册，真实备份只读展示，回收站与系统隔离。保留 13:18 的五库保护和四表版本。
- 验证｜已核对三份 ZIP 哈希与 13:18 记录相符，随附 Python 执行 tools/context.py check 及 git diff --check 通过。本轮未改程序、连接数据库、打包、提交或推送。待开发功能未实测。
- 下一步｜新会话按委托直接实施。重点补充设备选文件和逐层确认的 GUI 回归。分别执行 --read、--live，实库写入测试只走隔离 QA。打包前保留可回退的 20261215 双包及校验文件。

## 2026-12-15 15:05 +08:00 · AG06 转全项目虚拟办公电脑方向记录 · 已完成（仅记录） · Codex → 任课教师、整合人及后续开发者

- 目标与范围｜教师确认整个数据库篇 E01–E24、T01–T10 采用外观、教学、剧情三层联动的虚拟办公电脑。本次只记录决定。
- 工作现场｜D:\DATA_BASE，main 68dc696，领先 origin/main 2 个提交。保留既有 PRD 第 62 行及未跟踪目录 public/e24/、work/antigravity/ag06/。Google Antigravity 已暂停写入。
- 已完成｜新增[全项目开发方向 · 虚拟办公电脑](全项目开发方向-虚拟办公电脑.md)，并更新本交接。以 E24 四表备份、此电脑查看实盘文件、SSMS 按设备逐层选回同一文件、另库还原与交接验收为例。未修改共享资料、代码、数据库或课包，未提交或推送。
- 关键决定｜Windows 11 风格与星火数科自有壁纸统一全学期体验。真实 SQL Server 操作产生可核对的结果，群聊、邮件和同事验收据此推进。真实练习数据仍采用合成样本。13:28 的外调原版客户端建议未获授权。
- 验证｜核对教师原话、13:31 记录及 [AG06 任务卡](../AG06.md)。资料检查使用随附 Python 执行 tools/context.py check，git diff --check 通过。三层联动是开发目标，本轮未实施、未实测。
- 下一步｜本次记录已完成。后续接手先读上述全项目方向，具体开发等待教师指令。

## 2026-12-15 13:31 +08:00 · AG06 第 24 课原版操作对照与桌面文件管理 · 进行中 · Codex → 任课教师

- 目标与范围｜E24、T10。教师进一步明确 B 的目标，网页 SSMS 要让学生对照原版找得到相同位置和下一步，桌面需有“此电脑”和“回收站”，能像教师演练时一样进文件夹比较备份文件大小。仍在讨论，未授权改程序或外调客户端。
- 工作现场｜原目录 main 68dc696，领先 2 个提交，保留 PRD 第 62 行及两个未跟踪目录。Google Antigravity 已暂停写入。本轮仅追加本条。
- 已核对｜用 pdfplumber 检索[四表手册](学生操作手册/第24课_SQLServer备份与还原_学生操作手册.pdf)，用 Poppler 查看第 3–5 页。对照 [dialogs.js](../../../public/e24/dialogs.js) 的 backupView、subBody，原版目标列表为“添加、删除、内容”，网页为“添加、移除、浏览”。还原设备原版经“添加”进文件夹再逐层确定，网页直接勾选历史记录。当前无独立资源管理器或回收站。[engine.mjs](../../../public/e24/engine.mjs) 中的备份历史大小取自备份集，未取磁盘文件长度。
- 关键决定｜建议以手册截图的按钮位置、菜单层级、弹窗顺序与结果为验收依据。此电脑按 00 或备份窗口所示的实例目录打开，实连仅查看获准的课堂文件及其实际属性，模拟明确标注。手册 3.36 MB 和 1.05 MB 只作示例。SSMS “删除”仅移走目标行，原文件仍在，回收站不增加记录。回收站仅管理虚拟练习文件的建议待教师确认，禁止触碰真实备份和系统回收站。
- 验证与下一步｜仅静态对照资料和代码，未连接数据库、读写实盘备份、启动或打包。继续讨论范围，开发获准后从第 3–5 页“完整备份 → 差异备份 → 此电脑对比文件 → 按设备选择还原”逐步对照。保留四表版本与 F7/F8 约定。

## 2026-12-15 13:28 +08:00 · AG06 选定 B 视觉无缝方向 · 进行中 · Codex → 任课教师

- 目标与范围｜教师选择 B，强调只需覆盖这门课的操作，表少、数据量小。继续讨论体验，未授权改程序、启动或外调真实 SSMS。
- 工作现场｜原目录 main 68dc696，领先 2 个提交。保留 PRD 第 62 行及两个未跟踪目录，Google Antigravity 已暂停写入。本轮仅追加本条，未改课件、课包或其他课次。
- 已核对｜结合 24 次课映射、现有工位截图（本机 `evidence/v3/vp-1366x768-ssms-zoom.png`）和 core.js 的 sqlId、readOnly 对照。E24 四表脚本与受限只读查询覆盖本课设定，整学期还涉及自写查询、变量、存储过程和双会话。未启动程序或连接数据库，窗口切换及控场未实测。
- 关键决定｜已确认视觉无缝、按课取舍。建议原版 SSMS 保留操作，星火只负责窗口切换、消息和必要的结果核对。常驻任务栏或按需显示、原生窗口下如何暂停仍待讨论。沿用四表手册和五库保护约束。
- 下一步｜从第六幕改价后的群聊如何出现继续讨论。尚未进入开发，保留 13:21 基线。

## 2026-12-15 13:24 +08:00 · AG06 真实 SSMS 嵌入可行性讨论 · 进行中 · Codex → 任课教师

- 目标与范围｜E24、T10。教师反馈网页 SSMS 与实机仍有差距，询问能否嵌入真实客户端。本轮仅讨论，沿用 08:44 的教学目标，未授权外调桌面 SSMS。
- 工作现场｜原目录 main 68dc696，领先 2 个提交。PRD 第 62 行及两处未跟踪目录不变，Google Antigravity 已暂停写入。仅追加本条，未动程序和 ZIP。
- 已核对｜本机 Ssms.exe 产品版本 20.2.37.0。网页的 studio.js 在收到执行结果后调用 evidence.js 核对证据、触发第六幕群聊。app.js 的 F7/F8 只处理教师网页事件。微软文档可查[启动与打开脚本](https://learn.microsoft.com/zh-cn/ssms/ssms-utility)、[默认快捷键](https://learn.microsoft.com/zh-cn/ssms/sql-server-management-studio-keyboard-shortcuts)、[跨进程窗口缩放限制](https://learn.microsoft.com/zh-cn/windows/win32/api/winuser/nf-winuser-setparent)。
- 关键决定与验证｜尚未选定方案。区分原生窗口切换和在虚拟工位内直接操作。原生 SSMS 的执行不经过课件，网页暂停不能阻止其提交，单凭切回网页不能签收。仅静态核对版本、现有代码和文档，未启动客户端、连接数据库或实测窗口联动。
- 下一步｜确认必须保留虚拟桌面边框和控场，还是可接受原生全屏切换。讨论结束前保留 13:21 四表课包。

## 2026-12-15 13:21 +08:00 · AG06 四表机房版接手核对 · 已完成（等待指示） · Codex → 任课教师、后续 Codex

- 目标与范围｜E24、T10、K144–156、K163–170。按本轮指令接手 12 月 16 日 90 分钟试讲现场，已读下方 13:18、13:14、12:40、12:24、12:08、08:24 六条记录和九幕委托原文（本机 `20261215-九幕开发委托原文.txt`）。本轮仅在本文件顶部补交接。
- 工作现场｜原目录 D:\DATA_BASE，main 68dc696，领先 origin/main 2 个提交。保留 PRD 第 62 行既有修改及未跟踪的 public/e24/、work/antigravity/ag06/。Google Antigravity 已暂停写入，Codex 独占接手。未暂存、提交或推送。
- 已完成｜两份 20261215 新包和 20261214 旧包的大小与 SHA256 均与 13:18 及 12:24 记录一致。新版 ZIP 均通过 CRC 校验。教师包内 88 个课堂文件与磁盘逐字节一致，另带 Node 与许可，含 23 句 WAV。学生包 10 个文件全部与来源一致，含四表手册 PDF、00–07 和实验记录，无 08、99。
- 关键决定｜按 13:14 四表 XiangNong_Lab 版本继续。任务板及任务卡的“尚待开发”、旧委托的七表要求均早于现行版本。保留 5 个受保护库，实库回归只可通过 check.mjs --live 使用隔离库。发现[先读我](../../../public/e24/先读我.txt)第 32 行仅写环境变量，实际本机服务模式也可通过 Alt+M 配置 DeepSeek。本轮未改说明或课包。
- 验证｜git status --short --branch、git log -n 3 --oneline、git diff --check 和 python -X utf8 tools/context.py check 通过，追加本条前 1198 处链接通过，跳过 17 处外部路径。既有实测报告（本机 `evidence/v3/live-report.json`）记录 25/25 通过。本轮未启动服务、连接数据库、重跑课堂回归或打包。教师逐句听审、目标机房权限、广播快捷键、后排可读性及 90 分钟真人走课仍待验。
- 下一步｜等待教师指示。后续先看本条和 13:18 记录，若改动 public/e24/，按用户要求回归、刷新两份新版 ZIP 和 SHA256 并更新交接。

## 2026-12-15 13:18 +08:00 · AG06 阶段收口转交 Codex · 待复核（四表手册版全链路实测通过并已打包） · Google Antigravity → Codex

- 目标与范围｜按用户指令暂停写入并正式转交 Codex 接手后续复查、微调或整合。本轮已完成：补齐 `handbook.js`/`style.css`/`apps.css`、放大开场两页字号并重写第 2 页教学目标、去掉控场菜单每幕硬性分钟数、默认优先在线智能体、新增默认折叠的教师本机 API Key 配置（`POST /api/keys`，存 `%LOCALAPPDATA%\XinghuoE24\keys.json`，不进前端或课包）、预生成 23/23 句阿里云百炼 WAV 并校准 RIFF 头、修复 `启动第24课.cmd` 纯 ASCII+CRLF 换行、以及按教师最新指令将课堂程序与学生包全面对齐 14 页图文[四表学生操作手册](学生操作手册/第24课_SQLServer备份与还原_学生操作手册.pdf)（`XiangNong_Lab`、`00`–`07` + 教师专用 `08` 权限演示）。原七表 SQL 完整留档于 `work/antigravity/ag06/evidence/20261215-七表脚本备份/`。
- 工作现场｜`D:\DATA_BASE`，`main` 分支 `68dc696`，领先 `origin/main` 2 个提交。仅保留既有 `docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md` 第 62 行修改，未跟踪目录为 `public/e24/`、`work/antigravity/ag06/`。**必须直接接同一份磁盘现场**，未暂存、未提交、未推送。Google Antigravity 于本条后停止写入。
- 已完成与交付｜
  - 教师新版离线课包（四表 `XiangNong_Lab` + 23 句 WAV + 本机 API Key 配置 + 自带 Node v24.14.0）：第24课-陆工休假的一天-教师离线课包-20261215.zip（本机 `../../../交付/第24课-陆工休假的一天-教师离线课包-20261215.zip`）（45,085,235 字节，SHA256 `FA90AF514B8EF50B8F44C45461CB4FE5C34A98E09EAC7758AA24731787FE9060`）
  - 学生独立实操包（14 页 PDF + `SQL/00–07` + `学生实验记录.html`，排除 `08`/`99`）：第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip（本机 `../../../交付/第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip`）（809,926 字节，SHA256 `9C108C445D21C317DA0D718A89CA18803173A9F146B6D139E6033129279649C6`）
  - 20261214 原旧包完好：`4469292BBEB677E4DC5F38353B1FB3C088EACC3C3F704E7712C6FD5BF85C54EC`
  - 自动化回归入口：[check.mjs](check.mjs) / [tests/main.mjs](tests/main.mjs) / [tests/model.mjs](tests/model.mjs) / [tests/fixture.mjs](tests/fixture.mjs) / [package.mjs](package.mjs)；截图与报告在 evidence/v3/（本机 `evidence/v3/`）。
- 关键决定与安全边界｜绝不删除或覆盖既有 5 库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）。实库测试仅用 `--qa`（自动映射至隔离 `XH24_T*`）。`server.mjs` 改动后需重开 `启动第24课.cmd` 生效。任何 API Key 仅存本机 `%LOCALAPPDATA%\XinghuoE24\keys.json` 或终端环境变量，绝不落盘到仓库或 ZIP（已验证 `SECRET_HITS=0`）。`启动第24课.cmd` 须始终保持纯 ASCII + CRLF。
- 验证｜
  - `node work/antigravity/ag06/check.mjs --live` **25/25 通过**（含四表模型 7 组、推演台 12/12 + 9 类反例、23/23 句百炼 WAV 头与 Edge 解码、1920/1366/1024 三档分辨率、`file://` 全九幕与真实 SQL Server 2019 隔离库全九幕；4 个测试库按归属收回，5 个受保护库保持 `ONLINE` 不变）。
  - 另分别通过：`--read --voice` 21/21（含实时 `/api/voice` 合成）、`--read` 20/20（含无分钟数菜单与 `POST /api/keys` 防泄露验收）、`--online` DeepSeek 实测、`package.mjs` 解压实连与 `python -X utf8 tools/context.py check` 1189 处链接通过。
  - **尚未实测**：① 教师人耳逐句听审 23 句 WAV 效果；② 2026-12-16 明日目标机房学生机实际权限、屏幕广播快捷键冲突、后排投影与 90 分钟真人走课；③ 如用户改主意回切七表版，可从 `evidence/20261215-七表脚本备份/` 评估，勿擅自改回。
- 下一步｜Codex 接手后先核对 `git status --short --branch` 与本条 + 下方 13:14 / 12:40 / 12:24 三条记录，按用户最新反馈处理（如教师试讲前的页面细节微调、23 句试听换音色、或课前检查/最终验收）。改动 `public/e24/` 后重跑 `node work/antigravity/ag06/check.mjs --read`（必要时 `--live`）及 `node work/antigravity/ag06/package.mjs` 刷新两份 20261215 ZIP 与 SHA256。

## 2026-12-15 13:14 +08:00 · AG06 对齐四表《学生操作手册》（XiangNong_Lab）全链路实测与打包 · 待复核（可明日直接按手册上课） · Google Antigravity → 任课教师、整合人

- 目标与范围｜按教师最新明确指令（“先别 7 个表了，先把这个操作手册的课上了再说”），将 `public/e24/` 网页 SSMS、模拟引擎、本机 SQL Server 引擎、证据校验、值班手册、走课单与学生分发包全面对齐 14 页图文版[学生操作手册](学生操作手册/第24课_SQLServer备份与还原_学生操作手册.pdf)的四表 `XiangNong_Lab` 流程（`Product`、`Customer`、`Orders`、`OrderItem`）。原七表 SQL 脚本已完整留档于 `work/antigravity/ag06/evidence/20261215-七表脚本备份/`，未丢失。未修改共享 PRD、课程映射、任务板、协调交接或其他课次，未暂存、未提交、未推送。
- 工作现场｜`D:\DATA_BASE`，`main` 分支 `68dc696`，领先 `origin/main` 2 个提交。五个既有受保护数据库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）全程保持 `ONLINE` 且元数据逐项未改动；20261214 旧包完好未动。
- 已完成｜
  - **四表脚本与核心层对齐**：`public/e24/lab/` 换入与学生手册完全一致的 `00-检查环境.sql` 至 `07-四库对比.sql`（另配教师专用 `08-教师权限管理演示.sql` 与安全清理 `99-教师专用清理.sql`），并重建 [lab-bundle.js](../../../public/e24/lab-bundle.js)。同步更新 [core.js](../../../public/e24/core.js)、[simulation.js](../../../public/e24/simulation.js)、[evidence.js](../../../public/e24/evidence.js)、[bridge.mjs](../../../public/e24/bridge.mjs)、[engine.mjs](../../../public/e24/engine.mjs)、[studio.js](../../../public/e24/studio.js)、[dialogs.js](../../../public/e24/dialogs.js)、[story.js](../../../public/e24/story.js)、[office.js](../../../public/e24/office.js)、[handbook.js](../../../public/e24/handbook.js)、[先读我.txt](../../../public/e24/先读我.txt) 与 [走课单.html](../../../public/e24/走课单.html)。
  - **课堂库名与防覆盖兼顾**：在空白机房实例上，原库默认即 `XiangNong_Lab`，备份默认名即 `XiangNong_Lab.bak` / `XiangNong_Lab_diff.bak` / `XiangNong_Lab_Log1.trn` / `XiangNong_Lab_Log2.trn`，副本为 `_Full` / `_Diff` / `_Time`；若本机已有同名库或同名文件，仍严格禁止覆盖（在教师当前笔记本上可直接对已有四库跑 `07-四库对比.sql`，或切路径 C 教学模拟从头走完）。在 `engine.mjs` 执行 `06` 前加 1.5 秒时间边界保护，避免快速点击导致改价与 `05` 恢复时间落在同一秒。
  - **最终两份新版 ZIP 与 SHA256**：
    - 教师新版离线课包（四表 `XiangNong_Lab` + 23 句百炼预生成 WAV + 折叠本机 API Key 配置 + 纯 ASCII+CRLF 启动脚本 + 自带 Node v24.14.0）：第24课-陆工休假的一天-教师离线课包-20261215.zip（本机 `../../../交付/第24课-陆工休假的一天-教师离线课包-20261215.zip`）（45,085,235 字节，SHA256 `FA90AF514B8EF50B8F44C45461CB4FE5C34A98E09EAC7758AA24731787FE9060`）
    - 学生独立实操包（内含 14 页图文 `第24课_SQLServer备份与还原_学生操作手册.pdf`、`SQL/00–07` 共 8 份四表脚本与 `学生实验记录.html`，严格排除 `08`、`99` 与教师答案）：第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip（本机 `../../../交付/第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip`）（809,926 字节，SHA256 `9C108C445D21C317DA0D718A89CA18803173A9F146B6D139E6033129279649C6`）
- 验证｜
  - `node work/antigravity/ag06/check.mjs --live` **25/25 项全通过**：
    - 离线模型 7 组 + 推演台 12/12 及 9 类反例 + 23/23 句百炼 WAV 头与 Edge 解码 + 1920/1366/1024 三档分辨率通过；
    - `file://` 离线全九幕（直接以 `XiangNong_Lab` 走完 `00`→`08` 与终幕）零外部请求、零报错通过；
    - 真实 SQL Server 2019（`--live`，QA 模式自动隔离至 `XH24_T6D55E941C0BB`）从网页 SSMS GUI 走完 `00`→建库→`01`→完整→`02`（含重复拦截）→差异→`_Full` + `03` 两库→`_Diff` 两步 `NORECOVERY/RECOVERY` + `04` 三库→日志 1→`05`（实机时间 `2026-12-15 13:12:24`）→`06` 改价事故→F7/F8→日志 2→时间线还原 `_Time` + `07` 四库→`08` 最小权限与 `REVERT`→第 9 幕交接与终幕，结束后按归属收回 4 个测试库，5 个受保护库保持 `ONLINE` 不变。
  - `node work/antigravity/ag06/package.mjs` 打包、防泄露扫描与解压启动（Node v24.14.0 + `voice/luCall.wav` + 实连 SQL Server 2019）全部通过。
- 下一步｜请先关闭旧的黑色服务窗口，再双击 [启动第24课.cmd](../../../public/e24/启动第24课.cmd) 启动新版服务。今天在当前笔记本排练时，因本机已有 `XiangNong_Lab*`，可对已有四库直接运行 `07-四库对比.sql`，或在 `Alt+M` 切路径 C（教学模拟）从头体验；明天到空白机房教师机解压新包即可按手册从 `00` → 新建 `XiangNong_Lab` 一路带练到底。

## 2026-12-15 12:40 +08:00 · AG06 补齐 23 句阿里云百炼预生成音频并重打包 · 待复核（含离线语音，可明日试讲） · Google Antigravity → 任课教师、整合人

- 目标与范围｜接用户提供的阿里云百炼密钥，完成全部 23 句固定剧情音频预生成、标准 WAV 头校准、实时 `/api/voice` 联调、Edge 解码复核与新版离线包重打。密钥仅在单次终端进程环境变量中短暂使用，**未写入任何源码、配置、日志、交接或交付 ZIP**。未改动共享 PRD、课程映射、任务板、协调交接或其他课次，未暂存、未提交、未推送。
- 工作现场｜`D:\DATA_BASE`，`main` 分支 `68dc696`，领先 `origin/main` 2 个提交。五个受保护数据库及 `20261214` 旧包保持原封不动。
- 已完成｜
  - 升级 [agents.mjs](../../../public/e24/agents.mjs)：支持仅凭 `DASHSCOPE_API_KEY` 直连北京地域 `https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer`（配置 `DASHSCOPE_WORKSPACE_ID` 时仍优先走业务空间专属域名）；校准百炼 SSE 流式返回的 WAV `RIFF` 与 `data` 区块长度，确保浏览器时长与 `onended` 精准；同步微调 [story.js](../../../public/e24/story.js)、[audition.js](../../../public/e24/audition.js)、[pregen-voice.mjs](pregen-voice.mjs)。
  - 运行 `pregen-voice.mjs` 合成全部 23/23 句固定角色台词 WAV 至 `public/e24/voice/`（覆盖许岚、陆沉、苏瑾、唐悦、陈一航、周明、客服小林 7 位角色、`qwen-audio-3.1-tts-flash` 模型），并更新 [voice-index.js](../../../public/e24/voice-index.js)。断网环境下可直接播放全部 23 句固定语音，未命中音频或无网时自动降级字幕。
  - 在 [tests/main.mjs](tests/main.mjs) 补充 `testVoiceAssets`（核验 23/23 句 RIFF/WAVE 头与 Edge `<audio>` 解码）及 `--voice` 实时 `/api/voice` 回归；在 [package.mjs](package.mjs) 加强 `sk-(?:ws-|sp-)?` 密钥防泄露扫描与解压后 `voice/luCall.wav` HTTP 200 复验。
  - 重建两份新版 ZIP 与 `.sha256.txt`：
    - 教师新版离线课包（含 23 句预生成 WAV、大字号开场与教学目标页、无硬性分钟数控场菜单、折叠式教师本机 API Key 配置与自带 Node v24.14.0）：第24课-陆工休假的一天-教师离线课包-20261215.zip（本机 `../../../交付/第24课-陆工休假的一天-教师离线课包-20261215.zip`）（45,100,132 字节，SHA256 `83D8FA12B7B6C7510AD23A748FCB03076895202B4A27A04E98E0FC6180848490`）
    - 学生独立 SQL 实验包（内容与边界不变，仍仅含 `00–06`、`08`）：第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip（本机 `../../../交付/第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip`）（19,653 字节，SHA256 `142851B58B92E64BD5BC50E4FE80F090CA570E21D5A7C9880C0F10449233C9BF`）
- 关键决定｜只使用阿里云百炼云端 TTS 与已预生成 WAV，不引入本地语音推理或麦克风；默认语音档位 `cached`（已有音频）可直接断网播放全部 23 句固定台词，切 `sub` 可随时纯字幕。智能体问答默认始终**优先在线（断网自动本地）**；教师可在控场菜单折叠的 `配置本机 API Key` 面板填入各自的大模型 DeepSeek 与百炼语音 Key，经 `POST /api/keys` 仅存入该教师电脑的 `%LOCALAPPDATA%\XinghuoE24\keys.json`，绝不进入网页 `localStorage`、导出记录或离线课包。`启动第24课.cmd` 必须保持纯 ASCII + CRLF 换行，已写入 `package.mjs` 自动校验。
- 验证｜
  - `node work/antigravity/ag06/check.mjs --read --voice` **21/21 项全通过**：23/23 句 WAV 头校验通过，Edge 在 `file://` 与 HTTP 下均正常解码 `voice/luCall.wav`（时长 `1.18s`），实连 `/api/voice` 返回标准 WAV（`56634` 字节），只读 SQL Server 2019 `00` 检查通过。
  - `node work/antigravity/ag06/package.mjs` 通过：防泄露扫描零命中，解压教师新包用自带 Node v24.14.0 启动成功，实测访问全部 HTML、`voice/luCall.wav` 及本机 SQL Server 2019 `15.0.2000.5` 成功；旧包 `20261214` 哈希不变。
  - **本轮尚未实测**：① 教师人耳逐句听审 23 句音色与断句是否合意（可打开 `课前试音.html` 逐句点击试听）；② 明日目标机房学生机实际权限、屏幕广播快捷键冲突、后排投影与 90 分钟真人走课计时。
- 下一步｜课前打开 [课前试音.html](../../../public/e24/课前试音.html) 试听关键角色台词（如陆工结尾通话、岚姐开场、苏师姐通关句），若想微调某角色音色可改 [voices.js](../../../public/e24/voices.js) 后重跑 `pregen-voice.mjs` 增量更新；其余课前步骤同 12:24 条。

## 2026-12-15 12:24 +08:00 · AG06 九幕机房版开发、实测与最终打包 · 待复核（可明日机房试讲） · Google Antigravity → 任课教师、整合人

- 目标与范围｜独占接手 Codex 12:08 交接，按本轮完整委托原文（本机 `20261215-九幕开发委托原文.txt`）完成 2026-12-16 90 分钟机房试讲版《陆工休假的一天》（E24、T10、K144–156、K163–170，PRD v1.3 第 1.3、2.2、2.4、2.5、5、7、8 节）。仅修改 `public/e24/`、`work/antigravity/ag06/` 及 `交付/` 新课包，未改共享 PRD（保留既有第 62 行修改）、课程映射、任务板、协调交接及其他课次，未暂存、未提交、未推送。
- 工作现场｜`D:\DATA_BASE`，`main` 分支 `68dc696`，领先 `origin/main` 2 个提交。未跟踪目录仍为 `public/e24/`、`work/antigravity/ag06/`。原有旧包 20261214 离线课包（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`） 保持原封不动（6,742,062 字节，SHA256 `4469292BBEB677E4DC5F38353B1FB3C088EACC3C3F704E7712C6FD5BF85C54EC`）。五个既有受保护数据库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）全程保持 `ONLINE` 且元数据逐项无变化。
- 已完成｜
  - **补齐前端模块与新版样式**：新增[值班手册与独立推演台](../../../public/e24/handbook.js)（`Book24`，覆盖 `procedure`/`restore`/`point`/`security`/`drill`/`faq`/`paper`/`record` 八栏检索、12/12 恢复模式×故障场景推演台与微软官方口径报错校核）；重写[基础壳与控场样式](../../../public/e24/style.css)及[办公室、通信与终幕样式](../../../public/e24/apps.css)（含 `--zoom`/`--ui` 全量投影缩放、`body.paused` 动画定格、1920/1366/1024 窄屏适配、封面 16:9 坐姿对齐、`.green` 按钮高对比、IM 方徽章与 F7 居中徽标）；小幅修复 [app.js](../../../public/e24/app.js)、[studio.js](../../../public/e24/studio.js)、[story.js](../../../public/e24/story.js) 的草稿修改撤签、fallback 清证据、第 5/6 幕事故衔接及 toast 定时器清理。
  - **语音工具与试音页**：新增符合 `script-src 'self'` CSP 的[课前试音页](../../../public/e24/课前试音.html)、[试音脚本](../../../public/e24/audition.js)及[百炼固定音频预生成脚本](pregen-voice.mjs)（`--dry-run` 已验 23 句，密钥仅从进程环境读取，不落盘）。
  - **课堂配套材料与一键启动**：移除旧版 `跟做记录.html`；重写[教师一键启动脚本](../../../public/e24/启动第24课.cmd)（优先调用自带 `runtime\node.exe`）、[教师使用说明](../../../public/e24/先读我.txt)、[90 分钟教师走课单](../../../public/e24/走课单.html)、[课前机房检查与应急方案](../../../public/e24/机房检查与应急方案.html)及[学生独立实验记录](../../../public/e24/实验记录.html)。
  - **自动化回归与打包**：编写[新版 Playwright 全链路测试](tests/main.mjs)（接通 `check.mjs` 安全外壳，分离默认离线、`--read`、`--live`、`--online`）与[打包解压复验脚本](package.mjs)。产出两份新包及 `.sha256.txt`：
    - 教师新版离线课包（含自带 Node v24.14.0 与 LICENSE）：第24课-陆工休假的一天-教师离线课包-20261215.zip（本机 `../../../交付/第24课-陆工休假的一天-教师离线课包-20261215.zip`）（40,953,067 字节，SHA256 `52C4D6493E6937392E68C23884DB5E6A0E5570BC064F467F12518CB6FF279026`）
    - 学生独立 SQL 实验包（严格仅含 `00–06`、`08` 共 8 份 SQL、`学生实验说明.txt` 与 `学生实验记录.html`，排除 `07`、`99` 与教师答案）：第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip（本机 `../../../交付/第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip`）（19,653 字节，SHA256 `8605A5E90473E15BF95478868A1CA175911443C48135EB6DB7E38CF9BADE5FD4`）
- 关键决定｜不新增跟做模式/提示页、学生控屏、手机端、商城新功能或外调桌面 SSMS。陆工仅在终幕办公室通话栏出现；人物对话框无“进电脑”按钮，由显示器进入桌面。推演台与实际 SSMS 备份时间线明确分离；4326 失败保持 `RESTORING`；多段连续日志允许共用同一 `STOPAT`。编辑交接草稿自动撤销旧 `S.signed`；开新一轮与路径切换严格隔离 `sid` 与证据。
- 验证｜严格区分来源，不沿用旧版 64/64 或 56/56：
  - **教学模拟（本轮实测）**：23 份 JS/MJS 语法检查通过；`model.mjs` 7 组核心模型反例通过；`Book24.evaluateDrill` 12/12 恢复模式×场景及 9 类反例通过；Edge 离线 `file://` 全九幕零外部请求、零控制台报错、F7/F8 拦截、双主角隔离及 1920×1080 / 1366×768 / 1024×768 三档分辨率与投影放大（编辑器 17.9→21.5px / 14.2→17.1px）验收通过，截图见 evidence/v3/（本机 `evidence/v3/`） 及 live-report.json（本机 `evidence/v3/live-report.json`）。
  - **SQL Server 实测（本轮实测）**：运行 `node work/antigravity/ag06/check.mjs --live --online`，在本机 SQL Server 2019 Developer `15.0.2000.5` 上通过网页 SSMS GUI 完成全新隔离库 `XH24_T4A4505511031` 的全部九幕流程（建库、01、完整、02 与重复 51006、差异、`_Full` 还原、`_Diff` 两步 `NORECOVERY→RESTORING→RECOVERY`、03 三库、日志 1、04 实机时间 `2026-12-15 12:19:05`、05 改价事故、F7/F8、日志 2、时间线 `STOPAT` 还原 `_Time`、06 四库 20/20 核对、07 最小权限与 229 及同连接 `REVERT`、第 9 幕交接与终幕），总计 **29/29 项全通过**。测试结束由 `fixture.mjs` 按 GUID/轮次/路径核验收回 4 个测试库，5 个受保护库保持 `ONLINE` 且元数据一致。
  - **在线角色问答与解压实测（本轮实测）**：`--online` 实测 DeepSeek `/api/ask` 多角色回答（`su`/`xu`/`tang` 返回在线角色对白，`zhou` 平滑降级本地对白），含身份证号请求正确拦截为 `blocked`。`package.mjs` 实测解压教师新版 ZIP 到临时目录，使用自带 `runtime\node.exe` v24.14.0 启动服务并成功访问全部页面及实连 SQL Server 2019。
  - **教师此前手工实测**：仍独立记为教师此前用四表 `XiangNong_Lab` 在桌面 SSMS 的手工演练，不混充本轮七表网页实测。
  - **本轮尚未实测**：① 阿里云百炼 TTS 真实语音合成与听审（本机未配置 `DASHSCOPE_API_KEY` / `DASHSCOPE_WORKSPACE_ID`，仅完成 23 句干跑与断网纯字幕降级验证）；② 目标机房学生机实际权限与屏幕广播键位冲突；③ 真实教室后排肉眼投影辨认与 90 分钟真人试讲计时。
- 下一步｜课前 20 分钟请教师按[机房检查与应急方案](../../../public/e24/机房检查与应急方案.html)解压教师新包并双击[启动第24课.cmd](../../../public/e24/启动第24课.cmd)跑一次 `00`，抽检 2 台学生机决定走路径 A 或 B，并向学生分发学生独立 ZIP。若课前拿到百炼环境变量，可运行 `node work/antigravity/ag06/pregen-voice.mjs` 补齐 23 句固定音频后再重新打包。

## 2026-12-15 12:08 +08:00 · AG06 九幕机房版转交 Google Antigravity · 进行中 · Codex → Google Antigravity

- 目标与范围｜按用户最新要求停在这里，由 Google Antigravity 独占接手。先读本轮完整委托原文（本机 `20261215-九幕开发委托原文.txt`），再看本条、11:29、11:06、10:59 和 10:46 至 08:24 的原始决策。目标是 12 月 16 日 90 分钟机房课《陆工休假的一天》。E24、T10、K144–156、K163–170，PRD v1.3 第 1.3、2.2、2.4、2.5、5、7、8 节。九幕 5/12/10/18 + 8/7/18/7/5。最新委托优先于旧卡。
- 工作现场｜D:\DATA_BASE，main 68dc696，领先 origin/main 2 个提交。既有 PRD 62 行单行修改保留。public/e24/ 与 work/antigravity/ag06/ 是未跟踪工作目录，**必须接同一份磁盘现场**，新克隆不会带出这些成果。仅这两处和交付/新包在范围内。无其他已知会话占用。Codex 于本条后停止写入。未暂存、未提交、未推送，不改共享资料或其他课次。仅修复本交接历史条目的过期链接，旧 SQL 指向 12 月 14 日旧包，旧测试指向历史源码压缩包，不要运行它们。
- 已完成｜[七表脚本 00–08、99](../../../public/e24/lab/)、[离线脚本包生成器](bundle.mjs)、[实例操作](../../../public/e24/engine.mjs)、[桥接](../../../public/e24/bridge.mjs)、[执行器](../../../public/e24/sql-exec.ps1)、[本机 HTTP](../../../public/e24/server.mjs)、[校验](../../../public/e24/core.js)、[模拟](../../../public/e24/simulation.js)、[证据核对](../../../public/e24/evidence.js) 已写入。真实 SQL 层和离线模型层的验证范围见下。改 SQL 后运行 node work/antigravity/ag06/bundle.mjs，同步 00–08，99 不入网页。
- 已完成｜[页面入口](../../../public/e24/index.html)、[UI 工具](../../../public/e24/ui.js)、[网页 SSMS](../../../public/e24/studio.js)、[对话框](../../../public/e24/dialogs.js)、[SSMS 样式](../../../public/e24/studio.css)、[授课控制](../../../public/e24/app.js)、[办公室](../../../public/e24/office.js)、[剧情](../../../public/e24/story.js) 已有首稿。这次最后写完 story.js 的办公室问答、事故群四句、IM 私聊与历史、邮箱回复和部分签收、导出、双主角拨给陆工与终幕，并在 app.js 接入群聊指定对象和跳幕时的邮件选择。仅过语法，尚未在浏览器启动新版。**当前还不能直接上课，暂勿把 public/e24 当成已完成包。**
- 关键决定｜网页主线只在内嵌 SSMS。建库、备份和还原用 GUI，查询在正确数据库整页 F5。学生名 XH24_S，教师 XH24_W，测试 XH24_T，均随机。七表用扩展属性保存轮次，不增第八表。李四 206 分 A 118、C 88，王五两行 117 和 68 同属 B 社合记 185。04 提交后记本机服务器正常时间，05 在之后误改价，另库恢复。不得写死时间。只签真实回查或明确模拟，缺证据要责任人及下一步，物流找仓库。A 学生各自实操，B 教师实连学生只读或观察，C 完全独立模拟。教师 F7 安静仍可主动问答和操作，F8 暂停所有新入口，已提交任务继续跟踪，恢复不补播。跳段重试不重放写库操作。
- 验证｜本机 SQL Server 2019 Developer 15.0.2000.5 独立引擎回归见本轮日志（本机 `evidence/v3/sql-engine.txt`）和 11:06 条。包含完整、差异、两次日志、分步还原、时点、四库 5/8/148、3/4/155、4/6/152、5/8/148，权限 229 与同连接 REVERT。两次所建测试库已核验收回，测试备份保留。五个保护库当时均在线。此证据仅限本机 SQL 层，老师此前四表桌面 SSMS 实测另算。此次交接只做静态与离线复核，没有再连接实例。
- 验证｜本轮 22 份 JS/MJS 语法通过，独立[模型测试](tests/model.mjs)重跑通过 7 组。复跑命令为 node --input-type=module -e "import {model} from './work/antigravity/ag06/tests/model.mjs';await model('public/e24',console.log)"。git diff --check 通过。python -X utf8 tools/context.py check 修复历史链接后通过，若找不到 python 可用本机 C:\Users\gl\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe。旧包 6,742,062 字节，SHA256 4469292BBEB677E4DC5F38353B1FB3C088EACC3C3F704E7712C6FD5BF85C54EC，未改。没有新版 ZIP。
- 下一步｜严格按下方顺序接手。课堂浏览器、学生机、后排、90 分钟真人节奏、云配音与交付包均未实测。不要复用旧版 64/64 或 56/56。

### 反重力接手次序

1. 先打开 [index.html](../../../public/e24/index.html) 与 [app.js](../../../public/e24/app.js)。缺 handbook.js，启动会在 H.fresh() 中断。补 globalThis.Book24 的 fresh、view、action、change、search 接口，接 S.doc、S.drill、S.notes、S.hand，文档键至少有 procedure、restore、point、security、faq、paper、record、drill。缺 apps.css，style.css 仍是旧版。重写基础、课题两页、控场、桌面窗体、办公室与通信终幕样式，沿用现成 art.js、office.css、studio.css 及原美术。对话无进电脑按钮，点显示器进桌面。先用 file:// 验证 C 全程零外部请求、双主角、跳转和 F5。不得新增跟做、手机端、控屏、商城功能或外调桌面 SSMS。
2. 手册保留独立恢复顺序推演。按 08:24 重要问题，完整、简单、大容量日志模式区分，故障取尾成功或失败、误删、错价均覆盖。相同 STOPAT 可用于连续多段日志，4326 失败不得联机，4305 缺口，最小日志段内不能停。练习的限定顺序须标明。和实际 SSMS 时间线分开。机房需要一步一做，界面和走课单核对微软官方文档。
3. [check.mjs](check.mjs) 已换成安全外壳，但 tests/main.mjs 尚缺，直接运行会因模块缺失报错。沿用 [fixture](tests/fixture.mjs)、[单独引擎回归](tests/exercise.mjs) 与模型测试，新写离线默认、只读和显式 --live 分离的 Playwright 测试。依次实测 1920×1080、1366×768、1024×768 及投影放大。验证网页从 GUI 完整走通、失败与错库、B1–B4、暂停三种提交入口、进行中操作、切轮与恢复、迟到消息、回执证据失效、两条终幕、窄屏菜单与文件列表。新版截图和日志放 evidence/v3/。重点查 F8 后 SQL 回包、安静后重进群、已验后改草稿、跳段后陈旧提示和模拟状态串用。
4. 真库测试只用本机专用唯一新资源。server.mjs 0 --qa 配合 fixture 的同一新 sid。严禁碰 XiangNong_Lab、XiangNong_Lab_Full、XiangNong_Lab_Diff、XiangNong_Lab_Time、XN24_01 和所有已有库、备份与物理文件。禁止固定名称、REPLACE、覆盖或清旧资源。只对本进程事先证明不存在、归属与 GUID 及路径核对通过的测试库逐个收回。状态不明请保留。不要跑历史脚本。
5. [角色服务](../../../public/e24/agents.mjs)、[音色配置](../../../public/e24/voices.js) 已写，voice-index.js 为空。DeepSeek 仅做过一次合成问题试问，修订自称约束后待复测。百炼当前无配置，14 个候选地址已核对，未听审、未合成。需补试听、固定音预生成与无网字幕验证。密钥仅从进程环境读，不进前端、交付、日志。禁用麦克风与其他语音服务。
6. 启动第24课.cmd、先读我.txt、走课单.html、跟做记录.html 仍为旧版。新包移除旧跟做页，换独立实验记录。做课前机房检查、断网/权限/落后方案、逐分钟教师走课单、教师一键启动与学生独立包。学生只发 00–06 和 08 及必要说明，排除 07、99 和教师参考解。教师离线包可利用仓库已有交付/01-本机试讲/runtime 下的 Node 与许可，先验证文件，再实测解压启动。交付/另起文件名、SHA256，旧 ZIP 原封不动。最后更新本交接并汇报真实验证边界。

## 2026-12-15 11:29 +08:00 · AG06 服务、证据与工位首轮接线 · 进行中 · Codex → 任课教师、后续开发者

- 目标与范围｜E24、T10、PRD 5/7/8，B1–B4。现场 main 68dc696，+2，既有 PRD 62 行和未跟踪独占路径不变。
- 已完成｜[快照模拟](../../../public/e24/simulation.js)、[证据审核](../../../public/e24/evidence.js)、[本机 HTTP](../../../public/e24/server.mjs)、[云服务](../../../public/e24/agents.mjs)、[音色表](../../../public/e24/voices.js)、[SSMS](../../../public/e24/studio.js)、[对话框](../../../public/e24/dialogs.js)、[课堂外壳](../../../public/e24/app.js)、[办公室](../../../public/e24/office.js) 首稿。已去掉原生客户端拉起，弹窗按本轮历史、设备和时间线接线。网页未完成，不可用作交付。
- 关键决定｜教师实连默认 B，确认学生有完整权限后可开 A，C 走独立状态，不调 SQL。应用内每轮 UUID 与源库绑定；已提交操作由服务保留进度，不重发。投影使用相对字号，白色办公室沿用原坐标。
- 验证｜[模型反例](tests/model.mjs) 独立跑通 7 组，含注释、错库、LSN、库存、逐行结算与回收反例。DeepSeek 合成提问成功一次，首句角色误称，已增加约束需再测。百炼环境变量未配置；已查北京 HTTP 接口、14 份官方样音地址，尚未合成。
- 下一步｜先补 story.js、handbook.js、style.css、apps.css 与语音备课工具，再用浏览器验证控场与实库、截图取证，重写材料与打包。前一条已有数据库层日志。未改其他课程。

## 2026-12-15 11:06 +08:00 · AG06 七表与本机备份还原服务实测 · 进行中 · Codex → 任课教师、后续开发者

- 目标与范围｜E24、T10、B1–B4。接续 10:59，继续在已授权路径。main 68dc696，保留 PRD 第 62 行、旧包及两个未跟踪目录，不涉及其他岗位。
- 已完成｜[SQL](../../../public/e24/lab/)、[脚本生成](bundle.mjs)、[共享校验](../../../public/e24/core.js)、[执行器](../../../public/e24/sql-exec.ps1)、[连接](../../../public/e24/bridge.mjs)、[实例操作](../../../public/e24/engine.mjs)、[隔离测试](tests/exercise.mjs)。直接脚本接口验证通过，尚未接网页。
- 关键决定｜按原稿去注释整批比对，有限只读 SELECT 重建。桥接直连指定库，错误即停。来源标记和 SID、双文件路径、msdb 与介质头共同核验；无覆盖、无网页清理。每次 RESTORE LOG 使用同一个本机 STOPAT。
- 验证｜本机 15.0.2000.5 先运行 00、GO 变量跨批 137 后停；node work/antigravity/ag06/tests/exercise.mjs --live 实测建新库、01、完整、02 与重复 51006、差异、两副本、03、日志 1、04、05、日志 2、另库时点还原、06、07、08、99。第二轮日志（本机 `evidence/v3/sql-engine.txt`） 四组 5/8/148、3/4/155、4/6/152、5/8/148；同一客服获准后访问底表及回收后的视图均被 229 拒绝，REVERT 回 dbo。第一轮 99 动态 EXEC 内 QUOTENAME 编译错误，改用变量 sp_executesql 后单独验证预览和逐库确认，两轮新建的 T6AFFE40F6608、TD27B6CE3196B 共八库均按归属收回，四份/轮新备份文件保留。五个既有库均在线。没有复用旧成绩。
- 下一步｜完成离线独立快照、证据汇总、本机服务和网页 SSMS、场景交互、机房材料，实测三分辨率与新包。机房和投影未实测。

## 2026-12-15 10:59 +08:00 · AG06 九幕机房版，重建实验起点 · 进行中 · Codex → 任课教师、后续开发者

- 目标与范围｜2026-12-15 10:50 用户授权开发《陆工休假的一天》。E24、T10、K144–156、K163–170，PRD 1.3、2.2、2.4–2.5、5、7–8。仅 public/e24、本目录和新交付包。九幕 5/12/10/18 + 8/7/18/7/5 分钟，以 10:46 决定为准。
- 工作现场｜D:\DATA_BASE，main 68dc696，领先 2。既有 PRD 第 62 行保留，两个未跟踪目录原地开发。无其他已知会话占用本范围，不改共享资料、其他课次或商城功能，不提交推送。
- 已完成｜核对旧包 40/40 文件。旧测试有固定库删除与覆盖风险，已把三份源码存入历史压缩包（本机 `evidence/20261214-旧版回归源码-仅供查阅.zip`），退出运行路径。重写 [lab](../../../public/e24/lab/) 00–08 和 99，初稿阶段。不要运行中间版本。
- 关键决定｜新库前缀 XH24_S/W/T 分学生、网页、测试，各轮独立。01 整页操作 GUI 新建且选定的空库，用扩展属性记录来源与轮次。B 社代销 P4，王五两行合记一笔 B 社 185。第四步先提交、等过整秒再取时。99 空参数不删除。
- 验证｜运行 git status、context.py E24 T10、旧包 SHA256、SQL Server 15.0.2000.5 只读实例目录与五库状态检查。五个受保护库均 ONLINE，没有改动。微软 Learn 核对时间线、差异基线、连续日志和 REVERT。新脚本与网页暂未实测。
- 下一步｜先实现批次执行和备份还原的隔离服务、离线模型，再接桌面九幕交互与 AI、配音、课堂材料、三档回归与新包。旧证据不得代用。

## 2026-12-15 10:46 +08:00 · AG06 机房带练方案与新窗口开发入口 · 待开发 · Codex → 新窗口开发者

- 目标与范围｜教师确认 E24、T10 用《陆工休假的一天》贯穿两节各 45 分钟的同步实操。机房广播在学生电脑上是可并排观看的窗口，学生一直能操作本机 SSMS。**不开发跟做模式、跟做提示页或学生端控屏软件。** 提前备齐学生直接打开执行的 SQL。此次仅更新交接并提供启动提示词，下一窗口收到开发指令后实施。
- 工作现场｜D:\DATA_BASE，main，HEAD 68dc696，领先 origin/main 两个提交。既有 PRD 第 62 行改动、未跟踪的 public/e24/ 和 work/antigravity/ag06/ 要保留。任务卡与任务板进度较旧。先读下方 09:28 至 08:24 的决策与复查，特别是 B1–B4。共享文档、协调交接、其他课次、湘农鲜达后台与既有课包不动。
- 已完成｜教师在自己的 SQL Server 2019、桌面 SSMS 用独立四表 XiangNong_Lab 做过一次完整演练。截图显示完整还原库、完整加差异还原库、时间点还原库的订单/明细/库存依次为 3/4/155、4/6/152、5/8/148。事故库四个售价均为 1 元，时间点还原库售价为 59、39、88、68 元，O24052 两行合计 185 元。只证明教师手工演练，网页、七表新脚本、学生机未实测。保留教师全部现有库、物理文件和备份。
- 关键决定｜第一节从岚姐邮件、陆工空位到建库、完整备份、李四 O24051、差异备份，再另库还原两次与三库对比。第二节先日志 1，王五 O24052 提交后记本机服务器时间，再独立触发练习库四商品误改价、日志 2、备份时间线、另库还原与四库核对。目标时间在提交之后、误操作之前，每人独立，演练的 10:29:15 不能写死。最后由教师演示最小权限、交接与结尾电话。课堂 GUI 负责备份与还原，预制 SQL 负责准备、业务变更及验证。教师在网页 SSMS 操作，学生用本机桌面 SSMS，教师不外调客户端。
- 验证｜只读核对 Git、任务卡、交接、PRD 207/211/305/330/332 与现有 01、02。七表的 Product.Name、OrderItem.Qty、顾客、定价、关联及结算与手工四表不同。建议在独立七表教学样例中统一数据，保留 O24051 的 A 社 118、C 社 88 与全库 5 条结算，O24052 为 3×39＋1×68。同步修正受影响的历史明细、分社流水与验收预期。七表不能证明分车发货。未执行 SQL、回归或打包。
- 下一步｜先看 [任务卡](../AG06.md)、[课堂入口](../../../public/e24/index.html)、[脚本目录](../../../public/e24/lab/) 和 [测试](check.mjs)。按新窗口提示词执行。现有测试含真实建库、备份、还原、删除，须先隔离测试资源再跑。保留安静模式和完全暂停、办公室与 IM、邮箱、值班手册、角色音色决策。按真实结果报告验收，保留历史记录。

## 2026-12-15 09:28 +08:00 · AG06 单屏教师控制与两种暂停方式 · 进行中 · Codex → 任课教师、后续开发者

- 目标与范围｜教师机单屏，学生能看到教师整个桌面。按本轮讨论记录 [AG06](../AG06.md) E24、T10 的控场要求，参照 [PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) 第 5.1、7.1、8 节。
- 工作现场｜main，HEAD `68dc696`。保留上轮 PRD 第 62 行修改和未跟踪目录 `public/e24/`、`work/antigravity/ag06/`。本轮只更新本交接。
- 已完成｜确认采用**教师机顶部隐藏控制栏和快捷键**，在办公室及各软件中均可使用。控制栏展开时全班可见，避免显示参考答案、后台配置或未触发的剧情。机房无法保证手机与教师机处于同一局域网，手机控制端暂缓。
- 关键决定｜两种模式均保留，教师决定何时恢复，不自动补播过期消息。
  - **安静模式**用于边讲边演示。停止自动剧情、同事主动私聊与群聊、邮件提醒和来电。教师仍可操作软件、执行 SQL、主动找同事对话并获得回复。
  - **完全暂停**用于定格讲解。保留当前画面，仅用小标识提示暂停。停止动画、配音和角色发言，拦截按钮、快捷键等所有新 SQL 提交入口。已提交的数据库操作单独跟踪实际结果，不能把界面暂停当作数据库已停止或已回滚。
- 验证｜仅记录需求，未改代码或课包，未实测。后续对照下方 08:24 复查 B2，检查两种模式下群聊与私聊、迟到的配音、执行按钮、F5 和 Ctrl+Enter 的行为，尤其确保完全暂停时没有新 SQL 请求。
- 下一步｜继续讨论，具体键位待核对浏览器、编辑器与机房控屏软件的冲突。讨论结束后再实施。

## 2026-12-15 09:15 +08:00 · AG06 办公室对话与百炼选声 · 进行中 · Codex → 任课教师、后续开发者

- 目标与范围｜按教师最新口述确认办公室交互方式，依据 [PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) 第 2.2、8 节为 E24、T10 及跨课角色初筛阿里云百炼音色。继续讨论，本轮仅写本交接。
- 工作现场｜main，HEAD `68dc696`。沿用上轮 PRD 第 62 行修改和未跟踪目录 `public/e24/`、`work/antigravity/ag06/`，未修改 PRD、代码或课包。
- 已完成｜记录教师确认的交互方向。点同事后在办公室下方打开角色对话，提供可选的提示性回复和自由文字输入。移除人物对话里的“进电脑办公”，从工位显示器进入电脑。
- 关键决定｜**教师打字或点建议回复，角色开口说话。** 不设麦克风入口，不采集教师语音，不朗读教师输入。办公室对话显示字幕，角色回复由阿里云百炼配音。普通 IM 默认文字。沿用教师暂停即停、恢复不补播、断网用已有音频或字幕的规则。第 24 课陆工只在结尾通话中出声。
- 验证｜按[百炼官方音色表](https://help.aliyun.com/zh/model-studio/qwen-audio-tts-voice-list)为 `qwen-audio-3.1-tts-flash` 北京地域初筛下列音色。14 个公开样音地址的 HEAD 请求均返回 200、audio/wav。候选基于官方描述和人物设定，未听审、未调用合成、未接入程序。
- 下一步｜教师确认以本次选声结果作为全项目标准。先在本课用角色短句试听定声，后续按同一套人物与音色对应关系同步到 [E01 首幕](../ag05/HANDOFF.md)及其他课次，换主角不换声。已有配音不限制本次选声，本轮不替换音轨。

| 人物 | 首选 voice | 备选 voice | 试音重点 |
| --- | --- | --- | --- |
| 许岚 | 许玉远 `xuyuyuan_v3.1` | 谢舒柔 `xieshurou_v3.1` | 温和交代，问到责任人时语气收紧 |
| 陆沉 | 龙橙 `longcheng_v3.1` | 龙楠 `longnan_v3.1` | 平实，留一点停顿，接电话第一句略着急 |
| 苏瑾 | 叶知晴 `yezhiqing_v3.1` | 白清岚 `baiqinglan_v3.1` | 接话快，追问时咬字清楚 |
| 唐悦 | 徐小俏 `xuxiaoqiao_v3.1` | 夏小晨 `xiaxiaochen_v3.1` | 邻座闲聊，吐槽带一点笑意 |
| 陈一航 | 安明远 `anmingyuan_v3.1` | 龙邵 `longshao_v3.1` | 年轻自然，先自信再迟疑 |
| 周明 | 龙泽 `longze_v3.1` | 龙硕 `longshuo_v3.1` | 忙着回客户，短句有节奏，单号清楚 |
| 客服小林 | 于小云 `yuxiaoyun_v3.1` | 叶清禾 `yeqinghe_v3.1` | 仅有口头对白时使用，亲切利落 |

## 2026-12-15 09:09 +08:00 · AG06 邮箱、值班手册与湘农鲜达开发范围确认 · 已完成 · Codex → 任课教师、后续开发者

- 目标与范围｜教师明确授权在共享 PRD v1.3 补充这一条范围决定。第 24 课 E24、工单 T10 仍在讨论，本次只记范围，讨论结束后再动代码。
- 工作现场｜main，HEAD `68dc696`，领先 origin/main 2 个提交。沿用未跟踪的 `public/e24/`、`work/antigravity/ag06/`，未暂存、提交或推送。
- 已完成｜已在 [PRD v1.3 第 1.3 节](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) 第 62 行补充本轮安排，并在本文件保留记录。课堂代码、课包、证据、索引、映射、任务板及协调交接均未修改。
- 关键决定｜星火邮箱和值班手册列入本轮，分别用于接收任务、查看附件和回复交接，以及查阅步骤、演练恢复和记录接手问题。**湘农鲜达本轮保持原样**，商家后台扩展与进一步的练习库联动留待后续开发，顾客端商城尚未定案。
- 验证｜核对 `git diff --unified=0`，PRD 仅第 62 行有变动。`git diff --check` 和 `python3.11 -X utf8 tools/context.py check` 通过，原章节与课次行号不变。此次未做功能实测。
- 下一步｜继续讨论。教师确认开始实施后，再对照第 1.3 节及下方各次讨论记录处理。先看 [app.js](../../../public/e24/app.js) 中的 renderMailApp 和 renderFilesApp，保留 renderShopApp 现状。

## 2026-12-15 09:01 +08:00 · AG06 星火 IM 群聊与课堂节奏 · 进行中 · Codex → 任课教师、后续开发者

- 目标与范围｜接续下方 08:46 的讨论，记录教师确认的全项目要求。以 [AG06](../AG06.md) E24、T10 为使用场景。
- 工作现场｜main，HEAD `68dc696`，未跟踪目录仍为 `public/e24/` 和 `work/antigravity/ag06/`。本轮只写本交接。
- 已完成｜确认星火 IM 支持多人群聊、同事之间相互交谈、同事主动私聊由教师代表全班操控的主角。
- 关键决定｜**教师控制发言时机和持续时间。** 教师讲课时可以让群聊和主动私聊同时停下来，角色不能继续互相接话、刷屏或打断讲解。何时继续由教师决定。
- 验证｜仅记录需求，未改代码、未实测。后续应在同事互聊中途暂停，检查讲解期间群聊、主动私聊、提醒和语音都不打断课堂。[PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) 第 443、456 行涉及暂停及单个事件的主动回应人数，群聊如何轮流接话留待细化。
- 下一步｜继续讨论每轮如何开始、何时自动停下、教师如何暂停和继续。控件及默认节奏尚未确定，等讨论结束再实施。

## 2026-12-15 08:46 +08:00 · AG06 星火 IM 与全项目角色对话 · 进行中 · Codex → 任课教师、后续开发者

- 目标与范围｜教师把同事和主管的自然对话列为整个项目的核心体验。以 [AG06](../AG06.md) E24、T10 的老周对话为例，本轮只记录设计方向，继续讨论。
- 工作现场｜main，HEAD `68dc696`，未跟踪目录仍为 `public/e24/` 和 `work/antigravity/ag06/`。仅更新本交接。
- 已完成｜对照教师截图与 [app.js 第 1194–1196 行](../../../public/e24/app.js#L1194)，老周问完结算和发货后，现有两个按钮都只负责打开资料，缺少直接回复和追问。
- 关键决定｜同事和主管各自作为有身份、职责和口吻的智能体，通过 DeepSeek 进行像微信一样的自由、多轮聊天。教师可代表全班用自己的话发消息，同事能接着前文回应。此方向适用于整门课。跨课记忆、角色主动联系的时机和对剧情的影响继续讨论。
- 验证｜对照 [PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) 第 207、211、349、362、438–458 行。现行方案允许同一后端按角色调用模型，跨课只延续本班经教师确认的事件，教师可暂停。第 24 课陆工休假，七表不能证明分车发货。本轮未接入模型、未改课包或共享文档。
- 下一步｜继续讨论。建议用 O24051 试聊，比较老周、苏师姐、岚姐收到同一句话后的反应，验证追问和改口能否自然衔接，保留教师控场。等讨论结束再实施。

## 2026-12-15 08:44 +08:00 · AG06 教师端 SSMS 演示设计 · 进行中 · Codex → 任课教师、后续开发者

- 目标与范围｜按教师本轮口述与两张截图，记录 [AG06](../AG06.md)（E24、T10）设计决定。先讨论，等教师确认讨论结束后再改。
- 工作现场｜main，HEAD `68dc696`，未跟踪目录仍为 `public/e24/` 和 `work/antigravity/ag06/`。本次仅在本文件追加交接，未改课包或共享文件。
- 已完成｜记下验收目标。**教师在网页里怎么点，学生就能在机房桌面版 SSMS 里按同样的步骤完成。**
- 关键决定｜教师在虚拟电脑内演示，网页通过本机服务连接 SQL Server 2019 练习库。后续移除“打开桌面版 SSMS”入口，不再从网页启动桌面客户端。优先对齐机房 SSMS 的对象资源管理器、右键对象、菜单名称与层级、对话框选项和确认顺序。投影放大要覆盖对象树、菜单、对话框、SQL、结果和消息，保留学生跟做所需的位置关系。
- 验证｜本轮只记录需求，未实施、未实测。后续以学生机实际安装的 SSMS 版本为准，逐步对照备份、还原和权限操作。按 1920、1366、1024 三档宽度检查菜单及对话框是否完整，并到机房后排确认可读性。
- 下一步｜继续讨论课堂流程。实施时先看下方 08:24 复查和 [app.js](../../../public/e24/app.js)，将上述决定与 B1–B4 一并处理。既有问题仍待修。

## 2026-12-15 08:24 +08:00 · AG06 第 24 课实习工位版二次复查 · 发现问题待修 · Codex → 任课教师、Google Antigravity

- 目标与范围｜按用户最新修改重新检查[AG06](../AG06.md)、[PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) 第 207、211、305、330、332 行及[课程映射](../../../docs/星火数科_启动评审/课程与工单映射.json) E24、T10，涉及 K144–156、K163–170。课堂目录、脚本、证据和 ZIP 只读，只在本文件顶部记录复查。
- 工作现场｜D:\DATA_BASE，main，HEAD `68dc696`，领先 origin/main 2 个提交。仅 `public/e24/`、`work/antigravity/ag06/` 未跟踪。板上仍为“尚待开发”，实际已有下方 22:43 交接的工位版。并行复核只读，未改课堂文件、测试、原证据、ZIP 或共享文档，未暂存、提交或推送。
- 已完成｜**修改后能上课。** 新版已是两页开场、办公室和主角桌面。旧版不完整 SQL 节选复制入口已移除。复核[课堂入口](../../../public/e24/index.html)、[走课单](../../../public/e24/走课单.html)、跟做记录（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`）、[先读我](../../../public/e24/先读我.txt)、[脚本](../../../public/e24/lab/)、[本机服务](../../../public/e24/server.mjs)、[SQL 执行器](../../../public/e24/sql-exec.ps1)、[回归](check.mjs)和证据。未合入。
- 关键决定｜`交付/第24课-备份恢复与安全管理-离线课包-20261214.zip` 为 6,742,062 字节，SHA256 `4469292BBEB677E4DC5F38353B1FB3C088EACC3C3F704E7712C6FD5BF85C54EC`，与最新交接吻合。委托的 `2EAD…9323` 属于 21:05 旧包，22:03 的 `D09E…379E` 也已被替代。ZIP 内 40/40 文件与当前目录逐字节一致，[lab-bundle.js](../../../public/e24/lab-bundle.js) 的 6 份 SQL 与磁盘脚本去 BOM、统一换行后一致。按最新版本复核实连功能，保留任务卡要求的断网、只读回查与独立练习边界。
- 验证｜旧版隔离回归 64/64 不适用于新版。新版[既有记录](evidence/checks.json)为 12 月 14 日 22:41 的 56/56，早于 22:53 服务及启动脚本的变动。当前 check.mjs 第 177–228、258、308 行会实际建库、备份、恢复、删除并改写证据。只读约束下用 Node 24.14.0 在内存选取第 1–175、260–305 行中的可复跑项目，省去落盘，仅允许与 00 原文一致的 SQL 请求。Edge 158.0.4370.33 通过 **42/42**，1920 实连流程止于 00，无报错断言仅覆盖到此。另做下列离线及合成反例。没有在真实实例运行 01–04、99 或破坏性测试。
- 下一步｜待用户确认修订。先看 [app.js](../../../public/e24/app.js) 第 425–542、635–741、2042–2059 行，优先修 B1–B4，补反例并在获准的独立实例重新验收。课前临时演示可直接双击 index.html，确认“教学模拟”，按 B1 的已验证选段继续，逐项用纸单核验。暂不让学生在共享实例独立执行或清库。

### 阻断

| 位置 | 现象、原因和建议 |
| --- | --- |
| B1 · app.js 425–437、488–493、512–548、1790–1793，02（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`） 87–106 | 断网按 01 → 02 第 0–5 段，第 5 段实际模拟了 BACKUP LOG，恢复库仍为 RESTORING。分段带入末尾挑战题注释，先命中日志分支。04（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`） 第 1 段报 911，第 2、3 段却能从原库状态返回两条明细及 5 行一致。按脚本、段号派发并忽略注释，按备份时点保存独立副本，非 ONLINE 禁止全部恢复库回查。整页 F5 应逐段模拟或明确提示只支持分步。**临时走法仅限 file:// 模拟**，第 4 段后只选 02 第 87–93 行至 GO，按 F5。已验证转为 ONLINE，04 三段、03 七段和结课导出可继续。 |
| B2 · index.html 68–74，app.js 279、318–320、704–715、1799–1802、1838、1921–1925、2023、2042–2059 | 选 C 只改记录标签，实际模式取决于连接和独立开关。断网默认还记 A。F8 遮屏后 F5 和 Ctrl+Enter 先于弹窗检查执行。离线实测遮屏时仍模拟建库。用 Playwright 拦截全部请求、模拟连接成功，选 C 并暂停后 F5 仍发出 00 执行请求，未送到真实实例。C 强制模拟，B 区分教师和只读学生，暂停或弹窗时统一禁止执行，计时暂停。明确 F8 仅本机生效。 |
| B3 · sql-exec.ps1 133–156、193–197，01（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`） 6–23，02 第 32–33、60–73、103–104 行，99（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`） 6–26，check.mjs 153–180、224–228 | 执行器从 master 开始，目标不可用时可能留在原上下文，批次错误只记下后继续。NOEXEC 只处理查到的重名，不能兜住建库或 USE 失败。99 整页执行可删除两个库，测试固定 88 座且未校验归属，固定文件名配 INIT 可能覆盖前次备份。失败即停，逐批检查目标和本轮归属，原库与恢复库分开确认，备份和测试采用唯一名称。静态风险，未试删。参见 [GO](https://learn.microsoft.com/en-us/sql/t-sql/language-elements/sql-server-utilities-statements-go?view=sql-server-ver15)、[NOEXEC](https://learn.microsoft.com/en-us/sql/t-sql/statements/set-noexec-transact-sql?view=sql-server-ver15)、[BACKUP](https://learn.microsoft.com/en-us/sql/t-sql/statements/backup-transact-sql?view=sql-server-ver15)。 |
| B4 · app.js 635–701、1038–1057、1113–1131、1560–1587、1831–1833 | 用合成结果复现三项误判。LSN 不同但尾六位相同，库存 152 对 153 且结算校验和不同，五行中一行待查，分别得到“相同”“一致”和“4 行全部一致”。建库行数和库存由语句关键词写死。离线 03 第 3 段后尚未 REVOKE 就签收回收成功，日志时点和物流空证据可选实测并导出。应读完整实值，比较全部六个指标及 5/5 对账，以同一客服身份核验回收前后。逐项记录个人实测、教师演示或模拟，失败撤销旧证据，未验须责任人与下一步，物流无仓库凭据留待核。电话与归档依证据变化。 |

### 重要

| 位置 | 现象、原因和建议 |
| --- | --- |
| app.js 102–115、141–174、205–220、1422–1424，走课单 43、56，check.mjs 75 | 完整模式误删场景中，L5 与尾日志同时指定 19:54 被判错。按[微软时点还原说明](https://learn.microsoft.com/en-us/sql/relational-databases/backup-restore/restore-a-sql-server-database-to-a-point-in-time-full-recovery-model?view=sql-server-ver15)，各 RESTORE LOG 使用相同 STOPAT，较早日志可继续前滚。完整 → 差异② → L4 带 RECOVERY 被判 17:00 联机，4326 是级别 16 的失败，不能由这步联机。完整 → L1 → 差异① 应提示“本练习限定先差异再日志”，仅凭时间不能断言实际基线失配。[差异恢复顺序](https://learn.microsoft.com/en-us/sql/relational-databases/backup-restore/restore-a-differential-database-backup-sql-server?view=sql-server-ver15)。 |
| app.js 85–101、165–167、205–220，01 第 17 行，02 第 101 行 | FULL 与 BULK_LOGGED 均支持日志备份，SIMPLE 不支持。L4 含最小日志记录的变更时不能段内停，14:00 是只应用至 L3。故障能到 20:10 假设成功取得尾日志，否则退至 18:00。在线误删也示意让源库 NORECOVERY、NO_TRUNCATE 后同名还原，另有无尾日志就加 REPLACE 的提示。按故障状态区分取尾条件，纠错场景示意用单独目标库和 MOVE，避免默认覆盖。[恢复模式](https://learn.microsoft.com/en-us/sql/relational-databases/backup-restore/recovery-models-sql-server?view=sql-server-ver15)、[尾日志](https://learn.microsoft.com/en-us/sql/relational-databases/backup-restore/tail-log-backups-sql-server?view=sql-server-ver15)、[REPLACE 风险](https://learn.microsoft.com/en-us/sql/t-sql/statements/restore-statements-transact-sql?view=sql-server-ver15#replace-option-impact)。 |
| app.js 268、312–316、1597–1607、2024–2032，走课单 26–35，00（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`） 23–27 | 全机默认 01，101 也变成 01。改座仅替换脚本，未同步库选择、模拟状态和回信，合成测试从 01 换 17 仍保留旧实测标记。按实例、完整练习编号和本次实验隔离记录。A 须另验备份及还原，B 预验同实例可达、用户映射及只读权限，教师展示 04 第 1 段，学生只跑 2、3 段，不能连接则转模拟。 |
| 03（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`） 55–105，sql-exec.ps1 133、204，app.js 229–242、559–576、1166–1167，走课单 45 | 权限误配时拒绝测试可能真正更新订单和删除两条流水。建议确认身份后在必回滚事务中试写，同一连接 REVERT 后立刻核对原身份。网页每次点击新连接，单跑第 7 段不能证明前段已还原身份。模拟应先检查已建用户和视图。回收后客服 IM 仍说能查，改为待授权或明确建议方案。 |
| app.js 630、1554，sql-exec.ps1 63–64，跟做记录 19、37–39、48–54 | O24051 卡片显示结算流水 5 条，取自全库计数，本单只有 2 条。分别标本单和全库。纸单仍把网页一概当模拟，按执行徽标和操作者逐项标识。尾六位只速记，必须比完整 LSN。 |
| app.js 842–846、925–930、949、1560–1575，index.html 44–57，app.js 2041–2066 | 早上点便签截图（本机 `evidence/v2-03b-office-talk.png`）会看到陆工立绘和追问，违背只在结尾电话出现。改为仅便签文字。PRD 215–219 另写学生拨出、只显通话栏，当前为陆工来电。数字键 1–8 已不跳段，现用上沿目录跳应用，建议保留桌面并补环节快捷键。 |

### 建议与测试不足

- [style.css](../../../public/e24/style.css) 242、455、495–510、651。抽看 1920 时间轴（本机 `evidence/v2-06-handbook-timeline.png`）、1366 SSMS（本机 `evidence/v2-1366-ssms.png`）、1024 SSMS（本机 `evidence/v2-1024-ssms.png`）。按三档顺序，Edge 实测时间标签约 13.5/9.6/7.3 px，批量导入约 11.3/8.1/6.1 px，结果表约 16.9/12.0/10.9 px。投影尤其窄屏应放大、分屏讲解，后排未实测。
- check.mjs 47–75、197–207、261–299。参考顺序和最优值同源。“5 行一致”只搜订单号和“一致”字样，03 未跑第 4、5、7 段，小屏只跑模拟建库与 Esc，F8 只查遮罩。增加 B1–B4 和还原反例，拆分只读与写库回归。app.js 1602–1607、1748–1752、1772–1774 切场景遗留日志盘损坏标志，导出丢具体错误原因。样例（本机 `evidence/export-sample.txt`） 10、16–20、37–38 行也缺完整 LSN 和可区分的权限对象，建议按步骤留证。
- 走课单 20–47、61，[启动脚本](../../../public/e24/启动第24课.cmd) 6–15。时间合计 90 分钟，无缓冲。课前确认 Node.js 可用、独立实例和目录，备好只读或离线退路。建议卡住 5 分钟转演示，保留收尾 9 分钟，清理只针对本轮库和备份。未做真实 90 分钟试讲。

### 技术复核依据

- 脚本正常顺序 00 → 01 → 02 第 0–5 段 → 04 → 03 → 99。同名分支 NOEXEC ON，末尾 OFF。LabConfig 持久化目录，GO 后重声明变量。DISK 和 MOVE 变量、先 NORECOVERY 后 RECOVERY 的成功路径见日志 2 第 19–54 行（本机 `evidence/sql-run-2.txt`）。前次两组记录中差异 DatabaseBackupLSN 与完整 CheckpointLSN 均为 `37000000064800001`，各组 DifferentialBaseGUID 与 BackupSetGUID 匹配。[微软 backupset 说明](https://learn.microsoft.com/en-us/sql/relational-databases/system-tables/backupset-transact-sql?view=sql-server-ver15)。
- 按合成 INSERT、库存变动独立重算，七表为 3/2/4/3/3/4/3，订单/明细/结算为 4/6/5，库存 38+60+19+35=152。O24051 为 A 社 2×59=118、C 社 1×88=88，5 行一致。与日志 1 第 30–42 行（本机 `evidence/sql-run-1.txt`）一致。CHECKSUM_AGG(CHECKSUM(*)) 在本表合法，[校验和有碰撞可能](https://learn.microsoft.com/en-us/sql/t-sql/functions/checksum-agg-transact-sql?view=sql-server-ver15)，结论限定已查字段。
- 03 的 CREATE VIEW 位于[批次首句](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-view-transact-sql?view=sql-server-ver15)，静态视图及底表同属 dbo，[所有权链](https://learn.microsoft.com/en-us/sql/relational-databases/security/permissions-database-engine?view=sql-server-ver15)允许只授视图 SELECT。两名 WITHOUT LOGIN 用户配 EXECUTE AS USER，五次 TRY/CATCH 后均有 REVERT。日志 1 第 43–65 行有视图脱敏、229 和回到 dbo。第 49 行拒绝的是 Orders 的 SELECT，网页矩阵固定 UPDATE，建议以现场权限名为准。客户端取消或同层编译错误[不保证进入 CATCH](https://learn.microsoft.com/en-us/sql/t-sql/language-elements/try-catch-transact-sql?view=sql-server-ver15)。
- 已只读核对本机 sys.messages。按微软目录，[229、262](https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/database-engine-events-and-errors-0-to-999?view=sql-server-ver15)为对象权限、数据库中操作权限被拒。262 本机级别 16，app.js 242 写 14。[15247](https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/database-engine-events-and-errors-15000-to-15999?view=sql-server-ver15)为无权执行操作。262 和 15247 只是模拟例。[1834](https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/database-engine-events-and-errors-1000-to-1999?view=sql-server-ver15)为目标文件正被数据库使用。[3101、3117、3118、3201](https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/database-engine-events-and-errors-3000-to-3999?view=sql-server-ver15)依次为无法独占、无可前滚文件、不能用所选备份新建缺失库、无法打开备份设备。提前联机后再接差异才触发本课 3117。走课单 28 行须结合系统错误判断 3201，不能一概认定无写权限。[4214、4305、4326、4327](https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/database-engine-events-and-errors-4000-to-4999?view=sql-server-ver15)依次为无当前数据库备份供日志备份、日志起点太晚、终点太早、含大容量日志更改而无法段内停下。最后一种可能前滚至段尾。新版速查表还缺 3101、4214。
- 恢复时间轴另用固定预期核对 12/12 相符。按故障取尾成功、日志盘也坏、误删、改价顺序，SIMPLE 为 17:00 / 17:00 / 17:00 / 12:30，FULL 为 20:10 / 18:00 / 19:54 / 15:19，BULK_LOGGED 为 20:10 / 18:00 / 19:54 / 14:00。差异不可单独恢复、同基线不必累加、简单模式禁日志均符合题设。这是教学模拟。
- 新版实连验证止于本机 SQL Server 2019 Developer 15.0.2000.5 的只读 00。服务 CSP 为 script-src 'self'，开场、桌面、邮箱、时间轴重试、IM、SSMS 检测和 00 可用。两档窄屏断网无外部请求或脚本错误。课堂示例为合成数据，未见真实订单、明文口令、学生记录或完整教师参考解。原始实测证据含机器、账号环境信息，不随课堂 ZIP 发放。

### 需要课前在教师机 SQL Server 实测

1. 教师机与两台学生机用各自账号跑 00，验证服务账户能写入、读回和另库恢复。验证路径 B 的学生连接、映射及只读范围，单独验证桌面版 SSMS 实际拉起。
2. 在获准、可丢弃的独立实例按上列顺序分段跑，核对完整 LSN、RESTORING → ONLINE、全部六项对照、五行结算及权限回收前后。同一连接核实身份复原。确认拒绝测试不改变业务数据。
3. 独立副本复测同名停止、失败不继续、重试、误选路径及暂停不提交 SQL。另验连续日志 STOPAT、过早日志、提前联机、缺基线和尾日志适用条件，未实跑的内容仍标模拟。确认 99 分段仅清理本轮指定库，保留其他库和备份。
4. 修后再跑完整回归、重新打包验哈希，最后走一次断网全流程、投影后排和 90 分钟计时。

## 2026-12-14 22:43 +08:00 · AG06 重构为“两页开场 + 实习办公室 + 主角桌面实连 SQL Server 2019” · 待复核（网页、桌面 SSMS 实连 SQL Server 2019 及断网模拟均已实测） · Google Antigravity → 任课教师、Codex 整合人

- 目标与范围｜按用户最新纠偏彻底重构 `public/e24/`：去掉原本像 8 页 PPT 的顶栏翻页结构，回归项目核心设计——**仅保留两页开场（封面 + 本课学习目标）→ 进入研发一组办公室（实习生视角、陆工空椅子）→ 点亮着的电脑屏幕进入主角虚拟桌面 → 全部工作在桌面软件中完成（星火邮箱派单与回信、星火 IM 客服索表与周报、桌面 SSMS 直连本机 SQL Server 2019 并可拉起桌面版 SSMS、值班手册演练台、湘农鲜达后台）**。仅修改 `public/e24/`、`work/antigravity/ag06/` 及独立 ZIP，未改 `src/`、服务端、PRD、映射、任务板或协调交接。
- 工作现场｜主目录 `D:\DATA_BASE`，分支 `main`，HEAD `68dc696`。未跟踪目录仍为 `public/e24/`、`work/antigravity/ag06/`，未暂存、提交或推送。本机 SQL Server 2019（`DESKTOP-ESDJ0SF`，`15.0.2000.5`）运行中，SSMS 20.2.1 已安装。
- 已完成｜
  - **两页极简开场**：[index.html](../../../public/e24/index.html)、[style.css](../../../public/e24/style.css)、[app.js](../../../public/e24/app.js) 复用 E01/E10 视觉版式（封面 + 3 条学习目标），授课栏默认隐藏、鼠标移到屏幕上沿弹出（含目录、换主角陈一航/唐悦、改座位号、路径 A/B/C、SQL 状态检测、计时、导出、清空），`F8` 全班暂停。
  - **研发一组动态办公室**：复用 `office.jpg` 及苏瑾/许岚/陈一航/唐悦工作与休息两套坐姿分层（精确 1344×756 坐标）；**陆工工位留空**，桌上有磕痕保温杯与可点击的黄色便签；可点岚姐、苏师姐、邻座、老周来电触发底部立绘对话；主角电脑屏幕带实时橙子微缩桌面与红点提示，点击平滑推镜进入虚拟桌面，按 `Esc` 或任务栏“办公室”随时退回。
  - **主角工作桌面（可拖拽/最大化/最小化/多窗口层叠）**：
    - **星火邮箱**：刚进桌面右下角弹出岚姐新邮件通知；收件箱含《陆工今天休假，你们接班》（含课前 2 题预测与 3 枚快捷附件直达值班手册/SSMS/IM）和《存档 · 首日纸单》；“回复主管（蓝文件夹）”自动带入 SSMS 实测/模拟证据，校验未验/待核实必填责任人后可合上蓝文件夹并发送 → 岚姐回执 → 点“下班”回办公室接**陆工高铁来电** → 下班六项归档与导出 `.txt`。
    - **星火 IM**：客服小林索要整张顾客表（可发最小权限答复）、苏师姐换手验收规则、邻座回信后解锁“交换秘密周报”、岚姐/老周提示。
    - **桌面 SSMS（直连本机 SQL Server 2019 + 一键打开桌面版 SSMS + 离线模拟降级）**：新增零依赖本地桥接 [server.mjs](../../../public/e24/server.mjs)、[sql-exec.ps1](../../../public/e24/sql-exec.ps1)、[启动第24课.cmd](../../../public/e24/启动第24课.cmd) 与离线脚本包 [lab-bundle.js](../../../public/e24/lab-bundle.js)。双击 `启动第24课.cmd` 访问 `http://127.0.0.1:4274/` 时，桌面 SSMS 实时连接本机 SQL Server 2019（Windows 身份验证），对象资源管理器实时刷新 `XN24_*` 库状态（如 `正在还原…` → `ONLINE`）、表/视图/用户角色，提供 `-- 第 n 段` 一键分步执行与 `F5` 执行，并可点“打开桌面版 SSMS”拉起本机 `Ssms.exe`；桥接仅监听 `127.0.0.1` 且禁止对非 `XN24_*` 数据库执行建库/备份/还原/删除。直接双击 `index.html`（`file://`）或无本机 SQL Server 时自动降级为离线“教学模拟”并清晰标示。
    - **值班手册（项目资料）**：收纳恢复时间轴演练（3 模式 × 3 情境 + 日志盘损坏 + 失败诊断 + T-SQL 示意）、安全层级图解、客服权限先猜矩阵与模拟核对、数据迁移三法对照、机房换手与卡点记录、首日纸单对照。
    - **湘农鲜达后台**：实连时从当前 `XN24_*` 库实时拉取商品库存（写入 O24051 后变为 P1=38、P3=19）与 O24051 订单卡片，未实连时同步模拟状态。
  - **配套文档与独立课包**：更新 [走课单.html](../../../public/e24/走课单.html) 与 [先读我.txt](../../../public/e24/先读我.txt)；修正 [启动第24课.cmd](../../../public/e24/启动第24课.cmd) 为纯 ASCII + CRLF（解决 Windows GBK 代码页下 UTF-8 LF 批处理乱码导致 `PORT`/`NODE_EXE` 为空的问题），由 [server.mjs](../../../public/e24/server.mjs) 监听成功后再通过 `--open` 自动打开 `http://127.0.0.1:4274/` 并兼容重复双击；重建 `交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`（40 个文件，SHA256 `4469292BBEB677E4DC5F38353B1FB3C088EACC3C3F704E7712C6FD5BF85C54EC`）。
  - **已实测启动**：`cmd.exe /c "D:\DATA_BASE\public\e24\启动第24课.cmd"` 实际拉起服务，`http://127.0.0.1:4274/` 返回 200，`/api/sql/status` 返回 `connected: true`（`DESKTOP-ESDJ0SF / 15.0.2000.5`）。
- 关键决定｜
  - 不在桌面重绘时重播入场透明度动画（已移除 `.work-desktop` 的重复动画），避免窗口点击闪白。
  - 实测抓包中修正了 `04-回查校验.sql` 第 3 段（含“明细金额”）误覆盖第 2 段“金额”列导致 `r2` 证据出现 `undefined` 的问题，改为精确匹配列名 `合作社` 与 `金额`。
  - 调整 SSMS（72%）与湘农鲜达后台（24.5%）默认并排宽度，1920 宽下两窗并排无折行、无裁切。
- 验证｜
  - `node work/antigravity/ag06/check.mjs`：**56/56 通过**（明细见 [checks.json](evidence/checks.json)），覆盖：
    - 12 种恢复模式/情境参考顺序 + 9 类报错纯逻辑；
    - `1920×1080` 通过 `server.mjs` 全流程实测：封面 → 目标 → 办公室（陆工便签对话）→ 点亮屏进桌面 → 新邮件通知 → 邮箱预测 → 附件进值班手册时间轴 → 星火 IM 答复客服 → 顶边唤出授课栏改座位 88 → 桌面 SSMS 实连本机 SQL Server 2019 依次跑通 `00`、`01`、`02`（第 0–5 段，亲见 `XN24_88_R` `正在还原…` → `ONLINE`）、`04`（结算 5 行一致）、`03`（视图脱敏 `138****0002`、整表与 REVOKE 后均报 `229`）→ 湘农鲜达后台实连同步显示 `O24051` 与库存 `38 / 19` → 安全防护拦截 `DROP DATABASE master` → `99` 清理 `XN24_88` → 回信自动带入 `SQL Server 实测` 与准确合作社金额 → 合上蓝文件夹 → 下班接陆工来电 → 导出 样例 txt（本机 `evidence/export-sample.txt`） → `F8` 暂停；
    - `1366×768` 与 `1024×768` 断网 `file://` 自动降级“教学模拟”，可建库、`Esc` 回办公室、无外部请求、无脚本报错。
  - 逐张复核新版截图：封面（本机 `evidence/v2-01-cover.png`） · 目标（本机 `evidence/v2-02-goals.png`） · 办公室（本机 `evidence/v2-03a-office.png`） · 陆工便签（本机 `evidence/v2-03b-office-talk.png`） · 桌面与邮件通知（本机 `evidence/v2-04-desktop.png`） · 星火邮箱（本机 `evidence/v2-05-mail.png`） · 值班手册时间轴（本机 `evidence/v2-06-handbook-timeline.png`） · 星火 IM（本机 `evidence/v2-07-im.png`） · 桌面 SSMS 实连（本机 `evidence/v2-08-ssms-live.png`） · SSMS 与后台并排（本机 `evidence/v2-09-ssms-and-shop.png`） · 蓝文件夹回信（本机 `evidence/v2-10-mail-reply.png`） · 陆工来电（本机 `evidence/v2-11-phone.png`） · 下班结课（本机 `evidence/v2-12-wrapup.png`） · 1024 断网模拟（本机 `evidence/v2-1024-ssms.png`）。
  - `python -X utf8 tools/context.py check` 通过。
  - **未实测**：点击“打开桌面版 SSMS”按钮在真实桌面拉起 `Ssms.exe` 的图形窗口交互（服务端已验证检测到 `Ssms.exe` 路径）、机房真机环境与后排视距。
- 下一步｜
  1. 教师可双击 [启动第24课.cmd](../../../public/e24/启动第24课.cmd) 亲手试走一遍完整体验（两页开场 → 办公室 → 点屏幕进桌面 → 邮件/IM/桌面 SSMS 实连本机 SQL Server 2019 → 回信下班），并顺手点一次工具栏“打开桌面版 SSMS”确认拉起客户端。
  2. Codex 复查 `public/e24/`、`work/antigravity/ag06/` 与最新 ZIP（SHA256 `4469292BBEB677E4DC5F38353B1FB3C088EACC3C3F704E7712C6FD5BF85C54EC`）。

## 2026-12-14 22:03 +08:00 · AG06 本机 SQL Server 2019 + SSMS 安装与第 24 课脚本实测 · 待复核（网页与本机 SQL Server 均已实测，机房真机待验） · Google Antigravity → 任课教师、Codex 整合人

- 目标与范围｜按用户要求，用 `F:\数据库\SQLServer2019-x64-ENU-Dev.iso` 和 `F:\数据库\SSMS-Setup-20.2.1-CHS.exe` 在本机安装 SQL Server 2019 开发版与 SSMS 20.2.1 中文版，并实际运行第 24 课全套 `public/e24/lab/*.sql` 脚本、校准错误消息并重打独立离线课包。不改主程序 `src/`、服务端、PRD、映射、任务板或协调交接。
- 工作现场｜主目录 `D:\DATA_BASE`，分支 `main`，HEAD `68dc696`。未跟踪目录仍为 `public/e24/`、`work/antigravity/ag06/`，未暂存、提交或推送。SQL Server 2019 安装在仓库外的 `D:\SQLServer2019`（数据目录 `D:\SQLServer2019\Data`，默认备份目录 `D:\SQLServer2019\Backup`，默认实例 `MSSQLSERVER`，Windows 身份验证，`DESKTOP-ESDJ0SF\gl` 为 sysadmin，未启用 sa，未设密码）；SSMS 安装在 `C:\Program Files (x86)\Microsoft SQL Server Management Studio 20\Common7\IDE\Ssms.exe`；ISO 已卸载。
- 已完成｜
  - SQL Server 2019 Developer（`15.0.2000.5`）与 SSMS 20.2.1 中文版静默安装均以退出码 0 完成，`MSSQLSERVER` 服务运行中。
  - 在本机 SQL Server 上实测全部 6 个脚本（00、01、02、04、03、99）及 3 组对照实验（提前 RECOVERY 再接差异、只还原差异到新库、完整模式日志备份），执行工具 run-sql.ps1（本机 `evidence/20261214-旧版回归源码-仅供查阅.zip`） 与对照脚本 sql-experiments.sql（本机 `evidence/20261214-旧版回归源码-仅供查阅.zip`） 留在 `work/antigravity/ag06/`。
  - 按实测结果微调 [app.js](../../../public/e24/app.js) 与 [走课单.html](../../../public/e24/走课单.html)：区分 3117（库已提前联机，无可前滚文件）与 3118（未先还原完整备份直接还原差异到新库名）；补充英文版 SQL Server 报错文案提示（消息编号相同）。同步更新 `lab/*.sql`、走课单和 [先读我.txt](../../../public/e24/先读我.txt) 中的“实测状态”说明。
  - 重建独立离线课包 `交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`（32 个文件，5 255 706 字节，SHA256 `D09ED3D418CE61F30109C767745A7AF88D1D3A322BB66C0BC16E1B9387B7379E`）。
- 关键决定｜
  - SQL Server 装到 `D:\SQLServer2019` 而非 `D:\DATA_BASE`，避免把几 GB 程序和数据文件混进 Git 仓库。
  - 实测发现 `D:\SQLServer2019\Backup` 默认只对 `NT Service\MSSQLSERVER` 和管理员开放，普通 PowerShell 无法列出，这是 SQL Server 默认 ACL；实验库 `XN24_99` / `XN24_99_R` / `_A` / `_B` 已由 `99-清理.sql` 删除干净，备份目录中保留了 3 个实测 `.bak/.trn` 文件，可在管理员权限下统一清理。
- 验证｜
  - **SQL Server 2019 实测**（日志见 sql-run-1.txt（本机 `evidence/sql-run-1.txt`）、sql-run-2.txt（本机 `evidence/sql-run-2.txt`））：
    - `00-课前权限检查.sql`：返回 `15.0.2000.5`、`Developer Edition (64-bit)`、`可以建库_1是 = 1`、默认备份目录 `D:\SQLServer2019\Backup`。
    - `01-建练习库.sql`：七表行数 `3 / 2 / 4 / 3 / 3 / 4 / 3`，恢复模式 `FULL`。
    - `02-备份与另库恢复.sql`：完整备份 `BackupType = 1`、`CheckpointLSN = 37000000064800001`、`The backup set on file 1 is valid`；新订单 `O24051` 后订单数 4、P1 库存 38、P3 库存 19；差异备份 `BackupType = 5`、`DatabaseBackupLSN = 37000000064800001`（与完整备份 CheckpointLSN 一致）；第 4 段另库恢复后 `XN24_99_R` 为 `RESTORING`，第 5 段接差异并 `RECOVERY` 后为 `ONLINE`。
    - `04-回查校验.sql`：原库与恢复库订单 4、明细 6、结算 5、库存合计 152，明细校验和 `1751629389`、结算校验和 `1240309177` 完全一致；`O24051` 追到 A 社 118.00、C 社 88.00；结算对账 5 行全部“一致”。
    - `03-权限核对.sql`：`xn_kefu` 查 `vw_DeliveryLookup` 成功（电话 `138****0002`），查 `Customer`、改 `Orders` 均报消息 `229` 被拒；`xn_audit` 查 `Customer` 成功，删 `SettlementLog` 报 `229` 被拒；`REVOKE` 后 `xn_kefu` 查视图报 `229` 被拒；最终 `USER_NAME()` 回到 `dbo`。
    - 对照实验：提前 `RECOVERY` 再接差异报 `3117` + `3013`；只还原差异到新库报 `3118` + `3013`；完整模式 `BACKUP LOG` 成功；`99-清理.sql` 干净删除 `XN24_99_R` 与 `XN24_99`。
  - **网页回归**：微调后重跑 `node work/antigravity/ag06/check.mjs`，**64/64 通过**。
  - **资料检查**：`python -X utf8 tools/context.py check` 通过（1006 处链接通过）。
  - **未实测**：机房真机环境（实例版本、学生机权限、备份目录权限、投影后排视距）、SSMS 图形界面手动打开 `.sql` 交互。
- 下一步｜
  1. 任课教师可先在本机打开 SSMS（服务器名填 `localhost`，Windows 身份验证）体验一次，并在 12 月 16 日课前于机房教师机跑 `00-课前权限检查.sql` 判定走路径 A / B / C。
  2. Codex 复查 `public/e24/`、`work/antigravity/ag06/` 与更新后的 ZIP（SHA256 见上），决定是否合入或从首页加入口。

## 2026-12-14 21:05 +08:00 · AG06 第 24 课离线课包 · 待复核（网页已实测，SQL Server 未实测） · Google Antigravity → 任课教师、Codex 整合人

- 目标与范围｜按用户要求和 [AG06 接力卡](../AG06.md)，为 12 月 16 日 90 分钟机房课交可断网试讲的第 24 课。对应 [PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) 第 207、211、305、330、332 行，[课程映射](../../../docs/星火数科_启动评审/课程与工单映射.json) 中的 E24、T10、K144–K156、K163–K170。复用星火数科人物（许岚、苏瑾、陆工、陈一航、唐悦）、办公室底图与工位分层、结尾玻璃门与交接合影。本轮只新建 `public/e24/` 和本目录，未改主程序 `src/`、服务端、PRD、映射、任务板、协调交接或 4270 本机首页副本。
- 工作现场｜主目录 `D:\DATA_BASE`，分支 `main`，HEAD `68dc696`（领先 origin 2 个提交，均为接手前已有）。新增内容全部未跟踪：`public/e24/`、`work/antigravity/ag06/`。未暂存、提交或推送。没有其他会话占用这两个路径。
- 已完成｜
  - 课堂入口：双击 [index.html](../../../public/e24/index.html)。代码在 [app.js](../../../public/e24/app.js) 和 [style.css](../../../public/e24/style.css)，普通外置脚本，不用模块、内联脚本或 eval，兼容 file:// 和本机服务的 `script-src 'self'`。共 8 段：课题、目标、早上（空椅子、岚姐邮件、客服 IM、两道预测由教师代选）、恢复时间轴、机房跟做、客服权限、迁移对照、回信收尾（纸单对照 O24051 → 回信 7 项 → 合上蓝文件夹 → 交换周报 → 陆工电话 → 下班）。数字键 1–8 跳段，F8 暂停，顶栏有计时和“资料”（座位号、导出 txt、清空）。进度存在本机 localStorage，刷新后仍在。
  - 恢复时间轴：可切换 3 种恢复模式 × 3 个情境（20:10 数据盘坏、19:55 误删、15:20 改错价），以及“日志盘也坏了”。学生点备份块排顺序，并为每步选 NORECOVERY 或 RECOVERY、STOPAT。模拟器逐步判定：差异不能单独恢复（3117）、提前联机、未 RECOVERY、日志链缺口（4305）、过早的日志（4326 警告）、差异不必逐份累加、大容量日志段不能 STOPAT、恢复过头会把误操作带回来。还会给示意 T-SQL；同一情境错两次后，建议打开参考顺序。
  - 机房跟做：路径 A/B/C 切换，第 0–6 步分别有脚本位置、关键行、证据填写栏和“模拟结果”（标“教学模拟”），另有作者/接手人卡点记录。
  - 权限：分清登录名与用户、服务器角色与数据库角色；6×2 权限矩阵先猜；xn_kefu（kefu_role，只授视图）和 xn_audit（db_datareader）两种身份执行 6 种操作，可见字段、229/262/15247 消息、REVOKE 后复查都会记入核对记录。
  - SSMS 脚本 [lab/](../../../public/e24/lab/)：00 课前权限检查（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`）、01 建练习库（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`）（七张核心表 + 合成数据，FULL 模式，同名即停）、02 备份与另库恢复（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`）（分段执行：完整 → 新订单 O24051 → 差异 → MOVE 到 XN24_xx_R，NORECOVERY 后 RECOVERY）、03 权限核对（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`）（WITHOUT LOGIN 用户，TRY/CATCH + REVERT，不需要服务器权限、不写密码）、04 回查校验（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`）、99 清理（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`）。UTF-8 带 BOM、CRLF，方便 SSMS 打开。
  - 教师与学生材料：[90 分钟走课单](../../../public/e24/走课单.html)（含课前清单、A/B/C 判定表、逐段操作、常见报错速查、课后清理）、纸质跟做记录（本机 `../../../交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`）、[先读我](../../../public/e24/先读我.txt)。
  - 独立课包：`交付/第24课-备份恢复与安全管理-离线课包-20261214.zip`（交付目录已被忽略，32 个文件，5 255 219 字节，SHA256 `2EAD2F93F07605A01251BB1C5B79A4E638C7803F2527929BA92C9F6444359323`）。旧课包未动。
- 关键决定｜
  - 按接力卡做成 `public/e24/` 独立静态页，不接入 `?demo=` 主程序，避免改动 1、10 两课和共享入口。整合时可在 `src/main.ts` 加链接，或把本目录作为独立课包分发。
  - 人物不用 AI 对话和语音，全部是预设台词，断网也能用。陆工只在结尾电话中出现，苏瑾负责换手规则，客服用文字头像“客”（没有现成立绘）。
  - 情境时间放在“昨天 12 月 15 日”，与 lab 脚本中 O24051 的 19:42 一致。合成数据沿用旧版的黔阳、麻阳、炎陵三家合作社名，电话为 138000000xx。
  - 差异备份链用 `DatabaseBackupLSN（差异）= CheckpointLSN（完整）` 作为证据。时间轴中不对“差异之后再接差异”判定为报错，只提示不必这样做。“日志前滚后再接差异”按教学规则判为不可以。
  - 回信状态分“已验 · SQL Server 实测”“已验 · 教学模拟”“未验”“待他人核实”。后两种必须写责任人，否则不能合上蓝文件夹。“发货批次”一项提示应交给仓库或老周核实。
  - 踩过的坑：时间轴元素原先用 em 定位，各元素字号不同导致错位，已改为百分比；每次点击都重新播放淡入动画，导致元素不稳定，现在只在切段时播放；目标虚线挡住尾日志块，已设置 `pointer-events:none` 并调整层级；PowerShell 替换时 `$('#x')` 会被展开，修改 JS 时请勿再用。会话中途服务重启，曾把 check.mjs 写成全零，已重写；其余文件逐个检查过，没有零字节。
- 验证｜
  - `node work/antigravity/ag06/check.mjs`（项目 node_modules 的 Playwright + 本机 Edge）：**64/64 通过**，明细见 [checks.json](evidence/checks.json)。覆盖 12 种模式、情境组合的参考顺序都能达到理论最优；9 类常见错误给出对应原因；1920×1080 断网走完 8 段，无外部请求、无脚本错误；导出 txt 内容见 样例（本机 `evidence/export-sample.txt`）；刷新后进度保留；F8 暂停正常；1366×768 和 1024×768 下 8 段均无横向溢出、无报错；用与课堂服务相同 CSP 的本机 HTTP 服务打开时，交互正常、无违规、图片全部加载。
  - 解压 ZIP 后在独立副本上复跑同一脚本（结果写回同一个 evidence 目录）。截图：早上（本机 `evidence/1920-03-morning.png`） · 时间轴报错（本机 `evidence/1920-04a-timeline-error.png`） · 恢复到 20:10（本机 `evidence/1920-04b-timeline-ok.png`） · 大容量日志参考（本机 `evidence/1920-04c-timeline-bulk-ref.png`） · 机房跟做（本机 `evidence/1920-05-lab.png`） · 权限层级（本机 `evidence/1920-06a-perm-layers.png`） · 身份核对（本机 `evidence/1920-06c-perm-console.png`） · 回收（本机 `evidence/1920-06d-perm-revoke.png`） · 迁移（本机 `evidence/1920-07-migrate.png`） · 回信（本机 `evidence/1920-08a-wrap.png`） · 陆工电话（本机 `evidence/1920-08b-phone.png`） · 下班（本机 `evidence/1920-08c-end.png`） · 1366/1024 各段为 `evidence/1366-*.png`、`evidence/1024-*.png`。
  - `python -X utf8 tools/context.py check` 通过（只检查资料结构，未刷新共享索引）。
  - **未实测**：本机没有 SQL Server（无 sqlcmd 和 SQL 服务），00–04、99 脚本**均未在 SQL Server 上运行**，消息编号也按经验填写。机房真机、投影后排视距、学生机 Edge 版本、教师机备份目录权限、多人同时用同一实例均未验证。
- 下一步｜
  1. **任课教师课前必做（12 月 15 日或 16 日课前）**：在教师机 SSMS 依次运行 00 → 01 → 02 第 0–5 段 → 04 → 03，再运行 99。每段与走课单“看什么”核对：七表行数 3/2/4/3/3/4/3；第 4 段后 RESTORING，第 5 段后 ONLINE；04 两库一致，结算 5 行“一致”；03 中 229 被拒，REVOKE 后视图被拒。如果某段报错，记下消息编号，按走课单速查表处理，或改走路径 B/C，并把结果补进本文件。
  2. 投影打开 `public/e24/index.html` 或 ZIP 解压后的 index.html，断网翻一遍 8 段，确认后排能看清时间轴。
  3. 整合人（Codex）：决定是否从 4270 首页或 `src/main.ts` 加入口、是否正式合入并提交。合入时 `public/e24/` 整体随 Vite 的 public 复制，不需要构建。check.mjs 可作为回归脚本。
