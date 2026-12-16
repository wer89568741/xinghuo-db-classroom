# AG12 根因与全链路追踪分析（ROOT_CAUSE_ANALYSIS）

- **分析基线**：`public/e24/`（只读审计，未修改原目录）与 `work/antigravity/ag06/`（测试与安全边界参考）
- **分析范围**：教师实机验证与 Codex 复核发现的全部 10 类真实数据库集成问题
- **安全红线**：本分析仅静态读取源码，未向真实 SQL Server 执行任何写操作，未触碰 5 个保护库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）及 4 个真实备份文件。

---

## 问题总览与根因映射表

| # | 现场现象 | 直接触发点（文件:行号） | 架构级根因 |
|---|---------|----------------------|-----------|
| 1 | 原生 SSMS 建的四表库缺少 `E24FourTables=StudentLab_v1` 扩展属性 | `engine.mjs:84-89`, `94` | 仅靠扩展属性识别实验库，未做四表结构探测与多级只读分类 |
| 2 | 真实备份目录有 4 个 `.bak/.trn`，虚拟电脑“此电脑”显示空文件夹 | `engine.mjs:156,179`, `file-service.mjs:75-85`, `explorer.js:26,153` | 文件清单反向依赖 `m.history`，完全不扫描获准备份目录真实磁盘 |
| 3 | 网页版 SSMS 备份历史提示“本轮还没有备份记录” | `engine.mjs:156-166`, `dialogs.js:169-175` | `src.round` 为空跳过 `msdb` 读取 + `ownerTag`/硬编码 4 文件名过滤 + 未区分 6 类历史状态 |
| 4 | `07-四库对比.sql` 失败：“只允许核对带有四表课堂标记的数据库。” | `engine.mjs:195-198`, `core.js:223` | 后端强校验 `db.round === 'StudentLab_v1'`；普通只读 SELECT 也被 `core.js:223` 拦截 |
| 5 | 右键数据库 -> 任务 -> 备份灰掉且无原因提示 | `studio.js:183,205` | 菜单仅用 `!isRoot \|\| !n?.round` 静默 `disabled`，无能力矩阵与中文禁用原因 |
| 6 | 已有 `XiangNong_Lab*` 机器无法重复授课 | `engine.mjs:37-40`, `bridge.mjs:31`, `core.js:206,216,233`, `app.js:140-145` | 课堂库名写死 `XiangNong_Lab`，无独立实验空间模型与三选一教师入口 |
| 7 | 还原设备选择器看不到真实文件，且无法对无完整历史的物理文件验头/验链 | `dialogs.js:214,464`, `sql-lab.js:52-56`, `engine.mjs:278-291` | 设备选择器复用被 `m.history` 截断的 `meta.disk`，且 `inspect`/`readHeaders` 强绑定 `msdb` ID |
| 8 | 环境状态与权限反馈笼统（连上即标就绪） | `app.js:53-56`, `sql-lab.js:79`, `engine.mjs:130-133` | 缺少诚实的分项能力检测与面向 AG11 公共控制台的 `/api/env/*` 接口 |
| 9 | 真实备份完成后“此电脑”不自动刷新 | `studio.js:282-329`, `explorer.js:77-82` | 缺少备份完成/切换空间后的统一文件清单刷新事件钩子 |
| 10 | 离线回归无法对真实引擎链路单测，`server.mjs` 不支持 `--port 4330` | `engine.mjs:114-116`, `server.mjs:152` | `engine()` 强耦合 `bridge()` 子进程；CLI 参数未解析 `--port` 与 `PORT` 环境变量 |

---

## 逐项全链路追踪

### 问题 1：原生 SSMS 建的四表库缺少 `E24FourTables=StudentLab_v1` 扩展属性

