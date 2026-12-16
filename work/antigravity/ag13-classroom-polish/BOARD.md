# AG13 蜂群任务板（第24课沉浸式课堂体验全面升级）

> 更新时间：2026-12-16 00:43 (UTC+8)  
> 当前波次：**全部完成（Wave 1–4 全绿收口，S00–S22 100% 交付）**  
> 工作目录：`D:\DATA_BASE`  
> 交付根目录：`work/antigravity/ag13-classroom-polish/`  
> 基准分支与提交：`main` @ `68dc696`（保留修改前快照 `rollback/pre-ag13-e24/`）

---

## 一、Wave 2 成员与独占写入边界（零重叠）

| 成员 | 角色 | 当前波次 | Wave 2 独占写入路径（严禁越界） |
| :--- | :--- | :--- | :--- |
| `coordinator` | 总协调与门禁 | 全程 | 调度、波次放行、跨模块仲裁 |
| `coord` | 协调与讲稿专员 | Wave 2 / 3 | `work/antigravity/ag13-classroom-polish/{BOARD.md,STATUS.json,DECISIONS.md,ISSUES.md,HANDOFF.md}` 及 `docs/` |
| `ssms-ux` | P0 SSMS 接线与缺陷清零 | Wave 2 | `public/e24/{studio.js,dialogs.js,ssms.css,studio.css,ssms-layout.js,ssms-polish.css,perm-stepper.js}` |
| `events-story` | P0 剧情/邮箱/IM/终幕接线与缺陷清零 | Wave 2 | `public/e24/{story.js,apps.css,events.js,story-ag13.js}` |
| `audio-office` | P1 办公室联动/角色智能升级与音效接线 | Wave 2 | `public/e24/{office.js,office.css,agents.mjs,sfx-ag13.js,office-mood.js}` |
| `base-integrator` | 入口接线、AG11 Esc 控场融合与路径修复 | Wave 2 | `public/e24/{index.html,app.js,style.css,core.js,simulation.js,explorer.js,ui.js}` |
| `visual-audit` | 251张走课截图视觉审计员 | Wave 1 已完成 | 待命（Wave 1 产出 `qa/SCREENSHOT_AUDIT.md`） |
| `monitor` | 停滞监控 | 全程 | 仅在蜂群停滞时发帖唤醒，不写仓库文件 |

> 全局禁区：严禁修改共享 PRD、`ai/BOARD.md`、`work/coordination/HANDOFF.md`、`work/antigravity/ag06..ag12/` 任意目录；严禁触碰 5 个受保护数据库；禁止 `git commit / push / reset / clean`。

---

## 二、S00–S22 职责映射与波次排期

### Wave 1：台账建档、视觉审计、底座合入与独立模块并行研发（✅ 已全部通过门禁）

| 编号 | 任务项 | 负责成员 | 状态 | 产物 / 验收入口 |
| :--- | :--- | :--- | :---: | :--- |
| **S00** | 蜂群启动、回滚快照与波次门禁管理 | `coordinator` | 已完成 | `rollback/pre-ag13-e24/` 与 Wave 1–4 门禁全部放行通过 |
| **S01** | 五份台账建档与持续维护（BOARD/STATUS/DECISIONS/ISSUES/HANDOFF） | `coord` | 已完成 | `work/antigravity/ag13-classroom-polish/*.md`, `STATUS.json` |
| **S02** | 提炼《AG13 教学节奏与台词对标表》（对标讲稿/下半节/图注/委托原文） | `coord` | 已完成 | `docs/TEACHING_ALIGNMENT.md` |
| **S03** | 实看 251 张走课截图（实看 40 张关键帧）产出视觉审计报告 | `visual-audit` | 已完成 | `qa/SCREENSHOT_AUDIT.md`（18 条缺陷入 `ISSUES.md`） |
| **S04** | 合入 AG08-R2 双主角过肩镜头精修资产（9 文件字节一致） | `base-integrator` | 已完成 | `public/e24/shoulder/`（`shoulder/check.mjs` PASS） |
| **S05** | 合入 AG12 SQL Server 兼容与受限真实文件系统（完整保留 21:37 改动） | `base-integrator` | 已完成 | `public/e24/` 17 文件合入与兼容性修复 |
| **S06** | 底座只读验收（`shoulder/check.mjs` PASS + `ag06/check.mjs --read` 39/39） | `base-integrator` | 已完成 | 看板 #16 全绿通过 |
| **S07** | 平台级可复用业务事件驱动引擎（`window.Events24`） | `events-story` | 已完成 | `public/e24/events.js`（Node 自测通过） |
| **S08** | 第24课 19 事件 / 13 规则沉浸式剧情响应编排（`window.StoryAG13`） | `events-story` | 已完成 | `public/e24/story-ag13.js` |
| **S09** | 开场预测三分支 + 预测回顾实证卡 + 陆工诚实动态电话生成器 | `events-story` | 已完成 | `public/e24/story-ag13.js` |
| **S10** | SSMS 可拖分隔线、列宽调整、字号/放大/重置与五分辨率布局持久化 | `ssms-ux` | 已完成 | `public/e24/ssms-layout.js`（Node 自测通过） |
| **S11** | SSMS 中文版外观精修与唯一环境徽章（消除“教学模拟/master离线”冗余） | `ssms-ux` | 已完成 | `public/e24/ssms-polish.css` |
| **S12** | 08 权限管理六步分步预测与验证交互面板（`window.PermStepper24`） | `ssms-ux` | 已完成 | `public/e24/perm-stepper.js`（学生端拦截已验） |
| **S13** | 纯离线 WebAudio 克制课堂音效引擎（`window.SFX24`，遵守 F7/F8） | `audio-office` | 已完成 | `public/e24/sfx-ag13.js`（Node 自测通过） |
| **S14** | 动态办公室四阶段环境与人物状态联动（`window.OfficeMood24`） | `audio-office` | 已完成 | `public/e24/office-mood.js` |
| **S15** | 只读排查百炼语音配置、23 句 WAV 清单与人物美术资产（零泄露密钥） | `audio-office` | 已完成 | `docs/VOICE_AND_ART_AUDIT.md`（23 WAV 完整无损） |

