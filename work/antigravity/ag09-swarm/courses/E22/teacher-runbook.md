# E22 教师专用走课单与课堂排错指令

> **严禁发放给学生！本文件仅限任课教师备课与大屏控场使用，严禁复制到 `student/` 目录。**  
> 对应课次：E22《存储过程与触发器》（苏瑾的最终测试 · 工单 T08B · 90 分钟机房授课）

---

## 一、课前 5 分钟准备清单

1. **机房数据库安全核查**：
   - 学生实操统一限定在个人独立练习库 `XiangNong_Stage5_E22Lab`，**严禁操作受保护的 E24 备份还原库（`XiangNong_Lab` 等五库）**。
   - 若在课堂演示中仅运行离线预览器或 `node lab/verify-e22-math.mjs`，须如实向学生说明当前为**教学模拟 / 沙盒实算**，提醒学生**绝不能用 SQLite 的行级触发器结果冒充 SQL Server 语句级触发器实测**。
2. **特别关注本课结尾的 R22 分支钩子**：
   - 课尾展示苏瑾的“起始库存 100 箱”双窗测试单时，**不要刻意诱导学生犯错，也不要压制敏锐学生的质疑**。
   - 只要班里有学生主动喊出“如果只剩 1 箱同时买会不会卖超？”，教师立刻顺势表扬并记录班级事件 `E22_EARLY_CONCURRENCY_FOUND`——下节课 E23 自动切换为【彩排压测提前拦截路线】，绝不为提前发现问题的班级补写线上受害顾客！
3. **快捷键准备**：`F7` 安静办公室，`F8` 暂停冻结并清空过期 AI 回复。

---

## 二、逐环节大屏控场与参考核对要点

### 第一节（0–45 分钟）

#### 00–05 分钟 · 开场与双扣异常定格（`SEG_E22_01`）
- **大屏操作**：播放 E22 两页开场，定格苏瑾测试回查数字：`P1: 40 → 36`，`P2: 60 → 54`。
- **提问**：“明明只买了 2 箱 P1、3 箱 P2，谁给库存开了双倍暴击？”（停顿 30 秒，若学生立刻猜出“过程和触发器各扣了一次”，顺势走 `BR_E22_PROACTIVE_ARCH_SPLIT` 快速切入重构。）

#### 05–12 分钟 · 职责划界板书（`SEG_E22_02`）
- **板书对照**：
  - `usp_PlaceOrder`（存储过程，显式 `EXEC`）→ 唯一负责库存校验与扣减、返回 `OUTPUT` 状态码。
  - `trg_OrderItem_AuditSettlement`（DML 触发器，隐式 `AFTER INSERT`）→ 仅负责按 `inserted` 聚合写 `SettlementLog`，严禁碰 `Product.Stock`。

#### 12–26 分钟 · `usp_PlaceOrder` 与 `OUTPUT` 参数（`SEG_E22_03`）
- **重点演示**：展示 `lab/03-修复-下单存储过程与集合触发器.sql` 中的 `CREATE OR ALTER PROCEDURE`，故意先在 `EXEC` 里去掉一次 `OUTPUT` 让学生预测外部变量 `@ResultCode` 是什么（答案：保持 `NULL`，且 SQL Server 不报语法错）。
- **对象管理速讲（K133）**：对照 `CREATE OR ALTER PROCEDURE`、`ALTER PROCEDURE`、`DROP PROCEDURE IF EXISTS` 与 `sp_helptext`。

#### 26–40 分钟 · 单行验通与巡视排错（`SEG_E22_04`）
- **常见学生卡点急救**：
  - **卡点 1**：忘记删掉 `lab/02` 里创建的坏触发器 `trg_BadDeduct`，跑完新过程还是双扣。→ 提醒执行 `SELECT name, parent_id FROM sys.triggers;` 查表上到底挂了几个触发器，执行 `DROP TRIGGER IF EXISTS dbo.trg_BadDeduct;`。
  - **卡点 2**：重复跑同一个订单号 `O2201` 报主键冲突 `2627`。→ 引导先清理测试单或换新订单号，并提醒这是实体完整性保护在工作。

#### 40–45 分钟 · 半场缓冲与悬念（`SEG_E22_05`）
- 留下一道思考题带入第二节：“一条 `INSERT` 语句同时写入 `O2201` 两行明细，触发器会跑几次？”

---

### 第二节（45–90 分钟）

