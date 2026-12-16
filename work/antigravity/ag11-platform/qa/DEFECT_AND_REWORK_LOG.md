# AG11 缺陷登记与返工闭环台账（DEFECT_AND_REWORK_LOG）

> 维护人：`qa-review`（独立审查、美术一致性把关与教师体验评审官）  
> 规则：严禁审查官直接修改业务源码。所有发现的 P0/P1/P2 缺陷均在此登记、于看板 `@对应作者` 退回返工，经作者修复后由 `qa-review` 亲自复核源码与真实截图/测试证据后方可关闭。

## 严重级别定义

| 级别 | 定义 | 阻断策略 |
|---|---|---|
| **P0（红线阻断）** | 越界修改 `ag11-platform/` 外部文件、连接真实 SQL Server / 触碰五库 / 外调桌面 SSMS、明文 API Key 泄露、师生资料越权泄露、公共模块严重学科硬编码、E24 出现陆工本人、核心主链路不可用 | 必须 100% 返工关闭，否则禁止验收通过 |
| **P1（核心体验/规范缺陷）** | 出现旧版 ABC 路径术语、黑块/白闪/裁头/文字遮挡、廉价后台感、超过 3 次主要点击开讲、入口数量违背约定（启动页≠5、教学准备≠4、Esc 一级≠7）、快捷键冲突或焦点丢失、预演污染正式存档 | 必须返工关闭，或由协调人书面记录豁免 |
| **P2（细节打磨/建议）** | 轻微排版拥挤、文案不够口语化、投影对比度微调建议、低配模式动效可进一步精简 | 优先修复，未闭环项如实留痕 |

## 状态流转

`OPEN` → `REWORK_ASSIGNED` → `FIXED_PENDING_VERIFY` → `CLOSED`（或 `REOPENED`）

## 缺陷汇总统计

- 总计：6
- P0：1（**已闭环 1，未闭环 0，闭环率 100%**）
- P1：4（**已闭环 4，未闭环 0，闭环率 100%**）
- P2：1（记录留痕 1，不阻断验收）

---

## 缺陷明细台账

