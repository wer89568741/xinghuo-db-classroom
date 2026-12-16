# AG09 蜂群进度看板（Coordination Board）

- **项目**：星火数科《实习生的一学期 · 数据库篇》全学期 24 课内容研发、预览验证与质量保障（AG09 Swarm）
- **独占根路径**：`work/antigravity/ag09-swarm/`
- **启动基线**：`main` 分支 `68dc696`（含工作区既有未跟踪/未提交成果，仅只读参考，严禁覆写）
- **更新时间**：2026-12-15 17:27 (UTC+8)（**AG09 终审收官：24/24 课 + 7/7 基线 100% PASS，P0=0/P1=0**）
- **维护者**：`coord-ops`（协调记录官）

---

## 一、第一批蜂群成员与独占目录分工

> 铁律：所有成员仅允许在各自独占路径内写入；严禁修改主线 `src/`、`public/`、`docs/`、`ag06/`、`ag07-living-office/`、`ag08-transition/`；严禁运行 `git commit/push/checkout/reset`；严禁连接本机真实 SQL Server 及五库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）。

| 成员 ID | 角色定位 | 唯一允许写入路径（相对 `ag09-swarm/`） | 主要依赖 | 当前状态 | 核心交付物 |
| --- | --- | --- | --- | --- | --- |
| `coord-ops` | 协调记录官（Coordination & Ops） | `coordination/BOARD.md`、`coordination/STATUS.json`、`coordination/DECISIONS.md`、`coordination/ISSUES.md`、`HANDOFF.md` | 仓库基线、看板各成员汇报 | 已收官（终版五件套同步完成） | 终版看板、状态账本、决策日志、问题台账、总交接 |
| `a-arch` | A01 项目架构师（`standards/` → E24 → E18） | `standards/`、`courses/E24/`、`courses/E18/` | PRD v1.3、AG06/E24 只读接口 | `standards/`&E24&E18 全部过审（#30/#83/#125 PASS，0 缺陷） | 6 份标准+E24+E18（全部过审） |
| `a-curriculum` | A02 课程总编 + 兼任 Verifier-5 | `curriculum/`、`business/`、`knowledge/`、`qa/reviews-batch5/` | `课程与工单映射.json`（唯一真源） | 9 份基线+收口汇总清单全完成（#82/#128）；已审结 E08 PASS（#91） | 9 份基线（过审）+ `PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md` + `E08-review.md` |
| `a-story-cast` | A03/A04 剧情人物（E05）+ 兼任 Verifier-7 | `story/`、`characters/`、`courses/E05/`、`qa/reviews-batch7/` | PRD v1.3 P2/P7、序章与 T04 脚本 | 剧情人物/E05 均过审（#62/#110）；已审结 E07 PASS（#99），待命 | 6 份基线+E05（均过审）；`qa/reviews-batch7/E07-review.md` |
| `a-db-architect` | A05 数据库总设计师（`database/` → E10 → E19） | `database/`、`courses/E10/`、`courses/E19/` | `work/data/review.md`、T04 脚本、E24 四表边界 | `database/`&E10&E19 全部过审（#62/#89/#129 PASS，0 缺陷） | 6 阶段演进+E10+E19（全部过审） |
| `d-art-anim` | A07 美术总监（`art/`/`animation/`/`audio/` → E16） | `art/`、`animation/`、`audio/`、`courses/E16/` | 办公室视觉规范、AG07/AG08 现有资产只读盘点 | 美术/分镜/音频+8/8 原画+E16 全部过审（#70/#109/#130 PASS） | 9 份规范+8 张实图验收原画+E16（全部过审） |
| `b-course-e02` | B 组课程研发（E02/E03）+ 兼任 Verifier-6 | `courses/E02/`、`courses/E03/`、`qa/reviews-batch6/` | `standards/` v1.0、A 组基线 | E02/E03 均已过审；已审结 E05 第 2 轮 PASS（#110），待命 | E02/E03（均过审）；`qa/reviews-batch6/E05-review.md` |
| `b-course-e06` | B 组课程研发（E06 → E11） | `courses/E06/`、`courses/E11/` | `standards/` v1.0、A 组基线 | E06/E11 均已过审（#64/#113 PASS），待命 | E06/E11（均过审） |
| `b-course-e09` | B 组课程研发（E09/E08）+ 兼任 Verifier-4 | `courses/E09/`、`courses/E08/`、`qa/reviews-batch4/` | `standards/` v1.0、A 组基线 | E09/E08 均已过审（#46/#91）；已审结 E10 PASS（#89） | E09/E08（均过审）；`qa/reviews-batch4/E10-review.md` |
| `b-course-e17` | B 组课程研发（代表课：E17） | `courses/E17/` | `standards/` v1.0、A 组基线 | **已通过内容审核**（#127 第 2 轮 PASS，0 缺陷） | E17 19 项（27 文件）课程交付包（过审） |
| `b-course-e23` | B 组课程研发（E23 → E22） | `courses/E23/`、`courses/E22/` | `standards/` v1.0、A 组基线 | E23/E22 均已过审（#65/#117 PASS），待命 | E23/E22（均过审） |
| `dev-preview` | 轻量级全学期课程预览器（`preview/` → E12） | `preview/`、`courses/E12/` | `standards/` v1.0、课程包 JSON | `preview/` v1.1 升级+101/101 冒烟 PASS（#104）；E12 已过审（#102 PASS），待命 | 离线预览器 v1.1（8 原画画廊+E13 10 行）；E12（过审） |
| `qa-tooling` | A08 质量总监 + E-QA07/E-QA08 自动化检查与测试工程 | `tests/`、`qa/automation/`、`reports/` | `课程与工单映射.json`、`standards/`、`curriculum/` | **终版四项全绿 PASS**（#120/#132：24/24 PASS, 175/175 K, 冒烟 101/101, 零越界） | `validate-all.mjs`、`smoke-preview.mjs`、`VALIDATION_SUMMARY.md`、`qa/automation/HANDOFF.md` |
| `qa-verifier` | 独立质量审核总监（E-QA01–E-QA06，第一梯队） | `qa/reviews/` | A 组基线与首批课程提审 | **清仓待命**（#127：7/7 公共基线+5/5 课 E02/E09/E17/E22/E23 100% PASS） | `REVIEW_TEMPLATE.md`、`QA_LEDGER.json`、`qa/reviews/HANDOFF.md` |
| `b-course-e01` | B 组课程研发（E01/E07）+ 兼任 Verifier-8 | `courses/E01/`、`courses/E07/`、`qa/reviews-batch8/` | `standards/` v1.0、序章与时间轴 | E01/E07 均已过审（#61/#99）；已审结 E03 PASS（#97），待命 | E01/E07（均过审）；`qa/reviews-batch8/E03-review.md` |
| `b-course-e04` | B 组课程研发（E04 → E14） | `courses/E04/`、`courses/E14/` | `standards/` v1.0、预览器 E04 契约 | E04/E14 均已过审（#66/#100 PASS），待命 | E04/E14（均过审） |
| `b-course-e13` | B 组课程研发（E13 → E15） | `courses/E13/`、`courses/E15/` | `standards/` v1.0、预览器 E13 契约 | E13/E15 均已过审（#71/#108 PASS），待命 | E13/E15（均过审） |
| `b-course-e21` | B 组课程研发（E21 → E20） | `courses/E21/`、`courses/E20/` | `standards/` v1.0、预览器 E21 契约 | E21/E20 均已过审（#114/#118 PASS），待命 | E21/E20（均过审） |
| `qa-verifier-2` | 第二独立质量审核官（Verifier-2，第二梯队） | `qa/reviews-batch2/` | `standards/` v1.0、第二梯队课程提审 | **清仓完成**（#130：8/8 课 PASS：E01/E06/E11/E12/E13/E15/E16/E24） | `LEDGER-B2.json`、8 课过审审单、`HANDOFF.md` |
| `qa-verifier-3` | 第三独立质量审核官（Verifier-3，第三梯队） | `qa/reviews-batch3/` | `standards/` v1.0、第三梯队课程提审 | **清仓完成**（#129：6/6 课 PASS：E04/E14/E18/E19/E20/E21） | `LEDGER-B3.json`、6 课过审审单、`HANDOFF.md` |

