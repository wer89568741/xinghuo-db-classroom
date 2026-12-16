# AG10 真实浏览器端到端验收报告（E2E_BROWSER_REPORT）

- **生成时间**：2026-12-15T11:08:55.348Z
- **执行命令**：`node work/antigravity/ag10-swarm/tests/e2e-browser.mjs --port 4322`
- **浏览器内核**：C:\Program Files\Google\Chrome\Application\chrome.exe
- **预览服务地址**：http://127.0.0.1:4322

## 一、严格分层验收口径（严禁混统）

| 验收层级 | 状态 | 实测范围与结果 |
|---|---|---|
| 1. 资源访问测试（本报告） | **PASS** | HTTP 200 & JSON 可解析：58/58 |
| 2. 结构校验 | 见静态校验报告 | 详见 `reports/VALIDATION_SUMMARY.md` |
| 3. 逻辑计算测试 | 见静态校验报告 | 详见 `reports/VALIDATION_SUMMARY.md`（24 课 `verify-e##.mjs`） |
| 4. 浏览器操作测试（本报告） | **PASS** | 三档分辨率 3/3；24 课全交互 24/24；Codex 专项回归 5/5；控制台报错 0 |
| 5. 人工视觉复核 | **未做** | 本轮仅留存自动截图至 `reports/e2e-screenshots/`，未进行人工审片 |
| 6. 真实 SQL Server 验证 | **未实测** | 严禁连接真实 SQL Server 与保护五库 |
| 7. 真实机房验证 | **未实测** | 未在真实机房多机环境实测 |

## 二、三档分辨率布局与可读性实测

| 分辨率 | 结果 | 横向溢出 (scrollWidth/clientWidth) | 过小字号数 (<11px) | 异常控件数 | 越界按钮 | 弹窗测试 | 截图 |
|---|---|---|---|---|---|---|---|
| 1920x1080 | **PASS** | 正常 (1920/1920) | 0 | 0 | 0 | PASS | `e2e-screenshots/overview-1920x1080.png` |
| 1366x768 | **PASS** | 正常 (1366/1366) | 0 | 0 | 0 | PASS | `e2e-screenshots/overview-1366x768.png` |
| 1024x768 | **PASS** | 正常 (1024/1024) | 0 | 0 | 0 | PASS | `e2e-screenshots/overview-1024x768.png` |

## 三、Codex 5 项专项回归实测结果

| 编号 | 验收项 | 状态 | 实测证据 |
|---|---|---|---|
| REG-E17 | E17 INNER JOIN 三社金额全0 分母必为0且提示无记录 | **PASS** | hasZeroDenom=true, hasFakeOneDenom=false, hasEmptyTip=true |
| REG-E10 | E10 第三步仅校验三表不加字段 绝不报加字段成功/绝不记完成 | **PASS** | fakeAddSuccess=false, fakeStep3Done=false |
| REG-E14 | E14 互动界面与反馈绝不出现“E13”错配提示 | **PASS** | 全程未检测到 E13 错配提示 |
| REG-E23 | E23 并发实验起点严格为 4 笔订单、5 箱库存 | **PASS** | has4Orders=true, has5Stock=true |
| REG-E24 | E24 四表 XiangNong_Lab（Product/Customer/Orders/OrderItem）与陆工仅电话结尾 | **PASS** | hasFourTables=true, hasLabDb=true, noSevenTableRegression=true, luPhoneRule=true |

## 四、E01–E24 逐课浏览器端到端实测矩阵

| 课次 | 选课 | 两页开场(F8/F7/翻页) | 剧情 | 互动渲染 | 改输入产出变化 | 触发错误反例 | 重置 | 跨课零污染 | 缺陷说明 |
|---|---|---|---|---|---|---|---|---|---|
| E01 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E02 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E03 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E04 | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 无 |
| E05 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E06 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E07 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E08 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E09 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E10 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E11 | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 无 |
| E12 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E13 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E14 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E15 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E16 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E17 | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 无 |
| E18 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E19 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E20 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E21 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E22 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E23 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
| E24 | PASS | PASS | PASS | PASS | PASS | WARN | PASS | PASS | 无 |
