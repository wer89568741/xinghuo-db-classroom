# E21 值班手册 · T-SQL 批处理、控制流与函数自检指南

> 适用课次：第 21 次课（E21）· 工单 `T08A`（下）· 研发一组「湘农鲜达」项目
> 涵盖知识点：`K119`–`K129`（字符串/日期/类型转换函数、标量/内联表值/多语句表值函数、批处理与 `GO`、`BEGIN...END`、`IF...ELSE`、`CASE`、`WHILE`）
> 验证口径说明：本手册供学生课内与机房查阅，语法规范均按 SQL Server 官方 T-SQL 核对；标有「尚待机房验证」的操作须在本地 SSMS 练习库实测留痕。

---

## 一、研发一组 T-SQL 四条硬守则

1. **变量不过 `GO`**：`GO` 是 SSMS / `sqlcmd` 等客户端工具的批处理分隔符，不是 T-SQL 关键字。服务器每次只接收两个 `GO` 之间的一整批语句；前一批 `DECLARE` 的局部变量（`@var`）在批次结束时立即销毁，跨批引用必然触发 SQL Server 错误 `Msg 137`。
2. **控制流必加 `BEGIN...END`**：T-SQL **不看缩进**。无论 `IF`、`ELSE` 还是 `WHILE`，只要不加 `BEGIN...END`，就只控制紧随其后的**唯一一条语句**。哪怕只有一行，也建议统一显式加 `BEGIN...END`，防止后续同学加日志语句时造成无条件越权执行。
3. **数值 `CASE` 必查端点与 `NULL`**：连续金额区间划分（如退款金额 vs 实付金额）必须逐一核对开闭端点（`<`、`=`、`>`、`<= 0`）以及输入为 `NULL` 时的处理，绝不能让合法边界掉进 `ELSE` 被当成异常。
4. **先集合后循环，先内联后多语句**：统计合作社区间汇总优先写**内联表值函数（iTVF）**或直接集合查询；只有在确需多步临时表组装时才选用多语句表值函数（mTVF）；编写 `WHILE` 循环时必须保证步进变量在所有分支中都会推进，并加上最大轮次防死循环护栏。

---

## 二、核心概念与官方语法速查

### 2.1 批处理与 `GO`（K125）

| 核对维度 | 正确认识 | 常见误区 |
|---|---|---|
| `GO` 的本质 | 客户端工具（SSMS、`sqlcmd`）识别的批结束信号 | 误以为是 SQL 语句或事务提交命令 |
| 局部变量作用域 | 仅限于声明它所在的**当前批处理** | 误以为同一 `.sql` 文件里整页通用 |
| 部分选中执行 | 在 SSMS 里只拖选下半段按 F5，同样会丢失上半段 `DECLARE` | 误以为刚跑过一次上半段变量就一直留在内存里 |
| 必须独占批次的语句 | `CREATE FUNCTION`、`CREATE VIEW`、`CREATE PROCEDURE` 等定义语句须作为批处理首句，常在前后放 `GO` | 把 `DECLARE` 和 `CREATE FUNCTION` 混在同一批里报错 |

### 2.2 控制流语句与边界核查（K126–K129）

1. **`BEGIN...END` 与 `IF...ELSE`（K126、K127）**
   ```sql
   IF <布尔条件>
   BEGIN
       -- 多条语句必须完整包裹在 BEGIN...END 内
   END
   ELSE
   BEGIN
       -- 兜底分支
   END
   ```
   - 排查口诀：**看到缩进先找 `BEGIN`**。没有 `BEGIN...END` 的第二行缩进语句在语义上完全处于 `IF` 之外。
   - 如需在机房脚本中捕获运行时错误（例如除零、转换失败），可配合 `BEGIN TRY ... END TRY BEGIN CATCH ... END CATCH` 做错误捕获与提示。

2. **`CASE` 表达式（K128）**
   - 分为**简单 CASE**（等值匹配 `CASE @Code WHEN 'A' THEN ...`）与**搜索 CASE**（条件区间 `CASE WHEN ... THEN ...`）。
   - **重要特性**：`CASE` 按书写顺序自上而下短路求值，命中第一条 `WHEN` 后即停止；若所有 `WHEN` 均为假且省略 `ELSE`，返回 `NULL`。
   - **退款数轴检查法**（以实付 `@PaidAmount > 0` 为例）：
     - 输入缺值：`@PaidAmount IS NULL OR @RefundAmount IS NULL` → 参数缺失
     - 非正值：`@RefundAmount <= 0` → 无效退款
     - 真部分：`@RefundAmount < @PaidAmount` → 部分退款
     - **等号点**：`@RefundAmount = @PaidAmount` → 整单退款（最容易漏测！）
     - 超出值：`@RefundAmount > @PaidAmount` → 超额拒绝