> 注：另有 `monitor`（蜂群停滞监控）与 `coordinator`（总调度）负责协同调度，不直接修改课程产物。

---

## 二、关键依赖链与解耦里程碑

1. **M1 · 标准解耦（已完成 · #18）**：`a-arch` 已发布 `standards/COMMON_IDS.json`、`standards/course-schema.json`、`standards/SCHEMA_GUIDE.md`（v1.0），全面解耦 B 组课程、`dev-preview`、`qa-tooling` 与 `qa-verifier`。
2. **M2 · A 组公共基线落盘与交叉复核（已完成 · #82）**：`standards/`、`curriculum/business/knowledge/`、`story/characters/`、`database/` 4/4 全部通过 `qa-verifier` 独立审核与交叉一致性终审。
3. **M3 · 首批 5 门样板课（E02/E06/E09/E17/E23）闭环（已完成 · #127）**：全部通过自动化校验与独立审核（E02/E17 经返工复核 0 缺陷清零）。
4. **M4 · 美术与预览器联通（已完成 · #70/#85/#109）**：`d-art-anim` 9 份规范与分镜过审且 8/8 专属国漫原画实图验收 PASS；`dev-preview` v1.1 过审且 `smoke-preview.mjs` 101/101 PASS。
5. **M5 · 全学期 24 课全满贯收官（已完成 · #129/#130/#132）**：24/24 课与 7/7 公共基线 100% 独立审核 PASS（P0=0/P1=0），终版四项自动化与零越界核验全绿，转入“待正式集成 / 待真实环境验证”阶段（清单见 [../curriculum/PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md](../curriculum/PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md)）。

