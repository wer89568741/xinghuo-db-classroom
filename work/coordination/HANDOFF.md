# 项目协调交接

## 2026-12-13 20:16 +08:00 · AG05 接力准备已完成，主工程整合待开始 · Codex → Google Antigravity

- 目标与范围｜用户要求漫剧只留接口，下一步继续课堂项目。以这条记录替代下方“先讨论分镜”的安排。对应 E01 / T01 / K001–K002，P2.4、P2.6、P3、P5、P6。
- 工作现场｜`D:\DATA_BASE`，`main` 的 `c190810`。主程序 0.2.0、phase3、ag04、e01-preview 等仍未跟踪，living-office 另有本地修改。必须在当前工作区接手，不要用干净检出覆盖。未暂存、提交或发布。
- 已完成｜[首课接口与验证](../antigravity/e01-preview/HANDOFF.md)、[AG05 任务卡](../antigravity/AG05.md)和本记录。未改主程序、既有课包、谷歌其他样板、任务板或 PRD。[旧漫剧试镜](../motion-comic/HANDOFF.md)继续停用。
- 关键决定｜优先把已能单独试讲的首课接到主程序。首课浏览器保存 A–D，主程序服务保存 A–H，须共用班级、选角和教师控制，兼容旧存档。整合为建议下一轮范围，尚未实施。
- 验证｜已核对两端入口、存档、构建适配和任务卡。独立首课通过类型检查、构建及两种 Chrome 离线验证，详见上方首课交接。`python -X utf8 tools/context.py check`、`git diff --check` 与新增交接相对链接检查通过。跨课、机房、真实媒体与教室未实测。
- 下一步｜Google Antigravity 从 [AG05](../antigravity/AG05.md) 的存档兼容测试开始，用 A、H 班复验 E01 与 E09 往返，保留旧四课。交付时写入 `work/antigravity/ag05/HANDOFF.md`。

## 2026-12-13 18:19 +08:00 · 交接规则已完成，AG03 转场待讨论 · Codex → 课堂整合人

- 目标与范围｜统一 [AGENTS.md](../../AGENTS.md) 的接手与收尾规则，按用户指定的 [AG03 任务卡](../antigravity/AG03.md) 接手美术、样板与整合。产品基线见 [第二阶段交接](../../docs/课堂样板/第二阶段交接.md)。
- 工作现场｜`main` 的 `c6dfb24` 含 AG03。主程序 0.2.0、AG01 系列和 AG02 仍有本机未提交成果，单独检出该提交缺少这些文件。不要覆盖、清理或整库暂存。
- 已完成｜根目录增加通用交接模板。后续各模块在独占目录更新记录，下面列出接手入口。三个交付均为独立模块，交接中的测试结论属于各自的基线。
- 关键决定｜按用户最新交接，2D 岛型工位、前排屏幕、后排图标、最多三人离座以 AG03 为准。旧 3D 样板仅供回看。两种画风下陈一航固定 A 桌，唐悦固定 B 桌。
- 验证｜已核对目录、Git 状态和最近八次提交，运行 `python -X utf8 tools/context.py check` 及 `git diff --check`。AG03 小样已复验，另两会话均已有独立交接。教室、机房未实测。
- 下一步｜先看下表 AG03 最新一条。用户未认可任一旧转场，先讨论分镜。定妆图等用户提供。主程序合入及正式发布待后续处理。

| 模块 | 交接入口 | 用途 |
| --- | --- | --- |
| AG03 活办公室 | [交接](../antigravity/living-office/HANDOFF.md) · [预览说明](../antigravity/living-office/README.md) | 当前美术方向、双模式转场与模拟电脑 |
| AG02 序章 | [交接](../antigravity/phase3/HANDOFF.md) | E01 纸单、选角和 OfficeStage 接口 |
| AG01 / AG01B 早期样板 | [分层](../antigravity/office-layers/README.md) · [交接](../antigravity/office-motion/HANDOFF.md) | 旧素材和接口历史，保留原件 |
