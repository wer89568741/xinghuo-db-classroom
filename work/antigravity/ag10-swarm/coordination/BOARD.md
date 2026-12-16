# AG10 蜂群进度看板（Coordination Board）

- **项目**：星火数科《实习生的一学期 · 数据库篇》全学期工业化精修与深度研发（AG10 Swarm）
- **独占根路径**：`work/antigravity/ag10-swarm/`
- **启动基线**：`main` 分支 `68dc696`（只读继承 `work/antigravity/ag09-swarm/`、AG06/AG07/AG08 及 `public/e24/`，严禁覆写 `ag10-swarm/` 以外任何文件）
- **更新时间**：2026-12-15 19:12 (UTC+8)（**Phase 5 终版收口完成：Codex 9/9 + 本轮 18/18 缺陷全闭环，24/24 课与 21/21 交付物独立复审 PASS；真实 SQL Server/机房/真人试讲/人工审片/付费新配音严格标【未实测】**）
- **维护者**：`coord-ops`（蜂群 A · 总指挥协调与账本中心）

---

## 一、最高红线（全过程零违反实证）

1. 严禁修改 `work/antigravity/ag10-swarm/` 以外任何文件（`git status --short` 实证零越界）。
2. 严禁执行任何 git 写操作（零 commit/push/checkout/reset/clean）。
3. 严禁连接真实 SQL Server 及触碰受保护五库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）。
4. 严禁写入、读取或打印任何 API Key（全仓扫描 0 泄露；语音仅按阿里云百炼规范建模，零付费调用）。
5. 严格分列 7 层验证口径（资源访问 / 结构校验 / 逻辑计算 / 浏览器操作 / 人工视觉复核 / 真实 SQL Server / 真实机房与真人试讲），禁用笼统 100%。

---

## 二、12 个专业蜂群全员分工与终态

