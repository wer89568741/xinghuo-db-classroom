# E02 独立质量审核报告 · 《数据管理与数据库系统》

> **审核角色**：AG09 独立质量审核总监（`qa-verifier`，覆盖 E-QA01～E-QA06）  
> **审核对象**：`../../courses/E02/`  
> **提审作者**：`@b-course-e02`（看板 `#31`）  
> **审核轮次**：第 2 轮（返工复核通过）  
> **审核日期**：2026-12-15  
> **最终结论**：**`PASS`**（P0 = 0，P1 = 0，P2 = 0；第 1 轮 P1 缺陷 `DEF-E02-01` 及 2 项 P2 建议已全部验证清零）

---

## 1. 审核依据与独立性声明

- **唯一真源**：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[一页交接](../../../../../ai/BRIEF.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[course-schema.json](../../standards/course-schema.json)、[COMMON_IDS.json](../../standards/COMMON_IDS.json)、[SCHEMA_GUIDE.md](../../standards/SCHEMA_GUIDE.md)。
- **实跑命令**：
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E02 --no-report --run-lesson-tests` → 退出码 `0`（`PASS [P0=0, P1=0, 时长=90分]`）。
  - 独立 Python 核验脚本对 `lab/v1~v3.csv` 列顺序、金额合计、`assets/asset-manifest.json` 全部 15 条相对路径、`story.json` 封面相对路径进行实盘校验。
- **独立性声明**：本审核从磁盘实读 `courses/E02/` 全部 28 个文件，未修改任何课程内容或脚本，未连接真实 SQL Server 实例。

## 2. 交付清单核查（磁盘实读）

| 序号 | 预期路径 | 状态 | 备注 |
| --- | --- | --- | --- |
| 1–10 | `lesson.json` ～ `acceptance.json`（10 份核心 JSON） | 全部存在且非空 | JSON 解析与 Schema 校验通过 |
| 11–14 | `handbook.md`、`teaching-plan.md`、`teacher-runbook.md`、`animation-storyboard.md` | 全部存在且非空 | 内容充实，零占位符 |
| 15 | `lab/`（3 份 CSV + 3 份 JSON + `compare-versions.mjs` + `counterexamples.md`） | 存在，**CSV 列坐标偏移** | 见 P1 缺陷 `DEF-E02-01` |
| 16 | `student/`（`task-sheet.md`、`practice-log.md`、`submission-template.md`） | 全部存在且非空 | 师生隔离严格，零教师答案与隐私 |
| 17 | `assets/asset-manifest.json` | 存在且非空 | 15 条复用资产相对路径全部存在 |
| 18 | `tests/verify-e02.mjs` | 存在且可执行 | 未拦截 CSV 列数/坐标偏移，需补断言 |
| 19 | `HANDOFF.md` | 存在且符合规范 | 符合 `AGENTS.md` 交接格式 |

## 3. 17 项严格审核矩阵（E-QA01 ～ E-QA06）

| 编号 | 审核维度 | 对应角色 | 结果 | 核查证据与说明 |
| --- | --- | --- | --- | --- |
| Q01 | 教学目标 | E-QA02 | PASS | `objectives.json` 4 项均具可观察行为与验收证据 |
| Q02 | 知识映射 | E-QA02 | PASS | 精确覆盖 `T01` 与 `K003`–`K009`（7 个 K 号，零遗漏零编造） |
| Q03 | 技术正确性 | E-QA01 | PASS | 数据/DB/DBMS/DBS/组成/DBA 及 DBMS 五大能力概念严谨；未超前塞入七表或复杂 SQL |
| Q04 | 验证口径 | E-QA01 | PASS | 全程标注`教学模拟 / 离线算术复核`，零 SQLite 冒充 SQL Server，零真实库连接 |
| Q05 | 数字独立复算 | E-QA01 | **FAIL (P1)** | 金额算术完全闭合（见第 4 节），但 **CSV 实际列坐标（A–J）与全课宣称单元格坐标（A–I）整列错位 1 列**（`DEF-E02-01`） |
| Q06 | 剧情连续性 | E-QA03 | PASS | 承接 E01 桥头合作社 5 箱 vs 3 箱纸单，尾声自然引出 E03“两位陈老师”；1 处微调建议见 P2-01 |
| Q07 | 不强迫犯错 | E-QA03 | PASS | `story.json` 具备 `BR_E02_PROACTIVE_CATCH`（`isStudentProactiveCatch: true`）提前识破分支 |
| Q08 | 跳课与记忆 | E-QA03 | PASS | `skipEntry` 提供 1 分钟纸单前情卡，屏蔽 E01 玻璃门玩笑；`requiresTeacherConfirm` 与 `revokeOnRollback` 均为 `true` |
| Q09 | 人物一致性 | E-QA04 | PASS | 周明急业务、陈一航先看最新时间、唐悦拦覆盖、陆工就台账拆概念、许岚审风险边界；`mistakeAttributionFixed: true` |
| Q10 | AI 与语音边界 | E-QA04 | PASS | `aiRoleBoundaries` 明确本课知情/未知边界与禁止代做；仅阿里云百炼 TTS 规范，无本地语音推理 |
| Q11 | 90 分钟节奏 | E-QA06 | PASS | 第 1 节 `5+7+12+9+9+3=45` 分，第 2 节 `12+11+11+5+4+2=45` 分，总计 90 分，含 5 分缓冲与省 10 分精简方案 |
| Q12 | 控场与断网 | E-QA06 | PASS | 含 `offlineFallback`、`teacherControlPoints`（F7/F8/回退/重置）、`im.json` 三项过期丢弃全 `true` |
| Q13 | 闭环与反例 | E-QA06 | PASS | 七步闭环完整落地；含 4 组典型反例与清晰恢复方案 |
| Q14 | 师生隔离隐私 | E-QA05 | PASS | `student/` 零教师走课单、零完整参考解；采用 `模拟专线-0101/0999` 零真实手机号/隐私 |
| Q15 | 内容真实度 | E-QA05 | PASS | 零占位符、零敷衍、内容原创度高 |
| Q16 | Schema 与路径 | E-QA05 | PASS | 10 份 JSON 符合 `course-schema.json` 与 `COMMON_IDS.json`；15 条资产路径与封面路径全核通，零绝对路径 |
| Q17 | 预览互动契约 | E-QA05 | PASS | `interactions.json` 完整命中 `SCHEMA_GUIDE.md` 的 `excel_version_diff` 契约 |

## 4. 业务数字与表结构独立复算记录

- **金额复算（通过）**：
  - `v1`：`5 × 58 + 2 × 52 = 290 + 104 = 394` 元（实读 CSV 复算 = `394`）
  - `v2`：`5 × 58 + 2 × 52 = 290 + 104 = 394` 元（实读 CSV 复算 = `394`）
  - `v3`：`3 × 50 = 150` 元（实读 CSV 复算 = `150`）
  - 差额拆解：`394 - 150 = 244` 元 = 数量差 `(5-3)×58=116` + 单价差 `3×(58-50)=24` + 误删 R02 `2×52=104`，`116 + 24 + 104 = 244` 元，完全闭合。
- **CSV 列坐标实核（不通过，发现 P1）**：
  - 实读 `lab/v1_原始台账.csv`、`v2_合作社改地址.csv`、`v3_仓库改数量_最终版.csv` 首行共 **10 列（A–J）**：
    `A=record_id, B=record_hint, C=coop_name, D=coop_phone, E=item_name, F=qty_boxes, G=receiver_name, H=shipping_address, I=unit_price_yuan, J=note`
  - 而全课 JSON（`v1~v3.json.columns`、`interactions.json`、`objectives.json`、`timeline.json`、`mail.json`）、脚本（`lab/compare-versions.mjs` 的 `COL_MAP`）及文档（`student/practice-log.md`、`handbook.md`、`teaching-plan.md`、`teacher-runbook.md`）均宣称 **9 列（A–I）**：
    `C2/C3=coop_phone`、`E2=qty_boxes`、`G2=shipping_address`、`H2=unit_price_yuan`、`I2=note`、`A3:I3=第3行`。
  - 实测结果：若师生用 Excel 直接打开 `mail.json` 附件指向的 CSV，**全部单元格坐标右移 1 列**（`C2` 是合作社名而非电话、`E2` 是商品名而非数量、`G2` 是“陈老师”而非地址、`H2` 是地址而非单价），且 `A` 列暴露了 `record_id (R01/R02)`，与本课“两张单据缺少共同订单号、尾声引出不能靠姓名对账”的剧情前提略有冲突。

## 5. 分级缺陷清单

| 缺陷编号 | 等级 | 关联检查项 | 文件与定位 | 问题描述（附实测证据） | 必须修改要求 |
| --- | --- | --- | --- | --- | --- |
| **DEF-E02-01** | **P1（必须修复）** | Q05 / Q03 | `courses/E02/lab/v1_原始台账.csv`、`v2_合作社改地址.csv`、`v3_仓库改数量_最终版.csv`、`lab/compare-versions.mjs`、`tests/verify-e02.mjs` | 三份 CSV 首列多出 `record_id`（共 10 列 `A–J`），导致在 Excel 打开 CSV 时 `C2/C3`、`E2`、`G2`、`H2`、`I2`、`A3:I3` 坐标全部错位 1 列，且与 `v1~v3.json` 的 9 列 `columns` 定义及“尚未建立订单编号”剧情前提冲突。 | **推荐最小改动**：① 从三份 CSV 中移除 `record_id` 列，使 CSV 严格保持 9 列 `A–I`（`record_hint,coop_name,coop_phone,item_name,qty_boxes,receiver_name,shipping_address,unit_price_yuan,note`），与 `v1~v3.json.columns` 和全课单元格坐标 100% 对齐；② 更新 `lab/compare-versions.mjs` 与 `tests/verify-e02.mjs`，新增“CSV 表头列序与 JSON `columns (A–I)` 逐列一致”的刚性断言并重跑通过。 |
| DEF-E02-02 | P2（建议） | Q06 | `courses/E02/dialogue.json#L105` | 许岚台词出现“陆工休假前咱们得把底子打牢”，按 PRD P2.4，陆工休假单是 E05《陆工的抽屉里有什么》才正式向实习生揭晓的成长线转折，E02 提前明说略早。 | 建议微调为“把底子打牢，以后换任何同事值班都能直接照着查”（不阻断，可在本次修复 P1 时顺手优化）。 |
| DEF-E02-03 | P2（建议） | Q03 | `courses/E02/lab/v1_原始台账.*`、`interactions.json` | R02 将“麻阳冰糖橙”归在“桥头合作社（`COOP_A`，按 `COMMON_IDS.json` 属黔阳县）”名下，而麻阳冰糖橙礼盒（`P2`）在 `COMMON_IDS.json` 中属 `COOP_B` 青溪合作社。虽为教学草稿但易与后续 `COOP_A/COOP_B` 产区混淆。 | 建议将 R02 商品名微调为“黔阳冰糖橙（礼盒装）”或类似桥头合作社自产品类（顺手同步各处提及即可，不阻断）。 |

## 6. 审核流转与第 2 轮复核记录（2026-12-15 · 结论：`PASS`）

- **第 2 轮独立复核证据（对应 `#54`）**：
  1. **DEF-E02-01（P1）清零验证**：实读 `lab/v1_原始台账.csv`、`v2_合作社改地址.csv`、`v3_仓库改数量_最终版.csv`，三份文件均已移除 `record_id` 列，表头严格为 9 列 `A–I`（`A=record_hint, B=coop_name, C=coop_phone, D=item_name, E=qty_boxes, F=receiver_name, G=shipping_address, H=unit_price_yuan, I=note`），与 `v1~v3.json.columns` 及全课所有单元格坐标（`C2/C3`、`E2`、`G2`、`H2`、`I2`、`A3:I3`）100% 逐列吻合；独立复算金额仍为 `394 / 394 / 150` 元（差额 `244` 元闭合）。
  2. **DEF-E02-02 & DEF-E02-03（P2）同步清零**：`dialogue.json` `DLG_E02_09` 已改为“以后换人值班能直接照着查”（不再早于 E05 剧透休假单）；R02 商品已统一为桥头合作社自产品类“黔阳冰糖橙礼盒”。
  3. **复跑自动验证**：`node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E02 --no-report --run-lesson-tests` 返回退出码 `0`（`PASS [P0=0, P1=0, 时长=90分]`，含 `verify-e02.mjs` 356/356 全部通过）。
- **当前结论**：**`PASS`**
- **流转动作**：已通知 `@coord-ops` 将 E02 更新为“已通过内容审核”，并汇报 `@coordinator`；已同步更新 `qa/reviews/QA_LEDGER.json`。
