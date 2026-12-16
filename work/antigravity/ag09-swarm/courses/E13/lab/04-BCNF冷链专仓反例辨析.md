# E13 · K055 BCNF 进阶辨析：湘农冷链专仓分配表反例

> 验证口径：`教学模拟` + `静态语法核对`（教师专用讲评参考与进阶拓展素材，不放入 `student/`）

---

## 一、业务场景与关系模式

湘农鲜达在助农直播前扩建产地集货冷链，设计了一张三列分配表：

`CoopWarehouseDispatch(County, CategoryID, WarehouseID)`

业务硬规则只有两条：
1. **每个县的每一类生鲜只对应 1 个集货冷库**（如黔阳县的鲜果统一进 `WH_01`）：
   - `FD-A`: `(County, CategoryID) → WarehouseID`
2. **每个集货冷库只专管 1 类生鲜**（鲜果冷库严禁混存干茶，避免串味），但同一个冷库可同时服务多个相邻县：
   - `FD-B`: `WarehouseID → CategoryID`

### 合成样例行

| County（县） | CategoryID（品类） | WarehouseID（专仓） |
|---|---|---|
| 黔阳县 | FR（鲜果） | WH_01 |
| 麻阳县 | FR（鲜果） | WH_01 |
| 通道县 | TE（茶叶） | WH_02 |

---

## 二、为什么它满足 3NF，却不满足 BCNF？

1. **求全部候选码**：
   - 组合 1：`(County, CategoryID)+ = { County, CategoryID, WarehouseID }` → **候选码 1**；
   - 组合 2：`(County, WarehouseID)+ = { County, WarehouseID, CategoryID }` → **候选码 2**；
   - 单列真子集检验：`County+ = { County }`、`CategoryID+ = { CategoryID }`、`WarehouseID+ = { WarehouseID, CategoryID }`（缺 `County`），均不是码。
2. **判断主属性与非主属性**：
   - 全部 3 个属性 `County`、`CategoryID`、`WarehouseID` 都出现在候选码中，因此**全为主属性，非主属性为空集 `∅`**！
3. **检验 2NF 与 3NF**：
   - 因为根本没有非主属性，自然不可能存在“非主属性对码的部分依赖或传递依赖”。
   - 结论：**严格满足 1NF、2NF、3NF**！
4. **检验 BCNF（决定因素核查）**：
   - BCNF 要求：对于任意非平凡函数依赖 $X \to Y$，左部决定因素 $X$ 必须是超码（包含至少一个候选码）。
   - 检查 `FD-A`: `(County, CategoryID)` 是候选码（通过）；
   - 检查 `FD-B`: `WarehouseID → CategoryID` 为非平凡依赖，但左部 `WarehouseID` **不是超码**（无法决定 `County`）！
   - 结论：**违反 BCNF**！

---

## 三、残留异常与 BCNF 拆解权衡（衔接 E14）

- **在 3NF 状态下依然存在的异常**：
  - **更新异常**：若 `WH_01` 改造为茶叶专仓，必须同时修改“黔阳县”和“麻阳县”两行，漏改一行即出现同一个冷库既管鲜果又管茶叶的冲突。
  - **插入异常**：新建冷库 `WH_03` 刚确定专管 `ME`（生鲜肉品），尚未分配到具体服务县时，因 `County` 为主码一部分不能为 `NULL`，无法登记 `WH_03` 的专管品类。
- **拆解到 BCNF 的工程代价（预告 E14）**：
  - 拆为两张表：`WarehouseCategory(WarehouseID, CategoryID)`（码 `WarehouseID`）与 `CountyWarehouse(County, WarehouseID)`（码 `(County, WarehouseID)`）。
  - 两张表均达 **BCNF** 且无损连接（公共属性 `WarehouseID` 是前者的码）；但单表结构无法再直接表达 `(County, CategoryID) → WarehouseID`（即同一县同类生鲜只能去一个库），丢失了该条依赖保持。
  - 由此自然引出 **E14《模式分解》**：有时为了同时保住无损连接与依赖保持，工程上会理性停留在 **3NF**，再辅以唯一约束或业务层校验。
