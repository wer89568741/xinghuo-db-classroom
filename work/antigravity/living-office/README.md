# AG03 · 活办公室小样

任务卡见 [AG03.md](../AG03.md)，交接见 [HANDOFF.md](HANDOFF.md)。本目录独立运行，不依赖、也不修改主工程 `src/`。

**2026-12-13 评审状态**　陈一航的[组合转场小样](chen-cut/HANDOFF.md)已另做，先看[10 秒有声对比片](chen-cut/陈一航-转场对比.mp4)，本机双击 `chen-cut/dist/index.html` 可慢放。尚未接入主工程。下方入口保留原有两种转场作对照。六人定妆图见[立绘清单](src/assets/portraits/portraits.json)。

## 1. 打开方式

- **离线双击**：先构建，再双击 `dist/index.html`。wasm 已内联，`file://` 下无需联网。
- **开发预览**：`npx --no-install vite --config work/antigravity/living-office/vite.config.ts`，打开 http://127.0.0.1:4185。
- **构建**：`npx --no-install vite build --config work/antigravity/living-office/vite.config.ts`
- **类型检查**：`npx --no-install vue-tsc -p work/antigravity/living-office/tsconfig.json --noEmit`
- **走查与截图**：先构建，再运行 `node work/antigravity/living-office/tests/shots.mjs`（需要本机 Chrome）。截图输出到 `evidence/`。

## 2. 能看到什么

| 区域 | 行为 |
| --- | --- |
| 办公室 | 2D 日漫岛型工位，五人各有"工作 / 摸鱼"两种坐姿，坐着时有打字或呼吸的微动。空闲时会自己去喝咖啡、上洗手间（只开门，室内不入镜），或去找人聊天。最多同时 3 人离座，咖啡机和洗手间同一时间各只能一人使用 |
| 屏幕 | 主角屏幕是**真实桌面的缩小实例**，在电脑里改了什么，办公室里那块屏幕就同步显示。另一位实习生的屏幕显示工作、摸鱼或锁屏。后排和岛头三人的屏幕背对镜头，头顶显示状态图标：陆工代码/钓鱼，苏瑾 bug/游戏，许岚排期/音乐 |
| 漫符 | ♪、zz、聊天气泡、咖啡热气 |
| 教师控制 | 切换主角、工单开关（工单中主角和苏瑾不离座）、暂停（全员定格）、一键安静（立即全员回座工作）、显示姓名、演示按钮（指定某人喝咖啡、上洗手间、串门、摸鱼）、倍速、减少动态 |
| 进入电脑 | 点主角屏幕、主角本人或“进入电脑”。小样初始为[屏幕展开](evidence/review-chen-pop.jpg)（560 ms），可切换[绕肩推镜](evidence/review-chen-shoulder.jpg)（780 ms）。两者都保留不透明的主角。进入后光标落在 SQL 编辑器，Esc 或“返回”回到原工位，保留编辑和查询结果 |
| 模拟电脑 | 仿 Windows 桌面，含任务栏、可拖动窗口、最小化。**仿 SSMS**：对象资源管理器（库、表、列、约束）、T-SQL 高亮编辑器、F5 / Ctrl+E 执行、"结果 / 消息"标签、SQL Server 风格的状态栏和报错。**湘农鲜达后台**实时读取练习库库存，负库存标红。**星火 IM** 显示工单对话 |

## 3. 素材管线

1. 日常构建用已处理的 [3840×2160 底图和坐姿层](src/assets/layers/)及[行走精灵](src/assets/sprites/)。布局按 1344×756 逻辑坐标定位。
2. 仅在需要重新提取时，从本目录运行下面的工具。先确认 `src/assets/raw/hires/` 中 8 张 5440×3060 原图齐全（无人、工作、摸鱼各一张，五人动作表各一张）。这些原图未纳入 Git，缺失时工具可能回退到低清输入，勿覆盖现有高清成果。
3. `python -X utf8 tools/extract_layers.py`：逐座位按多边形做差分，输出 10 张坐姿图层和 `layers.json`。遮挡关系天然正确（椅背挡人、桌子挡腿）。
4. 生图出五张 4×2 洋红底行走精灵表 `raw/sheet-*.jpg`。`python -X utf8 tools/slice_sprites.py` 抠像、切帧、统一身高，输出 `sprites/*.png` 和 `sprites.json`。
5. 第一轮三组风格样图存档在 `style-round1/`。

## 4. 仿 SQL Server 的边界（教学模拟）

- 底层是 sql.js（SQLite 3）。翻译层支持：`USE`、`GO`、`PRINT`、`N'…'`、`[名称]`、`dbo.` 前缀、`TOP n`、`GETDATE()`、`ISNULL`、`LEN`、`INT IDENTITY(1,1)`、`NVARCHAR(MAX)`、`SELECT @@VERSION`（会如实注明是模拟）。
- 报错映射：547（CHECK / FOREIGN KEY）、2627（主键重复）、515（NOT NULL）、208（对象名无效）、207（列名无效）、2714（对象已存在）、102（语法错误，中止批处理）。没有映射到的报错会原样显示，并标注"教学模拟未映射此错误"。
- **不等于 SQL Server 实测**。事务隔离、锁、执行计划、存储过程、权限、数据类型精度等都未模拟。机房 SSMS 仍需单独核验。
- 练习库是合成数据：P1 黔阳冰糖橙库存 5、带 `CK_Product_Stock`，C1 客户等。"复位练习库"可恢复到起点。

## 5. 已知限制

- 现有两种转场各有局限。屏幕展开时桌面浮在房间前方，绕肩时人物相对椅子横移。终帧仍按画中显示器的长宽比居中留边。评审时请对照[全景](evidence/1366-01-office.jpg)和[进入电脑后](evidence/1366-07-computer.jpg)。
- 起身和坐下用"过道交接淡入淡出"表现，没有逐帧起身动画。走路只有两帧加上下起伏。
- 人物之间没有避让，两个人在走廊上可能叠在一起（深度排序正确，但会重叠）。
- 所有美术素材都是 AI 生成的评审稿，未经美术终审。人物五官和服装细节在不同帧之间有轻微差异。
