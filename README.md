<h1 align="center">星火数科 · 实习生的一学期</h1>

<p align="center">
  <strong>《数据库原理与应用》沉浸式课堂</strong><br>
  在虚拟的公司电脑上，解决真实的数据库问题。
</p>

<p align="center">
  <a href="https://github.com/wer89568741/xinghuo-db-classroom/releases/download/2026.12.17-semester.1/Xinghuo-Semester-Teacher-20261217-R1.zip"><strong>下载教师整合包</strong></a>　·　
  <a href="https://github.com/wer89568741/xinghuo-db-classroom/releases/download/2026.12.17-semester.1/Xinghuo-Semester-Students-20261217.zip">全学期学生包</a>　·　
  <a href="https://github.com/wer89568741/xinghuo-db-classroom/releases/download/2026.12.17-semester.1/Xinghuo-E24-Student-SQL-20261217.zip">第 24 课学生包</a>　·　
  <a href="https://github.com/wer89568741/xinghuo-db-classroom/releases/download/2026.12.17-semester.1/Xinghuo-E24-Quick-Reference-20261216.pdf">讲台速查表 PDF</a>　·　
  <a href="https://github.com/wer89568741/xinghuo-db-classroom/releases/download/2026.12.17-semester.1/Xinghuo-AG16-Save-Guide-20261217.pdf">存读档速查表 PDF</a>
</p>

![第 24 课运行截图。研发一组的办公室里，唐悦提醒陈一航查看主管刚发的邮件](work/antigravity/ag13-classroom-polish/evidence/screenshots/02-office-chen.png)

> 陆工今天休假，你们接班。如果现在这块硬盘坏了，昨天的订单还找得回来吗？

这是星火数科研发一组发给实习生的第一道值班题。全班选择陈一航或唐悦的视角，点亮工位上的显示器，收邮件、问同事、查订单。下班前，要拿出能让下一位同事复核的查询结果。

一学期里，大家跟着同一个生鲜电商项目 **「湘农鲜达」**，从两张对不上的纸单开始，学习建模、写 SQL、核对库存，最后接手数据库的备份、恢复和权限管理。

## 第 24 课 · 陆工休假的一天

**90 分钟，九幕剧情。** 老师主持一条全班共享的故事，学生在各自的练习库里独立操作。下面是课堂软件实际运行时的画面，点击图片可查看大图。

| 从课程大厅选课 | 点亮工位上的显示器 |
| :---: | :---: |
| [![课程大厅显示 24 次课与第 24 课推荐入口](work/antigravity/ag11-platform/evidence/multires/hall-1366x768-100.png)](work/antigravity/ag11-platform/evidence/multires/hall-1366x768-100.png) | [![虚拟桌面上的此电脑、SSMS、星火邮箱、工作群、值班手册和商城后台](work/antigravity/ag06/integration/platform/tang-desktop.png)](work/antigravity/ag06/integration/platform/tang-desktop.png) |

**上午，先做一次完整备份。** 此时库里有 3 笔订单。李四下单后，大家再做差异备份，在「此电脑」里找到两份文件。老师可以先停在这里，问全班只用第一份备份能不能找回李四的订单。

**随后，工作群里传来消息。** 王五刚下完一笔 185 元的订单，商城里所有商品的标价突然变成了 1 元。要保住这笔新单，又要让价格回到误改之前，应该把数据库恢复到哪一秒？

| 在网页版 SSMS 中选择还原时间 | 执行 SQL，对照原库与三个还原副本 |
| :---: | :---: |
| [![教学模拟中完整、差异和事务日志备份在时间线上的位置](work/antigravity/ag13-classroom-polish/evidence/screenshots/10-timeline.png)](work/antigravity/ag13-classroom-polish/evidence/screenshots/10-timeline.png) | [![教学模拟中四个库的订单、库存、标价与王五订单明细](work/antigravity/ag13-classroom-polish/evidence/screenshots/11-compare4-expanded.png)](work/antigravity/ag13-classroom-polish/evidence/screenshots/11-compare4-expanded.png) |

**交班时，有两份库都显示 5 笔订单、8 条明细、库存 148。** 把它们并排一看，才会发现其中一份的商品仍然全是 1 元。学生要用 [四库对比查询](public/e24/lab/07-四库对比.sql) 解释哪份可以交班，再讨论客服查单时应该能看到哪些信息。

