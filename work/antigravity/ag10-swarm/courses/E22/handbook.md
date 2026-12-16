# 星火数科研发一组值班手册 · T08B 存储过程与触发器（E22）

> 适用课次：第 22 次课《存储过程与触发器》（课题：《苏瑾的最终测试》，工单 T08B，知识点 `K130`–`K138`）  
> 适用表结构：Stage 5 七表体系（核心联动 `dbo.Product`、`dbo.Orders`、`dbo.OrderItem`、`dbo.SettlementLog`）  
> 使用范围：学生与值班同事可查阅；本手册只提供职责规范、语法骨架与排错边界，不含完整教师参考解答。

---

## 一、存储过程与触发器如何分工？（K130、K134）

在“湘农鲜达”下单封装里，最容易犯的工程错就是**过程和触发器都去扣库存**，导致买 2 箱 `P1`、3 箱 `P2` 时库存从 `40/60` 直接掉成 `36/54`。研发一组确立如下**单一职责分工表**：

| 比较维度 | 存储过程（Stored Procedure） | 触发器（Trigger） |
| --- | --- | --- |
| **调用方式** | 显式调用：`EXEC dbo.usp_PlaceOrder ...` | 隐式执行：响应表上的 `INSERT/UPDATE/DELETE`（DML）或库级结构变更（DDL） |
| **参数能力** | 支持输入参数、默认参数、`OUTPUT` 输出参数与 `RETURN` 返回码 | 不支持传入自定义参数 |
| **湘农鲜达职责** | **唯一执行下单校验与库存扣减**，对外返回清晰业务状态码 | 响应 `OrderItem` 写入，自动按合作社汇总写入 `SettlementLog` 审计流水（**严禁再改库存**） |
| **主要优势** | 封装高频业务流程、减少网络往返、复用执行计划、统一权限入口 | 跨入口强制执行审计、派生同步或结构保护，无法被绕过 |

---

## 二、存储过程编写、OUTPUT 参数与对象管理（K131、K132、K133）

### 2.1 参数与 `OUTPUT` 双向声明铁律

- **输入参数**：可赋默认值（如 `@Qty INT = 1`），调用时按位置或按名称传参（推荐按名称 `@ProductID = 'P1'` 提高可读性）。
- **`OUTPUT` 输出参数**：用于向调用方回传状态码、生成单号或汇总金额。**定义存储过程时和 `EXEC` 调用时两边都必须显式写 `OUTPUT`**；若调用端漏写 `OUTPUT`，SQL Server 不会报语法错，但外部接收变量保持原值（通常为 `NULL`）。
- **`RETURN` 整数码**：习惯用 `0` 表示成功、非零负数/正数表示业务错误类别，不可用来返回字符串或结果集。

### 2.2 存储过程日常管理命令（K133）

- **创建或幂等更新**：SQL Server 2016 SP1 及以上推荐使用 `CREATE OR ALTER PROCEDURE dbo.usp_PlaceOrder ...`，既可首建也可原地修订并保留已有权限。
- **独立修改与删除**：`ALTER PROCEDURE ...` 修改既有定义；`DROP PROCEDURE IF EXISTS dbo.usp_PlaceOrder;` 安全清理废弃过程。
- **查看定义源码**：`EXEC sp_helptext N'dbo.usp_PlaceOrder';` 或查询系统视图 `sys.sql_modules`。

---

## 三、SQL Server DML 触发器与 `inserted`/`deleted` 逻辑表（K135、K137、K138）

### 3.1 逻辑表速查

| DML 事件 | `inserted` 逻辑表内容 | `deleted` 逻辑表内容 |
| --- | --- | --- |
| `INSERT` | 本次新插入的全部行 | 空（0 行） |
| `DELETE` | 空（0 行） | 本次被删除的全部行 |
| `UPDATE` | 更新后的新值行 | 更新前的旧值行 |

### 3.2 语句级触发铁律（严禁标量变量接 `inserted`！）

SQL Server 的 DML 触发器是**语句级（FOR EACH STATEMENT）**而非逐行触发：
- 当执行一条多行 `INSERT` 同时写入 `O2201` 的两行明细（`P1×2@59.00`、`P2×3@39.00`）时，触发器**只执行 1 次**，而 `inserted` 表内同时存在 **2 行**。
- 如果误写 `SELECT @pid = ProductID, @qty = Quantity FROM inserted;`，标量变量只会保留最后扫描到的一行，另一件商品与对应合作社的记录会静默丢失（库存错成 `38/60` 或 `40/57`，结算日志漏社）。
- **正确范式**：始终把 `inserted` 当成一张多行普通表参与集合运算——`FROM inserted AS i JOIN dbo.Product AS p ON p.ProductID = i.ProductID GROUP BY i.OrderID, p.CoopID`。

> **引擎语义差异红线（SQL Server vs SQLite）**：  
> SQLite 的触发器为行级（`FOR EACH ROW`），内部引用单行记录 `NEW`/`OLD`；SQL Server 为语句级，内部引用多行集合 `inserted`/`deleted`。**严禁用 SQLite 的行级触发器测试结果代替 SQL Server 多行触发器实测结论！**

---

## 四、数据库级 DDL 触发器（K136）

- **作用场景**：在直播封板窗口或运维关键期，拦截对当前数据库执行 `DROP_TABLE`、`ALTER_TABLE` 等危险结构变更，并通过 `EVENTDATA()` 记录操作者、语句和时间戳。
- **创建作用域**：必须指定 `ON DATABASE`（或实例级 `ON ALL SERVER`），而非挂载在单张表上。
- **安全停用与清理**：
  - 临时停用：`DISABLE TRIGGER trg_PreventSchemaDropDuringLivePrep ON DATABASE;`
  - 彻底删除：`DROP TRIGGER trg_PreventSchemaDropDuringLivePrep ON DATABASE;`（**漏写 `ON DATABASE` 会报错找不到触发器**）。

---

## 五、测试覆盖边界与交接自查（衔接 E23）

1. **三方对账口径（以多行样本 `O2201` 为例）**：
   - `Product` 库存变化：`P1` 从 `40 → 38`（差额 `-2`），`P2` 从 `60 → 57`（差额 `-3`）；
   - `OrderItem` 明细小计：`2 × 59.00 = 118.00`、`3 × 39.00 = 117.00`，订单总额 `235.00`；
   - `SettlementLog` 分社汇总：`COOP_A = 118.00`、`COOP_B = 117.00`，合计 `235.00`。
2. **警惕宽松测试的盲区**：
   - 起始库存 `100` 箱下双窗口各买 `1` 箱双双成功（余 `98` 箱），只能证明常规库存下单未报语法或双扣错，**绝不能证明库存仅剩 `1` 箱时并发抢购不会超卖**。
   - 凡尚未实测的极低库存并发边界，必须如实写进交接声明的“待测风险栏”，交由下一轮压测（E23）验证。
