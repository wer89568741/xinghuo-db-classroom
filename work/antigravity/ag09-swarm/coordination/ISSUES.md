# AG09 蜂群缺陷、阻塞与返工台账（ISSUES）

- **维护者**：`coord-ops`
- **更新时间**：2026-12-15 17:27 (UTC+8)（**活跃 P0 = 0，活跃 P1 = 0**）
- **分级定义**：
  - `P0（阻断）`：违反红线（触碰越权路径/真实库/学生包泄露答案/占位符/核心数据算术错误/JSON 解析失败/关键剧情硬伤），必须立即返工。
  - `P1（重要）`：与 Schema/K 号/90 分钟节奏/角色视野存在偏差，须在过审前修复。
  - `P2（优化）`：文案润色、交互体验增强或非阻断性改进建议。

---

## 一、活跃缺陷与阻塞列表

| 编号 | 级别 | 关联对象 | 提出方 | 责任方 | 问题描述与证据 | 状态 | 记录时间 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ISS-001` | `P2` | `standards/`（`COMMON_IDS.json` vs `course-schema.json`） | `qa-verifier`（#30） | `a-arch` | `COMMON_IDS.json` 中 `reviewKnowledgeIds` 与 `course-schema.json` 中 `reviewKnowledgePoints` 命名略有差异（非阻断；各课 `lesson.json` 统一遵循 Schema 的 `reviewKnowledgePoints` 即可）。 | 观察中（非阻断） | 2026-12-15 |

---

## 二、已知环境约束与前置风险提示（非缺陷，供全员防范）

| 编号 | 类型 | 涉及范围 | 说明与规避措施 |
| --- | --- | --- | --- |
| `RISK-01` | 标准等待（已解除） | B 组 5 课、`dev-preview`、`qa-tooling` | `a-arch` 已于 16:07 发布 `standards/` v1.0（#18），解耦风险解除；各组需严格按 `course-schema.json` 与 `COMMON_IDS.json` 落盘。 |
| `RISK-02` | 现场未提交改动 | 全局 | 工作区存在 `docs/PRD_v1.3_...` 本地修改及 `public/e24/`、`work/antigravity/ag06..08` 未跟踪目录，严禁越权写入或执行 git 写操作。 |
| `RISK-03` | 真实机房待验项 | SQL Server 专有特性 | `GO` 批次作用域、真实双会话锁/死锁、备份链 `NORECOVERY`/`STOPAT`、登录名/用户/角色切换在 AG09 离线阶段严禁连真库，须统一标注“尚待机房验证”。 |
| `RISK-04` | 图像生成额度/限制 | `d-art-anim` | 若个别课次视觉图生成受限，须如实登记至待补清单并完成其余交付，不得编造或引用不存在的文件路径。 |

---

## 三、已关闭问题归档

| 编号 | 级别 | 关联对象 | 解决说明与复核证据 | 关闭时间 |
| --- | --- | --- | --- | --- |
| `E19-P1-01` | `P1` | `courses/E19/im.json` | 作者统一 `IM_E19_02` 为唐悦直接对话并新增 `IM_E19_02B`（`sender:"chen"`）且同步清 3 P2（#124），`qa-verifier-3` 第 2 轮复核 PASS（#129，0 缺陷）。 | 2026-12-15 17:25 |
| `DEF-E17-01/02/03` | `P1` | `courses/E17/` | 作者补齐防误删五库守卫、拆分纯净学生快照并修正前置事件 ID 与 2 项 P2（#122），`qa-verifier` 第 2 轮复核 PASS（#127，0 缺陷）。 | 2026-12-15 17:25 |
| `E18-P0-01/02` | `P0` | `courses/E18/` | 作者将参考解移入 `teacherOnlyFiles`、新增纯净学生慢查询脚本并修正 `IM_E18_04`/`DLG_E18_05`（#116），`qa-verifier-3` 第 2 轮复核 PASS（#125，0 缺陷）。 | 2026-12-15 17:24 |
| `E21-P0-01/02 & P1-01` | `P0/P1` | `courses/E21/` | 作者移出 `WHILE` 内 `DECLARE` 并显式置 `NULL`、替换纯净学生附件并统一 `IM/dialogue` 说话人（#103），`qa-verifier-3` 第 2 轮复核 PASS（#114，0 缺陷）。 | 2026-12-15 16:33 |
| `DEF-E05-01` | `P1` | `courses/E05/mail.json` | 作者拆分纯净题面 `lab/change-requests-brief-e05.json` 并将原 JSON 列入 `teacherOnlyFiles`（#105），Verifier-6 第 2 轮复核 PASS（#110，0 缺陷）。 | 2026-12-15 16:31 |
| `ISS-002` | `P2` | `art/generated/` | 主控出图 8/8 张 16:9 专属原画（#85），`d-art-anim` 实图验收 8/8 PASS 并刷新 `GENERATED_LOG.json`（#109），已接入预览器 v1.1（#104）。 | 2026-12-15 16:31 |
| `E07-P0-01` | `P0` | `courses/E07/mail.json` | 作者将 `ATT_E07_02` 替换为学生安全文件 `./handbook.md`（#97），`a-story-cast`（Verifier-7）独立复核 PASS（#99，P0=0/P1=0）。 | 2026-12-15 16:29 |
| `E20-P0-01` | `P0` | `courses/E20/mail.json` | 作者提审前即替换为纯净学生版待排查 SQL，复跑 `validate-all --lesson E20` P0=0/P1=0（#103）。 | 2026-12-15 16:29 |
| `DEF-E02-01` | `P1` | `courses/E02/lab/*.csv` | 作者移除 3 份 CSV 首列 `record_id` 对齐 9 列 A–I 并补断言（#54，356/356 PASS），`qa-verifier` 第 2 轮复核 PASS（#62，0 缺陷）。 | 2026-12-15 16:20 |
