# E14《模式分解 · 拆散容易，拼回来呢》教师专用走课单（严禁分发给学生）

> **隔离警示**：本文件含完整无损证明参考解析、3NF 七表映射标答与控场应急脚本，**严禁放入 `student/` 目录**。  
> **验证口径**：`沙盒实算`（`lab/lossless-join-verifier.mjs`）+ `静态语法核对`（`lab/01-七表定稿与回连校验.sql`）+ `教学模拟` + `尚待机房验证`（本轮严禁连接教师机真实 SQL Server 与受保护五库 `XiangNong_Lab*`/`XN24_01`）。

---

## 一、课前 3 分钟机房准备清单

1. **启动本地离线预览器**：启动 `preview/serve.mjs`，切换至 `E14`，核验 `normalization_workbench` 组件及离线沙盒脚本 `node work/antigravity/ag09-swarm/courses/E14/lab/lossless-join-verifier.mjs` 可离线正常输出 PASS。
2. **检查学生下发范围**：学生机仅下发 `handbook.md` 与 `student/` 目录两份文件（`E14-模式分解与七表回连实操单.md`、`七表定稿新旧对照与联合署名回信模板.md`），切勿打包 `teacher-runbook.md` 与 `lab/01-七表定稿与回连校验.sql`。
3. **测试控场快捷键**：核对 `F7`（静音切纯字幕）与 `F8`（冻结讨论）立即可用；若跳课进入本课，开场口头宣读 `skipEntry.recapSummary`，不提 E11/E12/E13 未经历剧情。

---

## 二、逐环节走课与教师控场指令（45 + 45 = 90 分钟）

### 第一节（0–45 分钟）

| 时间 | 环节 | 教师走课动作与口播切入 | 控场指令与防偏航对策 |
|---|---|---|---|
| 00–06 分 | 两页开场 | 播放开场两页，大屏并排呈现原始宽表与七表目标蓝图，聚焦核心疑问“拆散容易，拼回来呢”。 | 提醒学生今天是工单 `T03` 收官定稿课。 |
| 06–14 分 | 149 元 vs 157 元冲突 | 播唐悦关于历史成交价发问，**按 `F8` 暂停**：请学生心算 `O1401`（2×55+1×39=149）与现价回连（2×59+1×39=157）的 8 元差额。 | **不强迫犯错分支**：若学生直接说出交集定理与历史价依赖，立即赞许并切入 `BR_E14_01_PROACTIVE`，让该组拿虚假元组反例跑沙盒实算自证。 |
| 14–20 分 | 虚假元组预测 | 投影 2 行关系 `R(OrderID, CoopID, CategoryName)`，**锁屏要求先在实操单写预测**：按 `CategoryName` 拆成 `R1`、`R2` 后自然连接得几行？ | 多数学生会直觉猜 2 行；收集举手结果后再解锁运行，制造强认知冲击。 |
| 20–36 分 | 反例实算与无损证明（`K057`） | 大屏运行 `lossless-join-verifier.mjs` 复现 **2 行变 4 行**（多出 2 条跨社虚假元组），顺势板书二元交集定理与多元 Chase 推演规则。 | 重点强调：公共属性必须充当其中一表的超码，否则必生笛卡尔错配。 |
| 36–45 分 | 样本 vs 定理思辨 | 提问：“`O1401` 这笔测试单拼对了，能保证以后一万笔新订单都无损吗？”带学生用交集定理检验 2 组候选分解。 | 45 分钟准点下课休息，不拖堂。 |

### 第二节（45–90 分钟）

