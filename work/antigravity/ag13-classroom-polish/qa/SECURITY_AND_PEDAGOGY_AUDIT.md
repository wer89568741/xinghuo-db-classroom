# AG13 独立 SQL 安全与教学专业性审查报告（S17 + S20）

- **审查员**：`qa-security`（独立于开发团队，全程只读 `public/e24/`，零源码修改）
- **审查时间**：2026-12-16 00:08+08:00
- **审查范围**：`public/e24/` 全部服务端与前端核心文件、`public/e24/lab/*.sql`、`work/antigravity/ag06/package.mjs`、`scripts/package.mjs`
- **复审时间**：2026-12-16 00:10+08:00
- **总体结论**：**全部通过（0 个 P0，0 个未闭环 P1；原 2 项 P1 及 3 项代码类 P2 均已返工并复审通过）**
  - 安全红线（五库只读保护、禁 `WITH REPLACE`、实库绝不自动执行 06 改价、08 同连接成对 `REVERT`、学生包隔离 08/99、零密钥/本机路径泄露、陆工禁问答、F7/F8 严格区分）**全部达标，0 个 P0**。
  - 首轮发现的 2 项 P1（`SEC-P1-01`、`SEC-P1-02`）与 3 项代码类 P2（`PED-P2-01`、`PED-P2-02`、`PED-P2-03`）均已由 `@base-integrator` 与 `@events-story` 修复并通过本审查员源码逐行复审及 `node --check` 校验。仅保留 1 项后续打包提醒（`PKG-P2-04`）。

---

## 一、缺陷汇总与返工清单

| 编号 | 级别 | 责任人 | 位置 | 问题描述 | 修复要求 | 状态 |
|---|---|---|---|---|---|---|
| **SEC-P1-01** | **P1** | `@base-integrator` | `public/e24/app.js:475-494` | Esc 控场菜单「触发一元误改价演练」原发射错误事件名 `'INCIDENT_PRICE_CORRUPTED'` 且重放分支缺唯一 `eventKey`。 | 已改调 `Story24.triggerIncidentDemo()`，回退发 `StoryAG13.EVENTS.INCIDENT_PRICE_TAMPERED` 并带唯一 `eventKey` + `teacherTriggered: true`。 | **已复审通过** |
| **SEC-P1-02** | **P1** | `@base-integrator` | `public/e24/file-service.mjs:537` | `resolve()` 解析 `r.deviceLocations` 原写成 `d.display + loc.name`（`internalMounts` 无 `display` 字段）。 | 已修正为 `d.path + loc.name`，对齐 `backup` 分支。 | **已复审通过** |
| **PED-P2-01** | P2 | `@events-story` | `public/e24/story-ag13.js:822` | 开场预测「还得看其他记录」唐悦主角分支下 `chenReply` 原略提“差异备份和事务日志”。 | 已改为“先记下全班这个判断不剧透，一会儿咱们一层层查证后续记录，亲眼看看能不能把今天的新单接回来”。 | **已复审通过** |
| **PED-P2-02** | P2 | `@base-integrator` | `public/e24/app.js:472` | 实库模式下控场菜单 Toast 提示脚本名原为 `06-模拟误改价事故.sql`。 | 已对齐实际文件名 `06-仅限练习库模拟误改价.sql`。 | **已复审通过** |
| **PED-P2-03** | P2 | `@base-integrator` | `public/e24/handbook.js:226, 309, 361` | 学生路径 `A` 下值班手册原仍渲染 08 按钮，且 FAQ 262 残留“路径 B/C”。 | `S.path==='A'` 时已隐藏 08 按钮，FAQ 262 已改为“切换真实数据库演示/独立教学模拟”。 | **已复审通过** |
| **PKG-P2-04** | P2 | 后续打包 | `work/antigravity/ag06/package.mjs:63-67` | AG06 旧打包脚本的白名单不含 AG13 新增的 7 个教师端文件（`events.js`, `story-ag13.js`, `ssms-layout.js`, `ssms-polish.css`, `perm-stepper.js`, `sfx-ag13.js`, `office-mood.js`）。 | AG13 独立打包脚本务必纳入上述 7 个文件，并延续学生包仅含 `00–07` + PDF + `学生实验记录.html` 的严格断言。 | 打包提醒 |

---

## 二、逐项审查核验明细

### 1. 五库与实库安全边界（Checklist #1）

