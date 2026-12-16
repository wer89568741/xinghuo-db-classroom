# 湘农鲜达 · 全学期数据库结构渐进演进总规范（DATA EVOLUTION MASTER）

> **所属角色**：A05 数据库总设计师（`a-db-architect`）  
> **版本与基线**：v1.0.0 · 2026-12-15 · 对齐 [PRD v1.3](../../../../docs/PRD_v1.3_星火数科_实习生的一学期_数据库篇.md)、[课程与工单映射](../../../../docs/星火数科_启动评审/课程与工单映射.json)、[D1 合成数据与验收边界](../../../data/review.md) 与 [AG06 第 24 课交接](../../ag06/HANDOFF.md)  
> **配套机读文件**：[schema-evolution.json](schema-evolution.json) · [synthetic-datasets.json](synthetic-datasets.json) · [verify_math.py](verify_math.py) · [math-check-report.json](math-check-report.json)

---

## 1. 核心架构原则与不可逾越的红线

1. **严格渐进演进（严禁初学者阶段塞入七表）**：全学期 24 次课分为 **6 个演进阶段（Stage 1–6）**。E01–E05 用纸单、冲突 Excel 与 E-R 图建立需求认知；E06–E07 用三张小关系样本演练关系代数与演算；E08–E10 仅建**三表试运行库**（`Product`、`Customer`、`Orders`）；直到 E11–E14 亲历宽表异常与规范化推导后，才正式升级至**完整七表**。
2. **E24 特别约定（严禁擅自改回七表）**：遵循任课教师 2026-12-15 最新明确要求，第 24 课《数据库维护与安全管理》采用与 14 页图文学生操作手册完全一致的 **`XiangNong_Lab` 四表版本**（`dbo.Product`、`dbo.Customer`、`dbo.Orders`、`dbo.OrderItem`），脚本真源为 [public/e24/lab/](../../../../public/e24/lab/)。原七表参考脚本仅归档于 [20261215-七表脚本备份](../../ag06/evidence/20261215-七表脚本备份/01-建表和初始化数据.sql)，任何课程包与工具**绝不得擅自改回七表**。
3. **本机保护库与离线安全边界**：严禁连接或修改本机受保护的 5 个真实 SQL Server 数据库（`XiangNong_Lab`、`XiangNong_Lab_Full`、`XiangNong_Lab_Diff`、`XiangNong_Lab_Time`、`XN24_01`）。本方案所有数字复算均在离线内存 Python/SQLite 环境下完成并明确标明验证口径。
4. **隐私与合成数据红线**：全部表数据均使用课程合成数据。手机号统一使用 `00000000001`–`00000000009` 占位号，座机号使用 `0745-0000001` 等虚拟号，不含任何真实学生、真实客户、成绩或真实订单。
5. **多批发货边界**：仓库“本车已发完”对应的分批发货（`Shipment` / `ShipmentItem`）明确列为**核心七表之外的扩展记录**。数据库七表负责记录订单、明细、库存与结算，分批物流签收事实须另向仓库核实，不在首期强塞第八张表。

---

## 2. 六阶段演进总览

```mermaid
flowchart LR
    S1["Stage 1 (E01-E05)<br/>纸单/冲突Excel/E-R图<br/>初始关系模式"]
    S2["Stage 2 (E06-E07)<br/>三表关系样本集<br/>含取消单反例"]
    S3["Stage 3 (E08-E10)<br/>三表试运行库<br/>Product/Customer/Orders"]
    S4["Stage 4 (E11-E14)<br/>宽表异常->E12独立改价<br/>->规范化升级七表"]
    S5["Stage 5 (E15-E23)<br/>七表查询/月报/视图索引<br/>游标/T-SQL/过程触发器/并发"]
    S6["Stage 6 (E24 特别约定)<br/>XiangNong_Lab 四表手册版<br/>备份链/STOPAT/最小权限"]

    S1 --> S2 --> S3 --> S4 --> S5 --> S6
```

---

## 3. 各阶段数据库结构与业务闭环详述

### Stage 1（E01–E05 · T01）：纸质单据、冲突台账与概念/逻辑建模

