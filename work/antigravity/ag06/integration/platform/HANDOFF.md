# 课程大厅与第 24 课交接

## 2026-12-16 · AG06、AG11–13 GitHub 主线同步 · 已完成整合验证 · Codex → 任课教师与项目协作者

- 目标与现场｜在已有 main 基线 68dc696 上同步课程大厅和第 24 课。保留先前两个提交、原有两课样例和本地未提交的 PRD 编辑。未动数据库。
- 入口｜[课堂发行包](https://github.com/wer89568741/xinghuo-db-classroom/releases/tag/2026.12.16-ag13)。源码启动使用 Node.js 24，运行 `node public/platform/server/serve.mjs --port 4326`。本机访问 http://127.0.0.1:4326/ 。Windows 也可双击 [启动器](../../../../../public/platform/启动课程大厅.cmd)。
- 当前范围｜[大厅](../../../../../public/platform) 读取 [AG10 全学期内容](../../../ag10-swarm/courses)。[第 24 课](../../../../../public/e24) 支持完整九幕、双主角、模拟与本机 SQL Server。其余 23 课在大厅为内容预览。仓库不随附教师机密钥、数据库、真实备份、浏览器存档、回滚快照和历史联调视频。自带 Node.js 的可携带版本使用发行包。
- 验证｜[整合测试](verify.mjs) 使用本机模拟接口，分别执行 `node work/antigravity/ag06/integration/platform/verify.mjs .` 和追加 `--tang` 的版本。涵盖教师资料、学生隔离、连接失败回退、F7/F8、Esc、续讲、预演和转场。实库沿用 AG13 [独立回归](../../evidence/v5/live-report.json) 结果。测试仅可在授权隔离环境进行。F8 暂停画面和计时并阻止新提交，已提交的 SQL 继续执行。
- 下一步｜本次同步完成后，按课逐项接入和验证其余课次。旧机房回归中止的 QA 资源留在本机待复核，不随本次上传转移。