## 第一次上课

[当前发行版 AG14-R2 + AG14-B + AG16](https://github.com/wer89568741/xinghuo-db-classroom/releases/tag/2026.12.17-semester.1) 已开放 **24 次课**。第 1 至 23 课可在虚拟桌面完成预测、操作、纠错、结果核对和交接导出。第 24 课保留九幕剧情、实验检查点和章节恢复。可先翻阅 [全学期课程设计 PDF](work/lesson-demo/湘农鲜达-24次课设计.pdf)。

1. **教师机**　使用 Windows x64，完整解压教师整合包，双击根目录的 `双击启动课程大厅.cmd`。包内自带 Node.js。
2. **备课**　在大厅选择当次课，进入「教学准备」查看讲稿。以第 24 课为例，可先读 [90 分钟讲稿](work/antigravity/ag13-classroom-polish/docs/AG13-第24课-90分钟修订教师讲稿.md)，再按 [应急手册](work/antigravity/ag13-classroom-polish/docs/AG13-操作路径变化对照表与应急手册.md) 检查机房环境。
3. **学生机**　解压全学期学生包，按课次分发对应 ZIP。第 24 课学生包内含 14 页图解手册、`00–07` 脚本和实验记录页。学生用自己的 SQL Server 练习实例和 SSMS 跟做。

| 第 24 课教师演示方式 | 适合的场景 | 数据与文件 |
| --- | --- | --- |
| **教学模拟**（默认） | 第一次体验、离线预演、机房临时切换 | 使用模拟数据与虚拟备份文件，无需安装 SQL Server 或填写 API Key |
| **教师机 SQL Server** | 在「教学准备」完成检测后手动选择 | 在获准的独立练习环境执行 SQL，生成真实备份文件。遇到同名库请保留原库 |

课堂中按 <kbd>Esc</kbd> 逐层关闭弹窗，回到主画面后再按可打开控场菜单。<kbd>F7</kbd> 让同事安静下来，教师仍可操作。<kbd>F8</kbd> 暂停画面和计时并阻止新的 SQL 提交，**已提交的 SQL 会继续执行**。

### 换班、续讲与重演

在「教学准备 → 实验环境」中为每个班新建实验。同一课的不同实验分别保存进度，预演使用独立存档。换班时选回该班实验，点「继续授课」。旧版大厅如仍在运行，先保存进度并关闭旧服务，再启动新版。

**真实数据库保留原现场。** 在第 24 课的实库模式下选择章节，系统会另建教学模拟副本。要练习真实还原，请按课堂步骤将备份还原到新库。旧版实库实验如提示编号无效，请保留原记录，另建独立实验。不要同时用多个浏览器修改同一个实验。

在第 24 课的教学模拟中按 <kbd>Esc</kbd>，选择「保存进度」给现场命名。选「章节选择 → 第六幕」会重建改价事故前的课堂，选「读取存档」则回到保存时的现场。跨电脑授课时，先导出模拟档，再到另一台电脑导入副本。真实 SQL Server 数据库和备份不会随模拟档迁移。

[实验环境操作手册](work/codex/ag16-save-system/教师实验环境管理简明操作手册.md) · [九幕起点](work/codex/ag16-save-system/CHAPTER_STATE_MATRIX.md) · [19 个实验检查点](work/codex/ag16-save-system/CHECKPOINT_MATRIX.md)

## 从源码启动课程大厅

安装 Node.js 24，在终端运行以下命令。

```sh
git clone https://github.com/wer89568741/xinghuo-db-classroom.git
cd xinghuo-db-classroom
node public/platform/server/serve.mjs --port 4326
```

在本机浏览器打开 [课程大厅](http://127.0.0.1:4326/)。保留终端窗口，结束时按 <kbd>Ctrl</kbd> + <kbd>C</kbd> 停止服务。

[课程大厅源码](public/platform/) · [第 24 课源码](public/e24/) · [各课内容包](work/antigravity/ag10-swarm/courses/) · [整合与验证记录](work/antigravity/ag06/integration/platform/HANDOFF.md)

<details>
<summary><strong>其他课堂样例 · 第 1、10、23 课与早期教师主程序</strong></summary>

第 23 课 [事务并发与隔离级别](work/courseware/事务并发与隔离级别.html) 可在克隆后用浏览器直接打开，观察两个会话争抢最后一箱商品。

第 1、10 课的独立样例使用另一套开发服务。在仓库根目录运行以下命令，Windows PowerShell 如限制执行脚本，可用 `npm.cmd`。

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run dev
```

| 本机入口 | 体验内容 |
| --- | --- |
| [第 1 课 · 入职](http://127.0.0.1:5173/?demo=1) | 选主角，查邮件和单据，向同事核实信息并回信 |
| [第 10 课 · 建库建表](http://127.0.0.1:5173/?demo=10) | 核对库存和订单归属，交换脚本复跑 |
| [学期设计](http://127.0.0.1:5173/?semester=1) | 按场地、角色、课题或工单查课 |
| [早期教师主程序](http://127.0.0.1:5173/) | 第 1、2、9、10、12、17 课的课堂模块和实验材料 |

两课样例用方向键 → 翻页，按 Esc 从电脑回办公室。草稿、对话和练习库在刷新后丢失。表操作使用 SQLite 内存沙盒，邮件、建库和部分语法为教学模拟。

构建时先执行 `npm run build`，再运行 `npm start` 或双击 [启动课堂.cmd](启动课堂.cmd)，默认端口为 4179。[启动两课.cmd](work/lesson-demo/启动两课.cmd) 使用端口 4261。Windows x64 可用 `npm run pack:classroom` 打包早期教师主程序和第 10 课个人材料。教师主程序的本机存档在 `.local/`，请停服后单独备份。

[两课交接](work/lesson-demo/HANDOFF.md) · [第二阶段试讲指南](docs/课堂样板/第二阶段交接.md) · [教师走查表](docs/课堂样板/第二阶段-教师走查.txt) · [材料核对](docs/课堂样板/第二阶段材料核对.md) · [第一阶段指南](docs/课堂样板/第一阶段交接.md)

</details>

<details>
<summary><strong>课程设计、协作与资料检索</strong></summary>

| 想了解什么 | 推荐入口 |
| --- | --- |
| 课程目标与教学安排 | [产品需求](docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) · [课程与工单对照](docs/星火数科_启动评审/课程与工单对照.md) · [双课脚本](docs/星火数科_开发前准备/02_工单04双课脚本与验收.md) |
| 人物与镜头 | [办公室规范](docs/星火数科_开发前准备/00_常驻办公室视觉与角色切换规范.md) · [双主角分镜](docs/星火数科_开发前准备/01_序章分镜与双主角脚本.md) · [素材计划](docs/星火数科_开发前准备/04_轻量Demo关键图提示词与短视频镜头表.md) |
| 开发协作 | [协作入口](AGENTS.md) · [一页交接](ai/BRIEF.md) · [任务板](ai/BOARD.md) · [开发清单](ai/DEVELOPMENT.md) |
| 索引与评审 | [检索说明](ai/INDEX.md) · [课次](ai/index/episodes.jsonl) · [工单](ai/index/tickets.jsonl) · [知识点](ai/index/knowledge.jsonl) · [验收](ai/index/reviews.jsonl) · [评审清单](docs/星火数科_开发前准备/03_开发前准备与评审清单.md) · [交叉验收](work/qa/review.md) |
| 历史与恢复 | [迁移记录](ai/MIGRATION.md) · [早期归档](archive/README.md) |

在仓库根目录用 Python 标准库即可检索资料或检查链接。

```sh
python -X utf8 tools/context.py D1
python -X utf8 tools/context.py E09 T04 K160 K158 R4
python -X utf8 tools/context.py P6.6
python -X utf8 tools/context.py check
```

</details>

## 参与项目

欢迎通过 [Issues](https://github.com/wer89568741/xinghuo-db-classroom/issues) 反馈课堂体验。请注明课次、运行模式和复现步骤，截图请隐去个人信息与密钥。开发前请阅读 [贡献指南](CONTRIBUTING.md)，课堂示例使用合成数据。

本仓库已公开，暂未指定项目级开源许可证。第三方组件的许可见各自声明。
