# E10《实验二 · 创建和管理数据库与表》交接记录

## 2026-12-15 16:22 +08:00 · E10《从零开始的建库生活》标准课程包交付 · 待审核 · a-db-architect → qa-verifier-2 / coord-ops / coordinator

- **目标与范围**｜独占承接 AG09 蜂群第 10 课《实验二 · 创建和管理数据库与表》（《从零开始的建库生活》，工单 T04，核心知识点 `K172`，Stage 3 三表试运行库，机房 90 分钟=45+45）。独占写入 `work/antigravity/ag09-swarm/courses/E10/`；未改动其他任何目录、未执行 git 操作、未连接任何真实 SQL Server 或触碰保护五库。来源依据：[PRD v1.3](../../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[课程与工单映射](../../../../../docs/星火数科_启动评审/课程与工单映射.json)、[T04 双课脚本](../../../../../docs/星火数科_开发前准备/02_工单04双课脚本与验收.md)、[第10次课练习库核对脚本](../../../../../docs/课堂样板/第10次课-练习库核对.sql)、[src/demo/lab.ts](../../../../../src/demo/lab.ts) 及 [course-schema.json](../../standards/course-schema.json)。
- **工作现场**｜位于 `work/antigravity/ag09-swarm/courses/E10/`；与前置 [E09](../E09/events.json) 事件无缝衔接，复用仓库定稿视觉资产（`public/e24/assets/`）。
- **已完成**｜19 项完整课程包落盘：
  - 10 份核心 JSON：[lesson.json](lesson.json)、[objectives.json](objectives.json)、[timeline.json](timeline.json)、[story.json](story.json)、[dialogue.json](dialogue.json)、[mail.json](mail.json)、[im.json](im.json)、[events.json](events.json)、[interactions.json](interactions.json)、[acceptance.json](acceptance.json)。
  - 5 份核心 Markdown：[handbook.md](handbook.md)、[teaching-plan.md](teaching-plan.md)、[teacher-runbook.md](teacher-runbook.md)、[animation-storyboard.md](animation-storyboard.md)、本交接 [HANDOFF.md](HANDOFF.md)。
  - `lab/` 5 份脚本：[00-机房环境与空库核对.sql](lab/00-机房环境与空库核对.sql)、[01-从空库建三表与合法基线.sql](lab/01-从空库建三表与合法基线.sql)、[02-保留数据增产地列与边界验算.sql](lab/02-保留数据增产地列与边界验算.sql)、[03-交换脚本反例与同库幂等复跑.sql](lab/03-交换脚本反例与同库幂等复跑.sql) 以及教师专用 [04-订单明细个人迁移参考与反例.sql](lab/04-订单明细个人迁移参考与反例.sql)。
  - `student/` 3 份独立学生材料（严格零教师参考解与零隐私）：[E10-学生实验任务书.md](student/E10-学生实验任务书.md)、[E10-异库首跑与同库复跑记录单.md](student/E10-异库首跑与同库复跑记录单.md)、[E10-实验二交接与订单明细迁移模板.md](student/E10-实验二交接与订单明细迁移模板.md)。
  - 资产清单与离线自检：[assets/asset-manifest.json](assets/asset-manifest.json)、[tests/verify-e10.mjs](tests/verify-e10.mjs)。
- **关键决定**｜① 严格维持 Stage 3 三表试运行库（`Product` / `Customer` / `Orders`，1/2/4 行，`P1` 库存 5），绝不在 E10 提前塞入七表；② 重点落实“异库首跑（可移植性）+ 同库再跑（幂等性不丢旧数据不重复写入）”双验证，禁止用 `DROP DATABASE`/`DROP TABLE` 敷衍重跑；③ 末尾 15 分钟 `OrderItem` 迁移明确区分 `Stock >= 0`（允许售罄）与 `Quantity > 0`（拒绝零箱明细），参考解严格隔离于 `teacherOnlyFiles`；④ 严格区分“沙盒实算”与“机房 SQL Server 验证”。
- **验证**｜
  1. `node work/antigravity/ag09-swarm/courses/E10/tests/verify-e10.mjs`：**8/8 PASS**（含离线 Python SQLite 内存库实算 `build` 顺序对照、`alter` 无损增列与回填、`peer` 同库幂等再跑 1/2/4 行、`-5/0/8` 与 `C999/C1` 5 组边界及 `OrderItem` 合法/零数量/`P999` 3 组迁移测试；明确标注“沙盒实算”，严禁冒充 SQL Server 正式实测）。
  2. `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E10 --run-lesson-tests --no-report`：**`PASS [P0=0, P1=0, 时长=90分]`**（Schema、K172、45+45=90 分钟、提前发现承接分支、师生隔离、零占位符、相对路径全部通过）。
  3. **未实测项**：目标机房学生机实际 SQL Server / SSMS 版本、`CREATE TABLE` 权限、同桌线下真实互换复跑计时均标“尚待机房验证”。
- **下一步**｜提审 `@qa-verifier-2` 进行 17 项独立审核，通知 `@coord-ops` 更新 E10 状态为“待审核”；若审核反馈修订项则第一时间修补并重跑自检。
