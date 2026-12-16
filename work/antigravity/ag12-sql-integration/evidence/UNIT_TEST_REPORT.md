# AG12 离线单元测试与模拟适配器验证报告（UNIT_TEST_REPORT）

> **测试性质声明**：离线单元测试 / 模拟适配器（未连接真实 SQL Server）。本报告全部用例均通过纯内存 Mock SQL Server 与 Mock FS 适配器执行（`liveSqlServerConnected: false`），**未连接也未写入任何真实 SQL Server 实例或真实磁盘备份文件**。

- **执行时间**：2026-12-15T14:44:05.475Z ~ 2026-12-15T14:44:06.435Z
- **被测目标**：`work/antigravity/ag12-sql-integration/e24/`
- **总体结果**：**ALL GREEN（13/13 场景全部通过）**（通过 24 / 总计 24，失败 0）

## 场景覆盖矩阵（A–M）

| 场景 | 验证主题 | 用例数 | 通过 | 失败 | 状态 |
|------|---------|-------|------|------|------|
| **A** | 干净实验完整四表流程（00–08 / 3→4→5 订单 / STOPAT / 08 权限） | 2 | 2 | 0 | PASS |
| **B** | 已有四表库无扩展属性（允许只读浏览与 03/04/07 对比，严禁写入/备份/补写扩展属性） | 1 | 1 | 0 | PASS |
| **C** | 原生 SSMS 4 个备份文件真实磁盘扫描（无硬编码文件名，自动过滤无关文件） | 1 | 1 | 0 | PASS |
| **D** | msdb 有历史但物理磁盘文件缺失（history_without_file / missing） | 2 | 2 | 0 | PASS |
| **E** | 磁盘有合法备份文件但 msdb 历史不完整（file_without_complete_history / 未验链前不可安全还原） | 1 | 1 | 0 | PASS |
| **F** | 同名数据库表结构不匹配（schema_mismatch 拦截与清晰中文提示） | 1 | 1 | 0 | PASS |
| **G** | 重复授课独立实验空间（XN24_S2 隔离四库、脚本适配、受保护 5 库零触碰） | 2 | 2 | 0 | PASS |
| **H** | 真实模式与模拟模式干净切换（绝不伪装模拟为真实） | 2 | 2 | 0 | PASS |
| **I** | 此电脑文件资源管理器与 SSMS 还原设备选择器返回完全一致的授权文件清单 | 2 | 2 | 0 | PASS |
| **J** | 受保护 5 库与真实备份文件防写/删/改/移动/REPLACE 保护 | 4 | 4 | 0 | PASS |
| **K** | 权限不足、SQL 服务不可用、连接中断诚实报错与脱敏（绝不谎报权限全通过） | 2 | 2 | 0 | PASS |
| **L** | 错误顺序、错差异基线、日志断链、多备份集、目标库/物理文件冲突与 REPLACE 拦截 | 2 | 2 | 0 | PASS |
| **M** | 浏览器刷新与重连持久化保留空间归属、模式与历史 | 2 | 2 | 0 | PASS |

## 用例明细

