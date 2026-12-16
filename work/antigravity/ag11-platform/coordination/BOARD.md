# AG11 全平台重构协调任务板（BOARD）

> 维护人：`coord-ops` · 更新时间：`2026-12-15 22:40 +08:00`
> 独占目录：`work/antigravity/ag11-platform/` · 基线：`main @ 68dc696` · 独立服务默认端口：`4320`

## 一、成员进度总览

| 成员 | 角色 | 独占目录 / 核心产物 | 当前状态 | 验证层级 | 最新进展 |
| --- | --- | --- | --- | --- | --- |
| `coord-ops` | 总协调运维官 | `coordination/*`, `HANDOFF.md`, `docs/MERGE_TO_MAIN_PLAN.md` | 已完成 (8/8) | 静态检查通过 | 六件套、主线合入方案与最终交接全部收口 |
| `arch-core` | 平台总架构师与服务端核心 | `server/serve.mjs`, `core/*`, `adapters/*`, `docs/*`, `启动预览.cmd` | 已完成 (13/13) | 自动化验证通过 / 实际运行通过 | 13 项产物完成；DEFECT-QA-01/04/05/06 全部修复闭环（#39/#41/#42） |
| `art-design` | 游戏 UI 美术总监 | `design/*`, `web/styles/tokens.css`, `base.css`, `animations.css` | 已完成 (9/9) | 自动化验证通过 / 尚待人工审美确认 | 9 项设计系统与三方案完成；DEFECT-QA-02 闭环（#30） |
| `ui-hall` | 课程大厅主程 | `web/modules/course-hall.js`, `web/styles/course-hall.css` | 已完成 (2/2) | 自动化验证通过 / 实际运行通过 | 2 次主要点击开讲、24 课+规划课+dev样例隔离全绿（#41） |
| `ui-launch` | 启动页与动态场景主程 | `web/modules/launch-screen.js`, `launch-stage.js`, `launch-screen.css` | 已完成 (3/3) | 自动化验证通过 / 尚待人工审美确认 | 5 入口+动态舞台；DEFECT-QA-04 闭环，实图确认陈一航+唐悦且无陆工（#42） |
| `ui-prep` | 教学准备主程 | `web/modules/teaching-prep.js`, `web/styles/teaching-prep.css` | 已完成 (2/2) | 自动化验证通过 / 实际运行通过 | 严格 4 入口；DEFECT-QA-05 前端防御过滤+徽章排版优化闭环（#37/#42） |
| `ui-console` | Esc 控制台与系统设置主程 | `web/modules/esc-console.js`, `system-settings.js`, 样式与手册 | 已完成 (5/5) | 自动化验证通过 / 实际运行通过 | 7 项游戏式 Esc 菜单+5 分组系统设置全绿；1 项 P2 路径建议留痕（#42） |
| `runtime-bridge` | 运行壳、E24 桥接与音效主程 | `web/index.html`, `app.js`, `classroom-shell.js`, `e24-bridge.js`, `ag11-e24-injected.js`, `audio-fx.js` | 已完成 (7/7) | 自动化验证通过 / 实际运行通过 | 全链路+E24 零改动态注入+Esc/F7/F8 分层全绿（#36/#41） |
| `qa-e2e` | 自动化测试与性能回归主程 | `tests/*`, `evidence/*`, `reports/E2E_AND_PERFORMANCE_REPORT.md` | 已完成 (4/4) | 自动化验证通过 | API 12/12 PASS + E2E 12/12 PASS + 39 张真实截图与性能基线（#41） |
| `qa-review` | 独立审查与教师体验评审官 | `qa/INDEPENDENT_AUDIT_REPORT.md`, `TEACHER_PERSONA_SIMULATION.md`, `DEFECT_AND_REWORK_LOG.md` | 已完成 (3/3) | 静态检查通过 / 模拟验证通过 | P0 1/1、P1 4/4 闭环，17+ 实图复核与 7 类教师画像模拟完成（#42） |

## 二、关键里程碑

- [x] **M0 台账初始化**：`coordination/` 六件套与 `HANDOFF.md` 落盘，10 名成员独占边界与 D-001~D-008 登记完成。
- [x] **M1 契约就绪**：`arch-core` 发布 REST API + ESM 契约（#16）；`art-design` 发布三套视觉方案对比页 + CSS 设计系统（#13/#17）。
- [x] **M2 视觉评审**：`qa-e2e` 完成三套方案双分辨率重截（#29），`qa-review` 完成独立视觉评审与 DEFECT-QA-02 闭环（#30，尚待人工审美确认）。
- [x] **M3 功能联调**：`ui-hall`、`ui-launch`、`ui-prep`、`ui-console`、`runtime-bridge` 全部接入 4320 服务并打通 24 课 + E24 精细版 + Python 开发样例（#28）。
- [x] **M4 全量回归与独立审查**：`qa-e2e` 完成 API 12/12 + Playwright E2E 12/12（6 档分辨率/缩放、24/24 课、0 console/page error，#41）；`qa-review` 完成独立终审、P0/P1 100% 返工闭环与 7 类教师画像 AI 模拟（#42）。
- [x] **M5 最终收口**：零未闭环 P0/P1，`docs/MERGE_TO_MAIN_PLAN.md`、`coordination/*` 与 `HANDOFF.md` 全部定稿，零越界核验通过。
