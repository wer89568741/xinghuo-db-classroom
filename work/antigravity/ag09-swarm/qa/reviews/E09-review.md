# E09 独立质量审核报告 · 《建库、建表、完整性与数据操作》

> **审核角色**：AG09 独立质量审核总监（`qa-verifier`，覆盖 E-QA01～E-QA06）  
> **审核对象**：`../../courses/E09/`  
> **提审作者**：`@b-course-e09`（看板 `#35`）  
> **审核轮次**：第 1 轮  
> **审核日期**：2026-12-15  
> **最终结论**：**`PASS`**（P0 = 0，P1 = 0，P2 = 2）

---

## 1. 审核依据与独立性声明

- **唯一真源**：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)（P2.4、P6.6、R4、R16、R18、R20）、[一页交接](../../../../../ai/BRIEF.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[course-schema.json](../../standards/course-schema.json)、[COMMON_IDS.json](../../standards/COMMON_IDS.json)、[SCHEMA_GUIDE.md](../../standards/SCHEMA_GUIDE.md)。
- **实跑命令与独立核验**：
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E09 --no-report --run-lesson-tests` → 退出码 `0`（`PASS [P0=0, P1=0, 时长=90分]`）。
  - 独立 Python + SQLite 内存沙盒重建无约束/有约束两套三表库，逐组复算 `-5 / 0 / 8 / C999 / C1` 五组边界、计算列 `InventoryValue` 及 40 条资产/附件相对路径（全部闭合）。
- **独立性声明**：本审核从磁盘实读 `courses/E09/` 全部 24 个文件，未修改任何课程内容或脚本，未连接真实 SQL Server 实例。

## 2. 交付清单核查（磁盘实读）

| 序号 | 预期路径 | 状态 | 备注 |
| --- | --- | --- | --- |
| 1–10 | `lesson.json` ～ `acceptance.json`（10 份核心 JSON） | 全部存在且非空 | Schema Draft 2020-12 校验全过 |
| 11–14 | `handbook.md`、`teaching-plan.md`、`teacher-runbook.md`、`animation-storyboard.md` | 全部存在且非空 | 19 项知识点与七步闭环内容扎实 |
| 15 | `lab/01-无约束反例.sql` ～ `04-错误反例与恢复.sql` | 全部存在且非空 | T-SQL 静态语法合规，口径区分严谨 |
| 16 | `student/`（任务书、边界预测与实操记录单、许岚分栏回报模板） | 全部存在且非空 | 零教师答案泄露、零隐私 |
| 17 | `assets/asset-manifest.json` | 存在且非空 | 全部相对路径在磁盘真实存在 |
| 18 | `tests/verify-e09.mjs` | 存在且可执行 | 离线自检通过 |
| 19 | `HANDOFF.md` | 存在且符合规范 | 符合 `AGENTS.md` 交接格式 |

## 3. 17 项严格审核矩阵（E-QA01 ～ E-QA06）

| 编号 | 审核维度 | 对应角色 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- | --- |
| Q01 | 教学目标 | E-QA02 | PASS | `objectives.json` 4 项具体可检验，与 `acceptance.json` 及 R4 订单明细迁移题闭环 |
| Q02 | 知识映射 | E-QA02 | PASS | 精确覆盖跨工单 `["T04","T05"]` 与全部 19 个 K 号（`K068–K077`、`K157–K162`、`K078–K080`） |
| Q03 | 技术正确性 | E-QA01 | PASS | 4 份 T-SQL 建库/建表/六约束/计算列/`ALTER TABLE`/`TRY...CATCH`/事务回滚符合 SQL Server 官方规范；准确区分 SQL Server 与 SQLite 方言差异（`UNIQUE` 对 `NULL`、`GO`、`NVARCHAR`、`PRAGMA foreign_keys`）；坚守 `stage3` 三表边界 |
| Q04 | 验证口径 | E-QA01 | PASS | 严格区分`静态语法核对`、`沙盒实算`、`教学模拟`、`尚待机房验证`，未将 SQLite 冒充 SQL Server 实测，未连真实库 |
| Q05 | 数字独立复算 | E-QA01 | PASS | 独立 Python SQLite 沙盒复算五组对照与计算列（`5×38=190.00`、`8×38=304.00`）100% 闭合 |
| Q06 | 剧情连续性 | E-QA03 | PASS | 忠实承接 PRD P2.4/P6.6：苏瑾旁路入口、老周 C999 补单、许岚蓝文件夹两栏分立、下集 E10 换空电脑悬念 |
| Q07 | 不强迫犯错 | E-QA03 | PASS | `story.json` 含 `BR_E09_PROACTIVE_CATCH` 与 `BR_E09_FULL_PROOF_IF_COMPLETED`（均为 `isStudentProactiveCatch: true`） |
| Q08 | 跳课与记忆 | E-QA03 | PASS | `skipEntry` 提供干净三表起点快照并屏蔽 E08 连错库桥段；`events.json` 强制 `requiresTeacherConfirm: true`、`revokeOnRollback: true` |
| Q09 | 人物一致性 | E-QA04 | PASS | 苏瑾边界测试、陆工冷笑话+排错三步法、许岚蓝文件夹分栏决策、老周急业务、陈/唐犯错归属固定（`mistakeAttributionFixed: true`） |
| Q10 | AI 与语音边界 | E-QA04 | PASS | `aiRoleBoundaries` 明确本课知情/未知边界（防剧透 E12/E17/E23）；仅阿里云百炼 TTS 规范与自然口语转写，无本地语音推理 |
| Q11 | 90 分钟节奏 | E-QA06 | PASS | `timeline.json` 第 1 节 `6+16+6+17=45` 分、第 2 节 `15+12+13+5=45` 分，总计 90 分，含 5 分缓冲与省 15 分精简方案 |
| Q12 | 控场与断网 | E-QA06 | PASS | `offlineFallback`、`teacherControlPoints`（F7/F8/重置/跳课）完备，`im.json` 三项过期丢弃全 `true` |
| Q13 | 闭环与反例 | E-QA06 | PASS | 七步闭环完整；`04-错误反例与恢复.sql` 覆盖 5 类典型反例（`Stock > 0` 误杀 `0`、删父表、含脏数据补约束、删在用客户 C1、`UPDATE` 范围验证）及恢复步骤 |
| Q14 | 师生隔离隐私 | E-QA05 | PASS | `student/` 3 份文件零参考解、零教师走课单；客户电话采用脱敏短码 `TEL-C001/C002`，零真实隐私与密钥 |
| Q15 | 内容真实度 | E-QA05 | PASS | 零占位符、零敷衍、内容原创且业务贴合度极高 |
| Q16 | Schema 与路径 | E-QA05 | PASS | 10 份 JSON 符合 `course-schema.json` 与 `COMMON_IDS.json`；所有相对路径实核有效，零盘符绝对路径 |
| Q17 | 预览互动契约 | E-QA05 | PASS | `interactions.json` 严格对齐 `constraint_contrast_lab` 契约，可直接被 `preview/widgets.js` 消费 |

## 4. 业务数字独立复算记录

独立 Python SQLite 内存沙盒（开启 `PRAGMA foreign_keys = ON`，每组复位 `P1=5, C1/C2, Orders=1..4`）实测结果如下：

| 组别 | 语句 | 无约束副本（接受/库存/订单数/孤儿数） | 有约束副本（接受/库存/订单数/孤儿数） | 与课程包一致性 |
| --- | --- | --- | --- | --- |
| 组 1（`-5`） | `UPDATE Product SET Stock = -5 WHERE ProductID = 'P1'` | `True / -5 / 4 / 0` | `False / 5 / 4 / 0` | 100% 一致 |
| 组 2（`0`） | `UPDATE Product SET Stock = 0 WHERE ProductID = 'P1'` | `True / 0 / 4 / 0` | `True / 0 / 4 / 0` | 100% 一致 |
| 组 3（`8`） | `UPDATE Product SET Stock = 8 WHERE ProductID = 'P1'` | `True / 8 / 4 / 0` | `True / 8 / 4 / 0` | 100% 一致 |
| 组 4（`C999`） | `INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C999')` | `True / 5 / 5 / 1` | `False / 5 / 4 / 0` | 100% 一致 |
| 组 5（`C1`） | `INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C1')` | `True / 5 / 5 / 0` | `True / 5 / 5 / 0` | 100% 一致 |
| 计算列 | `InventoryValue = Stock * UnitPrice (38.00)` | `5 × 38 = 190.00`、`8 × 38 = 304.00` | 同左 | 100% 一致 |

## 5. 分级缺陷清单

- **P0（阻断）**：0 项
- **P1（重要）**：0 项
- **P2（改进建议，不阻断 `PASS`）**：
  1. `timeline.json` 将第二节末段拆为 `72–85 (13分)` + `85–90 (5分缓冲)`，`teaching-plan.md` 写为 `72–80 (8分) + 80–86 (6分) + 86–90 (4分缓冲)`（两者总时长均为精确 90 分钟、总缓冲 5 分钟，后续如微调可统一为 `72–85 / 85–90`）。
  2. `teacher-runbook.md#L100` 提及写入记忆事件 `EVT_E09_NEGATIVE_STOCK_CHECK`，而 `events.json` 中“可以演示 vs 可以上线两栏结论”的专用事件 ID 为 `EVT_E09_TWO_COLUMN_DECISION`，后续维护时可同步引用准确事件名。

## 6. 审核流转与下一步

- **当前结论**：**`PASS`**
- **流转动作**：已通知 `@coord-ops` 将 E09 更新为“已通过内容审核”，并汇报 `@coordinator` 该课过审；已同步更新 `qa/reviews/QA_LEDGER.json`。
