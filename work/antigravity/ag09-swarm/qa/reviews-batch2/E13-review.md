# E13 独立质量审核报告 · 《范式与候选码》（我们真的要推倒重来吗）

> **审核角色**：AG09 第二独立质量审核官（`qa-verifier-2`，覆盖 E-QA01～E-QA06）  
> **审核对象**：`../../courses/E13/`  
> **提审作者**：`@b-course-e13`（提审帖 `#53`）  
> **审核轮次**：第 1 轮  
> **审核日期**：2026-12-15  
> **最终结论**：**`PASS`**（P0 = 0，P1 = 0，P2 = 1）

---

## 1. 审核依据与独立性声明

- **唯一真源**：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[全季剧情时间轴](../../story/timeline-master.json)、[统一规范 Schema](../../standards/course-schema.json)、[统一 ID 词典](../../standards/COMMON_IDS.json)、[17 项双重验收标准](../automation/ACCEPTANCE_CRITERIA.md)。
- **独立性声明**：本审核基于从磁盘实读全部 24 个交付文件、独立执行自动化检查命令与独立 Python SQLite 内存沙盒复算完成；未修改任何课程文件、脚本或代码，未连接真实 SQL Server，未执行任何 git 操作。

### 自动化与沙盒实跑记录

1. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E13 --no-report --run-lesson-tests` → 退出码 `0`，`PASS [P0=0, P1=0, 时长=90分]`，`K覆盖=5/175`（`K052–K056`）。
2. `node work/antigravity/ag09-swarm/courses/E13/tests/verify-e13.mjs` → 退出码 `0`，全部离线断言（含属性闭包算法、BCNF 反例算法、10 行样本数值与资产/隔离检查）通过。
3. 独立 Python `sqlite3` 内存沙盒执行 `lab/03-1NF-2NF-3NF逐步分解与反例对照.sql`（启用 `PRAGMA foreign_keys = ON`）→ `COOP_A=(8, 3)`、`C1_wide=(6,)`、`C1_2nf=(4,)`、`COOP_C_after_del=('COOP_C','山南合作社','0745-0000021')`、`COOP_D=('COOP_D','桃源合作社','0745-0000031')`、`O1301=(149.0, 157.0, 8.0)` 全部精确闭合。

---

## 2. 交付清单核查（磁盘实读）

| 序号 | 预期路径 | 状态 | 备注 |
| --- | --- | --- | --- |
| 1–10 | 10 份核心 JSON（`lesson`..`acceptance`） | 全部存在且非空 | 语法合法，通过 `course-schema.json` 与 `COMMON_IDS.json` 校验 |
| 11–14 | 4 份核心 MD（`handbook`/`teaching-plan`/`teacher-runbook`/`animation-storyboard`） | 全部存在且非空 | 含 K056 四步自查卡、完整七步闭环、教师快测参考解与双比例分镜 |
| 15 | `lab/`（4 文件） | 全部存在且非空 | 10 行宽表 JSON、候选码推导 MD、1NF→2NF→3NF SQL 脚本、冷链专仓 BCNF 辨析 MD |
| 16 | `student/`（3 文件） | 全部存在且非空 | 任务书、候选码与范式诊断工作纸、许岚重构评审回信模板，零参考答案泄露 |
| 17 | `assets/asset-manifest.json` | 存在（3,491 B） | 12 项复用资产与 `ART_STYLE_BIBLE.md` 引用实存 |
| 18 | `tests/verify-e13.mjs` | 存在（9,464 B） | 离线程序化核验脚本实跑通过 |
| 19 | `HANDOFF.md` | 存在（5,209 B） | 按仓库交接格式完整填写 |

---

## 3. 17 项严格审核矩阵（E-QA01 ～ E-QA06）

| 编号 | 审核维度 | 对应角色 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- | --- |
| Q01 | 教学目标 | E-QA02 | **PASS** | 4 条可检验目标（`OBJ_E13_01`–`04`）逐条绑定闭包推导、2NF/3NF 拆表行数对比、历史成交价算账与 BCNF 诊断，与 `acceptance.json` 及工作纸闭环。 |
| Q02 | 知识映射 | E-QA02 | **PASS** | 精确对齐 `课程与工单映射.json` 第 13 次课（理论 2 学时、`T03`、`4.3`、`K052–K056`），并将 `K045–K047`/`K051` 规范放入 `reviewKnowledgePoints`。 |
| Q03 | 技术正确性 | E-QA01 | **PASS** | 1NF 原子性、L/LR/R 分类与属性闭包（唯一候选码 `(OrderID, ProductID)`）、2NF 消部分依赖与保留历史成交价 `UnitPrice`、3NF 消 3 条传递依赖、冷链专仓表 `CoopWarehouseDispatch` 双候选码 3NF 非 BCNF 及拆解丢依赖保持权衡、工作纸 3 道快测题判定全部严密无误。 |
| Q04 | 验证口径 | E-QA01 | **PASS** | 明确标注 `教学模拟`、`静态语法核对`、`沙盒实算`（SQLite 内存实算），并在 SQL 头部附 SQL Server 类型对照，严守不冒充 SQL Server 实测红线。 |
| Q05 | 数字独立复算 | E-QA01 | **PASS** | 见第 4 节：10 行宽表行数、COOP_A 8 行 3 号、C1 6→4→1 行、COOP_C 1 行删单留存、O1301 `149 vs 157` 差 `8` 元经人工+Python SQLite 双重独立复算 100% 闭合。 |
| Q06 | 剧情连续性 | E-QA03 | **PASS** | 承接 E11 宽表电话改八遍，围绕工期派 vs 质量派争执展开，尾声陈一航发来 O1301 测试单约定“你负责拆，我来想办法证明一箱都没丢”精准衔接 E14，未剧透 E17/E23。 |
| Q07 | 不强迫犯错 | E-QA03 | **PASS** | `story.json` 内置 2 个 `isStudentProactiveCatch: true` 分支（`BR_E13_PROACTIVE_KEY` 提前识破加长主键无效、`BR_E13_PROACTIVE_3NF` 一步到位提出 3NF），平滑承接并转为验证对照。 |
| Q08 | 跳课与记忆 | E-QA03 | **PASS** | `lesson.json.skipEntry` 与 `events.json` 明确配置跳过 E11/E12 时屏蔽 E12“一元购”回忆与未经历争吵梗；所有事件 `requiresTeacherConfirm: true` / `revokeOnRollback: true`。 |
| Q09 | 人物一致性 | E-QA04 | **PASS** | 陈一航务实担心工期、唐悦重逻辑守底线、陆工用数据止争、许岚看量化改动与 E14 风险边界；`mistakeAttributionFixed: true`，全员未变理论说教老师。 |
| Q10 | AI 与语音边界 | E-QA04 | **PASS** | `dialogue.json` 4 角色 AI 边界清晰列出禁答工作纸与禁剧透清单；全采用阿里云百炼 `bailian_*` 口语化 `spokenText`，无本地 TTS。 |
| Q11 | 90 分钟节奏 | E-QA06 | **PASS** | 第 1 节 `5+8+8+12+12=45` 分（0–45 连续），第 2 节 `12+10+10+7+6=45` 分（45–90 连续），缓冲 6 分钟，精简预案 `4+3+3=10` 分钟精确闭合。 |
| Q12 | 控场与断网 | E-QA06 | **PASS** | 5 个教师控场点覆盖 `F7`/`F8`/复位/AI 触发；`im.json` 5 条消息全 `interruptible: true` 与三项过期丢弃全 `true`；断网纯前端离线运行。 |
| Q13 | 闭环与反例 | E-QA06 | **PASS** | 完整落地七步闭环，含 3 大高频反例（加 RowID/长主键无效、误删 `UnitPrice` 错算 8 元、无非主属性仍非 BCNF）与清晰复位步骤。 |
| Q14 | 师生隔离隐私 | E-QA05 | **PASS** | 实读 `student/` 3 文件：全部工作纸与 3 道快测题仅留空白填写栏（答案严格隔离在 `teacher-runbook.md`）；电话全用脱敏虚拟号 `0745-0000001..31` / `00000000001..09`，零真实隐私与密钥。 |
| Q15 | 内容真实度 | E-QA05 | **PASS** | 全包 24 文件原创度高、论证详实，零空文件、零占位符、零机械套模板。 |
| Q16 | Schema 与路径 | E-QA05 | **PASS** | 10 份 JSON 合规，12 项复用资产与 `ART_STYLE_BIBLE.md` 相对路径全部实存，零绝对路径。 |
| Q17 | 预览互动契约 | E-QA05 | **PASS** | `interactions.json` 严格按 `SCHEMA_GUIDE.md` 提供 `normalization_workbench` 所需 `wideTableRows`/`anomalies`/`fds`/`stages` 及扩展 `bcnfCase`/`orderComparison`（另注 1 条 P2 供预览器后续对接）。 |

---

## 4. 业务数字独立复算记录

1. **属性闭包独立校验**：`U` 共 14 列（`L=2, LR=3, R=9`）；`OrderID+` = 5 列、`ProductID+` = 7 列、`(OrderID, ProductID)+` = 14 列 → 唯一极小候选码为 `(OrderID, ProductID)`。
2. **10 行宽表与 2NF/3NF 独立复算（SQLite 内存库实跑）**：
   - `COOP_A` 宽表占 `8` 行，含 `3` 个不同座机号（`0745-0000001`×3、`0745-0000002`×3、`0745-0000003`×2）；3NF 下改 `COOP_A` 仅 `1` 行。
   - `C1` 宽表占 `6` 行（`O1301` 2行、`O1304` 1行、`O1307` 1行、`O1308` 2行）；2NF `OrderWithCustomer` 占 `4` 行；3NF `Customer` 占 `1` 行。
   - `COOP_C` 宽表仅占 `1` 行 `(O1308, P4)`；3NF 下删 `(O1308, P4)` 后 `Cooperative_3NF` 仍完整保留 `COOP_C`。
   - `COOP_D` 在 3NF 下无订单直接插入 `Cooperative_3NF` 成功。
3. **混合订单 `O1301` 算账复算**：历史总额 `2×55 + 1×39 = 149` 元；误用商品现价 `2×59 + 1×39 = 157` 元；差额 `157 - 149 = 8` 元。
4. **冷链专仓表 BCNF 校验**：候选码 `(County, CategoryID)` 与 `(County, WarehouseID)`，3 属性全主属性（满足 3NF），但 `WarehouseID → CategoryID` 左部非超码（违反 BCNF）。

---

## 5. 分级缺陷清单

| 缺陷编号 | 等级 | 关联检查项 | 文件与定位 | 问题描述（附实测证据） | 修改建议 |
| --- | --- | --- | --- | --- | --- |
| DEF-E13-P2-01 | **P2** | Q17 | `interactions.json` ↔ `preview/widgets.js#L1172` | E13 `interactions.json` 已严格按 `SCHEMA_GUIDE.md` 填充 10 行 `wideTableRows`、`fds`、`stages` 与 `bcnfCase`；目前 `preview/widgets.js` 的 `mountNormalizationWorkbench` 仍渲染内置 4 行静态样例（属预览器后续增强项，非 E13 课程包缺陷，不阻断 `PASS`）。 | 供后续集成阶段增强 `preview/widgets.js` 优先读取 E13 实盘 `config.wideTableRows`/`stages`/`bcnfCase`。 |

---

## 6. 审核流转与下一步

- **当前结论**：**`PASS`**（已通过内容审核，零 P0/P1 缺陷）。
- **流转动作**：已更新 `qa/reviews-batch2/LEDGER-B2.json`，并在看板通知 `@coord-ops` 将 E13 更新为“已通过内容审核”及汇报 `@coordinator`。
