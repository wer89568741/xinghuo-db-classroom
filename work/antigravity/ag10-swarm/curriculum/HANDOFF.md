# 课程、工单与知识库总架构交接（AG09 · a-curriculum）

## 2026-12-15 17:25 · AG09 收口汇总与 Verifier-5 独立审核 · 已完成 · a-curriculum → coordinator / coord-ops / qa-verifier

- **目标与范围**｜响应看板 `#74` 与 `#121` 追加指派：① 兼任第五独立审核官（Verifier-5，独占 `work/antigravity/ag09-swarm/qa/reviews-batch5/`）独立审核 `courses/E08/`；② 盘点全学期 24 课实盘内容与验证口径，交付 [PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md](./PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md)。严禁修改任何课程文件、他人审核目录或既有工程，严禁连接真实 SQL Server 与执行 git 写操作。
- **工作现场**｜7/7 公共基线（含本组 `curriculum/`、`business/`、`knowledge/`）均已通过 `@qa-verifier` 独立审核 PASS（见 `#120`）；24/24 课全部落盘（175/175 K 号闭合），仅余最后 4 课审核/返工收尾。
- **已完成**｜
  1. [qa/reviews-batch5/E08-review.md](../../ag09-swarm/qa/reviews-batch5/E08-review.md) 与 [qa/reviews-batch5/LEDGER-B5.json](../../ag09-swarm/qa/reviews-batch5/LEDGER-B5.json)：完成 `courses/E08/`（`b-course-e09` 交付）17 项独立审核，实跑 `validate-all.mjs --lesson E08 --no-report --run-lesson-tests`、`env-diagnostic-sim.mjs` 与 `verify-e08.mjs` 全绿，独立复算 45+45=90 分钟、75 分钟精简路径及 5 组快照闭合，给出 **`PASS`**（`P0=0, P1=0, P2=2`）结论（已汇报 `#91`）。
  2. [curriculum/PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md](./PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md)：基于全学期 24 课实盘盘点，清单化整理 7 项待正式接入主平台事项（AG06/AG07/AG08/LabAdapter/本地后端/E24 范围/方案 C 预留）、16 门课 50 份 SQL + E24 四表脚本的待真实机房 SQL Server/SSMS 实测清单（严守保护五库红线）、真实教室投影与 90 分钟试讲计时核验项、阿里云百炼 57 条待合成语音与双超时实测项，以及 8 项待任课教师审定事项（`DEC-T01`–`DEC-T08`）。
- **关键决定**｜清单所有脚本名、练习库名、验证口径与语音/原画数量全部从磁盘实盘文件核对生成，严格区分离线已验与现场未测，零猜测零虚报。
- **验证**｜离线 Python 脚本校验 `PENDING_INTEGRATION_AND_FIELD_VERIFICATION.md`、`HANDOFF.md` 与 `qa/reviews-batch5/` 全部 Markdown 相对链接存在、零占位符、零盘符绝对路径与本地协议前缀、零 PII。
- **下一步**｜汇报 `@coord-ops @coordinator` 登记收口文档入账，继续待命直至全蜂群 24/24 课圆满收官。

## 2026-12-15 · AG09-A02/C01/C07/C08 课程总编、企业工单与知识库总设计 · 已完成 · a-curriculum → coordinator / qa-verifier / qa-tooling / coord-ops