**调用链**：
1. `public/e24/app.js:53` (`connect`) → `public/e24/sql-lab.js:21` (`request('connect', {sid})`)
2. `public/e24/server.mjs:78-81` (`/api/connect`) → `public/e24/engine.mjs:120` (`meta(sid)`)
3. `public/e24/engine.mjs:146-155`：遍历 `out.databases` 中 `ONLINE` 的库，逐个执行 `detailsQuery()`（`engine.mjs:68-90`）。
4. `public/e24/engine.mjs:70-71`：读取 `sys.extended_properties` 中的 `E24FourTables`、`E24.Safe`、`E24.Before`、`E24.Web`、`E24.WorkspaceVersion`。
5. `public/e24/engine.mjs:84-89`：
   ```sql
   IF EXISTS(SELECT 1 FROM sys.extended_properties WHERE class=0 AND name=N'E24FourTables'
     AND CONVERT(nvarchar(50),value)=N'StudentLab_v1')
     AND OBJECT_ID(N'dbo.Product',N'U') IS NOT NULL AND OBJECT_ID(N'dbo.Orders',N'U') IS NOT NULL
     EXEC(N'SELECT ProductID ...; SELECT o.OrderID ...;')
   ```
   **后果**：原生 SSMS 手工建库（或未执行网页版 `01-建表与初始化.sql` 中 `sp_addextendedproperty` 的四表库）虽然表结构和业务数据完整，但此 `IF` 不成立，导致 `storefront` 与 `orders` 返回空数组。
6. `public/e24/engine.mjs:92-97` (`fillDetails`)：
   ```js
   db.round = m['E24FourTables']==='StudentLab_v1' ? 'StudentLab_v1' : ''
   db.owned = m['E24.Web']===sid && m['E24.WorkspaceVersion']==='4'
   ```
   **根因**：系统将“存在 `E24FourTables` 扩展属性”等同于“是合法的四表练习库”，没有独立探测 `dbo.Product`、`dbo.Customer`、`dbo.Orders`、`dbo.OrderItem` 的表/列/数据类型/主键/外键结构，也没有把“只读识别”与“本轮写入归属”解耦。

---

### 问题 2：真实备份目录（`D:\SQLServer2019\Backup\`）存在 4 个 `.bak/.trn` 文件，但虚拟电脑“此电脑”显示空文件夹

**调用链**：
1. `public/e24/engine.mjs:156-166` (`meta`)：
   ```js
   if (src?.round) {
     for (const h of objects(raw[2])) {
       if (h.dbGuid !== src.dbGuid) continue
       h.file = store.project(out, h.file, h.type)
       if (!h.file) continue
       if (src.owned ? h.ownerTag !== 'E24-' + sid : ![root+'.bak', root+'_diff.bak', root+'_Log1.trn', root+'_Log2.trn'].includes(h.file.split('\\').at(-1))) continue
       ...
       out.history.push(h)
     }
   }
   ```
   - 第一重截断：原生 SSMS 库 `src.round === ''`，`if (src?.round)` 为假，`out.history` 保持 `[]`。
   - 第二重截断：即使 `src.round` 存在，`!src.owned` 时硬编码只认 `[root+'.bak', root+'_diff.bak', root+'_Log1.trn', root+'_Log2.trn']` 四个文件名，其他合法课堂备份文件名全部被丢弃。
   - 第三重截断：若文件存在于磁盘但 `msdb` 无记录或 `dbGuid` 变化，同样不会进入 `out.history`。
2. `public/e24/engine.mjs:179` (`meta`)：调用 `out.disk = store.inventory(out)`。
3. `public/e24/file-service.mjs:75-85` (`localFiles().inventory`)：
   ```js
   function inventory(m){
     const files=new Map()
     for(const h of m.history){
       ...
       files.set(h.file,{file:h.file,...item})
     }
     return [...files.values()]
   }
   ```
   **根因**：`file-service.mjs` 仅根据 `m.history` 反向 `lstatSync`，**从未扫描获准备份目录的实际文件**（文件头注释第 1 行明确写着“不枚举任何物理目录”）。因此 `m.history === []` 必然导致 `out.disk === []`。
4. `public/e24/applications.js:25-27`：`F.configure({ media: () => R.sqlReady ? (S.meta.disk||[]).map(...) : [] })`。
5. `public/e24/explorer.js:26` (`filesAt`) → `explorer.js:55-60` (`entries`) → `explorer.js:145-153` (`details`)：因 `list.length === 0`，直接输出 `<p class="fs-empty">此文件夹为空。</p>`。

---

### 问题 3：网页版 SSMS 备份历史提示“本轮还没有备份记录”

**调用链**：
1. `public/e24/studio.js:159`（工具栏“备份历史”按钮）或 `studio.js:180`（工具菜单）→ `studio.js:417` → `public/e24/dialogs.js:21` (`show('history')`)。
2. `public/e24/dialogs.js:169-175` (`history()`)：
   ```js
   if (!m.history.length) return note('本轮还没有备份记录。请从对象资源管理器右键原库，选择“任务 → 备份”。')
   ```
