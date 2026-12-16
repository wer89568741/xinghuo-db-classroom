# 星火数科《数据库原理与应用》24 课全平台能力矩阵

> 数据来源：实时只读聚合 `work/antigravity/ag10-swarm/courses/E01..E24`、`openings/openings-data.json` 及 `public/e24/`（零修改源目录）。  
> 全部 24 课均支持：**任意跳课自由进入（无解锁锁死）**、**单课独立正式/预演存档**、**服务端师生资料 403 隔离**、**无破坏环境检测**、**Esc / Alt+M / F7 / F8 统一控场**。

## 1. 全量 24 课能力一览表

| 课次 | 周次 | 剧情标题 | 专业主题 | 运行器模式 | 剧情阶段数 | 教师资料数 | 学生资料数（已隔离） | 启动页主视觉 | 特殊约定 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| E01 | 第1周 | 差一分钟 | 入职与工具准备 | `unified-story` | 4 | 13 | 9 | `/assets/ag10/e01_morning_arrival_slips.png` | 双主角破冰起点 |
| E02 | 第1周 | 到底听谁的 Excel | 数据管理与数据库系统 | `unified-story` | 6 | 17 | 12 | `/assets/ag10/e02_excel_chaos_desk.png` | 台账覆盖推演 |
| E03 | 第2周 | 两位陈老师，五箱橙子 | 数据模型、实体与联系 | `unified-story` | 4 | 12 | 7 | `/assets/e24/handoff.jpg` | E-R 概念导入 |
| E04 | 第2周 | 你画的是组织架构图吗 | 实验一 · E-R 图转关系模型 | `unified-story` | 4 | 12 | 6 | `/assets/ag10/e04_er_whiteboard.png` | 白板建模实验 |
| E05 | 第3周 | 陆工的抽屉里有什么 | 逻辑设计与物理设计 | `unified-story` | 5 | 13 | 7 | `/assets/ag10/e14_seven_table_blueprint.png` | 逻辑/物理映射 |
| E06 | 第3周 | 名单上少了一个人 | 关系代数基本与组合运算 | `unified-story` | 6 | 16 | 10 | `/assets/e24/office.jpg` | 集合运算核查 |
| E07 | 第4周 | 你确定这两种写法一样吗 | 关系演算、安全性与等价性 | `unified-story` | 3 | 11 | 5 | `/assets/e24/glass-door.jpg` | 查询等价性辨析 |
| E08 | 第4周 | 恭喜你，连错库了 | SQL Server 概述 | `unified-story` | 3 | 13 | 7 | `/assets/ag10/e08_wrong_db_master_warning.png` | 严防 master 误操作 |
| E09 | 第5周 | 仓库欠我们五箱橙子 | 建库、建表、完整性与数据操作 | `unified-story` | 4 | 13 | 9 | `/assets/ag10/e09_warehouse_negative_stock.png` | 负库存约束反例 |
| E10 | 第5周 | 从零开始的建库生活 | 实验二 · 创建和管理数据库与表 | `unified-story` | 4 | 14 | 10 | `/assets/ag10/e14_seven_table_blueprint.png` | 建库建表实操 |
| E11 | 第6周 | 为什么一个电话要改八遍 | 设计异常与函数依赖 | `unified-story` | 5 | 13 | 9 | `/assets/ag10/e11_eight_phone_numbers_board.png` | 更新异常案例 |
| E12 | 第6周 | 全场一元，老板知道吗 | 实验三 · 表的数据操作 | `unified-story` | 4 | 13 | 9 | `/assets/ag10/e12_one_yuan_flash_alert.png` | 无 WHERE 改价警示 |
| E13 | 第7周 | 我们真的要推倒重来吗 | 范式与候选码 | `unified-story` | 5 | 13 | 7 | `/assets/e24/handoff.jpg` | 范式重构决策 |
| E14 | 第7周 | 拆散容易，拼回来呢 | 模式分解 | `unified-story` | 4 | 11 | 6 | `/assets/ag10/e14_seven_table_blueprint.png` | 七表蓝图定型 |
| E15 | 第8周 | 老周又来要数据了 | 简单查询、连接、子查询与统计 | `unified-story` | 5 | 12 | 6 | `/assets/ag10/e14_seven_table_blueprint.png` | 业务报表联查 |
| E16 | 第8周 | 这份报表看起来很完美 | 实验四 · 简单查询 | `unified-story` | 5 | 12 | 7 | `/assets/e24/office.jpg` | 简单查询实操 |
| E17 | 第9周 | 消失的第三家合作社 | 实验五 · 高级查询 | `unified-story` | 3 | 16 | 12 | `/assets/ag10/e17_missing_third_coop.png` | 外连接漏行排查 |
| E18 | 第10周 | 客户还在等那个转圈圈 | 视图与索引 | `unified-story` | 4 | 14 | 10 | `/assets/ag10/e18_spinning_loader_night_tuning.png` | 慢查询索引优化 |
| E19 | 第11周 | 每一家，都要算清楚 | 游标 | `unified-story` | 4 | 11 | 7 | `/assets/ag10/e04_er_whiteboard.png` | 逐行结算推演 |
| E20 | 第12周 | 少了一分钱 | T-SQL 基础、数据类型与表达式 | `unified-story` | 4 | 15 | 11 | `/assets/ag10/e20_missing_one_cent_ledger.png` | 浮点精度误差 |
| E21 | 第13周 | 岚姐说需求只改一点点 | 批处理、控制流与函数 | `unified-story` | 5 | 15 | 7 | `/assets/e24/office.jpg` | 复用函数改造 |
| E22 | 第14周 | 苏瑾的最终测试 | 存储过程与触发器 | `unified-story` | 5 | 15 | 9 | `/assets/ag10/e22_double_deduction_trigger_test.png` | 双重扣减触发器 |
| E23 | 第15周 | 最后一箱冰糖橙 | 事务与并发控制 | `unified-story` | 6 | 15 | 9 | `/assets/ag10/e23_live_stream_last_box.png` | 并发超卖与锁 |
| **E24** | **第16周** | **陆工休假的一天** | **备份恢复与安全管理** | **`e24-iframe`（精细版受控桥接）** | **9** | **15** | **15** | **`/assets/e24-launch-hero.jpg`** | **陆工休假（启动页与 1–8 幕严禁出现陆工本人）；零修改集成 `public/e24/` 完整虚拟 Win11 + 网页版 SSMS** |

## 2. E24 精细版与 E01–E23 统一运行器分工

- **E24（`runtimeType: 'e24-iframe'`）**：通过 `server/serve.mjs` 动态注入 `/modules/ag11-e24-injected.js` 托管 `/runtime/e24/index.html?practice=simulation&ag11=1`，完整保留两页开场动画、动态办公室、双主角工位、过肩镜头、虚拟 Win11 与网页版 SSMS，同时统一接入 AG11 的 Esc 教师菜单、F7 安静模式、F8 定格冻结与正式/预演存档隔离。
- **E01–E23（`runtimeType: 'unified-story'`）**：通过统一课堂运行壳加载 AG10 两页动态开场与章节剧情舞台，支持任意跳阶段、预演隔离、F7/F8 与 Esc 教师菜单。
- **Python 开发验收样例（`python-dev-sample`，仅 `?includeDevSamples=1` 可见）**：复用同一套 `unified-story` 课堂运行壳，验证零公共源码改动的多课程架构。
