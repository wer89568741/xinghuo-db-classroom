# 星火数科数据库篇（AG09）· 待正式接入与真实环境现场验证总清单

> **文档角色**：AG09 课程总编（`a-curriculum`）收口汇总清单  
> **覆盖范围**：全学期 24 次课（`E01–E24`）、7 项公共基线、50 份课内 T-SQL 脚本 + E24 既有 AG06 四表脚本、80 条配音规划与 8 张专属原画  
> **核心纪律**：本清单严格区分**已完成离线静态/沙盒验证**与**尚未实测必须补验的现场项目**，绝不把离线模拟或 SQLite 沙盒计算冒充真实 SQL Server、机房、教室投影或云端语音实测结论。  
> **关联基线**：[全学期课程总编大纲](./CURRICULUM_MASTER.md) · [semester-plan.json](./semester-plan.json) · [平台集成指南](../standards/PLATFORM_INTEGRATION.md) · [语音规划](../audio/VOICE_SCRIPT_PLAN.md) · [知识库规范](../knowledge/KNOWLEDGE_BASE_SPEC.md) · [全库自动校验报告](../reports/VALIDATION_SUMMARY.md)

---

## 1. 总览：已完成离线基线 vs 待现场与正式集成边界

| 类别 | AG09 当前已完成（离线可复现） | 尚待正式集成 / 真实环境现场验证（本清单重点） | 严守红线 |
| --- | --- | --- | --- |
| **课程内容包与预览器** | 24/24 课（19 项齐备）、175/175 K 号闭合、`preview/` v1.1 与 `smoke-preview.mjs` 101/101 全绿 | 正式接入 AG06 虚拟办公电脑、AG07 动态办公室、AG08 过肩转场与教师机本地 Fastify/SQLite 后端 | AG09 不覆写 `src/`、`public/`、`work/antigravity/ag06/`、`ag07`、`ag08` |
| **数据库与 T-SQL 实验** | 50 份课内 SQL 完成【静态语法核对】+ 部分离线 SQLite【沙盒实算】+ 算法/诊断【教学模拟】 | **16 门课（E01、E08–E10、E12、E14–E24）**需在目标机房真实 SQL Server / SSMS 中实测 | **绝对禁止**触碰本机保护五库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`） |
| **课堂大屏与 90 分钟试讲** | 24 课 `45+45=90` 分钟、缓冲、精简与断网流程均已结构化闭合 | 真实教室投影后排字号可读性、90 分钟实讲计时、F7/F8/跳课/断网切换实测 | 不以纸面预算代替真实课堂计时与后排辨认度 |
| **阿里云百炼语音与 AI 点评** | 规划 80 条固定台词（复用 E24 既有 23 条 WAV）、口语转写规范与三档降级策略 | 其余 57 条百炼云端试听合成、技术词读法听审、地域/配额/费用及 3s 文本 / 2s 首音超时实测 | **严禁**教师机部署本地 TTS；仅发送脱敏朗读稿，严禁传原始 SQL/学生隐私 |
| **教学知识与业务口径** | K001–K175 盘点（136 建设保存 / 25 未发布草稿 / 14 未匹配）与方案 D/C 协议定稿 | 教师审核发布授权、K171–K175 题面定稿、`K089→K090` 先修确认、E09 真实文件导入、E20 尾差归属 | 教师完整答案与学生真实隐私永久隔离，不进模型上下文或 `student/` |

---

## 2. 待正式接入主平台事项（AG09 独立资产 → 正式运行环境）

以下集成任务需在后续独立集成迭代中按 [PLATFORM_INTEGRATION.md](../standards/PLATFORM_INTEGRATION.md) 分步合入，**本轮 AG09 不直接修改仓库既有主程序**：

| 编号 | 接入目标模块 | AG09 输入源（只读消费） | 需完成的接入动作 | 集成通过判据 |
| --- | --- | --- | --- | --- |
| **INT-01** | **AG06 虚拟办公电脑与课程装载器** | `courses/E01..E24/*.json`、`standards/COMMON_IDS.json`、`curriculum/semester-plan.json` | 编写 `CourseSpec` 适配器，将 AG09 标准化课程包映射至 `Platform24.apps`（星火邮箱、星火 IM、值班手册、工作台、后台预览），保留 `public/e24/` 既有四表程序不被覆写。 | 24 课均可从主平台直达打开，邮箱/IM/手册/验收视图零报错，E24 既有行为无回归。 |
| **INT-02** | **AG07 动态办公室同步接口** | `story.json`、`events.json`、`art/ASSET_INVENTORY.json` | 对接 `OfficeSyncPayload`：按选角同步 A/B 桌归属、按课次切换周明来访状态、**锁定 E24 陆工空座（`absent_vacation`，重置也不回座）**、点击工单/进电脑毫秒级打断 Q 版摸鱼/咖啡/洗手间动作。 | 连续跳课 24 课与反复切角零穿模、零重影、零回错座位（对齐 PRD R8）。 |
| **INT-03** | **AG08 过肩推镜与 WebAudio 拟音** | `animation/openings-24.json`、`art/generated/*.png`（8 张原画） | 接入 `TransitionRequest`（约 1 秒推镜、连续点击防重入、降动效 0.15 秒淡入、壁纸连续）与离线程序化拟音，并与教师静音/F7 全局联动。 | 光标与输入焦点交接清晰，返回办公室不丢未提交草稿与步骤（对齐 PRD R3）。 |
| **INT-04** | **执行适配器 `LabAdapter` 与五类口径角标** | `courses/E##/lab/*`、`database/schema-evolution.json`、`database/sql-anti-patterns.json` | 将 `sqlite_sandbox`（Web Worker + sql.js，显式开启 `PRAGMA foreign_keys = ON`）与 `classroom_workshop` 挂载至统一执行回执 `EvidenceReceipt`，强制透出五类验证口径与 `runEpoch`。 | 改稿后旧结果自动标“上次运行”；重跑/切课/回退立即作废旧提示与旧语音（对齐 PRD R11/R12）。 |
| **INT-05** | **教师机本地轻量后端与三域存档** | `knowledge/role-knowledge-scopes.json`、`knowledge/k175-coverage-matrix.json` | 本地 Node.js/Fastify（仅监听 `127.0.0.1`）加载审核发布版课程包；平台 SQLite 按 `courseId + classCode + version` 物理隔离班级记忆，与教学沙盒完全分库；密钥仅存本机环境变量不落盘进课程包。 | 跨班切换不串记忆、实验副本复位不删班级档案、断外网存档正常（对齐 PRD R14/R15）。 |
| **INT-06** | **E24 已有工具范围专项衔接（2026-12-15 PRD 确认）** | `courses/E24/`、`business/documents-catalog.json`（`DOC_37`–`DOC_40`） | 按 PRD P1.3 确认范围优先完善 E24 星火邮箱（任务/附件/交接回信）与值班手册（步骤/演练恢复/卡点记录），湘农鲜达保留现有功能，商家后台扩展与顾客端商城留待后续评估。 | E24 四表 `XiangNong_Lab` 口径与 AG06 实训入口一致，同事独立接手流程闭环。 |
| **INT-07** | **未来多学科与学校服务器多班预留** | `standards/PLATFORM_INTEGRATION.md` 第 5–6 节、`knowledge/KNOWLEDGE_BASE_SPEC.md` | 核验课程包注册表与方案 C 知识图谱只读查询接口（仅传 `courseId/version/targetId/visibilityScope`，不传学生身份/班级记忆/原始 SQL）。 | 无图谱服务时 24 课零报错运行；替换课程包无需改动平台外壳。 |

---

## 3. 待真实机房 SQL Server / SSMS 实测清单（共 16 门课 · 50 份课内脚本 + E24 既有四表脚本）

> **机房实测安全铁律**：所有实机验证必须在**机房独立学生练习实例/个人临时练习库**执行，严禁连接或触碰本机任何受保护业务/演练库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`），严禁使用 `sa` 账户做日常演练，实测记录必须附 SQL Server 主次版本号（如 2012/2019/2022）、SSMS 版本、认证模式与脱敏截图。

| 课次 | 工单 | 目标练习库名（隔离） | 待实测脚本（相对 `courses/E##/lab/`） | 重点核验的 SQL Server 专有行为与风险点 |
| --- | --- | --- | --- | --- |
| **E01** | T01 | 个人只读连接测试 | `04-first-connection-check.sql` | 实机 SSMS 首次连接辨认 `@@SERVERNAME`、版本号与当前库，验证低权限账户只读执行无报错。 |
| **E08** | T04 | `XiangNong_Try` | `01-环境身份四项核对.sql`、`02-连错库与跨架构反例诊断.sql` | 核对默认/命名实例、四大系统库只读辨识；**特别核验低权限学生账户执行 `sys.dm_exec_connections` 是否触发 297 权限错**（必要时切换 `CONNECTIONPROPERTY` 备选句）。 |
| **E09** | T04、T05 | `XiangNong_E09_Guarded` | `01-无约束反例.sql`、`02-加约束建表.sql`、`03-五组边界验证.sql`、`04-错误反例与恢复.sql` | 实测 SQL Server 547 号 `CHECK`/`FOREIGN KEY` 原始中文报错文本（`-5/0/8` 与 `C999/C1`）及计算列回查，并与课堂沙盒结果交叉对照。 |
| **E10** ★ | T04 | `Personal_Stage3_Trial` | `00`–`04` 共 5 份脚本 | 实测新空库首跑（可移植性）、同库幂等再跑（不丢 `P1=5` 且 `ALTER TABLE` 后 `GO` 编译隔离）、同伴互换脚本复跑耗时与末尾 15 分钟 `OrderItem` 迁移。 |
| **E12** ★ | T05 | `XiangNong_Stage4_PriceSandbox` | `01`–`03` 共 3 份脚本 | 实测显式事务 `ROLLBACK` 复原误改 3 行、`@@ROWCOUNT` 校验（3 行 vs 1 行）及 `SET NOCOUNT OFF` 提示展示。 |
| **E14** | T03 | `XiangNong_Stage4_E14Lab` | `01-七表定稿与回连校验.sql` | 实测完整七表 DDL 创建顺序、主外键与旧单自然连接无损回拼（`O1401=149` vs 现价 `157`）。 |
| **E15** | T05、T06 | `XiangNong_Stage5_QueryLab` | `01`–`03` 共 3 份脚本 | 实测 SQL Server 专属 `TOP (N)`、`TOP ... WITH TIES`、`SELECT ... INTO #Temp` 与中文排序规则（`Chinese_PRC_CI_AS`）。 |
| **E16** ★ | T05 | `XiangNong_Stage5_E16Lab` | `01`–`02` 共 2 份脚本 | 实测 `WHERE` vs `HAVING` 报错与分组核对，核验机房学生 90 分钟独立编写进度。 |
| **E17** ★ | T06 | `XiangNong_Stage5_E17` | `01`–`05` 共 5 份脚本 | 实测 `ISNULL`/`COALESCE`、左外连接 `ON` vs `WHERE` 陷阱、子查询等价写法，核验 `100/200/0` 与 `150` vs `100` 精度（避免整数除法偏差）。 |
| **E18** | T07 | `XiangNong_Stage5_V3` | `01-七表样本与运营视图.sql`、`02-索引创建与失效改写.sql` | 实测聚合/多表视图更新报错码、`SET STATISTICS IO ON` 真实逻辑读、SSMS 图形化实际执行计划（`Index Seek` vs `Table/Index Scan`）与列上函数导致索引失效。 |
| **E19** | T07 | `XiangNong_Stage5_Settlement` | `01`–`03` 共 3 份脚本 | 实测 SQL Server 游标五步（`DECLARE/OPEN/FETCH/CLOSE/DEALLOCATE`）、`@@FETCH_STATUS` 循环终止及游标与集合查询的真机开销对照（SQLite 不支持游标）。 |
| **E20** | T08A | `XiangNong_Stage5_Lab` | `01`–`04` 共 4 份脚本 | 实测 SQL Server 整数除法截断（`30/100=0`）、`DECIMAL(10,2)` vs `FLOAT` 精度、`SET` 与 `SELECT` 多行/空行赋值差异及字符截断报错（8152/2628）。 |
| **E21** | T08A | `XiangNong_Stage5_Lab` | `01`–`04` 共 4 份脚本 | **必须真机实测**：SSMS `GO` 批分隔符触发 137 号未声明变量报错、`IF` 缺 `BEGIN...END`、`CASE` 边界等号及标量/内联表值/多语句表值三种自定义函数。 |
| **E22** | T08B | `XiangNong_Stage5_E22Lab` | `01`–`05` 共 5 份脚本 | **必须真机实测**：带 `OUTPUT` 存储过程、`AFTER INSERT` 语句级触发器在多行 `INSERT` 下 `inserted` 逻辑表行为、双重扣库存复现修复及 `DDL` 防删表触发器。 |
| **E23** | T09 | `XiangNong_Stage5_E23Lab` | `01`–`05` 共 5 份脚本 | **必须真机双会话实测**：SSMS 开两个独立查询窗口复现先读后扣超卖、条件扣减 `WHERE stock >= @qty` + `@@ROWCOUNT` 仅成一单、四种隔离级别阻塞行为与反序加锁 1205 死锁。 |
| **E24** | T10 | `XiangNong_Lab`（四表手册版，独立演练） | 沿用 AG06 既有 `public/e24/lab/00`–`08`（AG09 零覆写） | **需先确认机房学生账户备份/还原权限**：实测完整(`NORECOVERY`)→差异(`NORECOVERY`)→日志(`RECOVERY`/`STOPAT`) 还原链、分离附加及 `GRANT/REVOKE/DENY`（`DENY` 优先）多身份最小权限；无权限时切至 AG06 既有降级演示路径。 |

> **注**：其余 8 门课（`E02`、`E03`、`E04`、`E05`、`E06`、`E07`、`E11`、`E13`）均为概念建模、关系代数/演算或规范化推演课，已在离线沙盒/教学模拟中完成算术闭环（其中 `E13` 含 1 份只读范式对照脚本，属静态核对/教学模拟），不强制依赖机房 SQL Server 实例。

---

## 4. 待真实教室大屏投影与 90 分钟试讲现场核验清单

1. **后排可读性与大屏排版走查（教室投影实测）**：
   - 在目标教室最后一排实测 `preview/` 与未来主程序在 1080p/720p 投影下的可读性，重点核对：E09 负号 `−5`、数字 `0`、`C999` 与原始错误行；E08 SSMS 底部状态栏（`master` vs `XiangNong_Try`）；E17 三社金额 `100/200/0` 与双分母；E23 双会话窗口并排对比。
   - 核验 8 张 `1344×756` 原创关键帧（`art/generated/*.png`）在大屏强光/偏色投影下的对比度及底部 20% 字幕安全区遮挡情况。
2. **90 分钟（45+45）节奏与精简路径实讲计时**：
   - 优先选取 5 门重点/代表课（`E01`、`E09`、`E10`、`E17`、`E23`）及 `E24` 进行真实试讲计时，记录学生预测讨论、动手操作、同伴互测（E04/E10/E24）与末尾 15 分钟独立迁移的实际耗时。
   - 验证每课 `behindSchedulePlan`（节省 10–15 分钟）能否在进度滞后时完整保住“预测→回查→业务解释”核心闭环。
3. **教师控场与极端断网现场演练（PRD R6 / R12 / R13）**：
   - 物理拔网线/禁用网卡验证：离线启动 `preview/启动预览.cmd`、完整走完 24 课开场、邮箱、IM、10 类互动组件、字幕与预写分级提示，确认无外部 CDN/字体阻塞且无本地语音推理进程。
   - 分别在文本生成中、语音合成中、音频播放中连续触发 `F8 暂停`、`F7 静音`、`切课`、`重跑` 与 `回办公室`，确认毫秒级停播、迟到回复被静默丢弃、返回电脑不丢草稿。
4. **思政与教学实效闭环校验（PRD R5 / R7）**：
   - 试讲现场隐去角色总结台词后追问学生，核验学生能否脱离口号独立说出“受影响者 + 可定位数据 + 可复核补救动作”。
   - 核验五次课内实验（E04/E10/E12/E16/E17）学生个人迁移题的独立完成度，避免仅凭同伴通过或大屏示范代替个人理解。

---

## 5. 待阿里云百炼语音与文本模型人工听审及配额实测清单

1. **百炼模型、地域与音色实机核验（PRD P8）**：
   - 在正式开发接入前，于阿里云百炼核实目标地域（规划 `cn-beijing`）中 `qwen-audio-3.1-tts-flash` 模型及 7 位角色预设音色（许岚 `xuyuyuan_v3.1`、陆沉 `longcheng_v3.1`、苏瑾 `yezhiqing_v3.1`、唐悦 `xuxiaoqiao_v3.1`、陈一航 `anmingyuan_v3.1`、周明 `longze_v3.1`、客服小林 `yuxiaoyun_v3.1`）的可用性、实际单价与并发配额。
2. **57 条新增固定台词分批合成与人工听审**：
   - E24 既有 23 条 WAV 已就绪复用；其余 57 条按 [voice-manifest.json](../audio/voice-manifest.json) 分批（批次 A 重点 5 集 25 条 → 批次 B 普通 6 集 18 条 → 批次 C 日常 13 集 14 条）试听生成。
   - **重点听审项**：负号（`负五箱` 不吞“负”字）、零值、编号逐位读法（`C 九九九`、`P 一`）、表名与错误码、以及选角互换后陈/唐声线绝不互换。
3. **联网点评模型与双超时阈值实测**：
   - 对比 OpenAI / DeepSeek 候选模型在 4 类典型追问（E09 负库存/C999、E17 左连接漏社、E21 GO 作用域、E23 并发超卖）下的首字延迟、准确率、是否越界吐出完整参考解以及对学生草稿中提示词注入的抵抗力。
   - 实测并校准 PRD 建议的两项等待上限：**文本点评超 3 秒回退预写提示**、**字幕上屏后首段百炼音频超 2 秒跳过本句语音**，并记录按课次用量上限触发后的优雅降级表现。

---

## 6. 待任课教师审定与拍板的教学、知识及业务事项

| 编号 | 待任课教师决定事项 | 关联位置 | 决策影响与当前默认兜底 |
| --- | --- | --- | --- |
| **DEC-T01** | **14 个未匹配 K 点（尤其 K171–K175 五次实验综合任务）题面与片段审核** | [k175-coverage-matrix.json](../knowledge/k175-coverage-matrix.json) | 审核通过前不进入自由知识检索，课堂先用 AG09 已核验的预写题面与任务书。 |
| **DEC-T02** | **25 份“未发布草稿”与 136 份“建设保存”原卡课堂公开授权** | [KNOWLEDGE_BASE_SPEC.md](../knowledge/KNOWLEDGE_BASE_SPEC.md) | 本地卡名状态不等于发布授权；未获教师明确发布前，AI 角色严禁引用草稿原件。 |
| **DEC-T03** | **方案 C 先修关系 `K089 → K090` 显式确认** | `k175-coverage-matrix.json`、`src/lesson/materials.ts` | 当前标为 `pending_teacher_confirmation`；经教师确认后方在 K090 回查先修时返回 K089，且永不将 K175 共现推导为先修。 |
| **DEC-T04** | **E09 仓库真实批量导入文件样例与验证范围** | `courses/E09/`、`business/tickets-T01-T10.json` | 当前严格限定为 UPDATE 语句模拟写入，真实 CSV/Excel 文件导入流程与报错样例待教师核定后补测。 |
| **DEC-T05** | **E20 货币分摊 0.01 元尾差归属与正式状态/跨月退款规则** | `courses/E20/`、`courses/E21/`、`database/schema-evolution.json` | 当前保留“提请业务方（许岚）确认”教学闭环，正式数据字典定稿前由任课教师核定是否采用尾差归末项或平台承担。 |
| **DEC-T06** | **E09 提示层级统一口径最终确认** | `work/course/review.md`、`knowledge/role-knowledge-scopes.json` | 已按 PRD P6.6/P7.3 统一为“L1 现象 → L2 关键词 → L3 局部线索”（取代旧双课脚本把关键词放第三级），待教师试讲确认是否需延迟关键词。 |
| **DEC-T07** | **E24 机房备份/还原权限预检与完整期末答辩排期** | `courses/E24/`、`curriculum/CURRICULUM_MASTER.md` | 课前需确认机房学生账户是否具备 `BACKUP/RESTORE` 及创建登录名权限；若受限启用 AG06 既有模拟/只读降级路径；完整期末答辩另择时间。 |
| **DEC-T08** | **8 张专属原创关键帧终审与后续立绘/漫剧投入评估** | `art/GENERATED_LOG.json`、`art/ART_STYLE_BIBLE.md` | 8 张原创图已通过美术总监实图验收，待任课教师从真实课堂投影观感终审，并评估后续正式开发阶段是否扩展更多集数配音与镜头。 |