- **禁用项**：本阶段不建 SQL 数据库表，不提前剧透七表物理脚本。
- **核心教学载体与数字闭环**：
  - **E01 纸单对账**：桥头合作社手写接单条记 `5 箱`黔阳冰糖橙，仓库发货登记记 `3 箱`并备注“本车已发完”。表面差 `2 箱`，但因缺少订单号、顾客唯一编号、批次数与签收凭证，**不能直接补发**。
  - **E02 三份冲突 Excel 台账**：基线版（09:00）有两位同名“陈老师”（5 箱 + 3 箱 = 8 箱）；合作社（09:20）把第 1 行地址改为“麓山路 18 号”；仓库（09:35）基于旧副本把第 1 行数量改为 4 箱并覆盖保存，直接造成合作社地址修改**丢失更新（Lost Update）**。
  - **E03–E04 实体识别与 E-R 转换**：拆分 `Cooperative`、`Product`、`Customer`、`Orders` 及多对多联系转换表 `OrderItem(OrderID, ProductID, Quantity, UnitPrice)`。以混合订单 `O0401`（P1 昨日成交价 `55×5=275` + P2 `39×2=78`，合计 **353 元**；若误用现价 `59×5+39×2=373` 元则多算 20 元）证明历史成交单价必须独立保存；单列多批发货 `SH01(3箱)+SH02(2箱)` 为七表外扩展记录。
  - **E05 逻辑 vs 物理设计**：改字段/主外键影响逻辑模型须业务方确认；调索引/文件组属物理设计不改业务含义。同时亮出三家签约合作社名单（`COOP_A`、`COOP_B`、`COOP_C`）与旧表仅两家的伏笔。

---

### Stage 2（E06–E07 · T02）：关系代数与关系演算教学样本集

为便于课堂手算与投影/连接/差集追踪，仅使用 3 张精简样本表：
- `Cooperative(CoopID PK, CoopName, County)`：3 家签约合作社（`COOP_A` 洪江市、`COOP_B` 永顺县、`COOP_C` 安化县）。
- `Product(ProductID PK, ProductName, CoopID FK, OnSale, Price)`：4 款商品（含 1 款下架商品 `P5`，验证 `OnSale = 1` 筛选后洪江市在售仅 `P1`；全部商品编号严格遵守 `^P[1-9]\d*$`）。
- `SampleOrders(OrderID PK, CoopID FK, Amount, Status)`：3 笔订单（`COOP_A` 已支付 100、`COOP_B` 已支付 200、`COOP_C` **已取消** 60）。

**核心教学结论**：
- 差运算找零成交社：$\pi_{\text{CoopID}}(\text{Cooperative}) - \pi_{\text{CoopID}}(\sigma_{\text{Status='已支付'}}(\text{SampleOrders})) = \{\text{COOP\_C}\}$。
- 等价性反例（E07）：“从未下单的合作社”结果为 $\emptyset$，而“没有已支付订单的合作社”结果为 $\{\text{COOP\_C}\}$，由此推翻两条规则的等价性（此时仅作为测试反例存入手册，不提前断定 E17 真实月报）。

---

### Stage 3（E08–E10 · T04，E09 跨 T05）：三表试运行库（`db-e09.1`）

严格限定仅 3 张试运行表，与 [src/lesson/engine.ts](../../../../src/lesson/engine.ts) 和 [src/demo/lab.ts](../../../../src/demo/lab.ts) 完全对齐：

| 表名 | 字段与逻辑类型 | SQL Server 建议类型 | 关键约束与对照变量 | 初始行数 |
| --- | --- | --- | --- | --- |
| `Product` | `ProductID`, `ProductName`, `Stock`, (`Origin` E10新增) | `VARCHAR(10)`, `NVARCHAR(50)`, `INT`, `NVARCHAR(20)` | `PK(ProductID)`, `NOT NULL`, **`CHECK (Stock >= 0)`（E09 库存组开关）** | 1（`P1` 黔阳冰糖橙，`Stock=5`） |
| `Customer` | `CustomerID` | `VARCHAR(10)` | `PK(CustomerID)`, `NOT NULL` | 2（`C1`, `C2`，**无 `C999`**） |
| `Orders` | `OrderID`, `CustomerID` | `INT`, `VARCHAR(10)` | `PK(OrderID)`, **`FK(CustomerID)->Customer`（E09 外键组开关）** | 4（`1->C1, 2->C2, 3->C1, 4->C2`） |