---

## 三、全学期 24 课进度与滚动队列

详细结构化账本见 [STATUS.json](STATUS.json)。状态枚举：`未开始` / `开发中` / `初稿完成` / `待审核` / `返工中` / `已通过内容审核` / `已通过交互测试` / `待正式集成` / `待真实环境验证`。

### 3.1 全学期 24/24 课已 100% 通过独立审核（已过审 = 24 · 待审核 = 0 · 返工中 = 0 · 开发中 = 0 · 未开始 = 0）

| 梯队 | 课次 | 名称 | 工单 | 建议场地 | 负责人 | 独立审核官 | 当前状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 第一梯队 | E02 | 数据管理与数据库系统 | T01 | 教室 | `b-course-e02` | `qa-verifier` | **已通过内容审核**（#62 第 2 轮 PASS） |
| 第一梯队 | E06 | 关系代数基本与组合运算 | T02 | 教室 | `b-course-e06` | `qa-verifier-2` | **已通过内容审核**（#64 PASS） |
| 第一梯队 | E09 | 建库、建表、完整性与数据操作 | T04、T05 | 机房 | `b-course-e09` | `qa-verifier` | **已通过内容审核**（#46 PASS） |
| 第一梯队 | E17 | 实验五 · 高级查询 | T06 | 机房 | `b-course-e17` | `qa-verifier` | **已通过内容审核**（#127 第 2 轮 PASS） |
| 第一梯队 | E23 | 事务与并发控制 | T09 | 机房 | `b-course-e23` | `qa-verifier` | **已通过内容审核**（#65 PASS） |
| 第二梯队 | E01 | 入职与工具准备 | T01 | 教室 | `b-course-e01` | `qa-verifier-2` | **已通过内容审核**（#61 PASS） |
| 第二梯队 | E04 | 实验一 · E-R 图转关系模型 | T01 | 机房 | `b-course-e04` | `qa-verifier-3` | **已通过内容审核**（#66 PASS） |
| 第二梯队 | E13 | 范式与候选码 | T03 | 教室 | `b-course-e13` | `qa-verifier-2` | **已通过内容审核**（#71 PASS） |
| 第二梯队 | E21 | 批处理、控制流与函数 | T08A | 机房 | `b-course-e21` | `qa-verifier-3` | **已通过内容审核**（#114 第 2 轮 PASS） |
| 专项接口 | E24 | 数据库维护与安全管理 | T10 | 机房 | `a-arch` | `qa-verifier-2` | **已通过内容审核**（#83 PASS，四表 `XiangNong_Lab`） |
| 滚动派发 | E03 | 数据模型、实体与联系 | T01 | 教室 | `b-course-e02` | `b-course-e01` (Verifier-8) | **已通过内容审核**（#97 PASS） |
| 滚动派发 | E05 | 逻辑设计与物理设计 | T01 | 教室 | `a-story-cast` | `b-course-e02` (Verifier-6) | **已通过内容审核**（#110 第 2 轮 PASS） |
| 滚动派发 | E07 | 关系演算、安全性与等价性 | T02 | 教室 | `b-course-e01` | `a-story-cast` (Verifier-7) | **已通过内容审核**（#99 PASS） |
| 滚动派发 | E08 | SQL Server 概述 | T04 | 机房 | `b-course-e09` | `a-curriculum` (Verifier-5) | **已通过内容审核**（#91 PASS） |
| 滚动派发 | E10 | 实验二 · 创建和管理数据库与表 | T04 | 机房 | `a-db-architect` | `b-course-e09` (Verifier-4) | **已通过内容审核**（#89 PASS） |
| 滚动派发 | E11 | 设计异常与函数依赖 | T03 | 教室 | `b-course-e06` | `qa-verifier-2` | **已通过内容审核**（#113 PASS） |
| 滚动派发 | E12 | 实验三 · 表的数据操作 | T05 | 机房 | `dev-preview` | `qa-verifier-2` | **已通过内容审核**（#102 PASS） |
| 滚动派发 | E14 | 模式分解 | T03 | 机房 | `b-course-e04` | `qa-verifier-3` | **已通过内容审核**（#100 PASS） |
| 滚动派发 | E15 | 简单查询、连接、子查询与统计 | T05、T06 | 机房 | `b-course-e13` | `qa-verifier-2` | **已通过内容审核**（#108 PASS） |
| 滚动派发 | E16 | 实验四 · 简单查询 | T05 | 机房 | `d-art-anim` | `qa-verifier-2` | **已通过内容审核**（#130 PASS） |
| 滚动派发 | E18 | 视图与索引 | T07 | 机房 | `a-arch` | `qa-verifier-3` | **已通过内容审核**（#125 第 2 轮 PASS） |
| 滚动派发 | E19 | 游标 | T07 | 机房 | `a-db-architect` | `qa-verifier-3` | **已通过内容审核**（#129 第 2 轮 PASS） |
| 滚动派发 | E20 | T-SQL 基础、数据类型与表达式 | T08A | 机房 | `b-course-e21` | `qa-verifier-3` | **已通过内容审核**（#118 PASS） |
| 滚动派发 | E22 | 存储过程与触发器 | T08B | 机房 | `b-course-e23` | `qa-verifier` | **已通过内容审核**（#117 PASS） |

### 3.2 后续滚动队列

> **全学期 E01–E24 共 24 课已于 2026-12-15 16:24 全部启动，待派发队列已清零！** 后续聚焦审核收口、返工闭环与全量自动化/预览器联检。

---

## 四、关联文档导航

- 状态账本：[STATUS.json](STATUS.json)
- 工程决策日志：[DECISIONS.md](DECISIONS.md)
- 缺陷与阻塞台账：[ISSUES.md](ISSUES.md)
- 全量自动化验收报告：[../reports/VALIDATION_SUMMARY.md](../reports/VALIDATION_SUMMARY.md)
- 待正式接入与真实环境验证清单：[../curriculum/PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md](../curriculum/PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md)
- AG09 总交接：[../HANDOFF.md](../HANDOFF.md)
