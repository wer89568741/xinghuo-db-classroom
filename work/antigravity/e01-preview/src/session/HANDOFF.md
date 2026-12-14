# E01 独立预览 · 本班进度

## 2026-12-13 20:00 +08:00 · E01 序章逐句续播 · 已完成 · Codex → 首课整合人

- 目标与范围｜按 [AG02](../../../AG02.md) 和首课整合需求，支持页面刷新后回到本班序章的具体台词。仅修改本目录的 [useSession.ts](useSession.ts)、[单测](session.test.ts) 和本交接。
- 工作现场｜`main`、`c190810` 叠加未提交的预览代码、AG04、[E01 领域模型](../../../phase3/src/data/e01.ts)。宿主交互由整合人并行负责。未改 AG04、phase3、主工程或课包。
- 已完成与关键决定｜通过 `current.value.line` 读取从 0 起的本幕台词索引，宿主在台词变化时调用 `setLine(index)`。沿用原存档键，旧快照或无效行号仅回到本幕首句，保留其余进度。按当前主角校验每幕句数。切班保留，换幕、换主角、离开序章或重新开始归零。重复、非法、选角或非序章的行号不触发写入。有效行号只更新对应班的记录。
- 验证｜在仓库根目录运行 `node --test work/antigravity/e01-preview/src/session/session.test.ts`，共 8 项通过。独立 TypeScript 严格类型检查通过。存储使用内存替身测试，真实浏览器刷新恢复由宿主走查。
- 下一步｜[宿主](../Lesson.vue) 接入后验证用按钮、空格和台词导航翻页，切班再返回、刷新和重置均显示预期台词。

## 2026-12-13 18:45 +08:00 · E01 班级存档 · 已完成 · Codex → 首课整合人

- 目标与范围｜依照 [AG02](../../../AG02.md) 的 E01、T01、K001–K002 和 R12，负责演示班进度、教师交接去重和异常降级。只写本目录，不接入主工程或读取其存档。
- 工作现场｜`main`、`c190810`，依赖未提交的 [E01 领域模型](../../../phase3/src/data/e01.ts) 及根目录已有 Vue 3 和 Zod。预览壳与办公室由平行任务负责。
- 已完成｜[useSession.ts](useSession.ts) 提供 `classId`、`current`、`saved`、`blocked` 和 `choose`、`selectHero`、`update`、`confirm`、`reset`。仅在 `xinghuo:standalone:e01:v1:` 下保存演示班 A–D 与当前班。经 [session.test.ts](session.test.ts) 验证。
- 关键决定｜调用方法更新状态，避免直接改引用。宿主负责推进剧情、教师二次确认后重置当前班。未选角或 `blocked` 为真时，宿主应拦截交接，提醒清除疑似凭据。有效交接返回 `partial`、`complete` 或 `duplicate`。检测到疑似凭据不会覆盖上次安全快照。禁用存储、容量不足或数据损坏会令 `saved` 为假，内存进度仍可用。损坏数据只影响对应班，下一次有效修改才会覆盖。
- 验证｜在根目录运行 `node --test work/antigravity/e01-preview/src/session/session.test.ts`，5 项通过。单独执行 `tsc --noEmit`（ES2023、Bundler、strict、allowImportingTsExtensions）通过。未实测真实教室、跨浏览器共享或同班多窗口并发。本地进度依赖同一浏览器、同一预览地址及存储权限，演示字段只用合成数据。
- 下一步｜宿主复核从纸单返回、切班和页面刷新后的恢复、交接、复位。正式合入另行安排。

