# 蜂群 I（教学专家与 90 分钟课堂设计组 `pedagogy-90m`）交接记录

## 2026-12-15 · AG10 教学专家复核与 24 课独立走课指南 · 已完成（待独立复审） · pedagogy-90m → qa-auditor / student-sim / coord-ops / 各课程研发组

- **目标与范围**：以高校计算机专业《数据库原理与应用》任课教师视角，对照 `docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md`、`docs/星火数科_启动评审/课程与工单映射.json` 及 `public/e24/`（四表 `XiangNong_Lab` 与 14 页手册），逐课审查 AG09 全部 24 课教学设计，交付总复核报告、结构化 24 课节奏表与 24 份独立教师走课材料。严格仅写入 `work/antigravity/ag10-swarm/pedagogy/` 与 `work/antigravity/ag10-swarm/courses/E01..E24/teacher-guide.md`，未触碰 `ag10-swarm/` 以外任何文件，未做任何 git 写操作，未连接真实 SQL Server。
- **工作现场**：工作目录 `D:\DATA_BASE`，独占交付路径全部落盘在 `work/antigravity/ag10-swarm/pedagogy/` 及 `work/antigravity/ag10-swarm/courses/E01..E24/teacher-guide.md`。
- **已完成**：
  1. [TEACHING_EXPERT_REVIEW.md](./TEACHING_EXPERT_REVIEW.md)：系统揭示 AG09 教学设计 6 类缺陷（6 节超载课、3 课倒计时残留、分层路线系统性缺失、实验/理论节奏区分不足、机房高频报错手册薄弱、师生参考解隔离隐患），附 24 课逐课诊断表、7 项需任课教师拍板的教学方向问题与跨组协同建议。
  2. [PACING_90MIN_24.json](./PACING_90MIN_24.json)：结构化 24 课 90 分钟（45+45）弹性节奏表，严格保持理论 19(38学时)/实验 5(10学时) 与 教室 8/机房 16 双口径分离，显式锁死 `hardActCountdownAllowed: false` 与 `teacherStudentIsolationRequired: true`，逐课给出活动比例、弹性分段、四条动态路线与 AG09 诊断标签。
  3. `work/antigravity/ag10-swarm/courses/E01..E24/teacher-guide.md`（共 24 份，一课一策，严禁入学生包）：每份完整覆盖 45+45 弹性参考节奏（无硬性倒计时）、四条课堂动态走课路线、常见学生提问与 SQL Server/SSMS 典型报错排错手册、不靠主观感觉的可观察达成证据、教师专享核对要点与师生隔离提醒；其中 E17/E18 对齐 AG10-P0-001/002 安全归属守卫，E23 对齐 AG10-P1-007（5 箱/4 单变 5 单），E24 严格对齐四表 `XiangNong_Lab` 与 14 页值班手册并标红隔离 `08`/`99` 脚本。
- **关键决定**：
  - 对 6 节高负荷/极高负荷课（E03、E09、E11、E15、E23、E24）实施主次降级与熔断策略，剔除“90 分钟明显讲不完”与“机械均分给各幕”的设计；
  - 对 5 次大纲实验课（E04、E10、E12、E16、E17）强制锁定 ≥59–70% 学生独立动手实操与末尾 15 分钟独立迁移环节；
  - 彻底清除 AG09 在 E01/E23/E24 残留的“倒计时”表述，坚持 `F7` 安静模式 + `F8` 完全暂停弹性控场。
- **验证**：已运行离线 Python 校验脚本确认 `PACING_90MIN_24.json` 合法且 24 课口径（理论19/实验5、教室8/机房16、`hardActCountdownAllowed=false`）100% 吻合，24 份 `teacher-guide.md` 全部存在、无 TODO/占位符、必备板块与 E24 关键锚点 100% 通过。真实大学教室/机房试讲与真实 SQL Server 压测标记为**未实测（待开课前实地试讲验证）**。
- **下一步**：通知 `@qa-auditor`、`@student-sim`、`@coord-ops` 及相关课程研发组（`@course-e01-04`..`@course-e21-24`、`@student-packages`、`@platform-preview`）核验与联动；若复审或模拟学生反馈需修订，随时按反馈迭代。