| 用例编号 | 场景 | 测试项 | 耗时(ms) | 结果 | 备注/错误 |
|----------|------|--------|---------|------|-----------|
| A-01 | A | 九份四表脚本（00–08）与离线包同版，嵌套注释和字符串内 GO 不分批 | 43 | PASS | 通过（离线模拟） |
| A-02 | A | 完整四表模拟主流程（00→建库→01→完整备份→02李四→差异备份→_Full/_Diff→03/04→Log1→05王五→06事故→Log2→_Time STOPAT→07四库对比→08权限） | 103 | PASS | 通过（离线模拟） |
| H-01 | H | 模拟环境元信息诚实标识为模拟数据库，绝不伪装成真实 SQL Server | 1 | PASS | 通过（离线模拟） |
| J-01 | J | 核心模块对受保护历史库/非本轮归属库严格拦截写脚本、备份、还原、改恢复模式与覆盖建库 | 61 | PASS | 通过（离线模拟） |
| L-01 | L | core 恢复链校验拒绝错误顺序、错误差异基线、日志缺口 4305、过早 4326、大容量段 4327 | 43 | PASS | 通过（离线模拟） |
| M-01 | M | 浏览器刷新/恢复快照保留 spaceId、envMode、viewMode、sid 与实训归属，并拒绝跨课程/跨轮次错恢复 | 1 | PASS | 通过（离线模拟） |
| C-01 | C | 真实磁盘扫描发现原生 SSMS 4 个备份文件（任意合法课堂命名，不硬编码），过滤 XH24_T* / 系统库 / 无关文件 | 54 | PASS | 通过（离线模拟） |
| D-01 | D | msdb 有备份历史但物理文件缺失（ENOENT）时准确报告 status=missing 与 history_without_file | 1 | PASS | 通过（离线模拟） |
| E-01 | E | 磁盘有合法备份文件但 msdb 历史不完整时报告 history_incomplete / file_without_complete_history 且未验链前 chainVerified=false | 1 | PASS | 通过（离线模拟） |
| I-01 | I | Explorer listDirectory 与 SSMS 设备选择器共享同一份 mounts 与 disk 授权清单，结果完全一致 | 4 | PASS | 通过（离线模拟） |
| J-02 | J | 严格拦截路径穿越（..）、符号链接、硬链接、空文件、同名覆盖，并定义真实文件只读保护错误 | 4 | PASS | 通过（离线模拟） |
| K-01 | K | 备份目录或文件权限拒绝（EACCES/EPERM）时诚实返回 permission_denied 并脱敏宿主机路径与用户名 | 2 | PASS | 通过（离线模拟） |
| B-01 | B | 无 E24FourTables 扩展属性的已有四表库（XiangNong_Lab*）：schemaMatch=true、readAllowed=true、writeAllowed=false，可查表列/前1000行/03/04/07/属性/备份历史，禁写与禁补写扩展属性 | 101 | PASS | 通过（离线模拟） |
| D-02 | D | engine 准确区分 current_round / prior_round / native_ssms / history_without_file / file_without_complete_history | 5 | PASS | 通过（离线模拟） |
| F-01 | F | 同名数据库表结构不匹配时归类为 schema_mismatch，readAllowed=false、writeAllowed=false，清晰中文拦截 | 8 | PASS | 通过（离线模拟） |
| G-01 | G | 已有 XiangNong_Lab* 时创建独立实验空间（XN24_S2），拥有独立四库名与备份前缀，受保护 5 库完全不受影响，bridge 白名单放行 | 18 | PASS | 通过（离线模拟） |
| H-02 | H | engine setMode 在 real 与 simulation 间干净切换，envStatus 诚实反映当前模式 | 3 | PASS | 通过（离线模拟） |
| J-03 | J | 受保护 5 库（XiangNong_Lab/_Full/_Diff/_Time/XN24_01）全部归类 protected_five，严禁任何写/删/改/REPLACE | 7 | PASS | 通过（离线模拟） |
| K-02 | K | canCreate=0 权限不足、SQL 服务不可用、连接中断时 envStatus 诚实返回 warning/blocked/offline，绝不谎报全部通过 | 3 | PASS | 通过（离线模拟） |
| L-02 | L | inspectBackups 完整检测：正常链通过、错序拦截、错差异基线拦截、日志断链拦截、多备份集解析、目标库/物理文件冲突拦截 | 45 | PASS | 通过（离线模拟） |
| M-02 | M | 使用同一 sid 与 spaceId 重新调用 meta/connect 后，实验空间归属、模式与历史完整保留 | 4 | PASS | 通过（离线模拟） |
| I-02 | I | HTTP /api/version、/api/connect、/api/fs/list、/api/fs/properties 与 /api/backup/history 完整联通且返回一致文件清单 | 187 | PASS | 通过（离线模拟） |
| J-04 | J | HTTP /api/fs/delete、/api/fs/rename、/api/fs/move 对真实备份文件一律返回 HTTP 403 只读保护错误 | 19 | PASS | 通过（离线模拟） |
| G-02 | G | AG11 公共环境管理接口 /api/env/status、/api/env/spaces、/api/env/create-space、/api/env/select-space、/api/env/mode 契约完整通过 | 45 | PASS | 通过（离线模拟） |
