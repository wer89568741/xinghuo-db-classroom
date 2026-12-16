# 星火数科数据库篇 · 平台解耦与系统集成指南 v1.0

本指南定义 AG09 标准化课程内容包（`work/antigravity/ag09-swarm/courses/E01..E24/`）与轻量预览器、正式平台（AG06 虚拟办公电脑/SSMS、AG07 动态办公室、AG08 过肩转场）以及未来多学科、学校服务器多班部署之间的清晰解耦边界与接口契约。

参考依据：[PRD v1.3](../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md) P6、P9，[全项目开发方向](../../ag06/全项目开发方向-虚拟办公电脑.md)，[E24 课程清单](../../../../public/e24/course.js)，[E24 公共平台](../../../../public/e24/platform.js)，[E24 执行适配器](../../../../public/e24/sql-lab.js)。

---

## 1. 四层解耦架构总览

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ 层 4：课程内容包层（AG09 产出，纯静态数据，零代码耦合）                    │
│ courses/E01..E24/{lesson,objectives,timeline,story,dialogue,mail,im,    │
│                   events,interactions,acceptance}.json + lab/ + student/│
├─────────────────────────────────────────────────────────────────────────┤
│ 层 3：教学运行时外壳（轻量预览器 preview/  ←→  正式平台 AG06 虚拟电脑）    │
│ 负责：应用注册表（邮箱/IM/手册/SSMS/互动器）、教师控场（F7/F8/跳课）、     │
│       三域快照（story / practice / view）、过期请求令牌与离线降级         │
├─────────────────────────────────────────────────────────────────────────┤
│ 层 2：视觉与空间表现层（AG07 动态办公室  +  AG08 过肩推镜转场）            │
│ 负责：2.5头身Q版常驻办公状态、固定机位、A/B桌推镜对齐显示器焦点交接        │
├─────────────────────────────────────────────────────────────────────────┤
│ 层 1：执行引擎与知识服务层（可插拔适配器）                                 │
│ - LabAdapter：classroom_workshop | sqlite_sandbox | sqlserver_lab       │
│ - KnowledgeAdapter：方案D本地关联表（预留方案C知识图谱只读查询接口）       │
│ - Agent/Voice Gateway：教师机本地后端（127.0.0.1），仅阿里云百炼云端TTS   │
└─────────────────────────────────────────────────────────────────────────┘
```

**核心解耦原则**：
1. **内容不依赖外壳**：24 课课程包是纯 UTF-8 JSON/Markdown/SQL/素材，可被 AG09 轻量预览器消费，也可零改写接入 AG06 正式虚拟办公电脑。
2. **外壳不硬编码 SQL**：参考 `public/e24/platform.js`，桌面、任务栏、邮箱、IM 与存档层不理解 SQL 或表结构；所有数据库能力经由 `LabAdapter` 注入。
3. **预览器不重复造轮子**：`preview/` 只负责快速验收全学期 24 课内容、两页开场、邮箱/IM、90 分钟走课与课内特色交互；不重复开发 AG06 的完整 Windows 11 桌面/SSMS 弹窗树，也不重复开发 AG07 的 Q 版动作库与 AG08 的 3D/推镜转场。

---

## 2. 与 AG06（虚拟办公电脑 / 网页 SSMS）的接口约定

### 2.1 课程元数据映射（对齐 `public/e24/course.js`）

正式平台读取单课 `lesson.json` 后，应转换为统一的 `CourseSpec` 供 `Platform` 与 `LabAdapter` 使用：

| `CourseSpec` 字段 | 来源（AG09 `lesson.json` / `COMMON_IDS.json`） | 说明 |
| --- | --- | --- |
| `id` | `COMMON_IDS.project.courseId` (`"database"`) | 学科唯一标识 |
| `project` | `COMMON_IDS.project.projectId` (`"xiangnong"`) | 项目唯一标识 |
| `episode` | `lesson.episodeId` (`"E01"`–`"E24"`) | 当前课次 |
| `ticket` | `lesson.tickets[0]`（跨工单时保留完整 `tickets` 数组） | 主工单号 |
| `knowledge` | `lesson.knowledgePoints` | 本课精确 K 号集合 |
| `engine` | `lesson.environment.primaryEngine` | 路由至对应 `LabAdapter` |
| `database` | `lesson.environment.databaseName` | 教学库名称（E24 保持 `XiangNong_Lab` 四表版本） |
| `people` | `lesson.roles` | 本课出场与可联系角色白名单 |

### 2.2 虚拟桌面应用挂载协议（对齐 `Platform24.apps`）

正式平台通过 `apps.add(app)` 注册虚拟电脑内应用，每款应用消费课程包中对应的 JSON 文件：

| 应用 ID | 消费的课程包文件 | 核心联动能力 |
| --- | --- | --- |
| `spark-mail`（星火邮箱） | `mail.json` | 展示任务来信、附件预览、学生验收回信模板校验、未完成事项清单 |
| `spark-im`（星火 IM） | `im.json`、`dialogue.json` | 承载私聊/项目群/工作群、邻座无声提示、教师点名 AI 追问、过期消息自动丢弃 |
| `duty-handbook`（值班手册） | `handbook.md`、`acceptance.json` | 查阅步骤、核对验收清单、记录卡点与验证证据（严格隔离 `teacher-runbook.md`） |
| `sql-workbench`（网页 SSMS / 沙盒） | `lab/`、`interactions.json` | 执行 SQL/推演、查看原始报错与回查结果、标记五类验证口径 |
| `file-explorer`（此电脑 / 附件目录） | `mail.json` 附件、`lab/` 脱敏合成文件 | 按白名单展示本课允许查看的虚拟目录与备份文件，严禁暴露宿主机真实路径 |
| `business-preview`（湘农鲜达后台预览） | `interactions.json` | 同步呈现库存、价格、月报或并发抢购状态变化，与左侧工具区实时对照 |

### 2.3 `LabAdapter` 统一执行接口（对齐 `public/e24/sql-lab.js`）

```ts
export interface LabAdapter {
  readonly engineName: 'classroom_workshop' | 'sqlite_sandbox' | 'sqlserver_lab' | 'hybrid_sandbox_and_lab'
  connect(sessionState: SessionState): Promise<{ meta: LabMeta; busy: boolean }>
  validate(sessionState: SessionState, req: LabRequest): ValidatedPlan
  submit(sessionState: SessionState, plan: ValidatedPlan): Promise<LabExecutionResult>
  inspect(sessionState: SessionState, targets?: string[]): Promise<InspectResult>
  record(sessionState: SessionState, req: LabRequest, result: LabExecutionResult): EvidenceReceipt
  resetToBaseline(sessionState: SessionState): Promise<LabMeta>
}
```

- **强制回执标注**：`EvidenceReceipt` 必须附带 `verificationLabel`（五选一：`静态语法核对` / `沙盒实算` / `教学模拟` / `SQL Server正式实测` / `尚待机房验证`）与 `runEpoch`，杜绝把沙盒或教学模拟结果伪装成 SQL Server 实测。
- **E24 特殊兼容约定**：第 24 课（`E24`）在 AG06 已有基于 `XiangNong_Lab` 四表手册版本（`Product`, `Customer`, `Orders`, `OrderItem`）的完整实训工程。AG09 对 E24 仅产出统一格式课程包与接口映射，**严禁覆写 `public/e24/` 或 `work/antigravity/ag06/`，也严禁擅自把 E24 改回七表**。

---

## 3. 与 AG07（动态办公室）和 AG08（过肩推镜转场）的接口契约

### 3.1 AG07 动态办公室事件协议

课程包与运行时通过轻量事件驱动 AG07 场景，不干涉 AG07 内部渲染实现：

```ts
export interface OfficeSyncPayload {
  episodeId: string                  // E01..E24
  selectedHero: 'chen' | 'tang'      // 决定 A/B 桌归属与主角高亮
  activeTicket: string               // T01..T10
  residentOverrides: {
    luSeatState: 'seated' | 'absent_vacation' // E24 强制 absent_vacation，重置也不回座
    zhouVisiting: boolean            // 仅本课 roles 含 zhou 且当前幕需来访时为 true
  }
  idleAnimationsEnabled: boolean     // 教师可一键关闭全部摸鱼/咖啡/洗手间动作
  paused: boolean                    // F8 暂停时立刻冻结所有走动
}
```

**强约束**：
1. 任何工单点击、跳课或进入电脑指令必须**立即打断**非任务人员的空闲走动，归还设施占用（咖啡机/洗手间门），任务绝不等待动画走完。
2. 正常比例立绘仅在 `story.json` 标记 `sceneType === "comic_portrait"` 且教师推进正式对话时展开，并在展开时隐藏对应 Q 版小人防止重影。

### 3.2 AG08 过肩推镜转场协议

从办公室点击主角电脑进入虚拟桌面时，运行时向 AG08 发出 `TransitionRequest`：

```ts
export interface TransitionRequest {
  fromSeat: 'A' | 'B'                // chen -> A, tang -> B
  deskNameplate: string              // 陈一航 / 唐悦
  wallpaperRef: string               // 相对路径，推镜前后壁纸位置保持连续
  durationMs: number                 // 普通推镜建议约 1000ms
  reducedMotion: boolean             // 教师开启减少动态或跳过转场时为 true -> 直达
}
```

**交接验收条件（R3）**：
1. 推镜期间**禁止插入正常比例人物特写**；
2. 连续点击工位只触发一次转场（幂等锁）；
3. 资源加载失败或超时时停在稳定静态帧并开放直达按钮；
4. 以虚拟桌面目标组件获得**真实可输入焦点**作为转场完成信号（`onTransitionHandoverReady`）。

---

## 4. 三域状态快照与未来学校服务器多班部署（PRD P9）

参考 `public/e24/platform.js` 的 `snapshot / restore` 与 `Course24.scope`，全学期存档采用统一的 `v4` 三域隔离结构：

```json
{
  "schema": 4,
  "context": {
    "mode": "local",
    "round": "run_20261215_01",
    "workspace": "ws_default",
    "user": null,
    "role": "teacher",
    "classId": "2026秋-数科1班",
    "term": "2026-2027-1",
    "section": "sec_01",
    "course": "database",
    "episode": "E09",
    "ticket": "T04",
    "position": "intern",
    "project": "xiangnong",
    "environment": "hybrid_sandbox_and_lab"
  },
  "story": {
    "selectedHero": "chen",
    "currentActId": "act_02",
    "confirmedEvents": []
  },
  "practice": {
    "runEpoch": 3,
    "draftSql": "",
    "predictions": {},
    "receipts": [],
    "handoverNotes": ""
  },
  "view": {
    "quietF7": false,
    "pausedF8": false,
    "voiceMode": "subtitle_only",
    "aiEnabled": false,
    "fontScale": 1
  }
}
```

### 4.1 单机教师版 → 学校服务器多班部署演进路径

| 维度 | 首期单教师机本地版（当前） | 未来学校服务器多学科部署（预留） |
| --- | --- | --- |
| `context.user / classId / term` | `user: null`，`classId` 由教师本地切换 | 由学校统一认证与教务选课服务注入 |
| 持久化后端 | 教师机本地 SQLite / `localStorage`（仅 `127.0.0.1`） | 按 `(term, course, classId)` 存班级剧情，按 `(term, course, user, episode)` 存个人实验 |
| 师生视图隔离 | 本地教师视图需显式切换解锁，不向 `student/` 导出答案 | 服务端按 `context.role`（`teacher` vs `student`）强鉴权，学生端物理不返回 `teacher-runbook.md` 与参考解 |
| 多学科扩展 | 仅装载 `course: "database"` 与 SQL 适配器 | 替换课程包目录与对应学科 `LabAdapter`（如网络抓包、OS 调度、代码评审），公共外壳零修改 |

---

## 5. 知识库 D 与未来知识图谱 C 的只读查询接口（PRD P6.7）

课程运行时不直接访问教师 Obsidian 原库，只查询随课程包发布的审核快照；未来接入方案 C 知识图谱时，仅替换查询提供者，保持以下只读契约不变：

```ts
export interface KnowledgeQueryRequest {
  courseId: string                   // "database"
  contentVersion: string             // "1.0.0"
  anchorId: string                   // 如 "K090" 或 "E17"
  relationTypes: Array<'prerequisite' | 'practiced_in' | 'involved_in_event' | 'verified_by'>
  direction: 'upstream' | 'downstream' | 'both'
  visibility: 'classroom_public'     // 严禁传入 studentPii / rawSql / classMemory
}
```

- **严格约束**：查询输入**不得包含**学生身份、个人成绩、班级记忆或原始 SQL；图谱服务不可用或无结果时自动回退至本课 `objectives.json`、`handbook.md` 与预设提示；同课复习（如 E17 的 `K089/K090` 与 `K175`）只记为 `practiced_in`，绝不自动写为 `prerequisite`。

---

## 6. 数据库安全与机房环境红线

1. **禁止开发与预览阶段直连真实 SQL Server**：AG09 全部课程包开发、自动化校验与 `preview/` 运行必须在纯离线环境完成（`requiresRealSqlServerInPreview: false`），**严禁连接或修改本机或机房任何真实 SQL Server 实例及受保护库**（包括 `XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）。
2. **正式机房接入隔离**：后续正式平台在机房启用 `sqlserver_lab` 模式时，必须经过教师显式环境核验（类比 `public/e24/sql-lab.js` 的 `00-检查环境.sql` 前置检查）、白名单库名限定与破坏性操作二次确认，绝不静默执行删库或覆写脚本。
3. **密钥零落地**：文本模型与阿里云百炼密钥仅存于教师机后端受保护配置中，严禁写入课程包 JSON、Markdown、前端静态代码、导出归档或日志。