| 时间 | 环节 | 教师走课动作与口播切入 | 控场指令与防偏航对策 |
|---|---|---|---|
| 45–57 分 | 保持依赖与 3NF 算法（`K058`/`K059`） | 先用 `ShipRule(County, CoopID, WarehouseCode)` 拆成 `(CoopID, County)` 和 `(CoopID, WarehouseCode)` 展示“无损却丢依赖”，再完整示范 **3NF 合成算法三步法**（求最小依赖集 → 左部合并 → 补全含候选码子表）。 | 提醒学生：没有第三步候选码兜底，算法只保依赖、不保无损！ |
| 57–73 分 | 机房七表回连实操 | 学生独立填写 6 组核心函数依赖落位表 + `SettlementLog`，核验 `O1401 = 149.00` 元与结算日志 `110 + 39 = 149.00` 元闭环，完成旧三表/宽表 ↔ 新版七表迁移对照表。 | 巡堂重申安全红线：不连教室受保护五库；区分“沙盒实算”与“尚待机房 SQL Server 验证”。 |
| 73–83 分 | 首次联合署名与 E15 预告 | 播放唐悦与陈一航首次在七表蓝图下并排署名片段，强调多批发货仍保持七表外扩展；尾声切入老周转发县里月报邮件与三社名单，钩住 E15。 | **防剧透红线**：严禁提前透露 E17 中 `COOP_C` 只有取消单导致零成交的结果！ |
| 83–90 分 | 缓冲答疑与提交 | 现场帮扶未完成 Chase/3NF 映射的同学补修，查收实操单与联合署名回信草稿。 | 落后进度时按 `timeline.json` 缩至 2 分钟收尾。 |

---

## 三、教师专用参考解析与评分核查基准（严禁放入学生包）

### 1. 任务一参考解（有损分解反例）

- `R1 = {(O1401, 鲜果), (O1402, 鲜果)}`，`R2 = {(COOP_A, 鲜果), (COOP_B, 鲜果)}`。
- `R1 ⋈ R2` 输出 **4 行**，其中 **2 条虚假元组**：`(O1401, COOP_B, 鲜果)` 与 `(O1402, COOP_A, 鲜果)`。
- 交集 `R1 ∩ R2 = {CategoryName}`，因 `CategoryName ↛ OrderID` 且 `CategoryName ↛ CoopID`，违反二元无损连接充要条件，属**有损连接**。

### 2. 任务二参考解（历史价依赖与 ShipRule 反例）

- `O1401` 保留 `UnitPrice` 核算 = `2 × 55 + 1 × 39 = 149.00` 元（与 `SettlementLog`：`COOP_A 110.00 + COOP_B 39.00 = 149.00` 元完全一致）；删去 `UnitPrice` 改连 `Product.Price`（`59.00`）= `2 × 59 + 1 × 39 = 157.00` 元（多算 **`8.00` 元**）。
- `ShipRule` 硬拆为 `S1(CoopID, County)` 与 `S2(CoopID, WarehouseCode)`：**无损**（交集 `CoopID → County`），但**不保持函数依赖**（`(County, WarehouseCode) → CoopID` 跨表割裂）。

### 3. 任务三参考解（3NF 算法推导完整七表与旧新映射）

| 序号 | 定稿表名 | 主码（PK） | 守住的核心函数依赖 / 业务职责 |
|---|---|---|---|
| 1 | `Cooperative` | `CoopID` | `CoopID → CoopName, County, ContactPhone`（改电话仅改 **1 表 1 行**） |
| 2 | `Category` | `CategoryID` | `CategoryID → CategoryName` |
| 3 | `Product` | `ProductID` | `ProductID → ProductName, CoopID, CategoryID, Origin, Price, Stock` |
| 4 | `Customer` | `CustomerID` | `CustomerID → Name, Phone, Address, City` |
| 5 | `Orders` | `OrderID` | `OrderID → CustomerID, OrderTime, Status` |
| 6 | `OrderItem` | `(OrderID, ProductID)` | 完整保留原宽表候选码，守住 `(OrderID, ProductID) → Quantity, UnitPrice` |
| 7 | `SettlementLog` | `LogID`（另含 `UNIQUE(OrderID, CoopID, LogType)`） | 记录分社成交/退款冲回凭据，支撑跨社订单对账闭合 |

- **回连基准**：总明细 `3` 行，`O1401 = 149.00` 元，`O1402 = 88.00` 元，总计 **`237.00` 元**，虚假元组 `0` 条；`O1401` 中 `COOP_A` 换电话仅改 `Cooperative` 表 `1` 行。
- **迁移红线**：Stage 3 三表升级至七表时，缺失的历史订单单价必须取自核定原单，严禁用当前 `Product.Price` 倒推。
