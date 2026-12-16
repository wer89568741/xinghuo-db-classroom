# E04 常见错图反例解剖与恢复指引（教师演示与静态核对资料）

> **验证口径**：`静态语法核对` + `教学模拟`（不连接 SQL Server，严禁放入 `student/` 目录）
> **适用环节**：第二节第 1 环节（反例对照工坊）与教师巡堂纠偏

---

## 反例一：把业务实体画成“上下层级组织架构图”

### 1. 错误结构示意（陈一航白板初稿）

```text
Cooperative (合作社)
   └── 1:N ──▶ Product (商品)
                  └── 1:N ──▶ Orders (订单)
```

对应错误关系模式：

```text
Orders(OrderID [PK], CustomerID, ProductID [FK], Quantity, OrderTime)
```

### 2. 用混合订单 `O0401` 现场击破

- `O0401`（顾客 `C1` 陈明远）在同一张订单中购买了：
  - `COOP_A` 桥头合作社的 `P1` 黔阳冰糖橙 `5` 箱（成交价 `55` 元/箱）
  - `COOP_B` 青溪合作社的 `P5` 永兴黄桃 `2` 箱（成交价 `48` 元/箱）
- **撞墙结果**：
  1. 若把 `O0401` 写进 `Orders` 两行（一行填 `P1`，一行填 `P5`），立即违反 `OrderID` 作为主码的**唯一性**（重复主键 `O0401`）。
  2. 若强行只保留一行，则必须把一笔跨社订单拆成两张假订单号，扭曲客户真实下单事实。
  3. 合作社与订单之间并非上下级行政管辖，一单可跨两家合作社、一品（`P1`）又可出现在 `O0401` 与 `O0402` 两笔订单中。

### 3. 正确恢复路径

打散树状层级，将 `Orders` 与 `Product` 改为平级实体，之间标注 `M:N` “包含”联系，再单独转换为关联表 `OrderItem`。

---

## 反例二：把商品编号塞进订单表，制造“重复列”

### 1. 错误结构示意（常见偷懒转换）

```text
Orders(
  OrderID [PK], CustomerID [FK], OrderTime, Status,
  ProductID_1, Qty_1, Price_1,
  ProductID_2, Qty_2, Price_2
)
```

填入 `O0401` 和 `O0402` 后看似能勉强塞下：

| OrderID | CustomerID | ProductID_1 | Qty_1 | Price_1 | ProductID_2 | Qty_2 | Price_2 |
|---|---|---|---|---|---|---|---|
| O0401 | C1 | P1 | 5 | 55 | P5 | 2 | 48 |
| O0402 | C2 | P1 | 3 | 59 | P3 | 1 | 39 |

### 2. 三大结构性致命缺陷

1. **列数上限写死**：只要顾客在 `O0401` 里再多买 1 箱 `P3` 湘西高山猕猴桃（第 3 种水果），表结构当场溢出，难道每次客户多买一种水果就改表加 `ProductID_3`、`ProductID_4`？
2. **稀疏空值浪费**：大量只买 1 种水果的订单会让 `ProductID_2 / Qty_2 / Price_2` 全为 `NULL`。
3. **跨列统计灾难**：要回答“同桌互读”问题——`P1` 黔阳冰糖橙一共卖出几箱？必须同时去检查 `ProductID_1 = 'P1'` 和 `ProductID_2 = 'P1'`（以及未来的第 N 列），极易漏算；更无法直接在重复列上施加统一的外码约束与唯一防重约束。

### 3. 正确恢复路径

删除 `Orders` 中所有 `ProductID_n / Qty_n / Price_n` 重复列，抽出独立关联表：

```text
OrderItem(OrderID [PK, FK], ProductID [PK, FK], Quantity, UnitPrice)
```

每增加一种水果只需在 `OrderItem` 中纵向新增一行，而非横向修改表结构。

---

## 反例三：拆出 `OrderItem`，但遗漏成交单价 `UnitPrice`

### 1. 错误结构示意

```text
OrderItem(OrderID [PK, FK], ProductID [PK, FK], Quantity)   -- 缺少 UnitPrice
```

### 2. 用调价前后数字现场复算击破

- `2026-09-10` 下单 `O0401` 时，`P1` 活动成交价为 `55` 元/箱，`P5` 成交价为 `48` 元/箱：
  - **正确历史成交总额** = `5 × 55 + 2 × 48 = 275 + 96 = 371` 元。
- `2026-09-11` 商品表 `Product.CurrentPrice` 将 `P1` 调回 `59` 元/箱，如果 `OrderItem` 没保存 `UnitPrice`，被迫回连 `Product.CurrentPrice` 算账：
  - **错误回算总额** = `5 × 59 + 2 × 48 = 295 + 96 = 391` 元。
- **业务后果**：凭空多算 `20` 元，既对不上顾客实付款，也对不上桥头合作社应付货款。

### 3. 正确恢复路径

区分**商品当前标价**（`Product.CurrentPrice`，随时间更新）与**历史成交单价**（`OrderItem.UnitPrice`，作为 `M:N` 联系属性随明细永久冻结）。

---

## 附：模型边界提醒（多批发货不塞入 `OrderItem`）

若尝试在 `OrderItem` 中再硬塞 `ShipmentBatch1_Qty`、`ShipmentBatch2_Qty`，又会重蹈“反例二重复列”的覆辙。因此，在首期核心五表（及未来定稿七表）中保持 `OrderItem` 聚焦“订购事实”，将多批发货单列为扩展讨论项（`Shipment` + `ShipmentItem`），并在交付文档中注明“发运批次另向仓库核实”。
