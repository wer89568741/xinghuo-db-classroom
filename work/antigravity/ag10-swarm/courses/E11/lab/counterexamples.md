# E11 设计异常与函数依赖典型反例与纠偏说明（沙盒实算 / 教学模拟）

> 适用课次：E11《设计异常与函数依赖》（《为什么一个电话要改八遍》，工单 T03，知识点 K040–K051）
> 验证口径：`沙盒实算`（通过 [fd-analyzer.mjs](./fd-analyzer.mjs) 对 [raw-wide-table-e11.json](./raw-wide-table-e11.json) 离线实算）+ `教学模拟`

---

## 反例 1：把“三个冲突电话”归咎于一线同事粗心（忽视结构性更新异常，K040/K043）

- **错误假设**：“同一张宽表里桥头合作社出现 `0745-0000001`、`0745-0000002`、`0745-0000003` 三个电话，说明录单同事没认真改，叮嘱大家细心一点就行了。”
- **实算揭露**：
  - `COOP_A` 在 `RawOrderSheet` 中横跨 `O1101`–`O1108` 共 **8 行**。
  - 每次合作社换号都要同时修改 8 处，哪怕漏改 1 处（例如只改了最新 2 行或不同同事各改了几行），立刻出现 3 个互相打架的电话，且数据库无法自动判断哪一个才是当前有效号码。
- **根因诊断**：这是**关系模式设计冗余引发的更新异常**，源头是存在传递依赖 `ProductID → CoopID → CoopPhone` 与部分依赖 `(OrderID, ProductID) →_P CoopID`，把“合作社联系方式”错误地绑定到了每一笔订单明细行里。
- **恢复与治本思路**：不能靠人工记忆去补漏洞，应将 `CoopID → CoopName, CoopPhone` 所决定的合作社属性独立维护，使修改电话只需改动 **1 行**（具体范式拆表在 E13、E14 落地）。

---

## 反例 2：看样本巧合就臆断函数依赖 `CustomerName → CustomerID`（误解 K044 语义本质）

- **错误假设**：“我检查了 `RawOrderSheet` 全部 10 行，陈明远都是 `C1`，陈志强都是 `C2`，李梅都是 `C3`，没有任何冲突，所以 `CustomerName → CustomerID` 成立！”
- **反例证伪**：
  - 函数依赖描述的是**现实业务规则（模式级约束）**，不是某一张静态快照表的巧合！
  - 回顾 E03 已经证实的业务事实：现实中完全可能存在两位同名“陈老师”（不同的 `CustomerID` 对应相同的 `CustomerName`）。因此 `CustomerName → CustomerID` 在语义上**不成立**，唯有 `CustomerID → CustomerName` 成立。
- **纠偏方法**：判定 `X → Y` 时必须问“在未来所有合法业务数据里，给定一个 `X` 是否永远只能对应唯一一个 `Y`？”，而不能仅看当前 10 行样本有没有撞名。

---

## 反例 3：误以为 `ProductID → UnitPrice`（混淆历史成交价与商品现价，K045）

- **错误假设**：“单价是商品的属性，所以 `ProductID → UnitPrice` 肯定成立。”
- **实算证伪**：
  - 查阅 `raw-wide-table-e11.json`：`O1101`–`O1106` 中 `P1`（黔阳冰糖橙）的成交单价 `UnitPrice = 59`，而 `O1107`–`O1108` 中同款 `P1` 调价后 `UnitPrice = 55`！
  - `fd-analyzer.mjs` 实测检出 `ProductID → UnitPrice` 存在明确冲突（`P1 → {59, 55}`）。
- **根因与纠偏**：订单里的 `UnitPrice` 是**下单瞬间的历史成交价**，同时由订单和商品共同决定，因此是**完全函数依赖** `(OrderID, ProductID) →_F UnitPrice`，绝不能随商品表现价变动。

---

## 反例 4：求最小依赖集 `F_m` 时漏做“左部消冗余”或直接删掉非冗余依赖（K050）

- **错误操作**：
  1. 保留 `{OrderID, ProductID} → ProductName` 未检查左部属性，导致最小依赖集混入部分依赖；
  2. 或者只看肉眼直觉，误删 `CoopID → CoopPhone` 而保留 `ProductID → CoopPhone`，丢掉了“合作社编号直接决定合作社电话”的核心语义。
- **正确三步法复核**：
  1. 右部单属性化并去平凡依赖；
  2. 对 `{OrderID, ProductID} → ProductName` 检验 `{ProductID}^+` 已包含 `ProductName`，消去左部多余属性 `OrderID`；
  3. 逐条验证去除后的闭包，精确删除由传递律导出的 3 条冗余依赖（`OrderID → CustomerName`、`ProductID → CategoryName`、`ProductID → CoopPhone`），最终稳定收敛为 **11 条最小函数依赖**。

---

## 反例 5：误把仅出现在左部的属性集合 `L` 无条件当成唯一候选码（K051）

- **错误假设**：“只要找出所有只在左部出现的属性 `L`，`L` 一定就是候选码，不用再算闭包了。”
- **反例证伪**：
  - 在 `RawOrderSheet` 中，`L = {OrderID, ProductID}` 且 `L^+ = U`（13 个全属性），因此恰巧就是唯一候选码。
  - 但在双候选码小案例 `R(ProductID, Barcode, ProductName, CoopID)`（`ProductID → Barcode, ProductName, CoopID` 且 `Barcode → ProductID`）中，`L = ∅`、`N = ∅`、`LR = {ProductID, Barcode}`！如果不算闭包、不组合 `LR` 类属性，根本找不到两个候选码 `{ProductID}` 与 `{Barcode}`！
- **纠偏铁律**：`L ∪ N` 只是候选码的**必含核心**；必须计算 `(L ∪ N)^+`，若已覆盖 `U` 则它就是唯一候选码，否则必须从 `LR` 中按子集从小到大补入并检验闭包与极小性。
