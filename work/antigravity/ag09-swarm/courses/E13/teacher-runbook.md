# E13《范式与候选码》教师专用走课单与控场手册

> **严禁分发给学生**：本文件包含完整课堂讲评要点、学生诊断工作纸快测题参考解及控场应急话术，严格归属教师专区，绝不放入 `student/` 目录。

---

## 一、课前 3 分钟检查清单

1. **场地与投影确认**：本课为**教室理论互动课**，确认投影分辨率 `1920×1080`（或 `1024×768` 兼容），提前在离线浏览器打开 `preview/` 并切换至 `E13`。
2. **快捷键确认**：试按 `F7`（安静模式，停音留字幕）与 `F8`（完全暂停，冻结动画便于板书）。
3. **跳课前情检查**：
   - 若本班完整上过 `E11`/`E12`：开场可直接关联“上次老周催改桥头社电话圈出八处”；
   - 若本班跳过了 `E11` 或 `E12`：在界面勾选“跳过前情直入”，切勿在口头提“上次大家把商品全改成一元”，直接从两张对立草图切入。
4. **纸质/电子工作纸下发**：向学生分发 `student/任务书.md`、`student/候选码与范式诊断工作纸.md`、`student/许岚重构评审回信模板.md` 及 `handbook.md`（仅限上述白名单文件）。

---

## 二、90 分钟逐段走课指令与板书抓手

### 第一节（0–45 分钟）

| 时段 | 环节 | 教师动作与控场快捷键 | 核心板书 / 追问金句 |
|---|---|---|---|
| 0–5m | `SEG_E13_01` 开场 | 播放两页动态开场，结束后按 `F8` 暂停 1 分钟 | 板书对立两派：**陈（怕误工期：微调凑合） vs 唐（怕改八遍：规范拆表）** |
| 5–13m | `SEG_E13_02` 1NF 核查 | 展示 `UnnormalizedOrderNote` 单格多品反例，再展开为 10 行 `RawOrderSheet` | 追问：“一格里写 `P1×2; P2×1`，怎么 `SUM` 冰糖橙销量？”引出 **K052 原子性** |
| 13–21m | `SEG_E13_03` 预测与候选码 | 定格投票“加 `RowID` 或三列主键 `(OrderID, ProductID, CoopID)` 管不管用”，再手推闭包 | 板书 L 类 `{OrderID, ProductID}` → 闭包覆盖全部 14 列；**若学生提前答对，立刻走主动识破分支并请学生讲闭包** |
| 21–33m | `SEG_E13_04` 1NF→2NF | 在工作台切至 `2NF` 视图；重点停在 `OrderItem.UnitPrice` 争议处 | 板书算账：`O1301` 历史价 `55×2 + 39×1 = 149` vs 现价 `59×2 + 39×1 = 157`（差 **8 元**），锁定 `UnitPrice` 必留 |
| 33–45m | `SEG_E13_05` 观察 2NF 痛点 | 请同桌数一数 `OrderWithCustomer` 中 `C1` 出现几次、`ProductWithCoop` 删 `P4` 会丢什么 | 留课间悬念：“部分依赖没了，为什么 `C1` 改电话还要改 **4 行**？” |

### 第二节（45–90 分钟）

| 时段 | 环节 | 教师动作与控场快捷键 | 核心板书 / 追问金句 |
|---|---|---|---|
| 45–57m | `SEG_E13_06` 2NF→3NF 对照 | 切至 `3NF` 视图，展示 6 张核心业务表 + 预留 `SettlementLog`；逐项演示 4 个改动测试 | 板书量化战绩：`COOP_A` **8行→1行**；`C1` **6行→4行→1行**；`COOP_D` 插入成功；删 `O1308` 不丢 `COOP_C` |
| 57–67m | `SEG_E13_07` BCNF 与四步法 | 展开 `CoopWarehouseDispatch(County, CategoryID, WarehouseID)`，再给 4 分钟做工作纸 3 道快测 | 板书对比：**3NF 管非主属性；BCNF 管全部非平凡依赖左部必含码** |
| 67–77m | `SEG_E13_08` 评审回信 | 投影许岚来信要点，请 2 位同学口头展示回信结构，点击“请许岚验收”触发追问 | 盯紧三件事：① 留什么字段；② 改动行数对比；③ 写明无损回连留待 E14 验证 |
| 77–84m | `SEG_E13_09` 分工收束 | 播放陈一航发来 `O1301` 测试单的收尾对话，教师决定是否确认写入本班跨课记忆 | 顺势抛问：“下节课机房怎么证明拼回来一箱都没丢？”预告 **E14 模式分解** |
| 84–90m | `SEG_E13_10` 缓冲与收尾 | 巡场抽查工作纸，重点讲解快测题易错点 | 提醒学生妥善保存工作纸，下节课带进机房核对七表 DDL |