| 审查点 | 核查文件与行号 | 核查证据 | 结论 |
|---|---|---|---|
| **5 个受保护库只读保护**（`XiangNong_Lab` / `_Full` / `_Diff` / `_Time` / `XN24_01`） | `engine.mjs:13-21, 336-419, 1015-1111`<br>`studio.js:5-13, 46-57`<br>`dialogs.js:49-60, 360-373` | 已有保护库不具备本轮 `sid` 的 `E24.Web` 扩展属性，一律归类为 `ownership='protected_five'`、`writeAllowed=false`、`isProtectedLegacy=true`；所有写脚本（01/02/05/06/08）、建库、改恢复模式、备份、还原均在服务端 `validatePerform()` 强校验 `ownership==='active_round' && writeAllowed===true`。 | **通过** |
| **绝不自动补写扩展属性** | `engine.mjs:175-219, 1146, 1154, 1165-1167` | 探测已有库使用纯只读 `detailsQuery()` + `evaluateSchemaMatch()`；`sp_addextendedproperty` 仅在新库 `create` 及已通过 `active_round && writeAllowed` 校验的 `05`/`06` 后执行，绝不触碰已有保护库。 | **通过** |
| **禁止 `DROP DATABASE` 与 `WITH REPLACE`** | 全仓正则扫描 `public/e24/`<br>`engine.mjs:1088, 1100, 1475`<br>`dialogs.js:375, 440-442, 842` | `DROP DATABASE` 仅存在于 `lab/99-教师专用清理.sql`（未进入 `engine.mjs` 的 `/^0[0-8]-.+\.sql$/` 白名单，也未进入 `lab-bundle.js`）；`WITH REPLACE` 在前后端均被硬拦截，还原前先执行 `IF DB_ID(...) IS NOT NULL THROW 51105` 与 `noFile()` 防覆盖检查。 | **通过** |
| **真实 SQL 下绝不自动执行 06 改价或修改数据库** | `app.js:470-496`<br>`story.js:166-181`<br>`studio.js:371-376`<br>`engine.mjs:1067-1069` | `app.js:471` 与 `story.js:167` 在 `S.path !== 'C'` 时直接拦截并返回提示，不调用任何 SQL 提交；真实执行 06 必须由教师在 SSMS 手动执行并经 `confirmIncident===true` 二次确认弹窗 + 已完成 05 `safe` 时间校验。 | **通过** |
| **08 权限分步演示实连安全（同连接成对 `REVERT`）** | `lab/08-教师权限管理演示.sql:39-109`<br>`sql-exec.ps1:24-91`<br>`perm-stepper.js:178-225, 270-306, 367-372` | `08` 脚本内 6 次 `EXECUTE AS USER` 均严格成对配有 6 次 `REVERT;`；`sql-exec.ps1` 在单次 `SqlConnection` 内顺序执行全部批次；`PermStepper24` 绝不拆分连接执行 SQL，实连模式仅通过 `extractVerified(result08)` 消费整份执行 08 的已验证结果，未运行 08 时禁用“揭晓实际结果”按钮。 | **通过** |
| **受限真实文件系统与还原设备解析** | `server.mjs:113-114, 158-162, 188-190`<br>`file-service.mjs:126-143, 516-549`<br>`sql-lab.js:16-28` | 服务端拦截所有 `/api/fs/delete|rename|move|rm|unlink` 及 `DELETE/PUT/PATCH`；路径收口采用 `realpathSync` + `isStrictlyInside`。但 **`file-service.mjs:537` 存在 `d.display` 拼写缺陷（见 SEC-P1-02）**。 | **P1 缺陷（SEC-P1-02）** |

---

### 2. 学生隔离与隐私防泄露（Checklist #2）

