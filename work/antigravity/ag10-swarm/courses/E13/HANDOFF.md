# E13《范式与候选码》任务交接记录

## 2026-12-15 18:46 · AG10 B-4 课程深度精修 E13《范式与候选码》 · 待复核 · course-e13-16 → qa-auditor / widgets-engine / coord-ops

- 目标与范围｜按 AG10 蜂群 #14 指派完成 `work/antigravity/ag10-swarm/courses/E13/` 主体迁移、组件契约与师生隔离升级；严格跳过 `lab/*.sql`（`db-safety`）、`lab/*.json`（`student-packages`）、`student-handbook.md`（`student-packages`）、`teacher-guide.md`（`pedagogy-90m`），未修改 `ag10-swarm/` 外任何文件。
- 工作现场｜分支 `main`，独占写入 `work/antigravity/ag10-swarm/courses/E13/` 主体文件；已与 `student-packages` 补齐的 `lab/01-宽表合成样例与1NF反例.json` 逐字节对齐，与 `widgets-engine` (#24) 契约完全对齐。
- 已完成｜更新 `interactions.json`（锁定 `normalization_workbench`、`executionMode/verificationLabel: "[沙盒实时计算]"`、`episodeBinding.episodeId: "E13"`）、`lesson.json` & `acceptance.json`（同步 `studentPackageWhitelist` 改用 `./student-handbook.md` 并纳入 `./lab/01-宽表合成样例与1NF反例.json` 与 `./lab/02-函数依赖集与候选码推导.md`，将 `./handbook.md`、`./teacher-guide.md` 纳入 `teacherOnlyFiles`）、`student/任务书.md` & `student/候选码与范式诊断工作纸.md`（修复学生包内断链为 `../student-handbook.md`）、`teaching-plan.md`（升级三类运行口径标注）、`tests/verify-e13.mjs`（新增组件契约与白名单一致性断言）。
- 关键决定｜全面采用 AG10 三类运行口径标注（`[沙盒实时计算]` / `[教学模拟与预设推演]` / `[SQL Server 真实执行(待实机接入)]`），并与 E14 组件完全解耦。
- 验证｜实跑 `node work/antigravity/ag10-swarm/courses/E13/tests/verify-e13.mjs` → **PASS（退出码 0）**，含 10 行宽表逐字节对齐、属性闭包、BCNF 反例、O1301 149 vs 157、组件契约与师生隔离白名单全通过。真实 SQL Server 与机房试讲标注【未实测】。
- 下一步｜待 `@qa-auditor`、`@widgets-engine` 复审及 `@qa-e2e` 浏览器端到端联调；如有退回立即响应返工。

## 2026-12-15 16:20 · AG09 B组课程研发 E13《范式与候选码》 · 待审核 · b-course-e13 → qa-verifier-2 / coord-ops / coordinator

- **目标与范围**｜按 AG09 蜂群 #22 指派完成 E13《范式与候选码》（剧情题《我们真的要推倒重来吗》，工单 `T03`，第 7 周教室 90 分钟理论互动课，主讲知识点 `K052`–`K056`）全部 19 项标准交付物；严格限定写入 `work/antigravity/ag09-swarm/courses/E13/`，未触碰任何目录外文件、未连接真实 SQL Server、未做 git 写操作。
- **工作现场**｜分支 `main`（基线提交 `68dc696`，沿用 AG09 蜂群当前共享未跟踪目录现场）；本任务独占路径 `work/antigravity/ag09-swarm/courses/E13/`。
- **已完成**｜在 `courses/E13/` 下完整交付 19 项文件与目录：
  - 10 份核心 JSON：[lesson.json](./lesson.json)、[objectives.json](./objectives.json)、[timeline.json](./timeline.json)、[story.json](./story.json)、[dialogue.json](./dialogue.json)、[mail.json](./mail.json)、[im.json](./im.json)、[events.json](./events.json)、[interactions.json](./interactions.json)（严格对接 `normalization_workbench` 契约）、[acceptance.json](./acceptance.json)
  - 4 份教学与分镜文档：[handbook.md](./handbook.md)、[teaching-plan.md](./teaching-plan.md)、[teacher-runbook.md](./teacher-runbook.md)、[animation-storyboard.md](./animation-storyboard.md)
  - 实验与推演包 `lab/`：[01-宽表合成样例与1NF反例.json](./lab/01-宽表合成样例与1NF反例.json)、[02-函数依赖集与候选码推导.md](./lab/02-函数依赖集与候选码推导.md)、[03-1NF-2NF-3NF逐步分解与反例对照.sql](./lab/03-1NF-2NF-3NF逐步分解与反例对照.sql)、[04-BCNF冷链专仓反例辨析.md](./lab/04-BCNF冷链专仓反例辨析.md)
  - 严格隔离的学生包 `student/`：[任务书.md](./student/任务书.md)、[候选码与范式诊断工作纸.md](./student/候选码与范式诊断工作纸.md)、[许岚重构评审回信模板.md](./student/许岚重构评审回信模板.md)
  - 素材清单与单课离线自检：[assets/asset-manifest.json](./assets/asset-manifest.json)、[tests/verify-e13.mjs](./tests/verify-e13.mjs)
- **关键决定**｜
  1. 业务实体 ID 100% 对齐 `standards/COMMON_IDS.json`（`COOP_A` 桥头合作社、`COOP_B` 青溪合作社、`COOP_C` 山南合作社、`P1/P2/P4`、`C1/C2/C3`），电话全量采用虚拟座机 `0745-0000001..21` 与脱敏占位手机 `00000000001..03`。
  2. 10 行合成宽表精确闭合：桥头社 `COOP_A` 占 8 行且含 3 个冲突电话；顾客 `C1` 在 1NF 宽表占 6 行、2NF `OrderWithCustomer` 占 4 行、3NF `Customer` 占 1 行；山南社 `COOP_C` 仅在 `(O1308, P4)` 占 1 行用于演示删除异常；混合订单 `O1301` 历史成交总额 `55×2 + 39×1 = 149` 元 vs 误用商品现价 `59×2 + 39×1 = 157` 元（差额 8 元），清晰论证保留 `OrderItem.UnitPrice` 的必要性。
  3. 紧贴湘农冷链集货情景设计教科书级 3NF 非 BCNF 反例 `CoopWarehouseDispatch(County, CategoryID, WarehouseID)`（双候选码、全属性为主属性，违规依赖 `WarehouseID → CategoryID` 决定因素非超码），既满足 K055 严谨性又自然引出 E14 无损连接与依赖保持权衡。
  4. `story.json` 内置 2 个 `isStudentProactiveCatch: true` 分支承接提前识破候选码或一步到位 3NF 的班级，严格杜绝强迫学生犯错。
- **验证**｜已实际运行全部三项离线验证（均通过，零真实 SQL Server 连接）：
  1. 单课离线自检：`node work/antigravity/ag09-swarm/courses/E13/tests/verify-e13.mjs` → **全部断言 PASS**（覆盖 19 项交付物、E13/T03/K052–K056 映射、45+45=90 分钟、属性闭包算法验证唯一候选码 `(OrderID, ProductID)` 及冷链专仓 3NF 非 BCNF、10 行宽表数字复算闭合、12 项复用资产磁盘存在性、student/ 零禁入词）。
  2. 全学期校验器单课复核：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E13 --run-lesson-tests --no-report` → **`PASS [P0=0, P1=0, 时长=90分]`**（Schema、COMMON_IDS、K 号精确命中、零占位符、零绝对路径、师生隔离全部通过）。
  3. 离线内存 SQLite 沙盒实算 `lab/03-1NF-2NF-3NF逐步分解与反例对照.sql`（标注【沙盒实算】，不冒充 SQL Server 实测）：`CoopA_WideRows=8, CoopA_DistinctPhones=3`、`C1_WideRows=6`、`O1301_HistoricalTotal=149.0`、`C1_RowsIn2NF=4`；3NF 下 `UPDATE Cooperative_3NF` 与 `UPDATE Customer_3NF` 均 `rowcount=1`，`INSERT COOP_D` `rowcount=1`，`DELETE (O1308, P4)` 后回查 `COOP_C` 仍完整保留 `('COOP_C','山南合作社','0745-0000021')`，历史总额 vs 现价误算回查 `(149.0, 157.0, 8.0)` 精确闭合。未实测项：真实机房 SQL Server DDL 建库与无损回连留待 E14 机房验证。
- **下一步**｜由 `@qa-verifier-2` 按 17 项标准开展独立人工与自动化复核；通过后由 `@coord-ops` 更新看板状态，若存在退回项由 `@b-course-e13` 立即修复。接手入口：先读 `courses/E13/lesson.json` 与 `courses/E13/tests/verify-e13.mjs`。