**E09 控制变量对照矩阵**（每轮使用干净副本，库存组固定开启 FK，外键组固定开启 CHECK）：
- 写入 `Stock = -5`：无 CHECK 成功变 `-5`（失真） / 有 CHECK 拒绝且回查仍为 `5`。
- 写入 `Stock = 0` / `8`：有无 CHECK 均成功写为 `0` / `8`（验证 `>= 0` 而非 `> 0`）。
- 新增第 5 单给 `C999`：无 FK 成功成 5 单且出现 `1` 条无主订单 / 有 FK 拒绝且仍为 `4` 单、`0` 无主单。
- 新增第 5 单给 `C1`：有无 FK 均成功成 5 单且 `0` 无主单。

**E10 独立实验闭环**：
- 保留原数据执行 `ALTER TABLE Product ADD Origin NVARCHAR(20) NULL` 并回填 `'黔阳'`；
- 异库首跑与同库幂等重跑后，三表行数始终保持 **1 / 2 / 4**，`P1` 库存仍为 **5** 且产地为 **`黔阳`**；
- 末尾 15 分钟在个人独立副本迁移 `OrderItem(OrderID, ProductID, Quantity)`，验证合法写入与 `Quantity=0`、`ProductID='P999'` 两类反例。

---

### Stage 4（E11–E14 · T03 & E12 T05）：宽表异常 → E12 独立改价副本 → 完整七表定稿

1. **E11 原始宽表反例（`RawOrderSheet`）**：10 行合成记录中 `COOP_A` 重复出现 **8 行**且因漏改出现 **3 个冲突电话号码**（`0745-0000001` / `0000002` / `0000003`），精确展示更新异常；新合作社无订单无法插入（插入异常）；删 `COOP_C` 唯一记录丢失合作社信息（删除异常）。
2. **E12 独立改价副本（`db-e12.1`）**：与规范化主线解耦，仅含三款商品 `P1` 黔阳冰糖橙(2元)、`P2` 湘西猕猴桃(3元)、`P3` 炎陵黄桃(4元)。误跑 `UPDATE Product SET Price = 1;` 影响 3 行全成 `(1,1,1)` → 留证并复位至 `(2,3,4)` → 先 `SELECT` 预览 `P1`（1 行） → 再带 `WHERE ProductID = 'P1'` 更新，影响 1 行，回查 `(1,3,4)`。复位只清本实验副本，不碰班级存档。
3. **E13–E14 规范化拆分与七表定稿**：经候选码识别、1NF → 2NF（消除 `(OrderID, ProductID)` 部分依赖）→ 3NF/BCNF（消除合作社与分类传递依赖）及样本订单 `O1401` 无损回连校验（历史成交总额 **149.00 元**，区别于商品现价误算 **157.00 元**），正式确立**核心七表**：

| 序号 | 表名 | 中文名 | 主码 | 外码与核心约束 |
| --- | --- | --- | --- | --- |
| 1 | `Cooperative` | 合作社 | `CoopID` | `CoopName`, `County`, `ContactPhone` 均 `NOT NULL` |
| 2 | `Category` | 商品分类 | `CategoryID` | `CategoryName NOT NULL UNIQUE` |
| 3 | `Product` | 商品 | `ProductID` | `FK(CoopID)->Cooperative`, `FK(CategoryID)->Category`, `CHECK(Price>0)`, `CHECK(Stock>=0)` |
| 4 | `Customer` | 顾客 | `CustomerID` | `Name`, `Phone`, `Address`, `City` 均 `NOT NULL`（脱敏占位数据） |
| 5 | `Orders` | 订单 | `OrderID` | `FK(CustomerID)->Customer`, `OrderTime DATETIME2(3)`, `Status` 值域检查 |
| 6 | `OrderItem` | 订单明细 | `(OrderID, ProductID)` | `FK(OrderID)`, `FK(ProductID)`, `CHECK(Quantity>0)`, `CHECK(UnitPrice>0)` |
| 7 | `SettlementLog` | 结算日志 | `LogID (IDENTITY)` | `FK(OrderID)`, `FK(CoopID)`, `UNIQUE(OrderID, CoopID, LogType)` |