| 审查点 | 核查文件与行号 | 核查证据 | 结论 |
|---|---|---|---|
| **学生路径 A 隔离 08 / 99 脚本** | `studio.js:89-92, 239`<br>`dialogs.js:297, 537`<br>`perm-stepper.js:153-162`<br>`lab-bundle.js` | `lab-bundle.js` 仅含 `00–08`（无 `99`）；`S.path === 'A'` 时 `Studio24.open()` 拦截 `08/99`，`dialogs.js` 打开文件列表与属性-权限页隐藏 `08/99`，`PermStepper24.isAllowed()` 返回 `false`。仅 `handbook.js` 按钮渲染可做 P2 清理（PED-P2-03）。 | **通过**（含 P2 建议） |
| **学生实验包物理隔离** | `work/antigravity/ag06/package.mjs:54-62, 91-94` | `if (i !== 8)` 排除 `08`，循环仅到 `8` 且断言 `student` 包仅含 `SQL/00–07`、14 页 PDF 手册和 `学生实验记录.html`；教师包与学生包均断言不含 `lab/99`。 | **通过**（含 PKG-P2-04 提醒） |
| **API Key / 凭据 / 本机路径防泄露** | 全仓正则扫描 `public/e24/` 与 `work/antigravity/ag13-classroom-polish/`<br>`agents.mjs:15-55, 114-120, 150, 172`<br>`file-service.mjs:47-59`<br>`bridge.mjs:14` | 零硬编码 `sk-` / `Bearer` / 私钥，零 `D:\DATA_BASE` 或 `C:\Users\` 本机路径写入前端或交付物；密钥仅保存在 `%LOCALAPPDATA%\XinghuoE24\keys.json`，`--qa` 模式强制隔离；`bridge.mjs` 对 PowerShell 子进程做环境变量白名单过滤（不透传 API Key）；`file-service.mjs` `classroomMessage()` 脱敏本机路径与登录名。 | **通过** |

---

### 3. 教学专业性与四表口径（Checklist #3）

| 审查点 | 核查文件与行号 | 核查证据 | 结论 |
|---|---|---|---|
| **严格四表版本与基准数据口径** | `core.js:37-58`<br>`evidence.js:8-9, 11-67`<br>`story-ag13.js:7-19`<br>`simulation.js:105-199`<br>`perm-stepper.js:19-145` | 严格四表（`Product / Customer / Orders / OrderItem`）；基准数据全链一致：`_Full` = `3 / 4 / 155`，`_Diff` = `4 / 6 / 152`（李四 `O24051` = `206` 元），`_Time` = `5 / 8 / 148`（王五 `O24052` = `185` 元），商品原价 `59 / 39 / 88 / 68`（库存 `40/60/20/35` → `38/60/19/35` → `38/57/19/34`），08 六项返回码 `0 / 229 / 229 / 0 / 229 / 229` 及同连接 `REVERT` 回 `dbo`。 | **通过** |
| **结果不符时人物质疑、不盲目签收** | `story-ag13.js:119-182, 284-297, 341-353, 400-413, 452-465, 519-532, 651-664, 686-701, 736-749`<br>`evidence.js:143-147` | 8 条核心核对规则均通过 `isPayloadStandard()` 校验，一旦出现 `mismatch` 或指标偏离，由唐悦/陈一航或苏瑾明确质疑并要求复核，绝不盲目签收；`evidence.js` 同步置 `state.reviewDue = true` 并清空 `signed`/`deferred`。 | **通过** |
| **开场预测不提前剧透答案** | `story-ag13.js:800-881` | 三个选项均有明确选中态与确认反馈，唐悦三分支回应均严格不公布答案；仅 `chenReply`（第 822 行）略提“差异备份和事务日志”，列为 PED-P2-01。 | **通过**（含 P2 建议） |
| **一元误改价沉浸式触发且不剧透“时间点恢复”** | `story-ag13.js:563-642`<br>`app.js:470-496` | 规则 `ag13-r09-incident-immersive` 台词完全自然（小林报障 → 同桌提醒保原库与王五单 → 许岚安抚并要求留现场），**零剧透“时间点恢复/STOPAT”**，无大红框；但 **`app.js:477, 490` 发射了错误事件名 `'INCIDENT_PRICE_CORRUPTED'`，导致 Esc 控场菜单触发失效（见 SEC-P1-01）**。 | **P1 缺陷（SEC-P1-01）** |
| **陆工仅在最终电话出现且严禁参与问答** | `agents.mjs:56-63, 142-143`<br>`story.js:57, 583-605`<br>`office.js:75-86`<br>`story-ag13.js:951-1062` | `agents.mjs` 显式拦截 `role === 'lu'` 返回 `{ mode: 'blocked', reason: 'lu-on-leave' }` 且 `persons` 不含 `lu`；IM 联系人与办公室可交谈目标均不含 `lu`；陆工仅在交接后的最终电话出现，且对白按真实实测/教学模拟/部分完成三种状态诚实分流。 | **通过** |
| **教师界面无 A/B/C 裸字母标签** | `app.js:9, 317-324`<br>全仓大小写敏感扫描 | `app.js` 路径下拉与历史记录均使用中文标签（`学生独立实操` / `真实数据库演示` / `独立教学模拟`）；无任何 A/B/C 裸字母路径标签（仅 `handbook.js:361` FAQ 文本残留 1 处“路径 B/C”，列为 PED-P2-03）。 | **通过**（含 P2 建议） |
| **F7 安静与 F8 定格严格区分** | `app.js:403-424, 556-558`<br>`events.js:186-245, 626-648` | **F7 安静**：仅关闭自动消息弹窗与提示音，界面保持完全可交互（可操作 SSMS、主动找同事提问）；**F8 定格**：全局 `#app.inert = true`、显示 `#freeze` 遮罩、冻结 `Events24` 延迟队列与 `SFX24`、拦截全部按键（除 F8 恢复），同时已提交的真实 SQL 操作继续后台跟踪。 | **通过** |