3. **根因**：
   - 上游 `engine.mjs:156-166` 将原生 SSMS 备份、先前轮次备份、非 4 个硬编码文件名的备份全部过滤，且无物理磁盘扫描补全，导致 `m.history` 为空。
   - 下游 `dialogs.js:169-175` 把空数组笼统一概表述为“本轮还没有备份记录”，没有按 6 类真实状态区分呈现，也没有展示“实际磁盘文件大小”与“备份集逻辑/压缩大小”的对照及恢复链核验状态。

---

### 问题 4：`07-四库对比.sql`（及 `03`、`04`、只读 `SELECT`）失败：“只允许核对带有四表课堂标记的数据库。”

**调用链**：
1. `public/e24/studio.js:247-258` (`run`) → `studio.js:338-365` (`submit`) → `sql-lab.js:40-44` (`validate`) → `core.js:212-231` (`validate`)。
2. 前端 `public/e24/core.js:217-219` 对 `03`/`04`/`07` 仅调用 `requireOnline` 后返回 `out`，请求发送到后端 `/api/submit`。
3. 后端 `public/e24/engine.mjs:195-198` (`perform`)：
   ```js
   if(['03','04','07'].includes(prepared.id)){
     const n=({'03':2,'04':3,'07':4})[prepared.id]
     assert(C.suffixes.slice(0,n).every(s=>dbAt(before,before.root+s)?.round==='StudentLab_v1'),'只允许核对带有四表课堂标记的数据库。')
   }
   ```
   **直接报错并阻断只读对比！**
4. **连带问题（普通只读 SELECT 同样被误杀）**：
   - `public/e24/studio.js:402`（右键表 -> 选择前 1000 行）或手动执行 `SELECT TOP (1000) * FROM dbo.Product;`
   - `public/e24/core.js:220-224`：
     ```js
     if(out.id!=='00'&&!out.read?.info&&!out.read?.time){
       const db=requireOnline(meta,r.db)
       assert(out.id==='read'||db.name===base,'请在左上角数据库下拉框选中原库 '+base+'。')
       assert(out.id==='01'||db.round,'请先在原库 '+base+' 执行 01-建表与初始化.sql。')
     }
     ```
     第 223 行对 `out.id === 'read'` 仍要求 `db.round` 为真，导致没有 `E24FourTables` 扩展属性但四表完整的原生 SSMS 库连只读 `SELECT` 都被拦截。
5. **证据回执混淆**：`public/e24/evidence.js:116-123` (`capture`) 在核对 `03`/`04`/`07` 时强要求 `db.owned === true && db.round === source.round`，需保留“只读历史库不计入本轮新建交接回执”的诚实边界，同时允许只读核对正常返回查询结果而不误报失败。

---

### 问题 5：右键数据库 -> 任务 -> 备份 灰掉且没有任何原因提示

**调用链**：
1. `public/e24/studio.js:242-246` (`context`) → `studio.js:208-220` (`pop`) → `studio.js:222-230` (`submenu`) → `studio.js:173-192` (`menuItems`)。
2. `public/e24/studio.js:183`：
   ```js
   case 'tasks': return [['备份…','backup','',!isRoot||!n?.round],['还原','submenu','›',false,'restore-sub']]
   ```
3. `public/e24/studio.js:204-205` (`popRender`)：
   ```js
   btn(a, esc(text)+'<span>'+esc(hint||'')+'</span>', val||'', a==='submenu'?'has-sub':'', `role="menuitem" ${off?'disabled':''}`)
   ```
4. **根因**：
   - 禁用条件只看 `!isRoot || !n?.round`，既没判断 `writeAllowed` / `isProtectedLegacy`（导致有 `round` 但 `owned===false` 的保护库在菜单里反而没灰，点确定才报错 `core.js:233`），又对原生 SSMS 库静默置灰。
   - 渲染层没有任何禁用原因（无 `title`、无副文案、无状态条提示），教师无法知道“为什么灰了”以及“下一步该怎么办”。
   - 同样的问题存在于新建数据库、还原、修改恢复模式、执行脚本、文件删除等操作入口。

---

### 问题 6：已有 `XiangNong_Lab*` 机器无法重复授课