---

### Stage 5（E15–E23 · T05–T09）：基于七表（及对应子集）的查询、编程与并发

- **E15–E17 月报与口径（`db-e17.1`）**：报告月 `2026-10`（区间 `[2026-10-01, 2026-11-01)`）。签约三社 `A/B/C` 对应成交 `100 / 200 / 0`（`C` 仅有一笔 60 元已取消单）。
  - 错误写法 `LEFT JOIN ... WHERE o.Status = '已支付'` 将左连接退化为内连接，仅输出 2 行（漏 `C`）；
  - 修正后输出 3 行 `A=100, B=200, C=0`，总额 **300 元**；运营问已成交社均值 **`300 ÷ 2 = 150 元`**，县里问全部签约社均值 **`300 ÷ 3 = 100 元`**，另交零成交回访名单 **`[C]`（1 家）**；
  - 配套防硬编码交叉数据集 `alternateOrders`（`A=122, B=0, C=207`，合计 `329`）。
- **E18 视图与索引**：建运营月报视图 `vw_CoopMonthlySales`（不可更新聚合视图）与 `IX_Orders_Status_OrderTime` 等非聚集索引，明确区分沙盒结果一致性检查与机房 SQL Server 执行计划/IO 实测。
- **E19 游标与跨社退货**：订单 `O1901` 含 `COOP_A` `118 元` + `COOP_B` `39 元`（总额 `157 元`）；退货 `P2` 1 件（`39 元`）仅冲回 `COOP_B`，净结算 `COOP_A=118, COOP_B=0`，合计 `118 元`。
- **E20–E21 T-SQL 精度、尾差与 GO 批次**：演示整数除法截断（`60/100=0`、`1/3=0`）、`10.00` 元均分 3 份逐行舍入得 `3.33×3=9.99`（差 **`0.01` 元**尾差，归属须由业务方确认）、退款 `CASE` 边界（`0.00` 无效 / `30.00` 部分退 / `100.00` 整单退 / `100.01` 超额拒绝）与跨 `GO` 局部变量作用域报错 `137`。
- **E22 存储过程与触发器**：多行明细下单 `O2201`（`P1×2, P2×3`，总额 `235 元`，起点 `40/60` → 正确余额 **`38/57`**；双扣漏洞变 `36/54`；标量触发器漏行变 `38/60` 或 `40/57`）。确立“存储过程原子扣库存、触发器按集合聚合 `inserted` 写结算日志”的单一职责原则。
- **E23 直播夜事务与并发**：
  1. 先独立核实 `COOP_C` 直播期（`2026-12-10`）首笔有效订单 `O2301`（`P3` 安化黑茶 1×88 = **88 元**），**绝不回写 E17 历史月报**；
  2. 再进入“最后一箱冰糖橙”（`P1` 剩余 `Stock=1`）双会话争抢：修复前先查后改导致两单成功或双成功通知超卖；修复后用事务内条件原子更新 `WHERE ProductID = 'P1' AND Stock >= 1` 配合 `@@ROWCOUNT = 1`，保证严格 **1 单成功、1 单售罄、最终库存 0**；支持彩排提前发现（无正式受害者）与正式抢购发现双剧情分支；
  3. 死锁独立实验：会话 A/B 交叉锁 `P1`/`P2` 复现 `1205`，通过统一按 `ProductID` 升序加锁消除。

---

### Stage 6（E24 特别约定 · T10）：`XiangNong_Lab` 四表学生手册版本

> [!IMPORTANT]
> 本阶段严格对齐教师 2026-12-15 拍板的 14 页图文学生操作手册与 [public/e24/lab/](../../../../public/e24/lab/) 脚本，**绝不擅自改回七表**！

