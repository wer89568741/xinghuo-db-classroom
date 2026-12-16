# AG11 缺陷与阻塞协调台账（ISSUES）

> 维护人：`coord-ops` · 更新时间：`2026-12-15 22:40 +08:00`
> 联动文档：[缺陷登记与返工闭环台账](../qa/DEFECT_AND_REWORK_LOG.md)（编号与 `qa-review` 完全对齐）
> 规则：所有 P0/P1/P2 问题须经修复、复测与独立审查官亲自核验源码/截图后方可关闭。

## 当前统计

- **P0（阻断/红线违背）**：0 未闭环 / **1 已关闭**（闭环率 100%）
- **P1（核心功能/交互/视觉严重缺陷）**：0 未闭环 / **4 已关闭**（闭环率 100%）
- **P2（细节优化建议）**：1 留痕不阻断 / 0 已关闭

## 缺陷清单（与 `qa/DEFECT_AND_REWORK_LOG.md` 同步）

| 编号 | 级别 | 发现方 | 责任成员 | 摘要与涉及决策 | 状态 | 复核证据 |
| --- | --- | --- | --- | --- | --- | --- |
| **DEFECT-QA-01** | P1 | `qa-e2e` (#18) | `arch-core` | `GET /api/courses/db-principles/episodes/E18/bundle?view=student` 未过滤 `mail` 附件路径 `./handbook.md`（涉及 D-004 师生隔离） | **已关闭** (#24/#26/#30) | `server/serve.mjs` 新增 `sanitizeForStudentView()`；`api-and-isolation.mjs` 12/12 PASS（24/24 课 leaks=0），`qa-review` 复核关闭 |
| **DEFECT-QA-02** | P1 | `qa-review` (#25) | `art-design` | `design/concepts/concept-b-cinema-amber.html` 在 HTTP 下引用 `../../web/styles/*.css` 返回 404 导致页面 CSS 崩坏 | **已关闭** (#27/#29/#30) | 改为 `/styles/*.css` 优先并保留 `file://` 回退；双分辨率重截 0 consoleError，`qa-review` 实图复核关闭 |
| **DEFECT-QA-03** | P2 | `qa-review` (#42) | `ui-console` | `esc-console.js` 在未传入 `ctx.brandLogo`/`ctx.heroes` 时的兜底资产路径仍指向 `/assets/e24/assets/*`（正式运行均由配置注入，无学科逻辑硬编码） | **留痕（不阻断）** | 已纳入 [主线合入方案](../docs/MERGE_TO_MAIN_PLAN.md) 后续迁至 `/assets/platform/` |
| **DEFECT-QA-04** | P1 | `qa-review` (#35) | `arch-core` / `ui-launch` | E24 启动页右侧首轮展示许岚+苏瑾而非双主角陈一航+唐悦（虽守住无陆工红线，需优先渲染双主角） | **已关闭** (#38/#39/#41/#42) | `sortCastHeroFirst()` + `isHero` 优先排序；重截 `evidence/e24-journey/02-e24-launch-screen.png` 实图确认陈一航+唐悦且无陆工，`qa-review` 复核关闭 |
| **DEFECT-QA-05** | **P0** | `qa-e2e` (#34) / `qa-review` (#35) | `arch-core` / `ui-prep` | E24 `view=student` 学生资料区泄露内部研发/复核文档（`ag06-script-map.md`、`counterexamples-and-recovery.md`、`four-table-reference.json`，涉及 D-004/D-007） | **已关闭** (#37/#39/#41/#42) | 服务端封禁返回 403 + 前端二次防御过滤；API 12/12 PASS、E2E 12/12 PASS，`04-teaching-prep-student.png` 仅 15 项纯学生资料，`qa-review` 复核关闭 |
| **DEFECT-QA-06** | P1 | `qa-e2e` (#34) | `arch-core` | 进入 E24 课堂时 `/runtime/e24/api/version` 返回 404 触发 `console.error` | **已关闭** (#39/#41/#42) | `server/serve.mjs` 补齐离线安全模拟 JSON（200）与 `/favicon.ico`；全量 E2E 实测 `consoleErrors=0`、`pageErrors=0`，`qa-review` 复核关闭 |

## 阻塞与跨组协调项

- 无未解阻塞。所有 P0/P1 返工均已闭环。
