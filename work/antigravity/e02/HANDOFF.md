# E02 · 第 02 次课《到底听谁的 Excel》接入主程序交接

## 2026-12-13 23:38 · E02 接入主程序 · 已完成（待真机课堂验收） · Antigravity → 协调人 / 后续 E03 开发会话

- 目标与范围｜对照 [PRD v1.3](../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)（第 155 行、P2.4、P2.6、P3、P5、P6）与 [课程与工单映射](../../../docs/星火数科_启动评审/课程与工单映射.json)（E02 / T01 / K003–K009 / 2.1–2.3），在主程序接入第 02 次课《到底听谁的 Excel》（数据管理与数据库系统）。范围限于 `src/`、`server/`、`scripts/package.mjs`、`tests/` 与 `work/antigravity/e02/`；不改 `docs/` 共享规范、不覆盖 `交付/` 中已发布的 `0.1.0`/`0.2.0`/`0.3.0` 离线课包。
- 工作现场｜分支 `main`，HEAD `c190810` 加本机未提交工作区；已解决此前短暂并行会话对 `src/lesson/e02.ts` 的冲突覆盖并统一到同一模型，未切换分支、暂存、清理或提交。
- 已完成｜同一主程序正式合入 E02，保留 E01 / E09 / E10 / E12 / E17 全部功能：
  - **领域模型与 A–H 八班持久化**：新增 [e02.ts](../../../src/lesson/e02.ts)，更新 [state.ts](../../../src/lesson/state.ts)、[storage.ts](../../../server/storage.ts)、[app.ts](../../../server/app.ts)、[archive.ts](../../../src/store/archive.ts) 与 [package.mjs](../../../scripts/package.mjs)。新增 `e02_receipts` 表与 `e02Handoff` 事务归档（防重复指纹返回 422、自动解锁 E03 尾声、支持 `0.3.0` 及更早旧档无缝升级仅初始化 `e02`）；客户端/服务端双端复用疑似凭据拦截。
  - **课堂交互、投影对照与收尾衔接**：新增 [E02Lesson.vue](../../../src/components/e02/E02Lesson.vue)、[ExcelBoard.vue](../../../src/components/e02/ExcelBoard.vue) 与限定 `.e02-stage` 作用域的 [e02.css](../../../src/e02.css)，接入 [classroom.ts](../../../src/store/classroom.ts)、[App.vue](../../../src/App.vue)、[Panels.vue](../../../src/components/Panels.vue) 与 [main.ts](../../../src/main.ts)。支持 4 步改表时间线重放（09:00 → 09:30）、三份“最终版”并排对照与顶栏“投影对照”（`Esc` 返回）、覆盖/重复/权限三类问题记录、DBMS 能力对照与 K003–K009 概念卡、本班记录查看/导出文本摘要、复位草稿不删已确认记录，以及确认后展开留给 E03 的“两位陈老师”回电尾声。
  - **测试与界面证据**：新增单测与服务测试 [e02.test.ts](../../../tests/e02.test.ts) 及 Playwright 端到端测试 [e02.spec.ts](../../../tests/e02.spec.ts)；输出实跑截图 [01-e02-conflict.jpg](./evidence/01-e02-conflict.jpg)、[02-e02-board.jpg](./evidence/02-e02-board.jpg)、[03-e02-dbms-epilogue.jpg](./evidence/03-e02-dbms-epilogue.jpg)。
- 关键决定｜
  - **跳课友好（P2.6）**：未完成 E01 或未选主角均可直接进入 E02 开展三表冲突与 DBMS 讨论，不编造首课历史；若已选主角或已有首课交接，仅在顶栏副标题展示真实接续状态。
  - **统一凭据拦截**：在 [archive.ts](../../../src/store/archive.ts) 将 `e01Blocked` 与 `e02Blocked` 收口为 `credBlocked`，E01/E02 任一字段出现疑似账号/密码/口令/密钥时均阻断自动保存与交接，清空后自动恢复保存。
- 验证｜均使用合成班级与临时 SQLite 测试库在最终改动后通过：
  - `npm.cmd run verify`（Chrome `157.0.8103.79`）：`vue-tsc --noEmit` + `vite build` 0 错误；`npm test` 46/46 通过；`npm run test:ui` 27/27 通过（含 E01/E02/E09/E10/E12/E17 全回归与 `1280×720`、`1366×768`、`1920×1080`、`1024×768`、`960×540`、`390×844` 无横向溢出）。
  - `$env:CLASSROOM_BROWSER = 'msedge'; $env:E02_EVIDENCE = '1'; npx playwright test tests/e02.spec.ts`（Edge `158.0.4370.33`）：2/2 通过，并已逐张目视核对 3 张实跑截图。
  - `python -X utf8 tools/context.py check`、`--local` 及 `git diff --check`：写完本交接后复跑退出 0。
  - **未实测项**：真实课堂多人投屏授课与外网云端语音服务（本课为离线理论课，无真实数据库连接）。
- 下一步｜可按需继续开发 **E03（第 03 次课《两位陈老师，五箱橙子》· T01 · K010–K024）**，或在累积若干新课次后再统一升级版本发布新版离线课包。