#### 与 Stage 5 七表的衔接对照

| Stage 5 七表 | Stage 6 E24 四表手册版（`XiangNong_Lab`） | 衔接与差异说明 |
| --- | --- | --- |
| `Product`（7 列） | `dbo.Product(ProductID, ProductName, Price, Stock)` | 聚焦价格与库存校验，折叠合作社与分类外键 |
| `Customer`（5 列） | `dbo.Customer(CustomerID, Name, Phone, City)` | 折叠 `Address`，`Phone`/`City` 允许为空以匹配手册 |
| `Orders`（`datetime2(3)`） | `dbo.Orders(OrderID, CustomerID, OrderTime datetime, Status)` | 订单号系列 `O24048–O24052` |
| `OrderItem`（4 列） | `dbo.OrderItem(OrderID, ProductID, Quantity, UnitPrice)` | 复合主键 `(OrderID, ProductID)`，`CHECK(Quantity > 0)` |
| `Cooperative` / `Category` / `SettlementLog` | *本课实验库折叠省略* | 合作社归属与分社对账规则由 Stage 5 文档与值班手册承接，降低备份还原认知噪音 |

#### 四库演进精确快照（对齐 `01–07` 脚本）

| 快照 / 数据库 | 恢复链节点 | 订单数 | 明细数 | 库存总数 | 关键订单 | 4 款商品售价（P1/P2/P3/P4） |
| --- | --- | ---: | ---: | ---: | --- | --- |
| `XiangNong_Lab_Full` | `01` 初始化 + 完整备份 | 3 | 4 | **155** | O24048–O24050 | `59 / 39 / 88 / 68` |
| `XiangNong_Lab_Diff` | `02` 李四下单（206元）+ 差异备份 | 4 | 6 | **152** | 含 `O24051` | `59 / 39 / 88 / 68` |
| `XiangNong_Lab_Time` | 日志1 + `05` 王五下单（185元）+ 日志2(`STOPAT`) | 5 | 8 | **148** | 含 `O24051`、`O24052` | `59 / 39 / 88 / 68` |
| `XiangNong_Lab`（事故后） | `06` 模拟全表误改价 | 5 | 8 | **148** | 含 `O24051`、`O24052` | **`1 / 1 / 1 / 1`** |

权限演示（`08-教师权限管理演示.sql`，仅教师端使用、不发学生包）在 `XiangNong_Lab` 上验证脱敏视图 `dbo.vw_DeliveryLookup`（电话 `000****0002`）、`xn_kefu` 越权查 `Customer` / 改 `Orders` 均报 **`229`**、`xn_audit` (`db_datareader`) 删 `OrderItem` 报 **`229`**、`REVOKE` 后同一身份复查报 **`229`**，且每次 `EXECUTE AS` 均同连接 `REVERT`。

---

## 4. 全学期 24 课数据库演进映射速查表