---

## 三、交接

## 2026-12-16 00:10 · AG13 S17+S20 独立 SQL 安全与教学专业性复审 · 已完成（全部通过） · qa-security → coordinator / coord

- **目标与范围**｜对 #29 提出的 2 项 P1（`SEC-P1-01`、`SEC-P1-02`）及 3 项代码类 P2（`PED-P2-01`、`PED-P2-02`、`PED-P2-03`）执行独立源码复审与语法校验；严守只读边界，独占更新本审查报告。
- **工作现场**｜分支 `main...origin/main [ahead 2]`，`public/e24/app.js`、`file-service.mjs`、`handbook.js`、`story-ag13.js` 已按 #31/#33 完成返工。
- **已完成**｜逐行复核全部 5 项返工改动并确认闭环，更新本报告结论为 **全部通过（0 P0 / 0 未闭环 P1）**。
- **关键决定**｜安全与教学专业性门禁（S17 + S20）正式签收放行；后续 AG13 打包脚本按 `PKG-P2-04` 纳入 7 个新增教师端文件并延续学生包 08/99 物理隔离断言即可。
- **验证**｜已运行 `node --check` 校验 `app.js`、`file-service.mjs`、`handbook.js`、`story-ag13.js` 全部通过（`SYNTAX_OK`），并逐行核对修改后代码与安全边界。
- **下一步**｜无阻塞；保持待命，如后续打包或浏览器 E2E 引发源码变动需要二次复审，可随时 `@qa-security`。

## 2026-12-16 00:08 · AG13 S17+S20 独立 SQL 安全与教学专业性审查 · 待复核（2 项 P1 待返工） · qa-security → base-integrator / events-story / coordinator

- **目标与范围**｜按看板 #23 执行 AG13 独立 SQL 安全与教学专业性审查（五库与实库安全边界、学生隔离与隐私防泄露、教学专业性与四表口径）。只读 `public/e24/` 全部源码，独占写入本报告 `work/antigravity/ag13-classroom-polish/qa/SECURITY_AND_PEDAGOGY_AUDIT.md`。
- **工作现场**｜分支 `main...origin/main [ahead 2]`，Wave 2 四路开发已落地（看板 #19–#22），未修改任何源码或共享文件，未执行 git 写操作。
- **已完成**｜完成全部核心文件逐行审计与正则/节点自动化核查，产出本审查报告；确认 **0 个 P0**、**2 个 P1**（`SEC-P1-01`、`SEC-P1-02`）、**4 个 P2**。
- **关键决定**｜将 `app.js` 事件名错配（导致 Esc 菜单触发一元误改价沉浸式剧情失效）和 `file-service.mjs` `d.display` 拼写错（导致纯磁盘备份文件还原报错）定级为 P1，要求 `@base-integrator` 返工修复后由本审查员复审签收。
- **验证**｜已运行：① 全仓密钥/本机路径/危险 SQL 正则扫描（0 泄露）；② `public/e24/lab/*.sql` 逐文件 `EXECUTE AS USER` / `REVERT` 配对与 `DROP DATABASE`/`WITH REPLACE` 统计脚本（`08` 严格 6/6 配对，`99` 已隔离）；③ `Events24` 引用与 `A/B/C` 大小写敏感扫描。未实测项：浏览器端端到端交互由 `@qa-browser` 负责。
- **下一步**｜等待 `@base-integrator` 修复 `SEC-P1-01`（`app.js:477, 490`）与 `SEC-P1-02`（`file-service.mjs:537`）及可选 `PED-P2-02`，等待 `@events-story` 视需要微调 `PED-P2-01`（`story-ag13.js:822`）；修复后在看板通知 `@qa-security` 复审并更新本报告为“全部通过”。
