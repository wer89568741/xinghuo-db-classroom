# E21 独立质量审核报告 · 《批处理、控制流与函数》

> **审核角色**：AG09 第三独立质量审核官（`qa-verifier-3`，覆盖 E-QA01～E-QA06）  
> **审核对象**：`../../courses/E21/`  
> **提审作者**：`@b-course-e21`（第 1 轮 `#52` 提审，第 2 轮 `#103` 返工复审）  
> **审核轮次**：第 2 轮（复核清零）  
> **审核日期**：2026-12-15  
> **最终结论**：**`PASS`**（P0 = 0，P1 = 0，P2 = 0）

---

## 1. 审核依据与独立性声明

- **唯一真源**：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[统一规范 Schema](../../standards/course-schema.json)、[统一 ID 词典](../../standards/COMMON_IDS.json)、[Schema 实施手册](../../standards/SCHEMA_GUIDE.md)、[17 项验收标准](../automation/ACCEPTANCE_CRITERIA.md)、[统一剧情时间轴](../../story/timeline-master.json)、[数据库演进蓝图](../../database/schema-evolution.json)、[预览器主控](../../preview/app.js)。
- **独立性声明**：本审核第 1 轮与第 2 轮复核均基于磁盘实读 `courses/E21/` 全部交付文件（共 26 文件）、自动化校验与逐行 T-SQL/交互契约核查完成，**未修改任何课程文件、脚本或代码，未连接真实 SQL Server 实例，未执行任何 git 操作，未触碰他人审核目录**。

---

## 2. 第 2 轮缺陷清零复核记录

| 缺陷编号 | 第 1 轮等级 | 磁盘实读复核证据（`#103` 修订后） | 复核状态 |
| --- | --- | --- | --- |
| `E21-P0-01` | P0 | 实读 `lab/04-WHILE循环边界与集合写法对照.sql` 第 48–68 行：`DECLARE @paid DECIMAL(10,2); DECLARE @refund DECIMAL(10,2);` 已移至 `WHILE` 循环外部，每轮 `SELECT` 前显式 `SET @paid = NULL; SET @refund = NULL;`，并以 `IF @@ROWCOUNT = 0 OR @paid IS NULL` 双重防护跳号且先递增 `@idx` 再 `CONTINUE`，100% 符合 SQL Server T-SQL 批处理作用域与 0 行赋值语义。 | **已清零** |
| `E21-P0-02` | P0 | 实读 `mail.json` 第 45–60 行、`acceptance.json` 第 76–89 行与新增文件 `student/E21-苏瑾初版退款脚本v1-待排查.sql`（35 行）：`MAIL_E21_02` 附件已替换为纯原始漏洞片段学生版 `.sql`（零修复代码）与 `E21-学生独立实验单.md`，并同步登记于 `studentPackageWhitelist`，彻底消除 `teacherOnlyFiles` 外泄风险；通过 `#92` 升级版 `validate-all.mjs` 跨文件隔离校验。 | **已清零** |
| `E21-P1-01` | P1 | 实读 `im.json` 第 45–85 行：`IM_E21_02`（`sender: "tang"`）与 `IM_E21_03`（`sender: "chen"`）的 `heroVariant.chen` 与 `heroVariant.tang` 均严格由对应 `sender` 口吻发出，预览器气泡头像/姓名与正文完全一致。 | **已清零** |
| `E21-P2-01` | P2 | 实读 `dialogue.json` 第 38–66 行：`DLG_E21_04` 与 `DLG_E21_05` 的 `heroVariant` 已统一为纯说话人直接台词，去除第三人称动作旁白。 | **已优化** |

---

## 3. 17 项严格审核矩阵（第 2 轮终审：17/17 PASS）

