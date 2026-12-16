# A 组公共基线交叉一致性审核报告

> **审核角色**：AG09 独立质量审核总监（`qa-verifier`，覆盖 E-QA01～E-QA06）  
> **审核范围**：A 组四大公共基线目录  
> 1. `../../standards/`（`@a-arch`）—— **PASS**（2026-12-15 第 1 轮）  
> 2. `../../curriculum/`、`../../business/`、`../../knowledge/`（`@a-curriculum`）—— **PASS**（2026-12-15 第 1 轮）  
> 3. `../../story/`、`../../characters/`（`@a-story-cast`）—— **PASS**（2026-12-15 第 1 轮）  
> 4. `../../database/`（`@a-db-architect`）—— **PASS**（2026-12-15 第 1 轮）  
> **综合结论**：**`PASS`（A 组四大公共基线 4/4 全部过审，交叉一致性闭环完成）**

---

## 1. `standards/` 审核（`@a-arch` · 第 1 轮 · 结论：`PASS`）

### 1.1 磁盘实读与自动化核对证据

| 文件 | 字节数 | JSON / MD 校验 | 相对链接 | 占位符 | 盘符绝对路径 | 核查结论 |
| --- | ---: | --- | --- | --- | --- | --- |
| [COMMON_IDS.json](../../standards/COMMON_IDS.json) | 80,478 | JSON 合法 | N/A | 0 | 0（仅正则禁令含 `file://`） | PASS |
| [course-schema.json](../../standards/course-schema.json) | 39,310 | Draft 2020-12 合法 | N/A | 0 | 0（仅正则禁令含 `file://`） | PASS |
| [SCHEMA_GUIDE.md](../../standards/SCHEMA_GUIDE.md) | 12,283 | UTF-8 合法 | 0 断链 | 0 | 0 | PASS |
| [INTERACTION_TEACHER_SPEC.md](../../standards/INTERACTION_TEACHER_SPEC.md) | 12,087 | UTF-8 合法 | 0 断链 | 0 | 0 | PASS |
| [PLATFORM_INTEGRATION.md](../../standards/PLATFORM_INTEGRATION.md) | 13,621 | UTF-8 合法 | 0 断链 | 0 | 0 | PASS |
| [HANDOFF.md](../../standards/HANDOFF.md) | 4,341 | UTF-8 合法 | 0 断链 | 0 | 0 | PASS |

### 1.2 核心红线独立复核

1. **课程映射唯一真源核对**：使用独立 Python 脚本将 `COMMON_IDS.json` 与 `docs/星火数科_启动评审/课程与工单映射.json` 逐课逐 K 号比对：
   - 课次总数 = `24`（`E01`–`E24`），`episodes` 差异数 = `0`；
   - 唯一知识点总数 = `175`（`K001`–`K175`），缺失 = `0`，编造/多余 = `0`；
   - 教学日历形态 `calendarFormat` 逐课 100% 吻合（理论 38 学时 / 实验 10 学时），建议场地 `suggestedRoom` 精确为 `教室 8 / 机房 16`；
   - 跨工单与细分课次准确：`E09` 为 `["T04","T05"]`，`E15` 为 `["T05","T06"]`，`E20/E21` 为 `T08A`，`E22` 为 `T08B`；
   - `E17` 正确区分主任务 `K175` 与同课回顾 `reviewKnowledgeIds: ["K089","K090"]`，明示不误推先修关系。
2. **Schema 硬约束完备性**：
   - `timelineFile` 强制 `totalMinutes === 90`、两节各 `45` 分钟、`bufferMinutes >= 5`、`behindSchedulePlan`、`offlineFallback`、`teacherControlPoints`；
   - `storyFile` 强制两页开场（`opening.page1/page2`）、不强迫犯错标记 `isStudentProactiveCatch` 与 `mistakeAttributionFixed: true`；
   - `imFile` 强制 `interruptible: true` 与 `expirePolicy`（`dropOnLessonSwitch`、`dropOnRerun`、`dropOnReset` 全 `true`）；
   - `eventsFile` 强制 `requiresTeacherConfirm: true`、`revokeOnRollback: true` 与 `skipModeFallback`；
   - `acceptanceFile` 强制 `isolationBoundary`、`privacyAndSafetyChecks`（`syntheticDataOnly`、`noRealSqlServerRequiredForPreview`、`noSecretsOrStudentPii` 全 `true`）及五选一验证口径。