| 课次 | 课题 | 工单 | 阶段 | 数据库载体 | 关键校验数字 | 关联反例 |
| --- | --- | --- | --- | --- | --- | --- |
| E01 | 入职与工具准备 | T01 | Stage 1 | 纸单对账 | 5 箱 vs 3 箱（差 2 箱待查） | — |
| E02 | 数据管理与数据库系统 | T01 | Stage 1 | 三份冲突 Excel | 3 版本 / 1 丢更新 / 2 同名 | AP-12 |
| E03 | 数据模型、实体与联系 | T01 | Stage 1 | 概念实体草图 | 2 位陈老师 / 55 元 vs 59 元 | AP-01 |
| E04 | 实验一 · E-R 图转关系模型 | T01 | Stage 1 | E-R 图与关系模式 | 混合订单 353 元 / 2 批扩展 | AP-01, AP-02 |
| E05 | 逻辑设计与物理设计 | T01 | Stage 1 | 变更边界与名单 | 签约 3 社 vs 旧表 2 社 | AP-08 |
| E06 | 关系代数基本与组合运算 | T02 | Stage 2 | 关系样本 3 表 | 差集找回 `COOP_C` | AP-05 |
| E07 | 关系演算、安全性与等价性 | T02 | Stage 2 | 关系样本 3 表 | 从未下单 0 vs 无成交 1 | AP-03, AP-05 |
| E08 | SQL Server 概述 | T04 | Stage 3 | SSMS 实例与系统库 | 4 系统库核对 | AP-13 |
| E09 | 建库、建表、完整性与数据操作 | T04/T05 | Stage 3 | 三表对照副本 `db-e09.1` | P1=5；-5/0/8；4单；C999/C1 | AP-01, AP-02 |
| E10 | 实验二 · 创建和管理数据库与表 | T04 | Stage 3 | 空库建三表 + 补产地 + 个人明细 | 1/2/4 行；P1=5；Origin=黔阳 | AP-01, AP-02 |
| E11 | 设计异常与函数依赖 | T03 | Stage 4 | 原始宽表 `RawOrderSheet` | `COOP_A` 8 行 / 3 冲突电话 | AP-01 |
| E12 | 实验三 · 表的数据操作 | T05 | Stage 4 | 独立改价副本 `db-e12.1` | (2,3,4)→(1,1,1)→(1,3,4) | AP-04 |
| E13 | 范式与候选码 | T03 | Stage 4 | 宽表拆分对比 | 1NF→2NF→3NF/BCNF 拆出 7 表 | AP-01 |
| E14 | 模式分解 | T03 | Stage 4 | 完整七表定稿 | 7 表无损回连 O1401=149 元 | AP-01, AP-05 |
| E15 | 简单查询、连接、子查询与统计 | T05/T06 | Stage 5 | 七表查询预演 | 成交 2 社 / 签约 3 社 / 300 元 | AP-03, AP-05, AP-06 |
| E16 | 实验四 · 简单查询 | T05 | Stage 5 | 七表单表分组 | WHERE vs HAVING | AP-03, AP-06 |
| E17 | 实验五 · 高级查询 | T06 | Stage 5 | 月报子集 `db-e17.1` | A=100,B=200,C=0；150 vs 100 | AP-03, AP-05, AP-06 |
| E18 | 视图与索引 | T07 | Stage 5 | 七表 + 视图/索引 | 3 行视图一致 + 执行计划 | AP-07, AP-08 |
| E19 | 游标 | T07 | Stage 5 | 七表跨社退货对账 | 毛额 157 / 退 B 39 / 净 118 | AP-09 |
| E20 | T-SQL 基础、数据类型与表达式 | T08A | Stage 5 | 七表结算试算（上） | 60/100=0；10/3→9.99 差 0.01 | AP-10 |
| E21 | 批处理、控制流与函数 | T08A | Stage 5 | T-SQL 批次与函数（下） | 0/30/100/100.01；GO 报 137 | AP-10 |
| E22 | 存储过程与触发器 | T08B | Stage 5 | 过程+触发器多行下单 | 40/60→38/57（非双扣 36/54） | AP-11 |
| E23 | 事务与并发控制 | T09 | Stage 5 | 最后一箱 + 独立死锁 | C 首单 88；1箱→1单0库；1205 | AP-12 |
| E24 | 数据库维护与安全管理 | T10 | Stage 6 | **`XiangNong_Lab` 四表手册版** | 3/4/155 → 4/6/152 → 5/8/148；229 | AP-04, AP-07, AP-13 |

---

## 5. 待业务核定项（沿用 D1 审查口径，不冒充已验收结论）

1. **金额分摊尾差归属**：E20 `10.00 ÷ 3` 产生的 `0.01` 元尾差，归首项、末项或平台补贴须由业务方确认；
2. **正式状态流与跨月退款**：目前 E17 仅覆盖报告月内 `已支付`/`已取消`（区间 `[月初, 下月初)`），跨月取消与退款冲回期间留待业务确认；
3. **机房实测清单**：目标机房 SQL Server/SSMS 实际版本、学生机建库权限、E18 真实逻辑读 IO、E21–E23 真并发与 1205 死锁演示均须标“尚待机房验证”，课前在机房实测补齐证据。