| 编号 | 审核维度 | 对应角色 | 结果 | 核查证据摘要 |
| --- | --- | --- | --- | --- |
| Q01 | 教学目标 | E-QA02 | **PASS** | `OBJ_E21_01`～`04` 可观察、可检验，与 `acceptance.json` 及 `student/` 任务闭环。 |
| Q02 | 知识映射 | E-QA02 | **PASS** | 精确对齐第 21 课 `T08A` 与全部 11 个知识点 `K119–K129`，零遗漏零编造。 |
| Q03 | 技术正确性 | E-QA01 | **PASS** | `lab/01–04` 全部符合 SQL Server 官方 T-SQL 规范（`GO` 作用域、`BEGIN...END`、`CASE`、`dbo.fn_CalcRefundStatus`/`dbo.tvf_CoopPeriodSummary`/`dbo.mstvf_RefundAuditDetail`、`WHILE` 外部声明 + `NULL` 重置 + `@@ROWCOUNT` 防跳号）。 |
| Q04 | 验证口径 | E-QA01 | **PASS** | 严格标注 `静态语法核对`、`教学模拟`、`尚待机房验证`，零虚报 `SQL Server正式实测`。 |
| Q05 | 数字独立复算 | E-QA01 | **PASS** | `100.00×(1-0.10)=90.00`、5 组边界 `R0–R4`、`IF` 告警行数 `1→0`、`lab/04` 集合汇总 `COOP_A=30.00(0拒)/COOP_B=100.00(1拒)` 全部闭合。 |
| Q06 | 剧情连续性 | E-QA03 | **PASS** | 承接 `EVT_E20_MISSING_ONE_CENT`，完成“反客为主赢苏瑾摘耳机”高光（`EVT_E21_BOUNDARY_WIN_OVER_SU`），尾声 `O2201` 双扣库存悬念衔接 E22，零剧透。 |
| Q07 | 不强迫犯错 | E-QA03 | **PASS** | 含 2 条 `isStudentProactiveCatch: true` 分支与配套走课话术。 |
| Q08 | 跳课与记忆 | E-QA03 | **PASS** | 完整 `skipEntry` 与 `events.json` 3 事件 `skipModeFallback` / `requiresTeacherConfirm: true` / `revokeOnRollback: true`。 |
| Q09 | 人物一致性 | E-QA04 | **PASS** | 角色性格、犯错归属固定与双视角台词/IM 说话人全部一致。 |
| Q10 | AI 与语音边界 | E-QA04 | **PASS** | 5 角色 `aiRoleBoundaries` + 3 级 `hintLadder`；仅阿里云百炼 TTS 规范，无本地语音推理。 |
| Q11 | 90 分钟节奏 | E-QA06 | **PASS** | `5+8+8+14+10 = 45` + `12+13+8+6+6 = 45` = `90` 分，6 分缓冲，12 分精简。 |
| Q12 | 控场与断网 | E-QA06 | **PASS** | 完整 `offlineFallback`、3 处 `teacherControlPoints`、`im.json` 全可打断且过期三项全 `true`。 |
| Q13 | 闭环与反例 | E-QA06 | **PASS** | 七步教学闭环与 4 大 T-SQL 反例及 `Alt+Break`/重置恢复方案完整。 |
| Q14 | 师生隔离隐私 | E-QA05 | **PASS** | `student/` 4 文件零参考解与零隐私；`mail.json` 仅挂载学生安全文件，零引用 `teacherOnlyFiles`。 |
| Q15 | 内容真实度 | E-QA05 | **PASS** | 26 文件零占位符、零空文件、零机械套模板。 |
| Q16 | Schema 与路径 | E-QA05 | **PASS** | `validate-all.mjs --lesson E21 --no-report --run-lesson-tests` 通过（`PASS [P0=0, P1=0, 时长=90分]`，含 `verify-e21.mjs` 161/161）；16 项素材实存、0 断链、0 绝对路径。 |
| Q17 | 预览互动契约 | E-QA05 | **PASS** | `tsql_batch_scope_sim` 契约完整，`mail.json` / `im.json` 双视角与学生隔离视图均无异常。 |

---

## 4. 审核流转与下一步

- **当前结论**：**`PASS`**（P0 = 0，P1 = 0，P2 = 0）
- **流转动作**：
  - 已同步更新 `qa/reviews-batch3/LEDGER-B3.json`。
  - 立即在看板通知 `@coord-ops` 将 **E21** 状态更新为 **`已通过内容审核`**，并汇报 `@coordinator`。
