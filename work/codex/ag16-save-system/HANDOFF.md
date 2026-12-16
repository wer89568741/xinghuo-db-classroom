## 2026-12-17 07:57 +08 · AG14-B 与 AG16 主线发布 · 已完成 · Codex → 教师与整合人

- 目标与范围｜E24/T10，按授权交付实验环境管理、课堂存读档、检查点和九幕恢复。功能与回归见下条记录。
- 工作现场｜main 从 ba83f47 推进至 [bd832242](https://github.com/wer89568741/xinghuo-db-classroom/commit/bd83224275e6706efbf0d65aa44a47989bb3684d)，66 个路径与清单一致，未纳入接手前已有的 2594 个改动路径。此次后续提交仅更新本交接。独立树、并行美术、PRD 及办公室研发文件留在原处。
- 已完成｜[GitHub 最新正式版 2026.12.17-ag16](https://github.com/wer89568741/xinghuo-db-classroom/releases/tag/2026.12.17-ag16) 指向 bd832242。下载[教师整合包](https://github.com/wer89568741/xinghuo-db-classroom/releases/download/2026.12.17-ag16/Xinghuo-AG16-Teacher-20261217.zip)后全部解压，双击根目录“双击启动课程大厅.cmd”。学生仅需学生 SQL 实验包。
- 关键决定｜发行包使用已验收的高清办公室产物，主线保留已提交版本。独立从 bd832242 提取 public/e24 与 public/platform，搭配发行包课程资料，用 SQL 替身和临时数据跑大厅 --tang 回归也通过。
- 验证｜GitHub 发布前后确认教师整合包、学生包、两份速查表与[校验清单](https://github.com/wer89568741/xinghuo-db-classroom/releases/download/2026.12.17-ag16/SHA256SUMS.txt)共 5 项均上传完成，远端 SHA256 全部与本地相符。公开 latest API 返回该版本，草稿和预发布标记均为 false。未实测真实 SQL Server、物理断电或双机迁移。
- 下一步｜本次集成和发布无剩余项。

## 2026-12-17 07:51 +08 · AG14-B 与 AG16 主线整合 · 待发布 · Codex → 整合人

- 目标与范围｜按本轮授权合入 AG14-B 与 AG16，回归后打包发布到 GitHub。课程为 E24/T10，K144–K156、K163–K170。原 AG14-B 及 AG16 独立树保留原状。参见[环境管理手册](教师实验环境管理简明操作手册.md)、[存档架构](ARCHITECTURE.md)、[交换格式](SAVE_FORMAT.md)、[九幕起点](CHAPTER_STATE_MATRIX.md)、[检查点](CHECKPOINT_MATRIX.md)。
- 工作现场｜main 基线 ba83f47。两组运行改动已在 AG16 独立树叠加，主线按文件清单一次应用，未重复套用 AG14-B。原主线与独立树间无文本冲突。PRD、AG06/07 高清办公室、美术组等并行改动不暂存。教师包使用本机已验收的高清 host.js 与它引用的资源，Git 源码仍沿用已经提交的办公室版本。独立验收启动器和开发用补丁脚本不进入主线。
- 关键决定｜复用正式大厅端口 4326 和原平台数据目录。先保存进度并关闭旧服务，解压后双击根目录的“双击启动课程大厅.cmd”。模拟档可导出副本，真实数据库不迁移。修复同一课堂续讲时 F7 被忽略的问题，在加载课堂前恢复宿主安静状态。同步[大厅回归](../../../work/antigravity/ag06/integration/platform/verify.mjs)的环境选择器并隔离测试数据，图片检查等待可见图片完成加载。
- 已完成｜本次纳入 66 个路径，包括 public/e24、public/platform 的 43 个运行文件、主线回归、教师资料、[打包器](../../../scripts/pack-ag16.py)、[启动器](../../../scripts/start-ag16.cmd)、[测试](tests/)及 README。正式包位于本机交付/AG16-20261217，文件名 Xinghuo-AG16-Teacher-20261217.zip，160099112 字节，SHA256 `255c9147936c2fd53e74a85f94b8f611a8482b1d36e5e033ca68d99a9e8b3956`。
- 验证｜Windows x64、Node 24.14、Edge。两轮 npm run verify 的构建、88 项单测、49 项 UI 均通过。tools/context.py check 通过。大厅回归跑默认与 --tang，学生资料、教师资料、连接失败退回模拟、续讲 F7、F8、高清办公室、桌面、预演隔离均通过。AG14-B 的 unit-env-center 29/29、e2e-ag14-b 54/54 通过。AG16 的 chapters、store、integration（另跑 --controls）、steps、menu、guard、teacher 通过。涵盖九幕 81 组合及随机 50 次、12 组存储用例、19 个自动档全部回读和 8 个续做点。实测仅含教学模拟和 SQL 替身，未连接真实 SQL Server，未实测物理断电或跨两台实机。
- 重建与复测｜安装仓库依赖后先创建本目录 evidence 子目录。根目录运行 node work/codex/ag16-save-system/tests/sheet.mjs，再用 Python 3 运行 scripts/pack-ag16.py 并传入[已发布的 AG13 教师包](https://github.com/wer89568741/xinghuo-db-classroom/releases/download/2026.12.16-ag13/Xinghuo-AG13-Teacher-20261216.zip)。脚本校验基础包 SHA256，只替换运行组件及教学资料，拒绝覆盖旧包。995 项解压逐字节一致，使用启动器 --verify 在临时目录和 4376 端口验收，124 个办公室资源的 HTTP 响应与包内文件相同。1024×768、1366×768、1920×1080 的选章、保存、导入、撤销等全部通过。原学生包和讲台速查表与 AG13 的公开校验值一致。
- 下一步｜按清单提交主线，创建 2026.12.17-ag16 标签并上传 5 个 GitHub 附件，复核远端 SHA256。