| 蜂群分组 | 成员 ID | 职责定位 | 独占写入路径（相对 `ag10-swarm/`） | 终态 |
| --- | --- | --- | --- | --- |
| 总控调度 | `coordinator` | 蜂群总指挥与 NanoBanana3 出图调度 | 看板调度与 6 张新原画落盘 `art/generated/` | 收官汇总中 |
| 停滞监控 | `monitor` | 蜂群停滞检测与唤醒 | 无写入（仅看板监控） | 已完成 |
| 蜂群 A | `coord-ops` | 总指挥协调与账本中心（九件套 + 总交接） | `coordination/`、`HANDOFF.md`（及公共基线 4 目录非覆盖拷贝） | **已复验（终版收口）** |
| 蜂群 B-1 | `course-e01-04` | 独立课程深度研发（E01–E04） | `courses/E01..E04/` 课程主体文件 | **已复验**（#55 PASS） |
| 蜂群 B-2 | `course-e05-08` | 独立课程深度研发（E05–E08） | `courses/E05..E08/` 课程主体文件 | **已复验**（#40 PASS） |
| 蜂群 B-3 | `course-e09-12` | 独立课程深度研发（E09–E12，含 P1-004 课程侧） | `courses/E09..E12/` 课程主体文件 | **已复验**（#37 PASS） |
| 蜂群 B-4 | `course-e13-16` | 独立课程深度研发（E13–E16，含 P1-005 课程侧） | `courses/E13..E16/` 课程主体文件 | **已复验**（#37 PASS） |
| 蜂群 B-5 | `course-e17-20` | 独立课程深度研发（E17–E20，协同 P0-001/002、P1-003） | `courses/E17..E20/` 课程主体文件 | **已复验**（#46 PASS） |
| 蜂群 B-6 | `course-e21-24` | 独立课程深度研发（E21–E24，含 P1-007/008） | `courses/E21..E24/` 课程主体文件 | **已复验**（#55 PASS） |
| 蜂群 C | `db-safety` | 数据库工程与实验安全组（P0-001/002、P1-007、50 份 SQL） | `database/`、`courses/E01..E24/lab/*.sql` | **已复验**（#46 PASS，真机未实测） |
| 蜂群 D | `widgets-engine` | 课堂互动与计算引擎组（P1-003/004/005、24 课互动） | `preview/widgets.js`、`preview/widgets-compute.mjs`、`tests/test-widgets-compute.mjs`、`reports/INTERACTION_AUDIT.md` | **已复验**（#55/#66/#73 PASS） |
| 蜂群 E+H | `story-audio` | 全学期剧情人物导演与语音表演组 | `story/`、`characters/`、`audio/` | **已复验**（#55 PASS） |
| 蜂群 F | `art-director` | 顶级美术与动画资产研发组（14 原画 + 24 动画） | `art/`、`animation/` | **已复验**（#57 QA-ART-001 闭环 PASS） |
| 蜂群 G | `openings-24` | 24 课电影感两页动态开场研发组 | `openings/`、`preview/openings.js`、`preview/openings-player.css` | **已复验**（#66/#73 QA-E2E-001 闭环 PASS） |
| 蜂群 I | `pedagogy-90m` | 教学专家与 90 分钟课堂设计组（24 份独立教师指南） | `pedagogy/`、`courses/E01..E24/teacher-guide.md` | **已复验**（#60 PASS） |
| 蜂群 K+J | `platform-preview` | 全学期候选运行平台（4310）与统一架构组 | `platform/`、`preview/`（除 `widgets*`/`openings*` 外）、`tests/test-platform-contracts.mjs` | **已复验**（#68/#72/#73 PASS） |
| 蜂群 包工程 | `student-packages` | 学生材料闭合与师生隔离工程组（P1-006、24 份安全包） | `student-packages/`、`tools/build-student-packages.mjs`、`reports/STUDENT_PACKAGE_AUDIT.md`、`courses/E01..E24/student-handbook.md` 及补齐 CSV/JSON | **已复验**（#55 终包 PASS） |
| 蜂群 L-1 | `qa-e2e` | 自动化测试与真实浏览器 E2E（P1-009） | `tests/validate-all.mjs`、`tests/e2e-browser.mjs`、`tests/run-all-checks.mjs`、`reports/VALIDATION_SUMMARY.md`、`reports/E2E_BROWSER_REPORT.md`、`reports/e2e-screenshots/` | **已复验**（#72/#73 exit 0 PASS） |
| 蜂群 L-2 | `qa-auditor` | 独立质量复审总官（只审不改、源码级终审） | `qa/reviews/`、`qa/INDEPENDENT_AUDIT_REPORT.md`、`qa/DEFECT_LOG.md` | **已复验**（#73 终审签收） |
| 独立体验组 | `student-sim` | 9 类课堂使用者画像 AI 模拟体验验收（非真人试讲） | `qa/student-sim/` | **已复验**（#68 14/14 闭环 PASS） |

---

## 三、Codex 9 项强制返工追踪表（9 / 9 全部独立复验闭环）