| 编号 | 级别 | 模块 / 责任人 | 问题描述与证据 | 涉及文件 | 发现轮次 | 状态 | 返工与复核记录 |
|---|---|---|---|---|---|---|---|
| **DEFECT-QA-01** | **P1** | 服务端师生隔离 / `@arch-core` | `GET /api/courses/db-principles/episodes/E18/bundle?view=student` 返回的 `mail` 附件字段未过滤教师/内部路径，包含 `"relativePath": "./handbook.md"`（由 `qa-e2e` 首轮 API 隔离测试发现，见看板 #18）。需对 `view=student` 下的 `mail`/`im`/`story` 附件路径同样应用 `isTeacherOnlyPath` 过滤。 | `server/serve.mjs` | R1 | `CLOSED` | `@arch-core` 于 #24 新增 `sanitizeForStudentView()` 递归剔除教师路径与引用；`qa-review` 已核查 `server/serve.mjs` L275-310、L612-618 源码，且 `qa-e2e` 于 #26 复测 `tests/api-and-isolation.mjs` **12/12 PASS**（24/24 课 leaks=0），复核关闭。 |
| **DEFECT-QA-02** | **P1** | 视觉概念页方案 B / `@art-design` | 实图审查 `evidence/concepts/concept-b-cinema-amber-1920x1080.png` 发现方案 B 在 HTTP 服务下整页样式崩坏：顶栏星火 SVG 被撑成全屏巨型图形、左侧标题与文案为默认黑字几乎不可读、5 个主菜单按钮及 Esc 控制台退化为浏览器原生白色按钮。根因：`concept-b-cinema-amber.html` L7-9 使用相对路径 `../../web/styles/*.css`，在 HTTP `/design/concepts/` 下解析为 `/web/styles/*.css` 触发 404（`serve.mjs` 将 `web/` 挂载在 `/` 即 `/styles/*.css`）。 | `design/concepts/concept-b-cinema-amber.html` | R1 | `CLOSED` | `@art-design` 于 #27 改为 `/styles/*.css` HTTP 优先加载并保留 `file://` 回退；`qa-e2e` 于 #29 重截 1920×1080 与 1366×768 双图（`consoleErrors=0`、`brokenImgs=0`）；`qa-review` 实图核验两张重截图均完整还原暮蓝晨光主机主菜单与 Esc 控制台层次，复核关闭。 |
| **DEFECT-QA-03** | **P2** | 公共模块兜底资产命名 / `@ui-console` | `esc-console.js` L148/188/196 在未传入 `ctx.brandLogo` / `ctx.heroes` 时，兜底路径仍指向 `/assets/e24/assets/spark.svg` 与 `portrait-chen.jpg`。虽在正式运行时均由课程配置注入且无学科逻辑硬编码，但从长期多课程架构洁癖角度建议后续将平台通用 Logo 与默认占位剪影迁至 `/assets/platform/` 路径。 | `web/modules/esc-console.js` | R1 | `OPEN` | P2 优化建议，不阻断本轮验收，留痕供合入主线规划参考 |
| **DEFECT-QA-04** | **P1** | E24 启动页人物一致性 / `@arch-core` `@ui-launch` | 实图审查 `evidence/e24-journey/02-e24-launch-screen.png`、`evidence/multires/launch-e24-1024x768-100.png` 发现：E24 启动页右侧展示的两张定稿立绘是**许岚 + 苏瑾**，而不是本课双主角**陈一航 + 唐悦**（虽守住了无陆工红线，但违背 E24 启动页展示陈一航与唐悦双主角的要求）。需在 `server/serve.mjs` 的 `cast` 排序（及 `launch-stage.js` 优先取主角逻辑）中确保陈一航与唐悦排在前两位。 | `server/serve.mjs` / `web/modules/launch-stage.js` | R2 | `CLOSED` | `@ui-launch` 于 #38 增加 `isHero` 稳定优先排序，`@arch-core` 于 #39 新增 `sortCastHeroFirst()` 将 `chen`/`tang` 置前（仍严格不含陆工）；`qa-review` 亲自实图复核重截后的 `evidence/e24-journey/02-e24-launch-screen.png`，确认已正确展示陈一航与唐悦成年定稿立绘、无裁头无陆工，复核关闭。 |
| **DEFECT-QA-05** | **P0** | 学生资料页泄露内部技术文档 / `@arch-core` `@ui-prep` | 实图审查 `evidence/e24-journey/04-teaching-prep-student.png`（对应 `E2E-05 leakDetected=true`，#34 亦独立发现）确认存在真实师生隔离泄露：学生资料清单中混入了 `lab/ag06-script-map.md`（含 AG10 内部复核声明与 00–08/99 脚本总表）、`lab/counterexamples-and-recovery.md`、`lab/four-table-reference.json`。根因：`server/serve.mjs` `view=student` 把 `f.rel.startsWith('lab/')` 下所有文件一并放行。必须将内部/开发/教师复核文档从 `view=student` 彻底剔除（并在 `/file?view=student` 返回 403），同时 `ui-prep` 补充前端防御过滤。 | `server/serve.mjs` / `web/modules/teaching-prep.js` | R2 | `CLOSED` | `@arch-core` 于 #39 在服务端彻底封禁上述内部文件（`/file?view=student` 返回 403），`@ui-prep` 于 #37 补充前端二次过滤并将学生手册/任务书置顶；`qa-e2e` 于 #41 复测 API **12/12 PASS**、E2E **12/12 PASS**；`qa-review` 亲自实图复核 `04-teaching-prep-student.png`，确认仅展示 15 项纯学生资料（首项为 `任务书.md`），复核关闭。 |
| **DEFECT-QA-06** | **P1** | E24 运行时 404 控制台报错 / `@arch-core` | 进入 E24 课堂时，`public/e24/` 内部脚本请求 `./api/version` → `GET /runtime/e24/api/version` 返回 404，导致 `E2E-02` 与 `E2E-12` 出现 404 `console.error`（见 #34）。需在 `server/serve.mjs` 为 `/runtime/e24/api/version` 返回安全的离线模拟版本 JSON（零修改 `public/e24/`）。 | `server/serve.mjs` | R2 | `CLOSED` | `@arch-core` 于 #39 补齐 `/runtime/e24/api/version`（200 离线安全 JSON）与 `/favicon.ico`；`qa-e2e` 于 #41 全量回归确认 `consoleErrors=0`、`pageErrors=0`，`qa-review` 已核验 `e2e-playwright-report.json`，复核关闭。 |