### Wave 2：主线接线、角色智能升级、Esc 控场融合与视觉缺陷清零（🚀 进行中）

| 编号 | 任务项 | 负责成员 | 状态 | 产物 / 验收入口 |
| :--- | :--- | :--- | :---: | :--- |
| **S16** | 主线接线：`index.html` 加载、`app.js` 初始化与 AG11 Esc 控场菜单（去 A/B/C 裸标签）、`studio.js`/`dialogs.js` 挂载 SSMSLayout24/PermStepper24/Events24、`story.js` 接入预测/事故/陆工电话、`office.js`/`agents.mjs` 联动 4 态氛围与 DeepSeek/降级问答 | `ssms-ux` / `events-story` / `audio-office` / `base-integrator` | 已完成 | `39/39 --read` + 过肩 PASS（#41） |
| **S17** | 按 `ISSUES.md` 清零 18 项视觉审计缺陷 + 独立 SQL 安全与教学专业性审查 | `ssms-ux` / `events-story` / `audio-office` / `base-integrator` / `qa-security` | 已完成 | `qa/SECURITY_AND_PEDAGOGY_AUDIT.md` 0 P0 / 0 P1 签收（#35） |

### Wave 3：多分辨率与全流程验收、讲稿同步与独立打包（🚀 进行中）

| 编号 | 任务项 | 负责成员 | 状态 | 产物 / 验收入口 |
| :--- | :--- | :--- | :---: | :--- |
| **S18** | 多分辨率（2560/1920/1366/1280/1024）与 F7/F8/F9/Esc/Alt+数字控场回归 | `qa-browser` | 已完成 | 五档 0px 溢出、按钮无裁切、发送键无遮挡（#52） |
| **S19** | 九幕全流程端到端浏览器实测 + 14 张截图目视核验（59/59 PASS，0 缺陷） | `qa-browser` | 已完成 | `qa/BROWSER_E2E_REPORT.md`, `tests/ag13-e2e.mjs`, `evidence/screenshots/`（#52） |
| **S20** | 输出 AG13 修订版教师讲稿、操作路径变化对照与一页纸速查表（不覆盖 ag06 原稿） | `coord` | 已完成 | `docs/AG13-第24课-90分钟修订教师讲稿.md`, `docs/AG13-操作路径变化对照表与应急手册.md`, `docs/AG13-一页纸教师讲台速查表.md` |
| **S21** | 生成独立 AG13 离线交付包与 SHA256（保留旧交付包不覆盖）+ `--live` 实库隔离验收 | `base-integrator` | 已完成 | `50/50 --live` PASS + `package-ag13.mjs` PASS + 6 历史件零覆盖（#61） |
| **S22** | 终版 `HANDOFF.md`、`STATUS.json` 收口与验收汇总汇报 | `coord` + `coordinator` | 已完成 | `HANDOFF.md`, `STATUS.json`, `ISSUES.md`, `BOARD.md` |

---

## 三、波次门禁条件（✅ 全部通过）

- **Wave 1 → Wave 2 门禁（✅ 已通过）**：S01–S15 全部交付；AG08-R2 + AG12 合入且保留 21:37 改动，`shoulder/check.mjs` PASS，`check.mjs --read` 39/39 全绿。
- **Wave 2 → Wave 3 门禁（✅ 已通过）**：四路接线通过 `node --check`，`qa-security` 独立安全/教学复审 0 P0 / 0 P1 签收，`check.mjs --read` 39/39 全绿。
- **Wave 3 → Wave 4 门禁（✅ 已通过）**：`qa-browser` 59/59 全绿 + 五档分辨率 0px 溢出 + 14 张核心截图目视复核签收。
- **Wave 4 → 完成门禁（✅ 已通过）**：`tools/context.py check` 4740 处链接 PASS、`--read` 39/39 PASS、`--live` 50/50 PASS（5 受保护库元数据一致且 ONLINE）、`package-ag13.mjs` 独立打包+双解压启动验证+6 历史交付件零覆盖 PASS，终版 `HANDOFF.md` 收口。
