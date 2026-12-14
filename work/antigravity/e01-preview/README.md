# 星火数科 · 入职第一天

这是 E01 首课独立演示。双击本机的 `dist/index.html`，或把同目录下的 `星火数科-E01-首课独立预览.zip` 完整解压后双击 `index.html`。保留旁边的 `assets` 文件夹。页面离线运行，不需要安装或启动服务。

## 试讲路线

1. 在顶栏选一个演示班。空格逐句推进序章，也可以点「下一幕」。选角先预览，再由教师确认。陈一航在 A 桌，唐悦在 B 桌。
2. 进入[办公室](evidence/05-office.jpg)后点主角名牌或电脑屏幕。首次进入看完整转场，返回后再次进入会快切。要快速看纸单，可从序章直接跳过，仍须确认主角。
3. 展开邻座发来的附件，在教师栏点「投影对照」。[两张单据](evidence/12-board.jpg)按字段排齐，点击原文圈选或取消。按 Esc 返回[工单](evidence/07-paper.jpg)，已圈选内容会保留。
4. 请全班说明判断，分别记录事实、假设、待补字段和三个问题。「与陆工对话」可以重看。允许先交未完成的记录，补充后再次交接。可查看和导出本班最新清单。
5. 环境核对栏供课堂记录，初始待验。只填写合成内容，不输入真实账号、凭据或学生资料。这里没有连接 SQL Server。

## 课堂操作

- 暂停会保留当前镜头、投影或带教对话。Esc 依次处理当前暂停、弹窗、投影或镜头。在普通桌面按 Esc 回办公室。
- 顶栏可静音或减少动态。序章为原逐句字幕，未接入另行试镜的漫剧。
- 四个演示班的记录分开保存在本机当前浏览器。刷新可恢复已记下的台词、工单和交接。更换浏览器、文件地址或机器后，进度不会随压缩包迁移。若提示「仅本次有效」，关闭前请先导出所需交接清单。
- 「重看序章」保留纸单。顶栏的重新开始按钮需要再次确认，只清除当前班。

## 开发与复验

本目录依赖同一工作区内的 [AG02](../phase3/HANDOFF.md)、[AG03](../living-office/HANDOFF.md)、[陈一航小样](../living-office/chen-cut/HANDOFF.md)、[AG04](../ag04/HANDOFF.md) 与仓库已有依赖。仅本目录的预览使用 [Vite 适配器](vite.config.ts)。在本目录用 PowerShell 执行下列命令。浏览器默认 Chrome，复验 Edge 时先设 `$env:CLASSROOM_BROWSER = 'msedge'`。

```powershell
& ../../../node_modules/.bin/vue-tsc.cmd --noEmit -p tsconfig.json
& ../../../node_modules/.bin/vite.cmd build
node --test src/session/session.test.ts
node tests/classroom.mjs
node tests/controls.mjs
node tests/journey.mjs
node tests/repeat.mjs
```

实际复验记录及未验证项见[交接](HANDOFF.md)。
