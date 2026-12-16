# E11 教师专用走课单与课堂应急预案（严禁分发给学生）

> **隔离警告**：本文档包含全部 11 条最小函数依赖集、属性闭包逐轮参考值、候选码证明与控场应急脚本，仅供任课教师现场掌控节奏使用，**严禁放入 `student/` 目录或直接投影给学生抄写**。
> 课次：E11《设计异常与函数依赖》（《为什么一个电话要改八遍》，T03，K040–K051，教室 90 分钟 = 45 + 45）

---

## 一、课前检查清单（开课前 5 分钟）

1. 启动离线预览器 `preview/启动预览.cmd`（或 `node preview/serve.mjs`），切至 `E11`，检查 `宽表三类设计异常诊断工作台` 能正常展示 10 行宽表与三枚异常演示按钮，测试 `F8` 暂停与 `F7` 安静键。
2. 确认纸质材料（[student/任务书与原始宽表样本.md](./student/任务书与原始宽表样本.md)、[student/异常诊断与函数依赖记录单.md](./student/异常诊断与函数依赖记录单.md)、[student/宽表诊断汇报模板.md](./student/宽表诊断汇报模板.md)）已备齐，现场建议每桌准备红/蓝两支笔圈注矛盾号码与传递箭头。
3. **跳课前情口播**：若跳过了 E10，口头交代 20 秒（不提换脚本卡点）：“上回我们已经把顾客拆进了单独的 `Customer` 表，改姓名只改 1 行；今天来看一份还没拆开的历史订单宽表，为什么改合作社电话要改 8 遍。”
4. **防剧透提醒**：课尾老周提出“明天上机帮忙调一款商品试卖价”是 E12 伏笔，**绝不可在本课提前剧透陈一航漏写 `WHERE` 搞出全场一元**；本课也不抢讲 E13 的 2NF/3NF/BCNF 正式定义。

---

## 二、90 分钟精细走课节拍与教师核对真值

### 第 1 节（0–45 分钟）

| 时段 | 环节 | 控场指令与提问抓手 | 教师核对标准结果 |
| --- | --- | --- | --- |
| 0–5' | 两页开场 | 播放老周来电与唐悦三色圈红画面，直接发问：“这真是员工手滑吗？” | 宽表 10 行 13 列；`COOP_A` 占 `O1101`–`O1108` 共 **8 行**。 |
| 5–11' | 对照冗余 | 并排展示 E10 `Customer` 表与旧宽表，让学生清点哪些字段被反复抄写了 8 遍。 | 重复字段：`ProductName`、`CategoryID/Name`、`CoopID/Name/Phone`、`CustomerName`。 |
| 11–16' | **F8 预测停顿** | 按 `F8` 定格，全班举手表决删除 `O1110` 与插入 `COOP_D` 的后果。<br>**提前识破分支**：若学生直接说全三类异常，表扬并改请其做“架构取证官”。 | 正确预判：删 `O1110` 连带丢 `COOP_C` 档案；无单新社 `COOP_D` 因主码为空插不进。 |
| 16–29' | 三类异常实演 | 依次点击/圈注三类异常，强制要求学生写出具体数字与矛盾号码。 | - **更新异常**：`COOP_A` 留 3 号（`0745-0000001`×3行、`0745-0000002`×3行、`0745-0000003`×2行）<br>- **插入异常**：`COOP_D` 缺 `(OrderID, ProductID)` 违背实体完整性<br>- **删除异常**：删 `O1110` 后余 9 行，`COOP_C`（山南合作社，`0745-0000301`）清零 |
| 29–39' | 函数依赖与反例 | 给出 `X → Y` 定义后立刻抛两颗“炸弹”：① `CustomerName → CustomerID` 对吗？② `ProductID → UnitPrice` 对吗？ | - ① **错**（语义允许同名顾客，如 E03 两位陈老师）<br>- ② **错**（实测冲突：`O1101` P1=59 元 vs `O1107` P1=55 元，历史成交价由订单+商品共决） |
| 39–45' | 三类依赖归类 | 板书主码 `(OrderID, ProductID)`，用三种色粉笔标出完全、部分、传递依赖。 | - **完全 `→_F`**：`Quantity`, `UnitPrice`<br>- **部分 `→_P`**：`OrderID → OrderTime, CustomerID`；`ProductID → ProductName, CategoryID, CoopID`<br>- **传递 `→_T`**：`ProductID→CoopID→CoopName,CoopPhone`；`ProductID→CategoryID→CategoryName`；`OrderID→CustomerID→CustomerName` |