#### 45–57 分钟 · 多行订单 `O2201` 标量触发器反例（`SEG_E22_06`）
- **核心数值板书（务必与 `verify-e22-math.mjs` 完全一致）**：
  - 起点：`P1 = 40`（`COOP_A`, `59.00`），`P2 = 60`（`COOP_B`, `39.00`）
  - 订单 `O2201`：`P1 × 2 = 118.00` + `P2 × 3 = 117.00` = **`235.00` 元**
  - 反例 1（双扣缺陷）：`P1 = 36`，`P2 = 54`
  - 反例 2（标量变量漏行）：只取首行 → `P1 = 38, P2 = 60`；只取末行 → `P1 = 40, P2 = 57`
  - 正解（过程单扣 + `inserted` 集合聚合）：`P1 = 38`，`P2 = 57`；`SettlementLog` 两行 `COOP_A = 118.00`、`COOP_B = 117.00`，合计 **`235.00` 元**。
- **方言红线强调**：点名触发 `TRG_E22_LU_DIALECT_DIFF`，强调 SQL Server 语句级 `inserted/deleted` vs SQLite 行级 `NEW/OLD` 的本质差异。

#### 57–69 分钟 · 集合触发器重构与三方对账（`SEG_E22_07`）
- **教师参考核对核心触发器写法（仅教师掌握，勿放 `student/`）**：
  ```sql
  CREATE OR ALTER TRIGGER dbo.trg_OrderItem_AuditSettlement
  ON dbo.OrderItem
  AFTER INSERT
  AS
  BEGIN
      SET NOCOUNT ON;
      INSERT INTO dbo.SettlementLog (OrderID, CoopID, LogType, Amount, LoggedAt)
      SELECT i.OrderID, p.CoopID, N'成交', SUM(i.Quantity * i.UnitPrice), SYSDATETIME()
      FROM inserted AS i
      JOIN dbo.Product AS p ON p.ProductID = i.ProductID
      GROUP BY i.OrderID, p.CoopID;
  END;
  ```
- 追问为什么必须加 `GROUP BY i.OrderID, p.CoopID`：防止同一订单买同一家合作社的两款商品时触发 `UQ_SettlementLog_OrderCoopType` 唯一键冲突。

#### 69–76 分钟 · DDL 触发器封板演练（`SEG_E22_08`）
- 演示 `lab/04-DDL触发器防直播前误删表.sql`：`ON DATABASE FOR DROP_TABLE, ALTER_TABLE` + `EVENTDATA()` + `ROLLBACK`。
- 务必提醒并演示收尾清理：`DROP TRIGGER IF EXISTS trg_PreventSchemaDropDuringLivePrep ON DATABASE;`，强调遗漏 `ON DATABASE` 的典型报错。

#### 76–85 分钟 · 100 箱测试单与 R22 分支记录（`SEG_E22_09`）
- 播放第 5 幕对白 `DLG_E22_10`–`DLG_E22_12`，把测试单右上角“起始库存 100 箱”放大。
- 指导学生填写 `student/E22-测试覆盖边界与交接声明模板.md`：
  - 若全班明确提出把库存改成 1 箱测并发超卖 → 教师点击确认写入本班事件 `EVT_E22_EARLY_CONCURRENCY_FOUND`，告知学生“下节课我们直接在彩排副本把这个隐患拦截掉”。
  - 若全班主要聚焦本课封装并签收待测并发项 → 教师确认 `EVT_E22_STOCK_100_FORESHADOW`，预告下节课直播夜实战。

#### 85–90 分钟 · 收尾归档（`SEG_E22_10`）
- 检查学生记录单中的执行环境标注，归档 T08B 至第四项学期成果。

---

## 三、机房突发状况快速应急表

| 突发状况 | 立即执行动作 |
| --- | --- |
| DDL 触发器忘记卸载导致无法重新初始化表 | 立即执行 `DROP TRIGGER IF EXISTS trg_PreventSchemaDropDuringLivePrep ON DATABASE;` 后再跑初始化脚本 |
| 触发器里写了死循环或递归修改 | 检查 `SELECT name, is_disabled FROM sys.triggers;` 并执行 `DISABLE TRIGGER ... ON dbo.OrderItem;` |
| 机房无 SQL Server 环境或断外网 | 全程使用离线预览器 `seven_step_card_flow` + `node lab/verify-e22-math.mjs` 完成沙盒算术对照，记录单标注“静态语法核对 / 沙盒实算 / 尚待机房验证” |
| 进度落后 10 分钟 | 按 `timeline.json` 精简方案压缩 DDL 触发器与收尾时间，确保多行 `O2201` 集合对账与 100 箱边界声明完整落地 |
