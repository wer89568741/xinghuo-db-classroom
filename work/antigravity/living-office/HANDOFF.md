# AG03 · 美术改向与"活办公室"小样 · 交接记录

## 2026-12-13 16:41 · AG03 美术改向与活办公室小样 · 进行中 · Antigravity（美术讨论会话） → 美术评审 / 课堂整合人

- 目标与范围｜按用户在本会话的决定（汇总见 [AG03.md](../AG03.md)）把办公室美术改为 2D 日漫社畜剧风格，并做一个"活办公室"小样：人物分层会动、屏幕随状态变化、点击主角屏幕推镜进入仿 Windows 桌面加仿 SSMS。只写本目录和 `../AG03.md`。不改 PRD、[办公室规范](../../../docs/星火数科_开发前准备/00_常驻办公室视觉与角色切换规范.md)、主工程 `src/`，也不碰其他会话的 `office-layers/`、`office-motion/`、`phase3/`。
- 工作现场｜分支 `main`，基线 `7dcd864`。工作区里有大量其他会话未提交的 0.2.0 改动，本会话没有暂存或修改它们。本会话只提交 `work/antigravity/AG03.md` 和 `work/antigravity/living-office/`，提交号见 `git log -- work/antigravity/living-office`。
- 已完成｜
  - 第一轮风格样图存档：[style-round1/](style-round1/)，包括 A 明亮萌系、B 成年暖色、C 群像职场，每组一张办公室、一张人物对照。用户选定"A 的布局与亮度 + C 的生活小物件"。
  - 新无人办公室底图：[src/assets/raw/bg-empty.jpg](src/assets/raw/bg-empty.jpg)（1344×756），岛型工位，前排屏幕正对镜头。前排屏幕区域实测为 A 桌 `(469,400,111,71)`、B 桌 `(739,400,113,70)`。
  - 同机位加人编辑图：[seated-work.jpg](src/assets/raw/seated-work.jpg)（全员工作）、[seated-slack.jpg](src/assets/raw/seated-slack.jpg)（全员摸鱼）。
  - 坐姿分层工具：[tools/extract_layers.py](tools/extract_layers.py) 逐座位多边形差分，输出 10 张 RGBA 坐姿图层和 [layers.json](src/assets/layers/layers.json)。全员合成与编辑原图的平均色差为：工作 1.29/255，摸鱼 1.94/255。混搭合成（部分人在、部分人离座）已人工读图，未见串人。
  - 仿 SSMS 引擎草稿：[src/desktop/sqlEngine.ts](src/desktop/sqlEngine.ts)。基于 sql.js 内联 wasm（离线），翻译 T-SQL 子集（USE、GO、PRINT、N''、[]、dbo.、TOP、GETDATE、ISNULL、LEN、IDENTITY），并把 SQLite 报错映射为 SQL Server 风格消息（547、2627、515、208、207、2714、102）。尚未编译、未运行。
- 关键决定｜
  - 2D 描线平涂，弃用 3D 手办。保留"办公室 Q 版、剧情正常比例"双画法。保留岛型工位：后排与岛头三人屏幕不可见，改用头顶状态图标；前排两位主角屏幕嵌入真实桌面的缩略画面。
  - 洗手间只画门。允许 2–3 人同时离座。SQL Server 采用方案 A（仿 SSMS 界面加 SQLite 底层），所有画面标"教学模拟"。
  - 分层方法：先出无人底图，再让生图在同一张底图上加人，最后差分提取。遮挡关系天然正确。相邻人物必须用多边形切开，矩形会串人。
  - 离座和回座在工位外的过道交接（淡出坐姿、淡入行走），不做原地起身，避免穿桌。
  - 生图工具只能出约 1344×756 的 JPG，推镜放大约 12 倍时背景会糊。终帧计划用深色显示器边框加清晰的 DOM 桌面盖住。
- 验证｜`python -X utf8 tools/extract_layers.py` 能正常运行，合成色差数据见上。前端尚未编写，未构建、未测试。
- 下一步｜
  1. 等行走精灵表回来（陈一航、唐悦已在生成，陆工、苏瑾、许岚待生成）。洋红底抠像后切成 8 帧：正面站立、正面走 ×2、喝咖啡、背面走 ×2、侧面走 ×2。
  2. 编写前端：`OfficeScene`（分层、状态机、最多 3 人离座、暂停、全员回座、派单）、`Desktop`（仿 Windows、仿 SSMS、聊天、湘农鲜达后台，迷你实例与全屏实例共用一个状态）和推镜转场。
  3. 构建离线预览，截图留证，再更新本交接。
  4. 小样被用户认可后，把规范修订提议交给整合人。原规范中"3D 手办、最多一人离座、全员背影"三条将被替代。