### 第 2 节（45–90 分钟）

| 时段 | 环节 | 控场指令与提问抓手 | 教师核对标准结果 |
| --- | --- | --- | --- |
| 45–54' | 公理与闭包 | 讲完自反/增广/传递与 3 条导出规则后，带学生按“滚雪球”方式逐轮手算 3 个闭包。 | - `{ProductID}^+` = **7 属性**：`ProductID, ProductName, CategoryID, CoopID, CategoryName, CoopName, CoopPhone`<br>- `{OrderID}^+` = **4 属性**：`OrderID, OrderTime, CustomerID, CustomerName`<br>- `{OrderID, ProductID}^+` = **13 全属性** |
| 54–65' | 最小覆盖 `F_m` | 带全班走三步法化简 `F_raw`，强调**必须用去除该依赖后的余集算闭包**，切忌凭眼猜删错。 | - Step2 消左部：`{OrderID,ProductID}→ProductName` 消 `OrderID` → `ProductID→ProductName`<br>- Step3 消 3 条传递冗余：`OrderID→CustomerName`、`ProductID→CategoryName`、`ProductID→CoopPhone`<br>- **最终 `F_m` 共 11 条**：`OrderID→OrderTime`, `OrderID→CustomerID`, `CustomerID→CustomerName`, `ProductID→ProductName`, `ProductID→CategoryID`, `ProductID→CoopID`, `CategoryID→CategoryName`, `CoopID→CoopName`, `CoopID→CoopPhone`, `(OrderID,ProductID)→Quantity`, `(OrderID,ProductID)→UnitPrice` |
| 65–74' | 候选码求解 | 先解主表，再立刻切到 4 属性商品条码表，刻意制造 `L = ∅` 认知冲突。 | - 主表：`L={OrderID,ProductID}`、`LR={CustomerID,CategoryID,CoopID}`、`R=8项`、`N=∅`；因 `L^+=U`，唯一候选码 **`(OrderID, ProductID)`**<br>- 对照表 `ProductCode`：`L=∅, N=∅, LR={ProductID,Barcode}` → 双候选码 **`{ProductID}` 与 `{Barcode}`** |
| 74–82' | 回信与伏笔 | 抽查 1 份《宽表诊断汇报模板》，点明“预防冗余错误是设计者的责任”；播放老周课尾催调试卖价对白。 | 验收 4 项：三类异常数字齐、唯一维护点明确、11 条 `F_m` 与候选码无误、不甩锅一线员工。 |
| 82–90' | 缓冲互核 | 同桌交换核对闭包与最小集；现场可用 `node courses/E11/lab/fd-analyzer.mjs` 终端一键展示验证结果。 | 确认写入本班记忆事件 `EVT_E11_PHONE_EIGHT_TIMES`。 |

---

## 三、应急预案（进度落后 / 断网 / 投影故障）

1. **进度落后 ≥ 10 分钟（精简 13 分钟）**：
   - 最小覆盖 Step3 现场只手算演示 `ProductID → CoopPhone` 1 条，另 2 条直接核对结论（省 4 分钟）；
   - 双候选码 `Barcode` 对照题改为教师 2 分钟黑板点拨（省 3 分钟）；
   - 缓冲互核压缩至 2 分钟（省 6 分钟）。
2. **教室断网**：离线预览器与 `lab/fd-analyzer.mjs` 零外网依赖，字幕与三级离线提示自动兜底。
3. **无投影纯板书**：在黑板左上写出 `O1101`、`O1103`、`O1105`、`O1107`、`O1109`、`O1110` 6 条核心样本行，即可 100% 演示全部 3 冲突号、59→55 调价冲突与删除 `O1110` 丢 `COOP_C`，流畅讲完全部 90 分钟。
