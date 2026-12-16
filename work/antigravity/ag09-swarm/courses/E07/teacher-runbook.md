# E07 教师专用走课单与控场要点（严禁放入 student/）

> **隔离红线**：本文件含课堂讲评参考核对要点与应急控场指令，**严禁复制或分发至 `student/` 目录**。  
> **课次**：E07《关系演算、安全性与等价性 · 你确定这两种写法一样吗》｜**工单**：`T02`｜**时长**：90 分钟（45+45）｜**场地**：教室  
> **头号防剧透铁律**：**本课严禁向学生剧透或暗示“真实山南合作社 COOP_C 在未来月报里就是只有取消单”！** 全部反例统一落在合成测试社 `COOP_TEST_CANCEL` 上，E15–E17 才会揭晓真实月报明细。

---

## 一、课前核查（2 分钟）

1. 确认可离线运行 `node work/antigravity/ag09-swarm/courses/E07/lab/02-eval-calculus-e07.mjs`（或已打开本地预览器 E07 交互卡片流）。
2. 发放 [E07-独立任务单](./student/E07-独立任务单.md) 与 [E07-反例归档与汇报模板](./student/E07-反例归档与汇报模板.md)。

---

## 二、逐段控场指令与教师讲评核对要点

### 第 1 节（45 分钟）

1. **`SEG_E07_01` + `SEG_E07_02`（0–12 分 · 咖啡赌约与预测表决）**
   - 先展示 `Dataset A`，确认全班亲眼看到两条规则都吐出 `{COOP_TEST_ZERO}`，再按 `F8` 暂停请大家举手预测。
   - **若学生当场喊出“取消单 / 退款单 / 待付款单”**：立刻切入 `BR_E07_PROACTIVE_CANCEL_CATCH` 主动识破分支！肯定全班直觉精准，顺势把赌约变成“既然大家看穿了，能不能用关系演算把差别写死、再用标准最小反例写进值班手册？”，绝不强行让学生先猜等价。

2. **`SEG_E07_03` + `SEG_E07_04`（12–35 分 · TRC 与 DRC 讲评核对）**
   - *规则甲 TRC 核对*：`{ t.CoopID | Cooperative(t) ∧ ¬∃u (OrderRecord(u) ∧ u.CoopID = t.CoopID) }`
   - *规则乙 TRC 核对*：`{ t.CoopID | Cooperative(t) ∧ ¬∃u (OrderRecord(u) ∧ u.CoopID = t.CoopID ∧ u.Status = '已支付') }`
   - *规则甲 DRC 核对*：`{ <cid, cname> | ∃cty (Cooperative(cid, cname, cty) ∧ ¬∃oid, amt, st (OrderRecord(oid, cid, amt, st))) }`
   - *规则乙 DRC 核对*：`{ <cid, cname> | ∃cty (Cooperative(cid, cname, cty) ∧ ¬∃oid, amt, st (OrderRecord(oid, cid, amt, st) ∧ st = '已支付')) }`
   - **易错点拨**：提醒学生 DRC 中只返回 `<cid, cname>`，所以 `cty` 必须在 `Cooperative` 外层用 `∃cty` 绑定；若只返回 `<cid>` 则 `cname, cty` 均需存在量化。

3. **`SEG_E07_05`（35–45 分 · 安全性快测参考）**
   - 题 1 `{ t | ¬OrderRecord(t) }`：**不安全**（无限非订单元组均满足，需限定有限正向关系域）。
   - 题 2 `{ t.CoopID | ¬∃u(OrderRecord(u) ∧ u.CoopID = t.CoopID) }`：**不安全**（未限定 `t` 来自签约表，`COOP_99999`、`MARS_ORANGE` 全会漏入结果；补加 `Cooperative(t) ∧` 即可修正）。
   - 题 3 `{ t.CoopID | Cooperative(t) ∧ ¬∃u(OrderRecord(u) ∧ u.CoopID = t.CoopID) }`：**安全**（自由变量 `t` 受 `Cooperative(t)` 有限表约束）。

### 第 2 节（45 分钟）

4. **`SEG_E07_06`（45–60 分 · 等价变换讲评）**
   - 重点把**选择下推**讲透：`σ_{Status='已支付'}(Cooperative ⋈ OrderRecord)` 与 `Cooperative ⋈ σ_{Status='已支付'}(OrderRecord)` 完全等价，且在 `Dataset B` 上先把 `OrderRecord` 从 3 行筛成 2 行再去连接，省去对取消单的无效连接。
   - 反手对比规则甲 `π(C)−π(O)` 与规则乙 `π(C)−π(σ_{Status='已支付'}(O))`：当且仅当表里恰好没有非已支付订单时才偶合相等，不属于等价变换。

5. **`SEG_E07_07`（60–73 分 · 离线沙盒实算展示）**
   - 大屏运行 `node work/antigravity/ag09-swarm/courses/E07/lab/02-eval-calculus-e07.mjs`，带学生核对 JSON 输出：
     - `datasetA.rulesCoincideOnDatasetA = true`（三引擎均为 `["COOP_TEST_ZERO"]`）
     - `datasetB.rulesDivergeOnDatasetB = true`（规则甲 1 行 `["COOP_TEST_ZERO"]`，规则乙 2 行 `["COOP_TEST_CANCEL", "COOP_TEST_ZERO"]`）
     - `selectionPushdown.identical = true`（中间行数 `3 → 2`）
     - `safetyCheck.leakedPhantoms = ["COOP_99999", "MARS_ORANGE"]`

6. **`SEG_E07_08` + `SEG_E07_09` + `SEG_E07_10`（73–90 分 · 实证红线与 E08 钩子）**
   - **必问防剧透收口**：若有学生脑洞大开问“老师，那上节课漏掉的山南合作社是不是也只有取消单？”，微笑回答：“很好的猜想，但我们现在手头还没有完整月度订单表。测试工程师不靠猜案子，先拿这条反例放进值班手册，等后面拿到真实月报明细（E15–E17）咱们亲手查！”
   - 预告下周 E08 转战机房，带上 E01 记下的 `@@SERVERNAME / @@VERSION / DB_NAME()` 检查语句。

---

## 三、应急处理速查

- **断网 / 语音异常**：按 `F7` 切仅字幕模式；本地脚本 `02-eval-calculus-e07.mjs` 与预览器均零外网依赖。
- **符号理解卡壳导致超速/超时**：立即启用精简方案，放缓 TRC 与安全性讲透，压缩 DRC 次要列细节，保住“安全边界 + 取消单证伪 + 不臆测实情”三大锚点。
- **若跳过 E07 直接进入后续 E17**：记得在 E17 不提及本课的咖啡赌约，仅把取消单测试单作为随堂材料发给学生。
