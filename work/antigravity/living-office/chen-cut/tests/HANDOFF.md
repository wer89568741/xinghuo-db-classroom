# 陈一航转场小样 · 回归交接

## 2026-12-13 18:24 +08:00 · AG03 组合转场回归 · 待复核 · Codex 测试 → 小样整合人

- 目标与范围｜按[AG03](../../../AG03.md)和[最新交接](../../HANDOFF.md)接手转场测试，覆盖 P3.3、R3、R6。只写本目录下的脚本与记录，不修改主工程、旧小样和其他人的实现。
- 工作现场｜分支 `main`，当前提交 `205d4c4`；上次交接基线 `c6dfb24` 之后仅增加了立绘提示词提交。整合人在上一级目录开发，应先构建陈一航小样。
- 已完成｜[check.mjs](check.mjs) 用 Playwright 离线打开相对本目录的 `../dist/index.html`，在 1366×768 和 1920×1080 各走三种模式、连点、跳过、两种返回方式、减少动态、焦点恢复、编辑保留、F5 模拟错误 547 与 P1 库存 5。脚本检查页面异常和外部请求。
- 关键决定｜只查 `.live-desktop` 下的模拟电脑，避开办公室缩略实例。延时执行后等 600 ms 并确认执行按钮已启用，才切到消息。跳过后再等旧回调的时间窗口，防止切回桌面。
- 验证｜Windows，Node 24.14.0，`node --check work/antigravity/living-office/chen-cut/tests/check.mjs` 通过。交接时小样尚未构建，实际浏览器回归由整合人运行。画面审美、投影和 SQL Server 未实测。
- 下一步｜从仓库根运行 `node work/antigravity/living-office/chen-cut/tests/check.mjs`，用 `CLASSROOM_BROWSER=msedge` 环境变量另跑 Edge。每个浏览器应报告四组通过，任一断言失败时按输出的视口、模式和当前阶段排查。