**调用链**：
1. `public/e24/engine.mjs:37-40` (`identity`)：非 QA 模式下恒定返回 `Course24.database`（`'XiangNong_Lab'`，`course.js:9`）。
2. `public/e24/bridge.mjs:31` (`query`)：白名单正则写死仅允许 `master`、`XiangNong_Lab*` 与 `XH24_T*`，拒绝任何新的课堂实验空间库名。
3. `public/e24/core.js:205-208` (`validate`, `op==='create'`)：`assert(!meta.databases.length, '已有同名原库或副本，只允许核对。请改用获准的空白实例或切换路径 C。')`。
4. `public/e24/engine.mjs:208`：仅 `qa === true` 时替换 SQL 脚本中的 `XiangNong_Lab`，正常课堂模式不支持将 00–08 脚本适配到新的独立实验空间。
5. `public/e24/app.js:139-145` (`menu()`)：只有旧 `A/B/C` 路径下拉框，没有“【开始新的独立实验】/【查看已有实验】/【使用模拟环境】”的教师友好入口，导致同一台教师机上完第一班后，第二班无法开展真实 SQL Server 演示。

---

### 问题 7：SSMS 还原设备选择器看不到真实备份文件，且无法校验无完整历史的物理文件头与恢复链

**调用链**：
1. `public/e24/dialogs.js:463-465` (`device-add`) → `dialogs.js:212-233` (`locator`) → `explorer.js:26` (`F.filesAt(p.path)`): 直接读取被 `m.history` 截断的 `S.meta.disk`。
2. `public/e24/dialogs.js:394-401` (`acceptSub`, `devices`) → `dialogs.js:356-369` (`checkMedia`) → `explorer.js:83-90` (`F.inspect`) → `sql-lab.js:50-68` (`inspect`):
   ```js
   const ids = files?.flatMap(file => {
     const rows = m.history.filter(h => h.file === file)
     C.assert(rows.length, '未找到文件对应的课堂备份集。请刷新目录。')
     return rows.map(h => h.id)
   })
   ```
   **根因**：只要磁盘文件不在 `m.history` 中，前端直接抛出异常，根本无法调用后端执行 `RESTORE HEADERONLY` / `FILELISTONLY` 来真实检查文件头、多备份集位置、LSN 链连续性与目标文件冲突。
3. `public/e24/engine.mjs:278-291` (`readHeaders`)：同样只接受 `msdb` 的 `backup_set_id`，无法对磁盘物理文件直接验头和校验恢复链。

---

### 问题 8：环境状态与权限反馈笼统，缺少面向 AG11 的统一环境管理接口

**调用链**：
1. `public/e24/app.js:48-65` (`connect`)：仅凭 `/api/connect` 返回就置 `R.sqlReady = true`。
2. `public/e24/sql-lab.js:79` (`modeLabel`)：固定返回 `'SQL Server 实测 · 教师机'`，不区分“已有保护库只读浏览态”、“独立实验空间可写态”、“目录权限受限态”或“离线模拟/夹具态”。
3. `public/e24/server.mjs:70-104` (`route`)：仅有 `/api/version`、`/api/connect`、`/api/files`、`/api/submit`、`/api/progress`，缺少可供 AG11 公共控制台调用的标准 `/api/env/*` 状态、空间管理与模式切换接口。

---

### 问题 9：真实备份完成后“此电脑”不自动刷新

**调用链**：
1. `public/e24/studio.js:282-329` (`finish`)：备份/还原完成后仅更新 `S.meta = result.meta` 并重绘；未通知 `Explorer24` 刷新目录视图与排序状态。
2. `public/e24/explorer.js:77-82` (`shown`)：仅在窗口切换显示 `pc` 时触发 `refresh()`；若双窗口并排或从桌面切换，可能看到过期文件列表。

---

### 问题 10：后端可测性与独立端口启动缺口

**调用链**：
1. `public/e24/engine.mjs:114-116`：`engine({qa=false}={})` 内部硬编码 `const worker = bridge()`，未提供 `query` / `io` / `fixture` 注入钩子，导致单元测试无法在不触碰真实 SQL Server 的前提下覆盖引擎完整逻辑（场景 A–M）。
2. `public/e24/server.mjs:152`：`await start(Number(args.find(a=>/^\d+$/.test(a))??4274))` 不支持 `--port 4330` 标志形式与 `process.env.PORT`，且未支持 `--fixture` 离线夹具模式用于无库 E2E 回归。
