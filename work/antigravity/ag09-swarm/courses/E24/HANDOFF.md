# 第 24 课（E24）标准课包交接记录

## 2026-12-15 16:18 · AG09-E24《数据库维护与安全管理》标准课包整理、AG06 接口适配与独立复核 · 待复核 · a-arch → qa-verifier-2 / coord-ops / coordinator

- **目标与范围**｜按看板 #28 指派，独占完成 `work/antigravity/ag09-swarm/courses/E24/`（E24、工单 T10、知识点 `K163–K170` 与 `K144–K156` 共 21 个）标准化交付包整理、AG06 既有虚拟电脑/两页开场接口适配与四表 `XiangNong_Lab` 独立复核。严禁修改 `public/e24/`、`work/antigravity/ag06/`、`work/ag06-opening/`，严禁连接真实 SQL Server 或触碰受保护五库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`），严禁 git 操作。
- **工作现场**｜仓库根目录（按 #17 基线 `main 68dc696`，本任务未执行 git 操作）。只读核对来源：`tools/context.py E24 T10`、`public/e24/{course,platform,sql-lab,core,story,handbook,voices}.js`、`public/e24/lab/00–08`、`work/antigravity/ag06/HANDOFF.md`、`work/ag06-opening/正式课件接入.md`。
- **已完成**｜全部 19+ 项标准化文件均已落盘 `courses/E24/`（UTF-8 中文、纯相对路径，独立自检与全库验收脚本双通过，未覆写 AG06 既有工程）：
  - 10 份核心 JSON：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)（45+45=90 分钟，映射 AG06 九幕 + 8 分钟缓冲 + 精简/断网/路径 A/B/C 预案）、[story.json](./story.json)（适配 AG06 两页开场接口 + 九幕闭环 + 提前识破分支 + 陆工全程空座仅终幕电话 + 四线总收官与双主角私信/玻璃门“拉”）、[dialogue.json](./dialogue.json)（复用既有 23 句百炼预生成 WAV 路径 + 教师提问触发器 + AI 角色边界）、[mail.json](./mail.json)（5 封办公来信 + 6 栏交接回信模板 + 3 项未完成事项跟踪）、[im.json](./im.json)（5 频道 10 消息含第 6 幕工作群 4 句与终幕私信，全部支持打断与三类过期丢弃）、[events.json](./events.json)、[interactions.json](./interactions.json)（七步闭环卡片流 + 四库对比矩阵 + 3 角色权限矩阵 + 4 类反例）、[acceptance.json](./acceptance.json)（四维验收与师生白名单隔离）。
  - 4 份配套 Markdown：[handbook.md](./handbook.md)（含七表到四表衔接、九幕流程、三模式三备份、分离附加/导入导出对比、四级安全、13 类错误码表）、[teaching-plan.md](./teaching-plan.md)、[teacher-runbook.md](./teacher-runbook.md)（教师专用，严格排除出 `student/`）、[animation-storyboard.md](./animation-storyboard.md)（引用复用 `work/ag06-opening/` 与 `public/e24/` 资产）。
  - 4 个子目录产出：
    - `lab/`：[four-table-reference.json](./lab/four-table-reference.json)、[ag06-script-map.md](./lab/ag06-script-map.md)（只读索引 `00–08`/`99` 与官方语义复核）、[counterexamples-and-recovery.md](./lab/counterexamples-and-recovery.md)（9 类反例与恢复步骤）。
    - `student/`：[任务书.md](./student/任务书.md)、[四库对比与恢复实操记录单.md](./student/四库对比与恢复实操记录单.md)、[值班交接回信模板.md](./student/值班交接回信模板.md)（严格零 `08`/`99`、零 `teacher-runbook`、零完整答案）。
    - `assets/`：[asset-manifest.json](./assets/asset-manifest.json)（全部相对路径复用现有资产与 WAV）。
    - `tests/`：[verify-e24.mjs](./tests/verify-e24.mjs)（独立离线算术复算与完整性/路径/隔离自检）。
- **关键决定**｜
  - 严格坚守教师最新确认的**四表 `XiangNong_Lab` 手册版本**（`Product`、`Customer`、`Orders`、`OrderItem`），绝不擅自改回七表，在 `handbook.md` 与 `lab/ag06-script-map.md` 中清晰说明与 E14–E23 七表体系的对应关系及边界（分社结算另核、分车物流交仓库核实）。
  - 明确区分既有 AG06 正式程序/两页开场与 AG09 标准化课包：本课包以接口适配、复用登记与独立复核为主，零重复造轮子、零覆写 AG06。
- **验证**｜
  - `node work/antigravity/ag09-swarm/courses/E24/tests/verify-e24.mjs`：通过（exit 0；19+ 项齐备，21 个 K 号精确闭合，45+45=90 分钟，四表四库算术 3/4/155 → 4/6/152(206元) → 5/8/148(185元) 与 `_Time` 原价完全吻合，12 组恢复推演与 6 步最小权限闭环，全部相对资源路径实存，师生零泄露）。
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E24 --run-lesson-tests`：**PASS [P0=0, P1=0, WARN=0, FAIL=0, 时长=90分, K覆盖=21/175]**。
  - **未实测项**：本轮严禁连接真实 SQL Server 与运行机房实测，所有机房 SSMS 实操、学生机权限与百炼人耳听审归为“尚待机房验证”（既有 AG06 历史实测记录见 `work/antigravity/ag06/HANDOFF.md`，不混充本轮实测）。
- **下一步**｜已向 `@qa-verifier-2` 提审，并通知 `@coord-ops` 与 `@coordinator`；若独立复核提出修订项立即响应修复。接手先读 [lesson.json](./lesson.json)、[lab/ag06-script-map.md](./lab/ag06-script-map.md) 与 [tests/verify-e24.mjs](./tests/verify-e24.mjs)。
