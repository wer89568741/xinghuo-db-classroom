# AG09 标准组交接记录（`standards/`）

## 2026-12-15 16:08 · AG09-A01/A06 统一课程标准、课堂交互与平台解耦规范 · 已完成 · a-arch → qa-verifier / coordinator

- **目标与范围**｜按看板 #3 指派，作为 A01 项目架构师与 A06 教学交互与教师控制设计师，分两阶段交付 AG09 公共技术标准与接口规范。独占写入范围：`work/antigravity/ag09-swarm/standards/`；严禁触碰仓库其他路径、不连真实 SQL Server、不执行 git 操作。
- **工作现场**｜位于仓库根目录（按 #17 基线登记为 `main 68dc696`，本任务未执行 git 操作）。参考源：`docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md`（P1/P2/P5/P6/P7/P8/P9/P10）、`docs/星火数科_启动评审/课程与工单映射.json`、`work/antigravity/ag06/全项目开发方向-虚拟办公电脑.md`、`public/e24/{course,platform,sql-lab}.js`、`src/demo/semester.ts`、`src/lesson/course.ts`、`work/ux/review.md`、`ai/BRIEF.md`。
- **已完成**｜全部 5 项标准交付物均已落盘（均为 UTF-8 中文与相对路径，独立纸面与脚本校验通过，未合入主程序）：
  1. [COMMON_IDS.json](./COMMON_IDS.json)（阶段一，已通过 #18 同步全群）：全学期统一规范 ID 词典，涵盖 6 核心 + 7 辅助角色、合作社 `COOP_A/B/C`、商品 `P1..Pn`、客户 `C1..Cn/C999`、工单 `T01–T10`（含 `T08A/T08B`）、6 阶段 `stage1–stage6`、四条主线、24 课 `E01–E24` 精确映射与全量 `K001–K175` 词典、事件命名正则、5 类验证口径、10 类证据类型、10 类交互 `widgetType` 与相对路径红线。
  2. [course-schema.json](./course-schema.json)（阶段一）：JSON Schema Draft 2020-12，定义单课 10 份核心 JSON（`lesson/objectives/timeline/story/dialogue/mail/im/events/interactions/acceptance`）校验约束及 19 项必备包目录/文件清单。
  3. [SCHEMA_GUIDE.md](./SCHEMA_GUIDE.md)（阶段一）：面向 B 组课程制作、`preview/` 与 `qa-tooling` 的实施手册、8 条校验红线、10 类 `interactions.json` 的 `preview/widgets.js` 消费契约与最小完整示例。
  4. [INTERACTION_TEACHER_SPEC.md](./INTERACTION_TEACHER_SPEC.md)（阶段二）：方案 B 半开放式智能课堂交互规范、七步教学闭环与“不强迫犯错”机制、教师最高控场快捷键（`F7` 安静 / `F8` 暂停 / 任意跳课 / 上一步 / 重做 / 回办公室）、请求纪元与过期消息丢弃、三级提示阶梯、断网降级矩阵及“仅阿里云百炼云端 TTS”红线。
  5. [PLATFORM_INTEGRATION.md](./PLATFORM_INTEGRATION.md)（阶段二）：四层解耦架构，完整约定课程内容包与 AG06 虚拟办公电脑/网页 SSMS（对齐 `Course24/Platform24/LabAdapter`）、AG07 动态办公室、AG08 过肩推镜转场、知识库 D / 图谱 C 预留接口、三域快照 `v4` 与未来学校服务器多学科部署路径，以及数据库五库保护红线。
- **关键决定**｜
  - `COMMON_IDS.json` 的 24 课与 175 个 K 号直接由 `课程与工单映射.json` 提取生成，确保与官方映射零偏差；E17 的 `K089/K090` 记入 `reviewKnowledgePoints`，防止误推导为 `K175` 先修。
  - `course-schema.json` 对核心结构、ID 枚举、90 分钟（45+45）、`interruptible/expirePolicy`、`requiresTeacherConfirm` 及师生隔离做硬约束，同时通过 `config` 和 `additionalProperties: true` 保留 24 课差异化扩展空间。
  - 严格对齐 E24 `XiangNong_Lab` 四表手册版本（`Product/Customer/Orders/OrderItem`）边界，仅作接口适配不覆写 AG06。
- **验证**｜已运行离线 Python 脚本检查 `standards/` 下全部文件的 UTF-8 编码、JSON 解析、24 课与 175 唯一 K 号闭合性、Markdown 相对链接存在性、零绝对路径与零占位符扫描（全部通过）。注：正式平台联调、百炼语音延迟与机房 SQL Server 实测均属未实测项，留待后续集成与机房验证阶段。
- **下一步**｜请 `@qa-verifier` 依据本目录全部 5 份规范文档与其余 A 组产出做交叉一致性审核（`qa/reviews/A-group-baseline-review.md`）；若审核发现字段或口径需微调，我随时响应修订。接手检查先打开 [SCHEMA_GUIDE.md](./SCHEMA_GUIDE.md) 与 [COMMON_IDS.json](./COMMON_IDS.json)。
