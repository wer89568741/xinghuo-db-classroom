# AG13 独立浏览器全链路走课与五档分辨率视觉验收报告（S18 + S19）

- **验收角色**：`qa-browser`（独立于开发团队，零修改 `public/e24/` 源码）
- **测试脚本**：[ag13-e2e.mjs](../tests/ag13-e2e.mjs)
- **结构化结果**：[e2e-results.json](../evidence/e2e-results.json)
- **截图证据目录**：[evidence/screenshots/](../evidence/screenshots/)（共 23 张）
- **测试环境**：Windows + Microsoft Edge (Chromium Headless via Playwright)，纯离线 `file:///D:/DATA_BASE/public/e24/index.html`（独立教学模拟模式，不触碰本机 SQL Server）
- **最终结论**：**PASS（59/59 自动化断言全通过；14 张核心截图人工目视复核全通过；首轮发现的 5 项缺陷经三方返工后 100% 闭环，当前 0 P0 / 0 P1 / 0 P2）**

---

## 1. 全链路 9 幕走课与双主角验收汇总

| 阶段 | 验收项 | 结果 | 关键实测证据 |
| :--- | :--- | :---: | :--- |
| 开场与办公室 | 开场无黑块、办公室无冗余药丸、陈一航过肩推镜 | **PASS** | `#film` canvas 渲染正常；冗余药丸 `0`；过肩推镜平滑进桌面 `S.seen.camera=true` |
| Win11 桌面与邮箱 | 收件箱计数、开场预测选中态、唐悦分支回应、不剧透 | **PASS** | 侧栏 `收件箱 2`；选中 `✓ 只能回到昨晚`；唐悦回应自然且未提差异/日志 |
| 第 2 幕 · SSMS 与完整备份 | 无重复标识、无 `master 离线`、无双反斜杠、00→建库→01→完整备份简洁回执 | **PASS** | 顶部唯一 `课堂模拟 · master`，底栏 `数据库: master \| 教学模拟环境`，DOM 零 `\\`，回执简洁不剧透，完整备份自动触发小林发来 `O24051` |
| 第 3 幕 · 差异备份与文件核对 | 02 李四订单 → 差异备份 → 此电脑查看两份介质 | **PASS** | 此电脑正常显示 `XiangNong_Lab.bak` 与 `_diff.bak`，地址栏 `V:\星火实训\SQL Server\Backup\` 无双反斜杠 |
| 第 4 幕 · `_Full` 与 `_Diff` 还原 | `_Full` 还原 + 03（小林质疑缺李四）、`_Diff` 两步还原 + 04（小林确认 206 元） | **PASS** | `kefu` 频道准确收到 `_Full` 缺李四质疑与 `_Diff` 206 元确认；还原文件页零双反斜杠 |
| 第 5 幕 · 日志 1 与 05 | 日志备份 1 → 05 王五订单（保留 05 结果窗口并取本机时间） | **PASS** | 取得 `safeTime`，触发事故演练后 `05` 结果页 `kept05=true` 完好保留 |
| 第 6 幕 · Esc 触发一元误改价 | 短促提示 + 工作群自然反馈 + 无大红框 + 06 `Price=1` 高亮 | **PASS** | `Product` 查询 `Price=1` 4 处 `.ssms-price-alert` 醒目高亮；工作群自然推送小林报障 + 唐悦 `正在输入…`；无大红框、不剧透“时间点恢复”、无“本地对白” |
| 第 7 幕 · 时间线与 07 四库对比 | 日志 2 → 时间线还原 `_Time`（刻度不重叠）→ 07 四库对比（分隔线拖动 + 放大查看） | **PASS** | 时间线 5 分钟间隔刻度清晰不重叠；水平分隔线拖动结果区 `424px → 510px`；放大查看完整展示 `155/152/148/185` 与 `原库售价 1` 高亮 |
| 第 8 幕 · 08 权限六步预测演示 | 逐一走完 6 步预测与揭晓 + 同连接 REVERT 核验 | **PASS** | `0 / 229 / 229 / 0 / 229 / 229` 全走通，第 6 步渲染 `perm-revert-box`，显示 `已揭晓 6 / 6 步` |
| 第 9 幕 · 交接、陆工电话与终幕 | 满宽交接表单 + 预测回顾对比卡 → 陆工傍晚电话 → 交付文档默认选中 → 玻璃门 | **PASS** | 交接 5 项单列满宽（最小宽 `986px`）兼顾 AG06 兼容与大屏不截断；陆工电话切换 `data-office-mood="dusk"` 并诚实标注教学模拟；终幕默认选中《湘农鲜达项目交付文档》无大留白；玻璃门无冗余药丸 |
| 双主角隔离与过肩 | 切换唐悦开新一轮（清空旧证据）+ 唐悦过肩推镜 | **PASS** | `hero='tang'`, `bookCount=0`, `signed=null`；唐悦过肩平滑进入 Win11 桌面 |

---

## 2. 关键容错与控制场景验收

| 场景 | 实测结果 | 说明 |
| :--- | :---: | :--- |
| **Esc 游戏式控场菜单** | **PASS** | 无 `A/B/C` 裸字母标签（路径下拉显示 `独立教学模拟`）；顶部高频控场栏含 `自动剧情开关`（可正常 `false ↔ true` 切换）、`触发一元误改价演练`、`未满足条件列表` |
| **F7 安静模式与恢复** | **PASS** | `F7` 切换 `.mode-hint.quiet-on` 与 `R.quiet=true`，再按 `F7` 恢复 `false` |
| **F8 完全暂停与恢复** | **PASS** | `F8` 触发 `#freeze` 显示与 `#app.inert=true`，再按 `F8` 解除定格 |
| **刷新续课去重** | **PASS** | 第 8 幕 `page.reload()` 前后 `step=8, groupLen=2, kefuLen=7, eventLogLen=14` 完全一致，未重复触发已完成事件或重发消息 |
| **离线零报错 / 零破图** | **PASS** | 全程 `console.error = 0`、`pageerror = 0`、外部网络请求 `0`、破图 `0` |