3. **`WHILE` 循环（K129）**
   ```sql
   DECLARE @idx INT = 1, @maxLoop INT = 100;
   WHILE @idx <= @total AND @idx <= @maxLoop
   BEGIN
       -- 业务步骤；可用 CONTINUE 跳过本轮、BREAK 提前跳出
       SET @idx = @idx + 1; -- 注意：使用 CONTINUE 前也必须确保计数器已递增！
   END
   ```
   - 机房急救：若误运行死循环，立即点击 SSMS 工具栏红色「取消执行查询（`Alt+Break`）」按钮中断。

### 2.3 系统内置函数速查（K119–K121）

| 类别 | 常用 SQL Server 函数 | 湘农鲜达典型业务用途 |
|---|---|---|
| **字符串函数（K119）** | `LTRIM` / `RTRIM` / `TRIM`、`UPPER`、`LEFT`、`RIGHT`、`SUBSTRING`、`CHARINDEX`、`LEN` | 清理合作社编号前后空格、提取订单号前缀、脱敏显示手机号（`LEFT(Phone,3)+'****'+RIGHT(Phone,4)`） |
| **日期时间函数（K120）** | `GETDATE()`、`DATEDIFF`、`DATEADD`、`YEAR`/`MONTH`/`DAY`、`EOMONTH` | 计算下单距今天数（7 天售后窗）、定位月底日期与月度结算区间 `[月初, 下月初)` |
| **类型转换函数（K121）** | `CAST`、`CONVERT`、`TRY_CAST`、`TRY_CONVERT` | 安全解析外部文本金额/日期（非法字符串返回 `NULL` 而不中断整批）；将整型转为 `DECIMAL(10,2)` 防止整数除法截断 |

### 2.4 三类用户自定义函数选型对照（K122–K124）

| 维度 | 标量函数（K122） | 内联表值函数 iTVF（K123） | 多语句表值函数 mTVF（K124） |
|---|---|---|---|
| **返回类型** | 单个标量值（如 `NVARCHAR(20)`、`DECIMAL(10,2)`） | 一张虚拟结果表（`RETURNS TABLE`） | 一张显式定义的表变量（`RETURNS @T TABLE (...)`） |
| **函数体特征** | `BEGIN ... RETURN <标量>; END` | 仅含单条 `RETURN (SELECT ...)`，**无 `BEGIN...END`** | `BEGIN` 内可多步 `INSERT`/`UPDATE`/`IF`/`WHILE`，结尾 `RETURN;` |
| **调用方式** | 必须带两段式架构名：`SELECT dbo.fn_Name(...)` | 置于 `FROM` 子句：`SELECT * FROM dbo.tvf_Name(...)` | 置于 `FROM` 子句：`SELECT * FROM dbo.mstvf_Name(...)` |
| **性能与选型** | 适合小规模规则复用；大表逐行调用开销较高 | **报表查询首选**；优化器可像视图一样内联展开并利用索引 | 仅在单条 `SELECT` 无法表达多步状态组装时使用 |
| **限制红线** | 函数内不可直接修改基表数据、不可调用非确定性副作用操作 | 同左；汇总合作社时须注意用 `LEFT JOIN` + `COALESCE` 保留零成交社 | 表变量在旧版统计中易低估行数，大表关联需谨慎 |

---

## 三、机房实操前五项自检清单

1. **查连接库**：确认当前窗口在个人练习库而非 `master` 或受保护业务库。
2. **查 `GO` 边界**：`CREATE FUNCTION` 独立成批；需要共享 `@变量` 的 `DECLARE` 与 `SELECT` 留在同一批。
3. **查控制流块**：所有 `IF`/`ELSE`/`WHILE` 均已配齐 `BEGIN...END`。
4. **查五组边界**：至少用 `0.00`、`30.00`、`100.00`、`100.01` 与 `NULL` 逐一验证退款判定结果。
5. **查口径标注**：实验记录中如实区分「教学模拟」「静态语法核对」与「机房 SQL Server 实测」，未在 SSMS 跑过的项目必须留白或标「尚待机房验证」。