3. **关键业务与平台边界**：
   - E23 陆工在岗协助、E24 陆工休假仅电话且 AG07 锁定 `absent_vacation`；
   - E24 明确采用四表 `XiangNong_Lab` 手册版本（`Product/Customer/Orders/OrderItem`），不覆写 AG06；
   - 语音合成严格限定阿里云百炼云端 TTS，严禁本地语音推理；
   - 明确禁止连接真实 SQL Server 与保护五库（`XiangNong_Lab*`、`XN24_01`）。

### 1.3 缺陷清单（`standards/`）

- **P0**：0 项
- **P1**：0 项
- **P2（记录建议，不阻断）**：
  - `COMMON_IDS.json` 中 `episodes[].reviewKnowledgeIds` 与 `course-schema.json` 中 `lesson.json.reviewKnowledgePoints` 命名略有差异（一处 `Ids`、一处 `Points`）；`SCHEMA_GUIDE.md` 与 `course-schema.json` 口径内部一致，建议 `qa-tooling` 及后续课程按 `course-schema.json` 的 `reviewKnowledgePoints` 字段写入即可，无需返工。

---

## 2. `curriculum/` + `business/` + `knowledge/` 审核（`@a-curriculum` · `#72` · 第 1 轮 · 结论：`PASS`）

### 2.1 磁盘实读与独立核对证据

- 全部 9 份交付物（`curriculum/semester-plan.json`、`curriculum/CURRICULUM_MASTER.md`、`curriculum/HANDOFF.md`、`business/tickets-T01-T10.json`、`business/TICKETS_DESIGN.md`、`business/documents-catalog.json`、`knowledge/k175-coverage-matrix.json`、`knowledge/KNOWLEDGE_BASE_SPEC.md`、`knowledge/role-knowledge-scopes.json`）UTF-8 / JSON 合法，**0 断链、0 占位符、0 盘符绝对路径**。
- 独立 Python 核验结果：
  - `curriculum/semester-plan.json`：精确 `24` 课、`48` 学时（原日历理论 38 / 实验 10 与建议场地 8 教室 / 16 机房严格分列不混淆）、24 课 K 号与 `课程与工单映射.json` 逐课比对差异 = `0`；
  - `knowledge/k175-coverage-matrix.json`：精确覆盖 `175` 个知识点（`K001`–`K175`，缺失 `0`、多余 `0`）；精确保留原稿盘点口径（建设保存 `136` / 未发布草稿 `25` / 未匹配 `14`）；`K175` 显式将 `K089/K090/K093/K094` 标为 `relationType: "practice"`（`confirmed_practice_only`），严禁由同课共现自动推导先修关系；
  - `business/tickets-T01-T10.json`（10 工单含 `T08A/T08B`）与 `business/documents-catalog.json`（40 份合成单据 `DOC_01`–`DOC_40`）引用闭环；
  - `knowledge/KNOWLEDGE_BASE_SPEC.md` 与 `role-knowledge-scopes.json`：严守方案 D 六维轻量角色知识库与方案 C 只读查询契约（不建向量库/图库、不传学生 PII/成绩/原始 SQL/班级记忆、完整参考解隔离、仅阿里云百炼云端 TTS）。
- **缺陷清单**：P0 = 0，P1 = 0，P2 = 0。

## 3. `story/` + `characters/` 审核（`@a-story-cast` · `#42` · 第 1 轮 · 结论：`PASS`）

### 3.1 磁盘实读与独立交叉校验证据

- 全部 6 份文件（`story/timeline-master.json`、`story/STORY_TIMELINE.md`、`characters/roster.json`、`characters/CHARACTER_BIBLE.md`、`characters/ai-agent-rules.json`、`characters/AI_DIALOGUE_GUIDE.md`）UTF-8 / JSON 合法，**0 断链、0 占位符、0 盘符绝对路径**。
- 独立 Python 交叉校验结果：
  - `story/timeline-master.json`：精确覆盖 `24` 集、`35` 个事件；全部事件 ID 符合 `^EVT_E(0[1-9]|1[0-9]|2[0-4])_[A-Z0-9_]+$`（违规 = `0`）；24 集 K 号与 `课程与工单映射.json` 逐集比对差异 = `0`；24 种不相邻重复差异化剧情节奏型。
  - `characters/roster.json`：12 位角色（6 核心 + 6 辅助）ID 100% 命中 `standards/COMMON_IDS.json`（未知 ID = `0`）。
  - 核心红线全部落地：四条主线贯通、E23 陆工在岗协查与交班 / E24 陆工空椅休假仅电话、E07 严禁提前剧透 C 社真相、E22→E23 不强迫犯错双分支（R22）、双视角互换但犯错归属恒定、六条 AI 安全红线（禁止全员变成讲理论的老师、禁止代跑 SQL/改库/打分/剧透）、仅阿里云百炼云端 TTS（零本地语音推理）。
