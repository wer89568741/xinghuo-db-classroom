# E07 关系演算安全性与等价性反例剖析清单（`lab/`）

> **验证口径**：`沙盒实算`（通过 [02-eval-calculus-e07.mjs](./02-eval-calculus-e07.mjs) 离线实算闭环）+ `教学模拟`  
> **数据隐私与防剧透声明**：本文件全部测试社（`COOP_TEST_ZERO`、`COOP_TEST_CANCEL`）与越界探针（`COOP_99999`、`MARS_ORANGE`）均为教学合成样本，绝不提前推断真实山南合作社（`COOP_C`）的月度订单状态。

---

## 反例一：用局部样例偶合冒充普遍等价（K039）

- **错误假设**：“在 `Dataset A` 上规则甲（从未下单）和规则乙（没有已支付成交）都只查出 `{COOP_TEST_ZERO}`，所以两条规则等价、可以删掉状态过滤条件。”
- **最小反例构造（`Dataset B`）**：新增合成测试社 `COOP_TEST_CANCEL`，仅关联一笔合法订单 `O703（Amount = 60, Status = '已取消'）`。
- **离线沙盒实算结果对比**：
  - 规则甲 `π_{CoopID}(Cooperative) − π_{CoopID}(OrderRecord)` → **`{ COOP_TEST_ZERO }`**（1 行；`COOP_TEST_CANCEL` 被漏掉）
  - 规则乙 `π_{CoopID}(Cooperative) − π_{CoopID}(σ_{Status='已支付'}(OrderRecord))` → **`{ COOP_TEST_CANCEL, COOP_TEST_ZERO }`**（2 行；`COOP_TEST_CANCEL` 被保留）
- **根因结论**：证明普遍等价必须依托等价变换法则对任意合法数据库实例恒成立；推翻等价性只需构造 1 条满足表模式约束的反例记录。

---

## 反例二：缺少正向关系约束的不安全否定表达式（K038）

- **错误写法**：`{ t | ¬∃u (OrderRecord(u) ∧ u.CoopID = t.CoopID) }`（省略了外层的 `Cooperative(t)` 限定）
- **观察故障**：在扩展域测试探针下，未签约且不存在的 `COOP_99999` 和 `MARS_ORANGE` 同样在 `OrderRecord` 中找不到记录，全部被判为 `TRUE` 混入结果集；在无限字符串域上结果集无穷大，系统无法终止计算。
- **修正方案**：补全正向范围限定 `Cooperative(t) ∧ ¬∃u (...)`，强制所有输出分量落入有限活动域 `dom(P)`。

---

## 正例对照：合法的关系代数等价变换——选择下推（K039）

- **变换前**：`σ_{Status='已支付'}(Cooperative ⋈ OrderRecord)`（在 `Dataset B` 上先产生 3 行连接中间结果，再过滤为 2 行）
- **变换后（选择下推）**：`Cooperative ⋈ σ_{Status='已支付'}(OrderRecord)`（先将 `OrderRecord` 从 3 行过滤为 2 行已支付订单，再做自然连接，直接输出 2 行）
- **沙盒复核结论**：变换前后结果集完全一致（`COOP_A:O701`、`COOP_B:O702`），且中间处理行数由 3 行缩减至 2 行——这才是数据库查询优化器采纳的**保语义等价变换**。

---

## 恢复与重演说明

运行以下命令即可在任意离线环境重新核验全部算式、反例与安全边界：

```bash
node work/antigravity/ag10-swarm/courses/E07/lab/02-eval-calculus-e07.mjs
```