---

## 3. 五档分辨率视觉检查矩阵

| 分辨率 | 横向溢出 (`scrollWidth - innerWidth`) | SSMS 执行按钮可见无裁切 | IM 发送按钮可见无裁切 | Toast 遮挡发送按钮 | 截图证据 | 结论 |
| :--- | :---: | :---: | :---: | :---: | :--- | :---: |
| `2560×1440` | `0px` | 是 | 是 | 否 | `vp-2560x1440-ssms.png` | **PASS** |
| `1920×1080` | `0px` | 是 | 是 | 否 | `vp-1920x1080-ssms.png` | **PASS** |
| `1366×768` | `0px` | 是 | 是 | 否 | `vp-1366x768-ssms.png` | **PASS** |
| `1280×720` | `0px` | 是 | 是 | 否 | `vp-1280x720-ssms.png` | **PASS** |
| `1024×768` | `0px` | 是 | 是 | 否 | `vp-1024x768-ssms.png` | **PASS** |

---

## 4. 强制人工目视核验记录（14 张核心截图实看结论）

以下 14 张截图均已由 `qa-browser` 使用 `read_file` 亲自目视查看（含首轮发现缺陷后的返工复核重看）：

1. **`01-opening.png`（开场封面）**：湘江清晨日出动画完整铺满视口，底部栏清晰，**无任何黑块或裁切**。
2. **`03-shoulder-chen.png`（陈一航过肩推镜）**：陈一航过肩镜头自然，Win11 桌面透视严密嵌合在显示器边框内，**彻底消除旧版双层残影与漂浮屏**。
3. **`04-desktop-mail.png`（桌面星火邮箱开场预测）**：左侧 `收件箱 2` 计数准确；许岚邮件中 `✓ 只能回到昨晚` 绿色选中态醒目，下方呈现“已锁定本班课前判断（暂不公布答案）”及唐悦自然回应，任务栏 IM 出现红标 `1`。
4. **`05-ssms-main.png`（SSMS 主界面）**：对象树 `LOCAL-SIM (SQL Server 教学演练)`、右上角唯一环境徽章 `课堂模拟 · master`、状态栏 `就绪 | 数据库: master | 教学模拟环境`、工具栏含 `A- 100% A+ 重置布局` 及结果区 `放大查看`，**无 `master 离线`、无 `离线课堂`、无 9 处重复药丸**。
5. **`06-backup-receipt.png`（完整备份回执，复测重看）**：弹窗仅呈现库名、备份文件、完成时间与文件大小，简洁清晰不剧透、无“模拟校/验”断行，DOM 校验无双反斜杠，**首轮粘滞浮层已彻底消失**。
6. **`07-this-pc.png`（此电脑查看文件）**：清晰列出 `XiangNong_Lab.bak` (3.25 MB) 与 `XiangNong_Lab_diff.bak` (1024.0 KB)，面包屑地址栏与底部状态栏路径清晰，无冗余模式药丸。
7. **`08-incident-group.png`（一元误改价工作群聊，复测重看）**：群聊完整呈现 `客服小林 11:05`“等一下！！！”→`11:06`“商城里的东西怎么全变成一块钱了？客服这边消息一下涌进来十几条！”→`••• 唐悦 正在输入...`，节奏自然、无大红框、不剧透“时间点恢复”、无开发调试字样、**无粘滞浮层**。
8. **`09-incident-06-price1.png`（06 商品表 `Price=1` 高亮）**：4 件商品售价 `1` 均以浅红底+粗体红字醒目高亮，顶部标签栏清晰保留 `05-王五下单并记录时间.sql`。
9. **`10-timeline.png`（时间线还原对话框）**：自动选用 `5 分钟` 间隔，5 个时间刻度（`00:19:32`–`00:24:32`）水平间距均匀，完整/差异/事务日志三条轨道与红线定位清晰，**刻度零重叠**。
10. **`11-compare4-expanded.png`（07 四库对比放大查看，复测重看）**：放大后 5 张结果表一次性清晰同屏展示（四库总览、李四/王五订单、逐商品售价与库存含 `原库售价 1` 高亮、O24052 明细与 185 元总金额），顶部仅显示 `目标库：XiangNong_Lab 共 5 个结果表`，**无重复前缀、无粘滞浮层**。
11. **`12-perm-stepper-6steps.png`（08 权限六步预测演示，复测重看）**：6 个步骤胶囊 `✓ ✕ ✕ ✓ ✕ ✕` 与 SQL 预览、教师暂停预测栏、错误 229 红色揭晓横幅及 `班级预测一致 ✓` 布局整齐，顶部 `目标库：XiangNong_Lab` 干净无重字，**无粘滞浮层**。
12. **`13-handoff-form.png`（交接表单）**：顶部展示“预测回顾与实证对比卡”，中间为 6 项核对表（`已核实`/`待仓库核实`），下方 5 个交接字段均为单列满宽输入并附带长文本实时换行预览，无大屏截断。
13. **`14-phone-lu-dusk.png`（陆工傍晚电话）**：办公室自动切换温暖傍晚 `dusk` 光线（右上角 `傍晚交班·收拾桌面准备离场`），桌面呈现呼应第 1 课的 `蓝色文件夹·交接归档`，底部通话栏带绿色电话图标与诚实标签 `教学模拟·全流程推演完成（实机待复核）`。
14. **`15-end-delivery.png` & `16-end-door.png` & `17-shoulder-tang.png` & `18-esc-menu.png` & `vp-1024x768-ssms.png`**：终幕默认选中《湘农鲜达项目交付文档》消除大留白；玻璃门画面干净无冗余药丸；唐悦过肩推镜同样严密贴合屏幕；Esc 控场菜单顶部高频按钮边框/选中态清晰可点；`1024×768` 紧凑视口下工具栏与结果区无溢出无裁切。

