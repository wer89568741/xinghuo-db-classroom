# AG12 未实测项与真机 SQL Server 2019 验收清单（UNVERIFIED_LIVE_SQL）

> **诚实声明**：遵循 AG12 安全红线（严禁在隔离开发阶段直接连接、写入真实 SQL Server 2019 实例，严禁绕过 `work/antigravity/ag06/check.mjs --live`，严禁触碰 5 个受保护库与 4 个上午真实备份文件），本轮 AG12 全部 24 项单元测试与 15 项浏览器 E2E 回归均在**离线 Mock 适配器 / 离线夹具（`--fixture`）/ 教学模拟模式**下完成。

## 一、明确尚未针对真实 SQL Server 2019 实例实测的项目

1. **真实 `sql-exec.ps1` + 本机 SQL Server 2019 实例通信**：
   - `engine.mjs` 的 `detailsQuery()`（查询 `sys.databases` / `sys.objects` / `sys.columns` / `sys.key_constraints` / `sys.foreign_keys` / `sys.extended_properties`）在真实 SQL Server 2019 上的执行耗时与字符编码表现。
   - `msdb.dbo.backupset` + `msdb.dbo.backupmediafamily` 在真实实例上的返回字段（`backup_size`、`compressed_backup_size`、`first_lsn`、`last_lsn`、`database_backup_lsn`、`physical_device_name`）与本机真实 4 个早班备份文件的实时关联。
2. **真实磁盘权限与 `D:\SQLServer2019\Backup\` 实扫**：
   - 真实 NTFS 权限、真实备份目录中 4 个原生 SSMS `.bak`/`.trn` 文件在虚拟桌面「此电脑」与 SSMS 还原设备选择器中的实时扫描、实际磁盘字节数、修改时间与过滤规则验证。
3. **真实 `RESTORE HEADERONLY` 与 `RESTORE FILELISTONLY` 执行**：
   - 针对本机真实 `.bak`/`.trn` 文件调用 `/api/backup/inspect`，核验真实 SQL Server 返回的多备份集 `Position`、LSN 链、差异基准与目标文件路径冲突检测。
4. **真实重复授课独立实验空间（`XN24_S2`）全流程实跑**：
   - 在已有 `XiangNong_Lab*` 的真实机房环境下，创建 `XN24_S2`（及 `XN24_S2_Full`/`_Diff`/`_Time`），跑通 `00–08` 四表脚本、真实完整/差异/日志备份与时间点还原，并确认 5 个受保护库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）的 `modify_date`、行数据、扩展属性与 4 个上午真实备份文件完全零变化。
5. **官方只读/联机体检脚本 `work/antigravity/ag06/check.mjs --live`**：
   - 本轮未执行 `--live`；需由 Codex 合入 `public/e24/` 后按既有受控流程运行。

---

## 二、合入后真机 SQL Server 2019 验收清单（供 Codex / 教师执行）

> **前置安全确认**：执行前先记录 5 个受保护库与 4 个上午真实备份文件的当前时间戳与大小，以便验收后比对零改动。

### Step 1：只读基线验收（零写入）
1. 启动服务并打开页面（未合入前可用 `work/antigravity/ag12-sql-integration/启动预览.cmd` 打开 `http://127.0.0.1:4330`，合入后用 `public/e24/启动第24课.cmd` 打开 `http://127.0.0.1:4274`）。
2. 在环境入口选择 **【查看已有实验】**：
   - [ ] 对象树自动识别已有 `XiangNong_Lab`、`_Full`、`_Diff`、`_Time`（即便缺少 `E24FourTables=StudentLab_v1`），归类为受保护只读库。
   - [ ] 展开库 → 查看 4 张表及列定义 → 右键表执行“选择前 1000 行”成功。
   - [ ] 运行 `03`、`04`、`07-四库对比.sql` 均正常返回结果，不再报错“只允许核对带有四表课堂标记的数据库”。
   - [ ] 右键 `XiangNong_Lab` → 任务 → 备份显示禁用，且明确提示“当前是已有实验数据库，已进入只读保护。”；库属性弹窗可正常打开并显示只读保护横幅。
3. 打开 **Web SSMS 备份历史**：
   - [ ] 真实列出 `msdb` 中的原生 SSMS 备份记录，展示实际磁盘大小 vs 逻辑备份大小，区分 6 类状态，不再笼统显示“本轮还没有备份记录”。
4. 打开虚拟桌面 **「此电脑」→ 本地磁盘 → 授权备份目录**：
   - [ ] 真实列出 `D:\SQLServer2019\Backup\` 下的 4 个合法课堂 `.bak`/`.trn` 文件及其真实大小/修改时间/路径，不混入系统库/无关文件/`XH24_T*`。
   - [ ] 测试面包屑、后退/前进/上一级、四列排序、F5 刷新、右键属性；确认尝试删除/重命名/移动真实备份文件被明确拦截。
5. 打开 **Web SSMS 还原数据库 → 源 → 设备 → `...` → 添加**：
   - [ ] 文件列表与「此电脑」完全一致；选中真实 `.bak`/`.trn` 后点击核验，正确调用 `RESTORE HEADERONLY`/`FILELISTONLY` 展示恢复链，`REPLACE` 默认未勾选且对受保护库目标拦截。

### Step 2：真实重复授课独立实验空间验收（写入仅限 `XN24_S2*`）
1. 在环境入口选择 **【开始新的独立实验】**：
   - [ ] 自动分配独立空间（如 `XN24_S2`）及独立备份子目录/前缀，界面诚实显示真实库名 `XN24_S2`。
   - [ ] 执行 `00`–`08` 完整四表流程（含完整备份、差异备份、日志备份、`_Full`/`_Diff`/`_Time` 还原与时间点恢复），确认每次备份完成后「此电脑」与备份历史自动刷新。
   - [ ] 刷新浏览器（F5），确认仍保持在 `XN24_S2` 空间且归属与历史不丢失。
2. 核对 5 个受保护库与 4 个上午真实备份文件：
   - [ ] 确认 5 个受保护库零修改、未新增 `E24FourTables` 扩展属性；4 个上午真实备份文件零改动。

### Step 3：既有官方验证脚本复跑
- [ ] 合入 `public/e24/` 后，由 Codex 运行 `node work/antigravity/ag06/check.mjs --live`（按既定白名单校验）及离线回归，确认全部通过。