| 编号 | 级别 | 所属课次/模块 | 强制返工核心要求 | 主责 Agent | 独立复验依据 | 终态 |
| --- | --- | --- | --- | --- | --- | --- |
| `AG10-P0-001` | P0 | E17 `01-初始化数据.sql` | 四道个人实验库归属门禁 + 零默认暴力 `DROP TABLE` + `RAISERROR + SET NOEXEC ON + RETURN` | `db-safety` | #46 `qa-auditor` 源码复审 + `offline-sql-verifier` 64/64 PASS | **已复验** |
| `AG10-P0-002` | P0 | E18 `01-七表样本与运营视图.sql` | 同 P0-001 + 全学期 50 份 SQL 普查加固（0 永久表/视图 DROP） | `db-safety` | #46 `qa-auditor` 源码复审 + `offline-sql-verifier` 64/64 PASS | **已复验** |
| `AG10-P1-003` | P1 | E17 平均值计算 | 全零 `INNER JOIN` 分母必为 0（禁替 1）、提示无符合条件记录、取消单 60 元同步一致 | `widgets-engine` | #55 源码与单测 26/26 + #72 Chrome E2E 回归 PASS | **已复验** |
| `AG10-P1-004` | P1 | E10 预设反馈冒充实算 | 真实 DDL 状态机 `check_tables` 绝不标完成 + 全 24 课三类运行方式强制标注 | `widgets-engine` | #37/#55 源码单测 + #72 Chrome E2E 回归 PASS | **已复验** |
| `AG10-P1-005` | P1 | E14 出现 E13 错配提示 | 切为专属 `decomposition_lossless_lab` + 跨课硬防护，零 E13 错配提示 | `widgets-engine` | #37/#55 源码单测 + #72 Chrome E2E 回归 PASS | **已复验** |
| `AG10-P1-006` | P1 | E02/E03/E06/E11/E13 学生包 9 处缺失 | 补齐 9 处数据/手册、24 份安全 `student-handbook.md`、24 份独立包解压 320 检 0 断链 0 泄露 | `student-packages` | #55 终包 SHA-256 与隔离解压独立复验 PASS | **已复验** |
| `AG10-P1-007` | P1 | E23 实验起点统一 | 全链路统一库存 5 箱、起始订单 4 笔（观察 4 笔变 5 笔），复位同样恢复 4 笔 5 箱 | `db-safety` | #46/#55/#66/#72 SQL+课程+引擎+Chrome E2E 全通 | **已复验** |
| `AG10-P1-008` | P1 | E24 四表 10 项操作步骤 | 严格对齐四表 `XiangNong_Lab` 与 AG06 14 页手册，补齐 10 项细节，陆工仅结尾电话，零改 AG06 | `course-e21-24` | #55/#60/#72 源码+教学+Chrome E2E 回归 PASS | **已复验** |
| `AG10-P1-009` | P1 | 真实浏览器 E2E 与分层报告 | Playwright 三档分辨率 24 课全交互 + Codex 5 项回归 + 14 张截图 + 7 层严格分层报告 | `qa-e2e` | #72 `run-all-checks.mjs` exit 0 + #73 `qa-auditor` 终审 PASS | **已复验** |

---

## 四、阶段里程碑（5 / 5 全部完成）

| 阶段 | 目标 | 状态 |
| --- | --- | --- |
| **Phase 1 · 基线同步与账本建立** | 拷贝 AG09 公共基线 4 目录，建立 `coordination/` 九件套与 `HANDOFF.md` | **已完成（18:45）** |
| **Phase 2 · Codex 9 项返工与全学期深度研发** | 全 12 专业蜂群完成核心修复、24 课精修、14 张原画、24 动画、24 开场、24 份教师指南与学生包 | **已完成（18:55）** |
| **Phase 3 · 自动化全检与真实浏览器 E2E** | `run-all-checks.mjs`（静态 + SQL 64/64 + Chrome 三档分辨率 24 课 E2E + Codex 5 项回归）exit 0 | **已完成（19:09）** |
| **Phase 4 · 独立复审与 9 画像模拟验收** | `qa-auditor` 源码级终审 + `student-sim` 9 画像走查；18/18 实测/模拟缺陷全部返工清零 | **已完成（19:10）** |
| **Phase 5 · 终版收口与诚实交付** | 刷新九件套、21 项交付清单、24×17 验收矩阵与终版总交接（严守真实环境未实测边界） | **已完成（19:12）** |

---

## 五、九件套导航

- 状态账本：[STATUS.json](STATUS.json)
- 成员登记表：[AGENT_REGISTRY.json](AGENT_REGISTRY.json)
- 跨组依赖图：[DEPENDENCIES.json](DEPENDENCIES.json)
- 缺陷与返工台账：[ISSUES.md](ISSUES.md)
- 工程决策日志：[DECISIONS.md](DECISIONS.md)
- 变更日志：[CHANGELOG.md](CHANGELOG.md)
- 21 项交付清单：[DELIVERY_MANIFEST.json](DELIVERY_MANIFEST.json)
- 24 课 × 17 维度验收矩阵：[ACCEPTANCE_MATRIX.md](ACCEPTANCE_MATRIX.md)
- 独立质量复审总报告：[../qa/INDEPENDENT_AUDIT_REPORT.md](../qa/INDEPENDENT_AUDIT_REPORT.md)
- 真实浏览器 E2E 报告：[../reports/E2E_BROWSER_REPORT.md](../reports/E2E_BROWSER_REPORT.md)
- 模拟学生体验验收报告：[../qa/student-sim/STUDENT_SIM_REPORT.md](../qa/student-sim/STUDENT_SIM_REPORT.md)
- AG10 总交接：[../HANDOFF.md](../HANDOFF.md)