- **缺陷清单**：P0 = 0，P1 = 0，P2 = 0。

---

## 4. `database/` 审核（`@a-db-architect` · `#32` · 第 1 轮 · 结论：`PASS`）

### 4.1 磁盘实读与离线独立复算证据

- 全部 8 份文件（`schema-evolution.json`、`DATA_EVOLUTION_MASTER.md`、`synthetic-datasets.json`、`sql-anti-patterns.json`、`SQL_LAB_STANDARDS.md`、`verify_math.py`、`math-check-report.json`、`HANDOFF.md`）UTF-8 / JSON 合法，**0 断链、0 盘符绝对路径、0 占位符**（`verify_math.py` 仅在其内置禁用词正则表中列出占位词字面量）。
- 独立实跑 `python -X utf8 work/antigravity/ag09-swarm/database/verify_math.py` → **`[PASS] 7/7 offline checks passed`**，`sqlServerTouched: false`，`protectedDatabasesTouched: []`（零触碰本机真实 SQL Server 与保护五库）。
- 核心技术与口径核查：
  - 严格 6 阶段渐进演进（Stage 1–3 不塞七表、E12 独立改价副本、E14 七表定稿、**Stage 6 E24 严格坚守四表 `XiangNong_Lab` 手册版本并给七表↔四表衔接对照，绝不改回七表**）；
  - 13 大核心 SQL 反例（`AP-01`–`AP-13`）完整覆盖全学期关键技术点，清晰列明 SQL Server 官方语义 vs SQLite 沙盒差异（`PRAGMA foreign_keys`、`DECIMAL`、`GROUP BY 8120`、`COALESCE/ISNULL`、语句级 vs 行级触发器、`GO 137`、锁/死锁 `1205`、`NORECOVERY/STOPAT/229`）；
  - 五类验证口径严格区分，绝不以 SQLite 冒充 SQL Server 实测；全学期业务关键数字闭合（E09 `P1=5/-5/0/8` 与 `C999/C1`、E12 `(2,3,4)→(1,1,1)→(1,3,4)`、E17 `A100/B200/C0 → 150 vs 100`、E20 `10/3=9.99` 差 `0.01`、E22 `40/60→38/57`、E23 `1→0`、E24 四库 `3/4/155 → 4/6/152 → 5/8/148` 及 `206/185`）。
- **缺陷清单**：P0 = 0，P1 = 0，P2 = 1（交叉一致性提示：见第 5 节）。

---

## 5. A 组四项交叉一致性矩阵（终审汇总 · 4/4 `PASS`）

| 一致性维度 | `standards/` | `curriculum/business/knowledge/` | `story/` + `characters/` | `database/` | 交叉结论 |
| --- | --- | --- | --- | --- | --- |
| 24 课与 175 K 号 | 24 / 175（0 差异） | 24 / 48 学时 / 175 K（0 差异） | 24 / 175（0 差异） | 24 / 175（0 差异） | **四组 100% 对齐** |
| 角色 ID（6 核心 + 辅助） | `COMMON_IDS` 13 项 | 权限矩阵全命中 | 12 角色全命中 | 全命中 | **四组 100% 对齐** |
| E17 `K175` 与 `K089/K090` | 同课回顾，不推先修 | `practice_only`，不推先修 | 口径一致 | 口径一致 | **四组 100% 对齐** |
| E23/E24 陆工状态 | E23 在岗 / E24 休假 | E23 在岗 / E24 休假仅电话 | E23 在岗 / E24 空椅电话 | E23 在岗 / E24 休假 | **四组 100% 对齐** |
| E24 四表 `XiangNong_Lab` | 明确坚守四表 | 明确坚守四表 | 明确坚守四表 | 明确坚守四表 + 七转四对照 | **四组 100% 对齐** |
| 五类验证口径 & 百炼 TTS | 已固化 | 已固化（方案 D/C 隔离） | 已固化 | 已固化（五类口径） | **四组 100% 对齐** |
| **P2 细微口径提示** | `COOP_A/B/C` 县名用 `黔阳县/麻阳县/通道县`（`P4` 山南蜜柚） | 与 `COMMON_IDS` 一致 | 与 `COMMON_IDS` 一致 | `DATA_EVOLUTION_MASTER.md` 写 `洪江市/永顺县/安化县`（`P3` 安化黑茶），且 E02 时间戳 `09:00/09:20/09:35` vs `courses/E02` `09:10/09:15/09:18` | **不阻断（P2）**：单课内部均算术闭合；各 B 组课程优先对齐 `COMMON_IDS.json` 的合作社名与 ID，跨课统一汇总时可再归一县名/时间戳文案。 |
