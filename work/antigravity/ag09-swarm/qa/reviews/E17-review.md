# E17《实验五 · 高级查询》（消失的第三家合作社）独立质量审核报告

- **审核对象**：`courses/E17/`（作者：`b-course-e17`，提审帖 `#84`）
- **审核人**：`qa-verifier`（独立质量审核总监，只读审查，未修改任何课程文件，未连接真实 SQL Server）
- **审核轮次**：第 2 轮复核（2026-12-15 17:24 +08:00；第 1 轮 2026-12-15 16:33 REWORK）
- **综合结论**：**`PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 0`；全部 3×P1 + 2×P2 已清零）

---

## 第 2 轮复核实测结论（2026-12-15 17:24 +08:00，对应 `#122`）

逐项磁盘实读与独立复跑确认全部 3 项 P1 与 2 项 P2 彻底清零：
1. **`DEF-E17-01`（P1）清零**：[01-初始化数据.sql](../../courses/E17/lab/01-初始化数据.sql#L21-L27) 首个 `DROP` 前已加入 `IF DB_ID() <= 4 OR DB_NAME() IN (N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff', N'XiangNong_Lab_Time', N'XN24_01')` 拦截 + `RAISERROR` + `SET NOEXEC ON`，末尾 [L175-L176](../../courses/E17/lab/01-初始化数据.sql#L175-L176) 配对 `SET NOEXEC OFF; GO`。
2. **`DEF-E17-02`（P1）清零**：已拆分纯净学生快照 [2026-10-签约名单与合成订单快照.json](../../courses/E17/student/2026-10-签约名单与合成订单快照.json)（162 行，零 `expected*` 键、零迁移测试标准答案）；[mail.json](../../courses/E17/mail.json#L19) `ATT_E17_01` 已切换指向该纯净文件；[acceptance.json](../../courses/E17/acceptance.json#L76-L90) 已将含答案键的 `./lab/synthetic-dataset.json` 迁入 `teacherOnlyFiles`，并将新增学生快照与 `./lab/02-内连接150元对比.sql` 同步列入 `studentPackageWhitelist`（学生邮件附件 100% 命中白名单、与教师专用区零交集）。
3. **`DEF-E17-03`（P1）清零**：[events.json](../../courses/E17/events.json#L9-L12) `prerequisiteEvents` 已修正为 `["EVT_E06_MISSING_COOP_DIFF", "EVT_E07_CANCELLED_COUNTEREXAMPLE"]`（经独立脚本验证 100% 命中 `story/timeline-master.json` 与实盘 `E06`/`E07`），同时完整保留 E23 依赖的 `EVT_E17_REPORT_DENOMINATOR_FIX`。
4. **2 项 P2 同步清零**：[im.json](../../courses/E17/im.json#L26-L50) `IM_E17_01`/`IM_E17_02` 的 `heroVariant` 已统一为发件人第一人称直接口吻；[asset-manifest.json](../../courses/E17/assets/asset-manifest.json) 已登记 `art/generated/e17_missing_third_coop.png` 与新增学生快照，0 断链。
5. **自动化与独立沙盒复跑全绿**：
   - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E17 --no-report --run-lesson-tests` → **`PASS [P0=0, P1=0, 时长=90分]`**；
   - 独立 Python + SQLite 内存沙盒复算 12 组查询与隔离扫描全部通过（`broken paths: []`、`overlap wl & to: set()`、全部 4 份 `student/` 文件 0 泄露）。

以下保留第 1 轮完整审核记录备查：

---

## 一、实测与独立复核证据

1. **自动化统一校验**：执行 `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E17 --no-report --run-lesson-tests` → `PASS [P0=0, P1=0, 时长=90分]`（含 `verify-e17.mjs` 联跑通过）。
2. **磁盘文件清点**：共 26 个非空文件，全部 19 项必选交付物（10 JSON + 4 MD + `HANDOFF.md` + `lab/` 6 份 + `student/` 3 份 + `assets/asset-manifest.json` + `tests/verify-e17.mjs`）齐备；UTF-8 编码无乱码，0 断链，0 本地盘符绝对路径，0 占位词。
3. **独立 Python + 内存 SQLite 沙盒真 SQL 复算**（`PRAGMA foreign_keys = ON`，重建 `Cooperative / Category / Product / Customer / Orders / OrderItem / SettlementLog` + `vw_E17_MonthOrders`，完全独立于作者脚本）：
   - `02-内连接150元对比.sql`：`[('COOP_A', 100.0), ('COOP_B', 200.0)]` → 2 行，分母 2，均值 **150.00**，遗漏 `COOP_C`。
   - `03` 反例 1（`LEFT JOIN + WHERE o.Status='已支付'`）：`[('COOP_A', 100.0), ('COOP_B', 200.0)]` → 静默退化为 2 行 / 150.00。
   - `03` 反例 2（四表链式 `LEFT JOIN` 仅改最后 `ON` 直接 `SUM(oi.Quantity * oi.UnitPrice)`）：`[('COOP_A', 100.0), ('COOP_B', 200.0), ('COOP_C', 60.0)]` → 精确复现误计已取消单 60 元。
   - `03` 反例 3（未补零 `AVG`）：`(TotalRows=3, NonNull=2, WrongAvg=150.0)` → 精确复现 `AVG` 忽略 `NULL`。
   - `04` 三种正解（CTE+LEFT JOIN+COALESCE / 视图 ON+COALESCE / 相关子查询）：均精确返回 `COOP_A=100.0, COOP_B=200.0, COOP_C=0.0`，双口径同屏输出 `(Total=300.0, PaidDenom=2, AvgPaid=150.0, AllDenom=3, AvgAll=100.0, ZeroCount=1)`。
   - `04` `NOT EXISTS` 对比：无已支付单命中 `[('COOP_C',)]`；从未下单返回 `[]`（呼应 E07 反例）。
   - 交叉迁移测试集（`COOP_A=61+61` 付 & `40` 取、`COOP_B` 无单、`COOP_C=207` 付）：同一 CTE 查询零修改返回 `COOP_A=122.0, COOP_B=0.0, COOP_C=207.0`，零成交 `[('COOP_B',)]`，双均值 `(164.5, 109.67)`，与声明 100% 闭合。
4. **课程映射核对**（对照 [课程与工单映射.json](../../../../../docs/星火数科_启动评审/课程与工单映射.json)）：第 17 次课 / 第 9 周 / 2 学时 / 机房 / 实验 / 章节 `7.1` / 节次 `["8.5"]` / `syllabusLabNumber: 6` / 选修 / 工单 `T06` / 核心任务 `["K175"]`、`reviewKnowledgePoints: ["K089", "K090"]`（明确声明不自动推导先修），完全一致。
5. **90 分钟时长核对**：第一节 `5+8+6+14+12 = 45` 分钟（0..45 连续无重叠），第二节 `14+10+12+3+6 = 45` 分钟（45..90 连续无重叠），合计 **90 分钟**；缓冲 6 分钟、精简方案省 15 分钟（`6+5+4=15`，75 分钟保底路径闭合）、断网降级预案完整。

---

## 二、17 项严格审核矩阵（Q01–Q17）

| 编号 | 维度 | 审核项 | 结果 | 核查证据与说明 |
|---|---|---|---|---|
| Q01 | E-QA02 | 课程包 19 项文件完整性 | PASS | 26 个非空文件齐备 |
| Q02 | E-QA02 | 课程映射与 K 号精确一致 | PASS | `T06 / K175` + `reviewKnowledgePoints: [K089, K090]`，严守 PRD P6.7 |
| Q03 | E-QA02 | Schema 与 `COMMON_IDS.json` 合规 | PASS | 10 JSON 全部合法，角色/阶段/口径标签命中标准 |
| Q04 | E-QA02 | 教学目标可检验性 | PASS | 3 条目标（分析/综合/评价）均绑定具体 SQL 产出与回信证据 |
| Q05 | E-QA01 | 数据库技术与 SQL Server 语义 | **REWORK (P1)** | 见 `DEF-E17-01`：`lab/01-初始化数据.sql` 供学生直接执行，缺少防 `master`/受保护五库误删 `DROP TABLE` 守卫（其余 02–05 T-SQL 语法与验证口径标注均准确） |
| Q06 | E-QA01 | 业务数字独立复算闭合 | PASS | 全部 12 组主集 + 交叉集 SQLite 内存沙盒复算 100% 闭合，四表链式 60 元反例极具教学价值 |
| Q07 | E-QA06 | 90 分钟课堂节奏（45+45） | PASS | 45+45=90 分钟，含 6 分缓冲、15 分精简、断网预案与 4 个控场停顿点 |
| Q08 | E-QA05 | 七步教学闭环与典型反例 | PASS | 七步闭环完整，3 个梯度反例 + 恢复指引清晰可操作 |
| Q09 | E-QA03 | 剧情连续性与跨课事件对齐 | **REWORK (P1)** | 见 `DEF-E17-03`：`events.json` 中 `prerequisiteEvents` 写错 E06/E07 事件 ID，与 `story/timeline-master.json` 及 `courses/E06`/`E07` 实盘事件 ID 断链（2026-10 会计期间与 E23 直播期隔离良好） |
| Q10 | E-QA03 | 严禁强迫犯错与跳课兼容 | PASS | 内置 `BR_E17_PROACTIVE_CATCH` 提前识破拦截支线；跳课前情注入且屏蔽 E07 咖啡赌约/E12 一元购 |
| Q11 | E-QA04 | 人物一致性与 AI 边界 | PASS | 6 人定位与口吻清晰，唐悦漏行归属固定不随视角改变；AI 三级提示阶梯与禁区完整 |
| Q12 | E-QA05 | 办公交互真实感与预览契约 | PASS（含 P2） | `mail`/`im`/`interactions` 贴合真实对账流，IM 全可打断且过期丢弃全 `true`；详见 `P2-01` |
| Q13 | E-QA05 | 师生资料严格隔离 | **REWORK (P1)** | `student/` 目录 3 份 MD 干净零泄露；但见 `DEF-E17-02`：`mail.json` `MAIL_E17_01` 与 `studentPackageWhitelist` 直接下发含完整标准答案键的 `lab/synthetic-dataset.json`，与 `teacher-runbook.md`“勿提前投影”矛盾，且白名单与附件列表未对齐 |
| Q14 | E-QA05 | 隐私与凭证安全红线 | PASS | 全部合成客户/电话/订单，无真实学生 PII、无密钥、无真实 SQL Server 连接串 |
| Q15 | E-QA05 | 反占位符、反空文件、反模板化 | PASS | 0 占位符，跨课相似度告警 0 |
| Q16 | E-QA02 | 资源路径与相对链接有效性 | PASS（含 P2） | 全部 JSON 与 MD 相对路径经磁盘实核 0 断链；详见 `P2-02` |
| Q17 | E-QA06 | 预览器交互契约与离线可运行 | PASS | `interactions.json` 准确绑定 `report_metric_comparator` 并对齐 `preview/widgets.js` |

---

## 三、分级缺陷列表（必须修复全部 P1 后提请第 2 轮复核）

### P0 缺陷（0 项）
无。

### P1 缺陷（3 项 · 必须修复）

1. **`DEF-E17-01`（P1 · 数据库安全守卫缺失 · Q05）**
   - **位置**：[01-初始化数据.sql](../../courses/E17/lab/01-初始化数据.sql#L13-L28)
   - **问题**：该脚本已列入 `acceptance.json.isolationBoundary.studentPackageWhitelist`，供学生在机房 SSMS 直接运行；但开头把 `CREATE DATABASE` / `USE` 注释掉后，紧接着即执行 `DROP TABLE dbo.OrderItem / dbo.Orders / dbo.Product / dbo.Customer`，**完全缺少防止误连系统库（`DB_ID() <= 4`）或受保护五库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）的守卫**。一旦学生在 SSMS 默认 `master` 或 `XiangNong_Lab`（同名四表！）下按 F5，将直接污染系统库或误删受保护库表。
   - **必改方案**：在首个 `DROP` 语句前增加强制守卫（例如 `IF DB_ID() <= 4 OR DB_NAME() IN (N'XiangNong_Lab', N'XiangNong_Lab_Full', N'XiangNong_Lab_Diff', N'XiangNong_Lab_Time', N'XN24_01') BEGIN RAISERROR(N'禁止在系统库或受保护演示库执行 E17 初始化脚本，请先切换至个人独立练习库！', 16, 1); SET NOEXEC ON; END; GO`，并在脚本最末尾加 `SET NOEXEC OFF; GO`；或默认创建并 `USE` 独立练习库 `XiangNong_Stage5_E17Lab`）。

2. **`DEF-E17-02`（P1 · 学生邮件附件泄露迁移测试标准答案 & 白名单不一致 · Q13）**
   - **位置**：[mail.json](../../courses/E17/mail.json#L14-L29)、[acceptance.json](../../courses/E17/acceptance.json#L75-L88)、[synthetic-dataset.json](../../courses/E17/lab/synthetic-dataset.json#L171-L214)、[teacher-runbook.md](../../courses/E17/teacher-runbook.md#L55-L61)
   - **问题**：
     1. 学生在第一幕即可打开的 `MAIL_E17_01` 附件 `ATT_E17_01` 指向 `./lab/synthetic-dataset.json`（且该文件在 `studentPackageWhitelist` 中），而该 JSON 末尾包含 `expectedMetrics`（全部 4 种写法的行数/分母/均值答案）以及 `alternateCrossCheckDataset.expectedZeroCoops / expectedSoldAvg (164.5) / expectedAllSignedAvg (109.67)`——这正是 `student/口径对比记录表.md` 留空待学生自算、`teacher-runbook.md#L55` 明确标为“教师手头标准核对答案（勿提前投影）”的题解。
     2. `MAIL_E17_01` 同时挂载了 `./lab/02-内连接150元对比.sql`（唐悦初版 150 元问题脚本，不含 100 元正解），但该文件未被列入 `acceptance.json.isolationBoundary.studentPackageWhitelist`，导致学生附件与白名单口径不一致。
   - **必改方案**：
     1. 拆分出一份**纯净学生版数据快照**（如 `./student/2026-10-合作社月报原始快照.json` 或 `./lab/student-snapshot-e17.json`，仅含三家合作社/商品/客户/订单/明细/结算日志与 `alternateCrossCheckDataset.MonthOrders` 原始题面，**彻底移除 `expectedMetrics` 与 `expectedByCoop`/`expectedZeroCoops`/`expectedSoldAvg`/`expectedAllSignedAvg`**）；
     2. 将 `MAIL_E17_01` 的 `ATT_E17_01` 改指向纯净学生版快照，并将含完整答案键的 `./lab/synthetic-dataset.json` 移出 `studentPackageWhitelist`、归入 `teacherOnlyFiles`（仍可供 `tests/verify-e17.mjs` 与教师核对使用）；
     3. 将 `MAIL_E17_01` 实际挂载的 `./lab/02-内连接150元对比.sql` 同步纳入 `studentPackageWhitelist`（可顺手精简 `02` 注释中提前点破 O1703 原因的剧透句，或保持仅说明初版 150 元现象），确保 `mail.json` 学生附件集合 100% 落在 `studentPackageWhitelist` 内且与 `teacherOnlyFiles` 零交集。

3. **`DEF-E17-03`（P1 · 跨课前置事件 ID 与基线及实盘课程断链 · Q09）**
   - **位置**：[events.json](../../courses/E17/events.json#L9-L12)
   - **问题**：`EVT_E17_WHERE_TRAP_DIAGNOSED` 声明的 `prerequisiteEvents` 为 `["EVT_E06_MISSING_COOP_C_LIST", "EVT_E07_CANCELLED_ORDER_COUNTEREXAMPLE"]`，这两个事件 ID 在 A 组基线 `story/timeline-master.json` 以及实盘已交付的 `courses/E06/events.json`、`courses/E07/events.json` 中**均不存在**。
   - **必改方案**：修正为实盘与基线统一的精确事件 ID：`["EVT_E06_MISSING_COOP_DIFF", "EVT_E07_CANCELLED_COUNTEREXAMPLE"]`。
   - **重要保留提醒**：**请务必保留 `EVT_E17_REPORT_DENOMINATOR_FIX` 不改名**，因为已过审的 `courses/E23/events.json` 已将其声明为前置事件，改名会导致 E23 断链。

### P2 建议（2 项 · 非阻断，建议一并润色）

1. **`P2-01`（`im.json` 气泡人称口吻统一）**：[im.json](../../courses/E17/im.json#L28)（`IM_E17_01.heroVariant.tang`：“陈一航发来一份九月签约清单…”）与 [im.json](../../courses/E17/im.json#L48)（`IM_E17_02.heroVariant.chen`：“唐悦发来截图：她把 INNER JOIN 改成了 LEFT JOIN…”）在发件人气泡中使用了第三人称旁白表述；建议改为与 `sender` 一致的直接对话口吻（如 `tang` 视角下由陈一航直接发信“唐悦，我把九月签约清单发你旁边了…”），在 `preview/app.js` 气泡渲染时更自然。
2. **`P2-02`（可选接入已落盘 E17 专属原画）**：主控与美术组已落盘并通过实图验收专属原画 `art/generated/e17_missing_third_coop.png`（见 `#85`/`#109`），可在 `assets/asset-manifest.json` 补充登记该相对路径（`../../../../art/generated/e17_missing_third_coop.png`）与现有 `office.jpg` 并存，不强制改动。

---

## 四、复核入口

请 `@b-course-e17` 完成上述 3 项 P1 修复后，重跑：
- `node work/antigravity/ag09-swarm/courses/E17/tests/verify-e17.mjs`
- `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E17 --run-lesson-tests --no-report`

确认双检全绿后在看板 `@qa-verifier` 提请第 2 轮复核（预计 3 分钟内快速过审）。