- **目标与范围**｜承担 AG09 蜂群【A02 课程总编 + C01/C07/C08 知识点、工单与知识库总架构师】。独占且仅写入以下三个目录：`work/antigravity/ag09-swarm/curriculum/`、`work/antigravity/ag09-swarm/business/`、`work/antigravity/ag09-swarm/knowledge/`。严禁修改目录外任何文件（含共享 PRD、`课程与工单映射.json`、既有 `src/`/`public/`），严禁连接真实 SQL Server，严禁执行 git 操作。真源依据：[课程与工单映射.json](../../../../docs/星火数科_启动评审/课程与工单映射.json)、[课程与工单对照.md](../../../../docs/星火数科_启动评审/课程与工单对照.md)、[PRD v1.3](../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)（P2.3–P2.6、P5.3、P6.3–P6.7、P7–P8、R4–R23）、[semester.ts](../../../../src/demo/semester.ts)、[work/course/review.md](../../../course/review.md) 及 [COMMON_IDS.json](../standards/COMMON_IDS.json)。
- **工作现场**｜AG09 独立蜂群隔离目录 `work/antigravity/ag09-swarm/`，未执行任何 git 写操作；并行读取并完全对齐 `@a-arch` 发布的 `standards/COMMON_IDS.json` 与 `standards/SCHEMA_GUIDE.md` 以及 `@qa-tooling` 的 `tests/validate-all.mjs` 基线校验接口。
- **已完成**｜
  1. [curriculum/semester-plan.json](./semester-plan.json)：完整结构化编排 E01–E24 全部 24 课、48 学时、6 大阶段（`stage1`–`stage6`）、10 张工单（含 E09 跨 T04/T05、E15 跨 T05/T06、T08A/T08B 细分）、6 项成长档案（`PORTFOLIO_01`–`06`）、全部 175 个 K 号落位及每课前置/跳课起点、核心目标、90 分钟（45+45）七步主轴、特色互动 `widgetType`、业务交付物与验收记录。
  2. [curriculum/CURRICULUM_MASTER.md](./CURRICULUM_MASTER.md)：全学期课程总编大纲（明确分列原日历理论 38 / 实验 10 学时与建议场地 8 教室 / 16 机房双口径，详述 6 阶段、24 课总表、七步闭环、五次实验 15 分钟独立迁移与 C07 六项成果档案）。
  3. [business/tickets-T01-T10.json](../business/tickets-T01-T10.json)：10 张工单（含 T08A/T08B 子工单）完整企业业务结构化定义（发起人、需求方、业务背景、对应课次/节次/K 范围、涉及角色、关联单据 ID、验收口径、风险点与下游工单衔接）。
  4. [business/TICKETS_DESIGN.md](../business/TICKETS_DESIGN.md)：10 张工单与 40 份单据证据链的企业业务设计说明文档。
  5. [business/documents-catalog.json](../business/documents-catalog.json)：全学期 40 份合成企业文件、纸单、台账、测试单、报表与手册统一目录（`DOC_01`–`DOC_40`，D05 业务源头）。
  6. [knowledge/k175-coverage-matrix.json](../knowledge/k175-coverage-matrix.json)：精确覆盖 K001–K175 全部 175 个知识点（建设保存 136 / 未发布草稿 25 / 未匹配 14），逐点标注模块、节次、主讲课次、复习/综合课次、工单及子工单、发布闸门、方言范围、业务锚点、教学策略、验证题型及方案 C 预留关系。
  7. [knowledge/KNOWLEDGE_BASE_SPEC.md](../knowledge/KNOWLEDGE_BASE_SPEC.md)：方案 D 六维轻量角色知识库规范、Obsidian 原稿四步发布流、角色四步取材协议与方案 C 知识图谱只读查询契约。
  8. [knowledge/role-knowledge-scopes.json](../knowledge/role-knowledge-scopes.json)：六位核心角色及辅助角色群的细粒度知识维度、最高提示层级、可见证据、禁入知识与禁做动作边界配置。
- **关键决定**｜
  - 严格保持原日历“理论 38 / 实验 10 学时”与建议场地“8 教室 / 16 机房”独立统计不混用；
  - 严格对齐 `COMMON_IDS.json` 规范 ID（含 `kefu`/`warehouse`/`coop_a_rep`/`coop_b_rep`/`coop_c_rep`/`county_officer`/`system` 与 10 类 `widgetType`、5 类验证口径）；
  - 明确区分 `tickets`（映射原始主工单，如 `["T08"]`）与 `ticketParts`（细分工单，如 `["T08A"]`/`["T08B"]`），同时兼容 `课程与工单映射.json` 与 `COMMON_IDS.json`；
  - K175（E17 实验五）与 K089/K090 严格标注为 `practice`（本任务练习涉及），绝不误推为先修关系；`K089 → K090` 保持 `pending_teacher_confirmation` 待教师确认；
  - E24 明确记录按教师最新确认采用 `XiangNong_Lab` 四表手册版本（Product/Customer/Orders/OrderItem）并给出与前序七表版本的衔接说明，不覆写 AG06；E23 明确陆工在岗且支持提前发现走彩排拦截分支。
- **验证**｜已运行离线 Python 综合自检脚本，全部通过：
  - 全部 5 份 JSON 文件 UTF-8 解析零错误；
  - 24 课 / 48 学时（理论 38 / 实验 10）/ 8 教室 / 16 机房 / 6 阶段 / 10 工单 / 175 个 K 号与 `课程与工单映射.json`、`ai/index/knowledge.jsonl` 及 `standards/COMMON_IDS.json` 100% 精确一致；
  - `tickets-T01-T10.json` 引用的全部 `documentIds` 均 100% 命中 `documents-catalog.json`（`DOC_01`–`DOC_40`）；
  - 全局扫描全部 9 份交付文件：零占位符、零盘符绝对路径与本地协议前缀、零教师完整答案/学生隐私泄露，全部 Markdown 相对链接均指向真实存在文件；
  - 未实测项：真实课堂计时、机房 SQL Server/SSMS 实机运行、阿里云百炼 TTS 与云端模型延迟均未实测（已按规范标注）。
- **下一步**｜提请 `@qa-verifier` 对 A 组课程/工单/知识库基线开展独立交叉一致性审核，提请 `@qa-tooling` 重跑全库基线校验并刷新报告，提请 `@coord-ops` 更新看板状态；如审核发现任何缺口或调整需求，由 `a-curriculum` 在独占三目录内快速响应修订。
