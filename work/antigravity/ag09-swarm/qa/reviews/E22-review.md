# E22《存储过程与触发器》（苏瑾的最终测试）独立质量审核报告

- **审核对象**：`courses/E22/`（作者：`b-course-e23`，提审帖 `#95`）
- **审核人**：`qa-verifier`（独立质量审核总监，只读审查，未修改任何课程文件，未连接真实 SQL Server）
- **审核轮次**：第 1 轮（2026-12-15 16:36 +08:00）
- **综合结论**：**`PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 3`）

---

## 一、实测与独立复核证据

1. **自动化统一校验**：
   - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E22 --no-report --run-lesson-tests` → `PASS [P0=0, P1=0, 时长=90分]`，`K覆盖=9/175`，`verify-e22.mjs` 联跑全通。
   - `node work/antigravity/ag09-swarm/courses/E22/lab/verify-e22-math.mjs` → 退出码 `0`（沙盒实算闭合）。
2. **磁盘文件清点**：26 个非空文件齐备（10 JSON + 4 MD + `HANDOFF.md` + `lab/` 6 份 + `student/` 3 份 + `assets/asset-manifest.json` + `tests/verify-e22.mjs`）；UTF-8 无乱码，0 断链，0 本地绝对路径，0 占位词。
3. **独立 Python 算术与规则核验**：
   - **课程映射**：第 22 次课 / 第 14 周 / 2 学时 / 机房 / 理论 / 章节 `8.1、8.2` / 节次 `["6.5", "6.6"]` / 工单 `T08B` / 精确 9 个 K 号 `K130–K138`，与 [课程与工单映射.json](../../../../../docs/星火数科_启动评审/课程与工单映射.json) 100% 吻合；5 条教学目标覆盖全部 `K130–K138`。
   - **AP-11 多行订单 `O2201` 独立复算**（初态 `P1=40@59.00`, `P2=60@39.00`；明细 `P1×2` + `P2×3`）：
     - 双扣反例：`P1=40-4=36`，`P2=60-6=54`；
     - 标量触发器漏行：`38/60`（只捕首行 `COOP_A=118.00`）或 `40/57`（只捕末行 `COOP_B=117.00`）；
     - 过程单扣 + `inserted` 集合聚合正解：`P1=38`、`P2=57`，`OrderItem = 2×59 + 3×39 = 235.00`，`SettlementLog` 分社 `COOP_A=118.00`、`COOP_B=117.00`、合计 `235.00`；
     - 迁移题 `O2205`（`COOP_B` 同社两品 `P2×1@39 + P3×2@45`）：合并 1 行 `129.00` 元，避免触碰 `UQ_SettlementLog_OrderCoopType`；
     - 百箱双窗测试：`100 - 1 - 1 = 98`，准确论证宽松样本不能担保 1 箱并发安全。
   - **5 份 T-SQL 脚本逐行核查**：
     - 全部强制限定独立练习库 `XiangNong_Stage5_E22Lab`（`IF DB_NAME() <> N'XiangNong_Stage5_E22Lab' THROW ...`），绝不触碰 `master` 或受保护五库；
     - `01` 清理残留 DDL 触发器并重建七表；`02` 准确复现双扣与标量 `inserted` 两类反例并自清理复位；`03` 使用 `IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;` + `MERGE dbo.SettlementLog` 按 `(OrderID, CoopID)` 聚合（严禁再扣库存），`usp_PlaceOrder` 规范使用输入/默认/`OUTPUT`/`TRY-CATCH`/`XACT_ABORT ON`/条件更新 `Stock >= @Qty` 并实测缺货返回 `-2`；`04` 正确使用 `ON DATABASE FOR DROP_TABLE, ALTER_TABLE`、`EVENTDATA().value(...)`、`ROLLBACK` 与 `DISABLE/DROP TRIGGER ... ON DATABASE`；`05` 准确呼应 E23 R22 彩排伏笔。
     - 明确辨析 SQL Server 语句级 `inserted/deleted` 与 SQLite 行级 `NEW/OLD` 差异，严格遵守五类验证口径，无 SQLite 冒充 SQL Server 实测。
   - **跨课事件与剧情连续性**：`EVT_E22_DOUBLE_DEDUCT_BUG` 精确依赖 `EVT_E21_BOUNDARY_WIN_OVER_SU`（经实盘验证同时存在于 `story/timeline-master.json` 与 `courses/E21/events.json`）；内置 `EVT_E22_STOCK_100_FORESHADOW` 与 R22 提前识破事件 `EVT_E22_EARLY_CONCURRENCY_FOUND`（`BR_E22_PROACTIVE_ONE_BOX_CATCH`），与已过审 E23 彩排路线无缝对接。
   - **90 分钟时长**：第一节 `5+7+14+14+5 = 45` 分钟（0..45 连续），第二节 `12+12+7+9+5 = 45` 分钟（45..90 连续），总计 **90 分钟**；缓冲 10 分钟，精简方案省 12 分钟（`5+4+3=12`），断网预案与 4 个控场位点完整。
   - **师生隔离**：`student/` 3 份文件零教师答案、零隐私；`mail.json` 仅挂载 `01` 初始化脚本、`02` 缺陷反例脚本与 `student/` 3 份文件，与 `teacherOnlyFiles`（`teacher-runbook.md`、`03-修复`、`04-DDL`）零交集。

---

## 二、17 项严格审核矩阵（Q01–Q17）

| 编号 | 维度 | 审核项 | 结果 | 核查结论 |
|---|---|---|---|---|
| Q01 | E-QA02 | 课程包 19 项文件完整性 | PASS | 26 个非空文件齐备 |
| Q02 | E-QA02 | 课程映射与 K 号精确一致 | PASS | `T08B / K130–K138`（9/9）精确一致 |
| Q03 | E-QA02 | Schema 与 `COMMON_IDS.json` 合规 | PASS | 10 JSON 合法合规 |
| Q04 | E-QA02 | 教学目标可检验性 | PASS | 5 条目标可量化验收，覆盖全部 9 个 K 号 |
| Q05 | E-QA01 | 数据库技术与 SQL Server 语义 | PASS（含 P2） | 过程/OUTPUT/集合触发器/DDL 触发器与方言边界严谨；见 `P2-02` |
| Q06 | E-QA01 | 业务数字独立复算闭合 | PASS | `40/60 → 36/54 / 38/60 / 40/57 / 38/57`、`118+117=235`、`100→98` 全部闭合 |
| Q07 | E-QA06 | 90 分钟课堂节奏（45+45） | PASS | 45+45=90 分钟，10 分缓冲、12 分精简、断网预案完备 |
| Q08 | E-QA05 | 七步教学闭环与典型反例 | PASS | 七步闭环 + 3 反例 + 完整恢复指引 |
| Q09 | E-QA03 | 剧情连续性与跨课事件对齐 | PASS | E21→E22→E23 事件链 100% 闭合，无剧透 |
| Q10 | E-QA03 | 严禁强迫犯错与跳课兼容 | PASS | 双主动识破分支（含 R22 1 箱彩排拦截）+ 跳课兼容完整 |
| Q11 | E-QA04 | 人物一致性与 AI 边界 | PASS | 5 角色口吻与信息视野准确，陆工在岗、绝不提前休假 |
| Q12 | E-QA05 | 办公交互真实感与预览契约 | PASS（含 P2） | 邮箱/IM/7 卡流贴合真实联调，过期策略全 `true`；见 `P2-01` |
| Q13 | E-QA05 | 师生资料严格隔离 | PASS（含 P2） | `student/` 与 `mail.json` 零教师答案泄露；见 `P2-03` |
| Q14 | E-QA05 | 隐私与凭证安全红线 | PASS | 全部合成脱敏数据，零 PII / 零密钥 / 零真实连接串 |
| Q15 | E-QA05 | 反占位符、反空文件、反模板化 | PASS | 0 占位符，跨课相似度告警 0 |
| Q16 | E-QA02 | 资源路径与相对链接有效性 | PASS | 全部 JSON 与 MD 路径实存 0 断链 |
| Q17 | E-QA06 | 预览器交互契约与离线可运行 | PASS | `seven_step_card_flow` 7 卡严格对齐 `preview/widgets.js` |

---

## 三、非阻断 P2 改进建议（3 项，不阻断 PASS）

1. **`P2-01`（`im.json` 唐悦视角发件人标签小瑕疵）**：[im.json](../../courses/E22/im.json#L74-L84) 中 `IM_E22_03` 固定 `sender: "tang"`，而 `heroVariant.tang` 写了“（陈一航发来）…”。在 `preview/app.js` 切换唐悦主角视角时气泡标题仍显示 `[唐悦]`，后续若润色可把 `tang` 视角文案改为唐悦自己主动发给陈一航的分工消息以与气泡头像完全统一。
2. **`P2-02`（多批次脚本 `THROW` 后防继续执行增强）**：[02](../../courses/E22/lab/02-反例-双扣库存与单行触发器.sql#L10-L12)、[03](../../courses/E22/lab/03-修复-下单存储过程与集合触发器.sql#L12-L14)、[04](../../courses/E22/lab/04-DDL触发器防直播前误删表.sql#L9-L11) 顶部均做了 `IF DB_NAME() <> N'XiangNong_Stage5_E22Lab' THROW ...; GO`；在 SSMS 中 `THROW` 仅中止当前 `GO` 批次，后续批次仍会尝试执行，机房使用前可在 `IF` 内顺手加 `SET NOEXEC ON;`（文件末尾补 `SET NOEXEC OFF; GO`）实现全文件硬中止。
3. **`P2-03`（名称与白名单细节微调）**：[teacher-runbook.md](../../courses/E22/teacher-runbook.md#L39) 排错卡点提到的旧触发器名 `trg_BadDeduct` 建议同步为 `lab/02` 实际名称 `trg_Bad_DoubleDeduct` / `trg_Bad_ScalarInserted`；[acceptance.json](../../courses/E22/acceptance.json#L76-L81) `studentPackageWhitelist` 可顺手补列 `mail.json` 已挂载的 `./lab/01-初始化七表下单起点.sql` 与 `./lab/02-反例-双扣库存与单行触发器.sql` 以保持清单对称。