---

## 5. 本轮发现缺陷与返工闭环记录

| 编号 | 级别 | 责任人 | 问题描述 | 返工与复测结论 |
| :--- | :---: | :--- | :--- | :--- |
| `E2E-P0-01` | P0 | `base-integrator` | 首轮目视疑似 `V:\星火实训\\SQL Server\` 双反斜杠 | 核查 `course.js`/`core.js`/`simulation.js`/`explorer.js` 均为单反斜杠（微软雅黑“训”字右笔视觉接近），E2E 新增 `!receiptText.includes('\\\\')` DOM 断言复测 **PASS**（已闭环） |
| `E2E-P1-01` | P1 | `ssms-ux` | `ssms-layout.js` 长路径浮层 `.ssms-cell-tooltip` 粘滞屏幕中央不消失 | 修复 `attach()`/`pointerdown`/`keydown`/`scroll`/`blur`/`pointermove` 自动隐藏；复测 `stuck=false` 且 5 张重拍截图目视彻底消失（已闭环） |
| `E2E-P1-02` | P1 | `events-story` + `base-integrator` | `_Full` 还原/03 对比共用 `eventKey` 漏发小林质疑；`app.js` `interrupt()` 误杀同幕一元误改价延迟群聊队列 | `story-ag13.js` 区分 `ag13-r05-full::${ctx.eventType}`；`app.js` 将 `Events24.cancelPending` 收窄至切幕/切阶段/换轮/静音；复测两处事件联动 100% 送达（已闭环） |
| `E2E-P2-01` | P2 | `ssms-ux` | SSMS 结果栏重复前缀 `目标库：目标库：XiangNong_Lab` | `ssms-layout.js` 去重；复测 `11`/`12` 截图与断言均 **PASS**（已闭环） |
| `E2E-P2-02` | P2 | `base-integrator` | Esc 控场菜单 `.esc-quickbar` 顶部按钮缺少边框内边距 | `style.css` 补齐按钮边框/内边距/激活态；复测 `18-esc-menu.png` 目视清晰可点（已闭环） |

---

## 交接

### 2026-12-16 00:31 · S18+S19 独立浏览器全链路走课与五档分辨率视觉验收 · 已完成 · qa-browser → coordinator / visual-audit / base-integrator

- **目标与范围**：独立执行 AG13 完整 9 幕走课（双主角陈一航+唐悦过肩）、Esc/F7/F8/刷新续课/断网容错、五档分辨率（2560/1920/1366/1280/1024）及至少 12 张核心截图目视核验；严格未修改任何 `public/e24/` 源码。
- **工作现场**：分支 `main`；独占产物 `work/antigravity/ag13-classroom-polish/tests/ag13-e2e.mjs`、`work/antigravity/ag13-classroom-polish/evidence/e2e-results.json`、`work/antigravity/ag13-classroom-polish/evidence/screenshots/*.png`（23 张）、`work/antigravity/ag13-classroom-polish/qa/BROWSER_E2E_REPORT.md`。
- **已完成**：首轮跑出 5 项缺陷并推动 `base-integrator` / `ssms-ux` / `events-story` 全部返工；复测 **59/59 全绿（exit 0）**，14 张核心截图人工 `read_file` 目视验收全部通过。
- **关键决定**：交接表单以“单列满宽 `input[data-hand]` + 超长自动换行预览”同时满足大屏不截断与 AG06 回归兼容；事件队列取消严格收窄至真正切幕/换轮/静音，避免同幕操作误杀延迟群聊。
- **验证**：`node work/antigravity/ag13-classroom-polish/tests/ag13-e2e.mjs`（exit 0，59/59 PASS，0 console.error，0 pageerror，0 破图，0 外部请求）+ 14 张核心截图 `read_file` 目视复核。未实测项：真实 SQL Server `--live` 实测与正式打包由 `base-integrator` 在验收放行后执行。
- **下一步**：交由 `@coordinator` 放行 `@base-integrator` 执行 `ag06/check.mjs --live` 隔离实库验证与 `package-ag13.mjs` 正式打包，并由 `@coord` 更新 `ISSUES.md` / `BOARD.md` / `STATUS.json` 收口。
