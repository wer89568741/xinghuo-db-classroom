# 全学期 R1 主线发布验收

[发行附件](https://github.com/wer89568741/xinghuo-db-classroom/releases/tag/2026.12.17-semester.1) · [文件摘要](SHA256SUMS.txt) · [逐组回归](regression.json) · [实库复验](REPORT.md)

## 课堂使用边界

基于 main 的 bb252e42 集成 [11 个实库复验源码文件](evidence.json)，保留 AG14-R2 课程、AG14-B 实验管理和 AG16 的存读档。真实模式下保留原库。第 24 课选章需新建教学模拟副本，后续跳幕、检查点与读档只在模拟副本内进行。课堂 SQL 的备份与指定时间点还原仍按实验脚本执行。不要把教学存档当成 SQL Server 备份。旧记录如提示实验编号无效，保留记录并为该班另建实验。

实库专项使用 SQL Server 2019 与合成数据，13 课经受控接口验证，另测第 24 课引擎 19 步、日志边界与实连选章保护。原有 12 个用户库元数据摘要前后一致，未做业务表行级检查。旧 AG12 额外套件在基线与修复版均为 20/24，四项沿用旧编号、版本或历史展示预期，[当前接口验证](compat.mjs)已通过。未对 13 课逐页实测网页 SQL。发布阶段核对源码指纹，未再次写入 SQL Server。

## 发行回归

Windows、Node 24.14.0、Microsoft Edge，使用独立临时目录、合成数据和 SQL 测试替身。冻结 1,197 个 public 运行与自测文件，清单标识 sql-36b4fb3f08786e88。上版使用的高清办公室按实际引用进入回归和教师包，并行办公室源码、美术原图和 PRD 不随本次提交。源码检出与教师包的办公室版本可能不同。

- 最初运行在第 30 组后中断，未计入结果。重新从第一组开始，完整运行 144/144 通过，首次获得 417 张截图。另复跑 E01 唐悦 1920×1080 补齐可选转场帧，首轮与复跑均通过，另 143 组逐条未变。每课覆盖陈一航与唐悦、1920×1080、1366×768、1024×768。独立审计九个维度全部通过，违规 0。另测 E01 → E17 → E24 → E01。核对 418 张 PNG 与 144 个交接导出文件及摘要，未逐图人工审阅。
- 逐课业务断言 61 + 85 + 30 共 176 项通过。24 课及两个插件自测通过，含数据库插件 18 项。实验中心 29 项、存档 12 组、9×9 章节跳转与 19 个检查点、24 课换班与预演隔离通过。构建及主线单测 88 项通过。主线界面测试在构建副本执行，48 项通过，漫画插槽测试因隔离目录下缺少 Vite 入口而超时。从项目根目录原样复跑该项通过，共 49 项通过。
- 重新生成教师包，解压后 1,110 个文件逐字节核对。用包内启动器在含空格的中文目录验收，陈一航 1366×768 逐课 24/24，跨课隔离及三分辨率存档菜单通过。检查 24 个清单、48 次学生下载、24 次学生访问教师资料被拒。24 个学生 ZIP 与包内文件一致，第 24 课单独下载与合集内相同。学生合集、单课包和两份 PDF 的摘要与上版相同。
- 不包含真人试讲、机房投影和物理断电测试。原始日志与截图仅保留在本机 .local/sql-main 和本地验收目录中。

## 复核入口

从冻结候选目录执行以下命令。重跑请使用独立输出目录，避免覆盖已有证据。

```powershell
$t = 'work/antigravity/ag14-r2'
node "$t/tests/e2e-ag14-r2-full144.mjs" --lessons all --concurrency 6 --port 4392 --tag sql-36b4fb3f08786e88
node "$t/tests/e2e-ag14-r2-full144.mjs" --lessons E01 --heroes tang --viewports 1920x1080 --merge-existing --concurrency 1 --port 4392 --tag sql-36b4fb3f08786e88
node "$t/tests/audit-r2-report.mjs" --self-test
node "$t/tests/audit-r2-report.mjs" --report "$t/evidence/e2e-r2-results.json"
```

在原工作区执行打包，使用本机冻结清单及未占用的输出目录。脚本会拒绝覆盖已有发行目录。

```powershell
python -X utf8 scripts/pack-semester.py --manifest .local/sql-main/runtime.json --check-only
python -X utf8 scripts/pack-semester.py --manifest .local/sql-main/runtime.json
```

如需回到[上一版](https://github.com/wer89568741/xinghuo-db-classroom/releases/tag/2026.12.17-semester)，先保存并导出模拟档，保留原机平台数据与浏览器数据，关闭大厅后在独立目录解压旧版。未验证新版存档向旧版迁移。
