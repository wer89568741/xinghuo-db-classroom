# E23《事务与并发控制（最后一箱冰糖橙）》课程包交接

## 2026-12-15 16:18 · E23 课程包全量研发（T09 / K139–K143） · 待审核 · b-course-e23 → qa-verifier / coord-ops / coordinator

- **目标与范围**｜完成 AG09 蜂群 B 组并行课程第一站 E23《事务与并发控制》（课题：《最后一箱冰糖橙》，工单 T09，知识点 `K139`–`K143`，机房 90 分钟 = 45+45 两节，四条主线正式汇合）。唯一写入范围为 `work/antigravity/ag09-swarm/courses/E23/`；未触碰任何仓库原有代码、未修改 `work/courseware/事务并发与隔离级别.html`、未连接真实 SQL Server、未执行任何 git 操作。
- **工作现场**｜工作目录为仓库根目录，对齐基线为 `standards/COMMON_IDS.json`、`standards/course-schema.json`、`standards/SCHEMA_GUIDE.md`、`database/schema-evolution.json`、`qa/automation/ACCEPTANCE_CRITERIA.md` 以及 PRD v1.3（P2.1、P2.4 E23、P2.5、R22）。
- **已完成**｜在 `courses/E23/` 下完整交付 26 个真实非空文件（满足 19 项必备结构）：
  - 10 份核心 JSON：[lesson.json](lesson.json)、[objectives.json](objectives.json)、[timeline.json](timeline.json)、[story.json](story.json)、[dialogue.json](dialogue.json)、[mail.json](mail.json)、[im.json](im.json)、[events.json](events.json)、[interactions.json](interactions.json)、[acceptance.json](acceptance.json)。
  - 4 份核心 Markdown：[handbook.md](handbook.md)、[teaching-plan.md](teaching-plan.md)、[teacher-runbook.md](teacher-runbook.md)（教师专用，已与学生包严格隔离）、[animation-storyboard.md](animation-storyboard.md)。
  - `lab/` 实验脚本与离线复核（6 份）：[01-初始化七表并发起点.sql](lab/01-初始化七表并发起点.sql)、[02-双会话丢失修改复现.sql](lab/02-双会话丢失修改复现.sql)、[03-条件扣减与事务修复.sql](lab/03-条件扣减与事务修复.sql)、[04-隔离级别对照演练.sql](lab/04-隔离级别对照演练.sql)、[05-死锁双会话复现与修复.sql](lab/05-死锁双会话复现与修复.sql)、[verify-e23-math.mjs](lab/verify-e23-math.mjs)。
  - `student/` 学生独立资料包（3 份，零教师参考解、零隐私）：[E23-学生任务书.md](student/E23-学生任务书.md)、[E23-双会话并发实验记录单.md](student/E23-双会话并发实验记录单.md)、[E23-恢复建议与复盘汇报模板.md](student/E23-恢复建议与复盘汇报模板.md)。
  - 资产清单与自检脚本：[assets/asset-manifest.json](assets/asset-manifest.json)、[tests/verify-e23.mjs](tests/verify-e23.mjs)。
- **关键决定**｜
  1. **R22 双分支红线落地**：`story.json` 与 `events.json` 显式实现【彩排提前拦截路线（`isStudentProactiveCatch: true`）】与【直播现场发现路线】双分支；提前发现的班级在彩排副本复现并暂缓放行，绝不虚构正式线上受害顾客。
  2. **人物与主线红线**：严格遵守 **E23 陆工全程在岗协助**（“这集我值过夜班”，交班前夹入首日纸单预告“明天我真休假了”），未将 E24 休假提前；明确 `COOP_C` 山南合作社 2026-12 直播首单 `O23001` 与 E17 2026-10 月报零成交分属不同期间。
  3. **既有课件继承升级**：完整吸收 `work/courseware/事务并发与隔离级别.html` 的三套防护对比（先读后改 / 原子条件扣减 / 先锁后读 `UPDLOCK`）、四档隔离级别（库存 5、订单 4 统一样本）、独立死锁 1205 演示与微测题，标准化映射至 `interactions.json` 的 `concurrency_dual_session` 契约，供 `preview/widgets.js` 直接消费。
  4. **验证口径与保护五库隔离**：所有 `lab/*.sql` 顶部强制校验 `DB_NAME() = N'XiangNong_Stage5_E23Lab'`，全部明确标注“静态语法核对 / 沙盒实算 / 教学模拟 / 尚待机房验证”，严禁冒充 `SQL Server正式实测`。
- **验证**｜已实际运行并通过以下三项离线自动化验证（均在仓库根目录 Node.js 环境下执行，未连接任何真实 SQL Server）：
  - `node work/antigravity/ag09-swarm/courses/E23/lab/verify-e23-math.mjs` → **退出码 0（沙盒实算通过）**：复算先读后改（Stock=0/订单=2/超卖=1）、条件扣减（Stock=0/订单=1/S1=1行/S2=0行）、UPDLOCK（Stock=0/订单=1）、四档隔离级别矩阵与死锁 1205（P1=4,P2=4）/ 升序修复（P1=3,P2=3）全部闭合。
  - `node work/antigravity/ag09-swarm/courses/E23/tests/verify-e23.mjs` → **7/7 PASS，0 失败**（26 文件非空、K139–K143 精确映射、45+45=90 分钟、R22 双分支/陆工在岗/IM 事件策略、并发模型闭环、师生隔离/零占位符/零隐私/零绝对路径、全相对路径存在性）。
  - `node work/antigravity/ag09-swarm/tests/validate-all.mjs --lesson E23 --run-lesson-tests --no-report` → **`PASS [P0=0, P1=0, 时长=90分]`（WARN=0, FAIL=0）**。
  - **未实测项**：真实机房 SQL Server / SSMS 双会话锁等待、四档隔离级别阻塞、错误 `1205` 真实死锁报文、阿里云百炼 TTS 音色延迟与白板真机投屏均标记为“尚待机房验证 / 未实测”。
- **下一步**｜等待 `@qa-verifier` 独立审核与 `@qa-tooling` 全量校验刷新；如审核提出 P0/P1 修订项，立即按意见在 `courses/E23/` 内闭环修复并复跑自检；审核通过后按 `@coordinator` 派工承接下一门课程包。