---

## 三、学生工作纸完整讲评参考解（教师专用）

### 1. 主任务 `RawOrderSheet` 核对基准
- **唯一候选码**：`(OrderID, ProductID)`（L 类属性，闭包覆盖全 14 列，任意真子集均不覆盖）。
- **主属性（2 个）**：`OrderID`、`ProductID`；**非主属性（12 个）**：`OrderTime`、`CustomerID`、`CustomerName`、`CustomerPhone`、`ProductName`、`CategoryID`、`CategoryName`、`CoopID`、`CoopName`、`CoopPhone`、`Quantity`、`UnitPrice`。
- **部分函数依赖（违反 2NF）**：
  - `OrderID → OrderTime, CustomerID`（及传递过去的 `CustomerName, CustomerPhone`）
  - `ProductID → ProductName, CategoryID, CoopID`（及传递过去的 `CategoryName, CoopName, CoopPhone`）
- **传递函数依赖（违反 3NF）**：
  - `OrderID → CustomerID → CustomerName, CustomerPhone`
  - `ProductID → CategoryID → CategoryName`
  - `ProductID → CoopID → CoopName, CoopPhone`
- **3NF 六张核心业务表**：
  1. `Cooperative(CoopID, CoopName, CoopPhone)` — PK: `CoopID`
  2. `Category(CategoryID, CategoryName)` — PK: `CategoryID`
  3. `Product(ProductID, ProductName, CategoryID, CoopID)` — PK: `ProductID`, FK: `CategoryID`, `CoopID`
  4. `Customer(CustomerID, CustomerName, CustomerPhone)` — PK: `CustomerID`
  5. `Orders(OrderID, OrderTime, CustomerID)` — PK: `OrderID`, FK: `CustomerID`
  6. `OrderItem(OrderID, ProductID, Quantity, UnitPrice)` — PK: `(OrderID, ProductID)`, FK: `OrderID`, `ProductID`
  *(注：另在 E14 补充财务对账表 `SettlementLog` 组成完整七表。)*

### 2. 工作纸第三部分：三道独立快测题参考判定

| 题号 | 关系模式与函数依赖 | 候选码 | 主属性 / 非主属性 | 最高范式 | 违规依赖与讲评要点 |
|---|---|---|---|---|---|
| **快测 1** | `CoopStaff(CoopID, StaffNo, StaffName, CoopName)`；`FD`: `(CoopID, StaffNo) → StaffName`, `CoopID → CoopName` | `(CoopID, StaffNo)` | 主：`CoopID, StaffNo`；非主：`StaffName, CoopName` | **1NF** | 存在部分函数依赖 `CoopID → CoopName`，未达 2NF |
| **快测 2** | `DeliveryRoute(OrderID, DriverID, DriverPhone)`；`FD`: `OrderID → DriverID`, `DriverID → DriverPhone` | `OrderID` | 主：`OrderID`；非主：`DriverID, DriverPhone` | **2NF** | 单列候选码无部分依赖（故满足 2NF），但存在传递依赖 `OrderID → DriverID → DriverPhone`，未达 3NF |
| **快测 3** | `CoopWarehouseDispatch(County, CategoryID, WarehouseID)`；`FD`: `(County, CategoryID) → WarehouseID`, `WarehouseID → CategoryID` | `(County, CategoryID)` 与 `(County, WarehouseID)` | 主：全部 3 列；非主：无 | **3NF**（非 BCNF） | 无非主属性故满足 3NF，但 `WarehouseID → CategoryID` 左部非超码，未达 BCNF |

---

## 四、应急预案与常见卡点处置

1. **突发断网 / 语音超时**：直接按 `F7` 静音，保持离线浏览器操作 `normalization_workbench`（零外部网络依赖）；AI 点评改用教师口头引用 `dialogue.json` 中的三阶提示。
2. **学生把“保留 `UnitPrice`”误当成违反 3NF**：反问“今天把 `P1` 改价到 59 元，昨天 `O1301` 成交价变不变？如果不变，说明 `ProductID` 能唯一决定 `UnitPrice` 吗？”—— 立即厘清 `ProductID ↛ UnitPrice`。
3. **学生误把单列主码表判成“违反 2NF”**：强调“部分函数依赖的前提是存在复合候选码（真子集非空）；单列候选码只要满足 1NF，必自动满足 2NF，直接跳去查 3NF 传递依赖。”
4. **进度落后触发线**：第 50 分钟尚未进入 `SEG_E13_06` 时，立即启用 `timeline.json` 精简方案（省 10 分钟），保底把 1NF→2NF→3NF 对比与冷链专仓 BCNF 一句话辨析讲透。
