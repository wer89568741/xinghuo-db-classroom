# AG13 缺陷与风险跟踪台账（ISSUES）

> 维护人：`coord`（各成员在看板汇报问题后统一登记并跟踪至闭环）  
> 最后更新：2026-12-16 00:43 (UTC+8)  
> 终版状态：**0 P0 / 0 P1 / 0 P2（全部已闭环，已达正式上课交付标准）**  
> 状态枚举：`OPEN` / `IN_PROGRESS` / `FIXED_PENDING_QA` / `CLOSED` / `WONTFIX`

---

## 一、待闭环项

**无**（全部 29 项跟踪条目已闭环）。

---

## 二、已闭环缺陷总表（全部经独立 QA / 实测复核签收）

### 2.1 Wave 4 独立打包与断链闭环（#55–#61）
- **PKG-P2-04**（P2，`CLOSED`）：`package-ag13.mjs` 执行通过（#61），独立生成 AG13 教师离线课包（364 项，含全部 7 个 AG13 新增教师文件 + AG08-R2 + AG12，零 `lab/99`）、AG13 学生 SQL 实验包（10 项，物理断言零 `08/99`/答案/密钥）与 3 份独立教师资料，6 份历史交付件 SHA256 零覆盖验证通过。
- **DOC-LINK-01**（P2，`CLOSED`）：`docs/VOICE_AND_ART_AUDIT.md` L40 断链已由 `audio-office` 修正，`python -X utf8 tools/context.py check` 4740 处链接全绿通过（#56）。

### 2.2 Wave 3 浏览器 E2E 复测闭环（#45 → #47/#48/#50 → #52，59/59 PASS）
- **E2E-P0-01**（P0，`CLOSED`）：DOM/运行时路径 `includes('\\\\') === false` 实证与单反斜杠断言通过（`simulation.js`/`core.js`/`explorer.js`）。
- **E2E-P1-01**（P1，`CLOSED`）：`ssms-layout.js` `.ssms-cell-tooltip` 粘滞已根治，切窗/最小化/失焦即时隐藏，重拍 `06/08/11/12/18` 目视确认无残留。
- **E2E-P1-02**（P1，`CLOSED`）：`story-ag13.js` `ag13-r05` 区分 `ctx.eventType` 且 `app.js` 收窄 `Events24.cancelPending` 仅在切幕/切阶段/换轮/静音时触发，`_Full` 质疑与一元误改价群聊均已实测送达。
- **E2E-P2-01**（P2，`CLOSED`）：`ssms-layout.js` 已去重 `目标库：目标库：` 前缀。
- **E2E-P2-02**（P2，`CLOSED`）：`style.css` 已补齐 `.esc-quickbar button` 边框/内边距/悬停与激活态样式。

### 2.3 独立 SQL 安全与教学专业性审查闭环（#29 → #31/#33 → #35，0 P0 / 0 P1）
- **SEC-P1-01**（P1，`CLOSED`）：`app.js` Esc 触发一元误改价改调 `Story24.triggerIncidentDemo()` / 正确事件名 `incident.price_tampered` + 唯一 `eventKey`。
- **SEC-P1-02**（P1，`CLOSED`）：`file-service.mjs:537` 修正为 `d.path + loc.name`。
- **PED-P2-01 / 02 / 03**（P2，`CLOSED`）：`story-ag13.js` 去剧透、`app.js` 脚本名对齐 `06-仅限练习库模拟误改价.sql`、`handbook.js` 路径 A 隐藏 08 且 FAQ 去“路径 B/C”。

### 2.4 251 张走课截图视觉审计闭环（#9 → Wave 2 → #52 E2E + 14 截图目视复核）
- **ISS-004 ~ ISS-021**（全部 18 项，`CLOSED`）：涵盖单屏 9 处重复药丸与 `master 离线` 清除（ISS-004）、双反斜杠规范化（ISS-005）、AG08-R2 过肩资产替换（ISS-006）、SSMS 分隔线/缩放/标签滚动/列宽与 Tooltip（ISS-007/012/021）、08 六步预测演示面板（ISS-008）、剧情时间与隐藏开发态提示（ISS-009）、IM Toast 避让发送按钮（ISS-010）、邮箱计数（ISS-011）、备份回执精简（ISS-013）、还原文件页防折行（ISS-014）、时间线智能刻度（ISS-015）、06 `Price=1` 高亮（ISS-016）、交接单列满宽+实时预览（ISS-017）、陆工傍晚光线+蓝文件夹+铃声（ISS-018）、交付文档默认展开（ISS-019）、局部遮挡与终幕去药丸（ISS-020/021）。

### 2.5 前期口径与合入风险闭环
- **ISS-001**（P1，`CLOSED`）：脚本编号统一按 1216 实测版 `00–08 + 99` 对齐（`docs/TEACHING_ALIGNMENT.md`）。
- **ISS-002**（P0，`CLOSED`）：AG12 合入基线核对 SHA256 0 差异，21:37 无独立全屏改动完整保留（#16）。
- **ISS-003**（P1，`CLOSED`）：已拆分并随 `ISS-004`–`ISS-021` 全部闭环。
