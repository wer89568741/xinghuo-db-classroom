/**
 * AG10 全学期 24 课（E01–E24）视觉与知识讲解动画数据包
 * 归属：蜂群 F（art-director）
 * 严格遵守：
 * - E24 严禁出现陆工本人/立绘/头像，仅空椅+深蓝保温杯+黄色便签，终幕仅电话出现
 * - E24 严格四表（Product / Customer / Orders / OrderItem）
 * - E23 严格 5 箱起点、4 笔初始订单（并发观察 4→5 与最后一箱双会话竞争）
 * - E17 严格三社 100 / 200 / 0 元（150 vs 100 双分母及 0/0 防护）
 */
(function (global) {
  'use strict';

  const ROLES = {
    chen: { id: 'chen', name: '陈一航', short: '小陈', role: '实习生（A桌）', color: '#38BDF8', avatar: '../../../../public/e24/assets/avatar-chen.jpg', portrait: '../../../../public/e24/assets/portrait-chen.jpg' },
    tang: { id: 'tang', name: '唐悦', short: '小唐', role: '实习生（B桌）', color: '#FB7185', avatar: '../../../../public/e24/assets/avatar-tang.jpg', portrait: '../../../../public/e24/assets/portrait-tang.jpg' },
    xu:   { id: 'xu',   name: '许岚', short: '岚姐', role: '研发主管', color: '#3B82F6', avatar: '../../../../public/e24/assets/avatar-xu.jpg', portrait: '../../../../public/e24/assets/portrait-xu.jpg' },
    lu:   { id: 'lu',   name: '陆沉', short: '陆工', role: '技术导师', color: '#60A5FA', avatar: '../../../../public/e24/assets/avatar-lu.jpg', portrait: '../../../../public/e24/assets/portrait-lu.jpg' },
    su:   { id: 'su',   name: '苏瑾', short: '苏师姐', role: '测试与数据安全', color: '#34D399', avatar: '../../../../public/e24/assets/avatar-su.jpg', portrait: '../../../../public/e24/assets/portrait-su.jpg' },
    zhou: { id: 'zhou', name: '周明', short: '老周', role: '产品经理', color: '#FBBF24', avatar: '../../../../public/e24/assets/avatar-zhou.jpg', portrait: '../../../../public/e24/assets/portrait-zhou.jpg' }
  };

  const EPISODES = [
    {
      id: 'E01', num: 1, stage: 1, stageName: '第一阶段 · 认知与建模', ticket: 'T01', room: '教室',
      title: '入职与工具准备', storyTitle: '差一分钟',
      subtitle: '报到日纸单对账缺口、课程考核路线与 SSMS 首次连接辨认',
      roles: ['chen', 'tang', 'xu', 'lu'],
      artwork: '../art/generated/e01_morning_arrival_slips.png',
      fallbackArt: '../../../../public/e24/assets/handoff.jpg',
      accent: '#FFB35B',
      vizType: 'slip_gap_recon',
      incident: {
        headline: '桥头合作社接单 5 箱，仓库只发了 3 箱？',
        alertCode: 'GAP-02 · 纸单口头对账断层',
        summary: '08:59 踩点报到刚坐下，许岚递来两张对不上的纸条：接单写 5 箱，发货只登记 3 箱，既无订单号也无客户标识。',
        metrics: [
          { label: '接单纸条', value: '5 箱', status: 'warn' },
          { label: '仓库实发', value: '3 箱', status: 'danger' },
          { label: '未明去向', value: '2 箱', status: 'danger' }
        ],
        nodes: ['合作社电话接单 (5箱)', '无编号手写便签', '仓库手工登记 (3箱)', '对账缺口 (-2箱)']
      },
      knowledge: {
        title: '从手工纸单到受控数据库：首次环境辨认',
        concept: '单据三要素核查 + SSMS 实例与 master/个人练习库边界',
        steps: [
          '识别纸单缺失的 3 个关键问题：谁下单？哪一笔？剩余 2 箱是欠发还是拆单？',
          '认识数据库管理系统的核心价值：统一结构、唯一标识、可追溯状态',
          '连接 SSMS 前先核对服务器实例名与当前数据库，严禁在 master 系统库建练习表'
        ],
        demoData: { ordered: 5, shipped: 3, missing: 2, dbs: ['master (系统红线)', 'model', 'msdb', 'tempdb', 'Stu_Lab_01 (个人练习库)'] }
      },
      delivery: {
        badge: 'T01 首日核查清单已提交',
        outcomes: ['提交 3 条面向业务方的核实问题', '辨认 SSMS 连接状态栏与个人库位置', '完成双主角工位入职交接'],
        foreshadow: '下节预告 E02：老周在群里一连甩出三份名为“最终版”的 Excel 台账……到底该听谁的？'
      }
    },
    {
      id: 'E02', num: 2, stage: 1, stageName: '第一阶段 · 认知与建模', ticket: 'T01', room: '教室',
      title: '数据管理与数据库系统', storyTitle: '到底听谁的 Excel',
      subtitle: '三份“最终版”台账冲突溯源：读懂数据、数据库、DBMS 与权限边界',
      roles: ['chen', 'tang', 'zhou', 'xu'],
      artwork: '../art/generated/e02_excel_chaos_desk.png',
      fallbackArt: '../art/generated/e02_excel_chaos_desk.png',
      accent: '#F59E0B',
      vizType: 'excel_collision',
      incident: {
        headline: '三份“最终版.xlsx”同时存在，改了地址丢了数量',
        alertCode: 'SYNC-CONFLICT · 文件共享覆盖事故',
        summary: 'v1 原始台账发出后，合作社改了收货地址生成 v2，仓库改了发货数量生成 v3，两份文件互不知道对方修改。',
        metrics: [
          { label: 'v1 原始版', value: '地址旧 / 5箱', status: 'neutral' },
          { label: 'v2 合作社版', value: '地址新 / 5箱', status: 'warn' },
          { label: 'v3 仓库最终版', value: '地址旧 / 3箱', status: 'danger' }
        ],
        nodes: ['v1_原始台账.csv', 'v2_合作社改地址.csv', 'v3_仓库改数量_最终版.csv', '合并覆盖丢失!']
      },
      knowledge: {
        title: '文件管理 vs DBMS 统一控制',
        concept: '数据独立性、共享并发控制、最小权限边界',
        steps: [
          '文件分散保存导致冗余与更新丢失：多人拷贝各改各的副本',
          'DBMS 集中管理单一事实源（Single Source of Truth），变更原子落库',
          '按岗位切分权限：合作社改地址、仓库改发货量、审计可追溯'
        ],
        demoData: { files: ['v1_原始台账', 'v2_改地址', 'v3_改数量'], conflictFields: ['Address', 'ShipQty'] }
      },
      delivery: {
        badge: 'T01 冲突溯源报告已验收',
        outcomes: ['还原 3 份台账字段差异矩阵', '论证引入 DBMS 的 4 项刚需', '划定合作社与仓库读写权限边界'],
        foreshadow: '下节预告 E03：两张发货单都写着“陈老师买 5 箱橙子”，她们是同一个人吗？'
      }
    },
    {
      id: 'E03', num: 3, stage: 1, stageName: '第一阶段 · 认知与建模', ticket: 'T01', room: '教室',
      title: '数据模型、实体与联系', storyTitle: '两位陈老师，五箱橙子',
      subtitle: '从同名纸单拆出顾客、商品、订单与订单明细，守住主外码与历史成交价',
      roles: ['chen', 'tang', 'zhou', 'lu'],
      artwork: '../art/generated/e02_excel_chaos_desk.png',
      fallbackArt: '../../../../public/e24/assets/handoff.jpg',
      accent: '#38BDF8',
      vizType: 'entity_classifier',
      incident: {
        headline: '两位“陈老师”重名混单，涨价后旧账也跟着变了',
        alertCode: 'ID-COLLISION · 缺主键与历史价覆盖',
        summary: '仅凭姓名记账把一中陈老师和农大陈老师的订单混为一谈；把现价直接引用进旧订单，调价后历史账单全乱。',
        metrics: [
          { label: '同名客户', value: '2 位陈老师', status: 'danger' },
          { label: '主键缺失', value: '无法唯一标识', status: 'warn' },
          { label: '历史成交价', value: '被现价覆盖', status: 'danger' }
        ],
        nodes: ['同名纸单: 陈老师', '拆出 Customer(CID)', '拆出 Product(PID)', '冻结 OrderItem.UnitPrice']
      },
      knowledge: {
        title: '实体拆分、主外码与三类完整性',
        concept: '实体完整性（PK非空唯一）、参照完整性（FK有出处）、用户自定义完整性',
        steps: [
          '用不可重名的代理主键 CustomerID 区分两位“陈老师”',
          '将属性归位到正确实体：商品现价归 Product，成交单价冻结在 OrderItem',
          '通过主外键建立实体联系，杜绝孤儿订单与无效引用'
        ],
        demoData: { entities: ['Customer', 'Product', 'Orders', 'OrderItem'], keys: ['CID (PK)', 'PID (PK)', 'OID (PK/FK)', 'UnitPrice (冻结)'] }
      },
      delivery: {
        badge: 'T01 实体属性归类表定稿',
        outcomes: ['准确区分同名客户与唯一主键', '冻结历史成交价不受后续调价影响', '建立三类完整性防线意识'],
        foreshadow: '下节预告 E04：一张订单同时买了冰糖橙和红心柚，E-R 图怎么转成关系表？'
      }
    },
    {
      id: 'E04', num: 4, stage: 1, stageName: '第一阶段 · 认知与建模', ticket: 'T01', room: '机房',
      title: '实验一 · E-R 图转关系模型', storyTitle: '你画的是组织架构图吗',
      subtitle: '从装着两种水果的混合订单出发，破解多对多联系并转换主外键关系模式',
      roles: ['chen', 'tang', 'xu', 'lu'],
      artwork: '../art/generated/e04_er_whiteboard.png',
      fallbackArt: '../art/generated/e04_er_whiteboard.png',
      accent: '#3B82F6',
      vizType: 'er_to_relation',
      incident: {
        headline: '一张订单塞两种水果：订单表列越加越多还是重复抄单头？',
        alertCode: 'M-N-TRAP · 多对多联系直接硬塞单表',
        summary: '陈一航画的图把部门上下级当成了数据联系；遇到“一单含 2 箱橙子 + 1 箱柚子”，硬加“商品1/商品2”列彻底卡壳。',
        metrics: [
          { label: '订单↔商品', value: 'M : N 多对多', status: 'warn' },
          { label: '联系属性', value: '数量 / 成交单价', status: 'neutral' },
          { label: '解法', value: '独立明细表', status: 'ok' }
        ],
        nodes: ['Orders (1)', '包含 (M:N 菱形)', 'Product (N)', '转为 OrderItem(OID,PID,Qty,Price)']
      },
      knowledge: {
        title: 'E-R 图转关系模式标准转换法则',
        concept: '1:N 外键放 N 端；M:N 必须拆成独立关系表，复合主键为两端主键',
        steps: [
          '1:N（客户→订单）：在多端 Orders 表加入外键 CustomerID',
          'M:N（订单↔商品）：菱形联系独立为 OrderItem 表，主键 (OrderID, ProductID)',
          '联系自有属性（购买数量 Qty、成交价 UnitPrice）落入 OrderItem 表'
        ],
        demoData: { left: 'Orders (M)', diamond: 'Contains (Qty, Price)', right: 'Product (N)', junction: 'OrderItem (OrderID, ProductID, Qty, UnitPrice)' }
      },
      delivery: {
        badge: '实验一 · 关系模式转换验收通过',
        outcomes: ['正确区分业务实体联系与组织架构图', '完成混合订单 M:N 拆表与主外键标注', '产出首版可落库关系模式清单'],
        foreshadow: '下节预告 E05：陆工要把数据文件换块硬盘存放，前端和 SQL 查询会全部报错吗？'
      }
    },
    {
      id: 'E05', num: 5, stage: 1, stageName: '第一阶段 · 认知与建模', ticket: 'T01', room: '教室',
      title: '逻辑设计与物理设计', storyTitle: '陆工的抽屉里有什么',
      subtitle: '换个存储位置，会改掉合作社的订单吗？三级模式与两级独立性',
      roles: ['chen', 'tang', 'lu', 'su'],
      artwork: '../art/generated/e04_er_whiteboard.png',
      fallbackArt: '../../../../public/e24/assets/handoff.jpg',
      accent: '#60A5FA',
      vizType: 'three_schema_layers',
      incident: {
        headline: '运维要迁移磁盘路径并建索引，前端担心订单接口全挂',
        alertCode: 'LAYER-CONFUSE · 混淆物理存储与逻辑视图',
        summary: '面对“挪硬盘文件、加索引、改字段类型、换视图列”6 类变更，实习生分不清哪些需要改程序、哪些对上层透明。',
        metrics: [
          { label: '物理独立性', value: '改存储不改逻辑', status: 'ok' },
          { label: '逻辑独立性', value: '改模式稳外模式', status: 'ok' },
          { label: '三级隔离', value: '外/概念/内模式', status: 'neutral' }
        ],
        nodes: ['外模式 (运营/仓库视图)', '概念模式 (全局逻辑表)', '内模式 (MDF/索引/页)', '两级映像隔离变更']
      },
      knowledge: {
        title: 'ANSI-SPARC 三级模式与两级数据独立性',
        concept: '外模式-模式映像保逻辑独立性；模式-内模式映像保物理独立性',
        steps: [
          '内模式变更（迁硬盘、增删索引）由模式/内模式映像吸收，逻辑表与 SQL 不受影响',
          '概念模式扩展（增可选列）由外模式/模式映像隔离，旧视图程序无需重写',
          '准确判定每类业务变更的影响半径，避免过度返工'
        ],
        demoData: { layers: ['外模式 (External Views)', '概念模式 (Logical Schema)', '内模式 (Physical Storage)'] }
      },
      delivery: {
        badge: 'T01 架构变更影响评估表通过',
        outcomes: ['完成 6 类变更的物理/逻辑独立性判定', '理解视图与索引在不同层级的职责', 'T01 工单建模基础全面收官'],
        foreshadow: '下节预告 E06：三家签约合作社怎么在运营报表里少了一家？哪一步把它弄丢了？'
      }
    },
    {
      id: 'E06', num: 6, stage: 1, stageName: '第一阶段 · 认知与建模', ticket: 'T02', room: '教室',
      title: '关系代数基本与组合运算', storyTitle: '名单上少了一个人',
      subtitle: '从三家签约合作社与运营成交表的差集，追踪“哪一步让编号消失”',
      roles: ['chen', 'tang', 'zhou', 'xu'],
      artwork: '../art/generated/e17_missing_third_coop.png',
      fallbackArt: '../art/generated/e17_missing_third_coop.png',
      accent: '#10B981',
      vizType: 'relational_algebra_flow',
      incident: {
        headline: '签约名单 3 家合作社，导出报表只剩 2 家，山南合作社失踪！',
        alertCode: 'MISSING-COOP · 自然连接吞掉零成交行',
        summary: '老周拿着运营报表质问：明明签了桥头、青溪、山南三家，怎么报表里只有两家？必须逐运算追踪消失点。',
        metrics: [
          { label: '签约全集 R', value: 'COOP_A, B, C', status: 'neutral' },
          { label: '成交投影 S', value: 'COOP_A, B', status: 'warn' },
          { label: '差集 R − S', value: 'COOP_C (山南)', status: 'danger' }
        ],
        nodes: ['σ 选择过滤行', 'π 投影裁剪列', '⋈ 自然连接丢失C社', 'R − S 差集定位缺失']
      },
      knowledge: {
        title: '关系代数流水线：σ / π / ⋈ / − / ⟕',
        concept: '选择、投影、连接、差集与左外连接对集合基数的真实影响',
        steps: [
          'π(CoopID)(签约表) − π(CoopID)(成交表) 精准定位零成交的 COOP_C',
          '对比自然连接 ⋈（丢弃无匹配行）与左外连接 ⟕（保留 COOP_C 并补 NULL）',
          '把业务口径“查漏报”翻译为严谨的关系代数表达式'
        ],
        demoData: { ops: ['σ', 'π', '⋈', '−', '⟕'], leftSet: ['COOP_A', 'COOP_B', 'COOP_C'], rightSet: ['COOP_A', 'COOP_B'] }
      },
      delivery: {
        badge: 'T02 合作社消失溯源证明提交',
        outcomes: ['用差集定位 COOP_C 消失环节', '掌握五大基本运算与外连接差异', '建立“先看集合再写查询”的思维'],
        foreshadow: '下节预告 E07：苏瑾和陈一航打赌一杯咖啡——这两种查询写法，真的等价吗？'
      }
    },
    {
      id: 'E07', num: 7, stage: 1, stageName: '第一阶段 · 认知与建模', ticket: 'T02', room: '教室',
      title: '关系演算、安全性与等价性', storyTitle: '你确定这两种写法一样吗',
      subtitle: '咖啡赌约与取消单反例：元组/域关系演算、安全值域限定与等价性证伪',
      roles: ['chen', 'tang', 'su', 'lu'],
      artwork: '../art/generated/e04_er_whiteboard.png',
      fallbackArt: '../../../../public/e24/assets/handoff.jpg',
      accent: '#34D399',
      vizType: 'calculus_safety',
      incident: {
        headline: '常规数据结果一样，塞进一笔“已取消”订单立刻露馅！',
        alertCode: 'EQUIV-FAIL · 边界反例证伪伪等价',
        summary: '苏瑾掏出一笔 Status=Cancelled 的订单作为反例：规则甲与规则乙在正常样本下结果相同，遇到取消单结果瞬间分叉。',
        metrics: [
          { label: '规则甲', value: '未过滤取消单', status: 'danger' },
          { label: '规则乙', value: '限定有效状态域', status: 'ok' },
          { label: '安全演算', value: '禁止 ¬P 无限域', status: 'warn' }
        ],
        nodes: ['无限否定域 ¬R(t)', '安全表达式约束 Dom(ψ)', '注入反例: 取消单', '等价性证伪成功']
      },
      knowledge: {
        title: '元组/域关系演算与表达式安全性',
        concept: '安全演算必须把结果限定在公式与关系出现的有限值域内；一例证伪不等价',
        steps: [
          '不安全查询 { t | ¬Coop(t) } 对应无限集合，系统无法有限求值',
          '加入正域限定使演算安全，与关系代数表达能力等价',
          '用“取消单/空值/零成交”等反例验证两条查询逻辑是否真等价'
        ],
        demoData: { ruleA: '{ t | ∃o(Order(o) ∧ o.Coop=t.ID) }', ruleB: '{ t | ∃o(Order(o) ∧ o.Status="Done" ∧ o.Coop=t.ID) }' }
      },
      delivery: {
        badge: 'T02 咖啡赌约反例报告验收',
        outcomes: ['识别并改写不安全否定演算', '用取消单反例证明两条写法不等价', '掌握关系代数与关系演算的等价边界'],
        foreshadow: '下节预告 E08：第一次进机房连 SQL Server，怎么一不小心把表建进了 master？'
      }
    },
    {
      id: 'E08', num: 8, stage: 2, stageName: '第二阶段 · 建库规范与数据安全', ticket: 'T04', room: '机房',
      title: 'SQL Server 概述', storyTitle: '恭喜你，连错库了',
      subtitle: '动手前先看窗口连在哪里：实例、认证、SSMS 状态栏与四大系统库红线',
      roles: ['chen', 'tang', 'lu', 'su'],
      artwork: '../art/generated/e08_wrong_db_master_warning.png',
      fallbackArt: '../../../../public/e24/assets/handoff.jpg',
      accent: '#EF4444',
      vizType: 'db_guard_switch',
      incident: {
        headline: '脚本跑通了，却把业务表建进了 master 系统库！',
        alertCode: 'WRONG-DB · 忘记切换数据库高危操作',
        summary: '打开新建查询默认落在 master，没看状态栏也没写 USE 与归属检查，直接 F5 执行建表，触发陆工头号红线。',
        metrics: [
          { label: '当前连接', value: 'master (危险!)', status: 'danger' },
          { label: '保护红线', value: '4 大系统库', status: 'warn' },
          { label: '正确目标', value: '个人实验库', status: 'ok' }
        ],
        nodes: ['SSMS 状态栏核验', '拦截 master/model/msdb/tempdb', 'USE 个人实验库', 'DB_NAME() 归属二次确认']
      },
      knowledge: {
        title: 'SQL Server 体系结构与四大系统库红线',
        concept: '实例与服务、身份认证、master/model/msdb/tempdb 职责与动手前核库习惯',
        steps: [
          '核对 3 处连接坐标：服务器实例名、登录身份、当前上下文数据库',
          '严禁污染四大系统库（master 存元数据、model 为模板、msdb 管作业、tempdb 为临时区）',
          '所有实验脚本头部强制加入目标库归属守卫，未切库直接报错停止'
        ],
        demoData: { systemDbs: ['master', 'model', 'msdb', 'tempdb'], targetDb: 'Stu_XN_Lab' }
      },
      delivery: {
        badge: 'T04 机房连接自检卡签收',
        outcomes: ['完成 5 组脱敏连接窗口诊断', '熟记四大系统库职责与保护红线', '养成执行前核对 DB_NAME() 习惯'],
        foreshadow: '下节预告 E09：绕过网页前端的批量导入把库存刷成了 -5 箱！仓库欠我们五箱橙子？'
      }
    },
    {
      id: 'E09', num: 9, stage: 2, stageName: '第二阶段 · 建库规范与数据安全', ticket: 'T04,T05', room: '机房',
      title: '建库、建表、完整性与数据操作', storyTitle: '仓库欠我们五箱橙子',
      subtitle: '绕过网页正门的批量导入防线：CHECK 边界、客户外键与分栏上线决策',
      roles: ['chen', 'tang', 'xu', 'su', 'zhou'],
      artwork: '../art/generated/e09_warehouse_negative_stock.png',
      fallbackArt: '../art/generated/e09_warehouse_negative_stock.png',
      accent: '#DC2626',
      vizType: 'constraint_gate',
      incident: {
        headline: '前端挡住了负数，批量导入却直接把 P1 库存写成了 -5 箱！',
        alertCode: 'NEG-STOCK · 缺表级 CHECK 与 FK 防线',
        summary: '商品 P1 起始库存 5 箱，苏瑾换批量导入绕过前端校验，无约束表直接写入 -5 箱与幽灵客户 C999 的订单。',
        metrics: [
          { label: 'P1 起始库存', value: '5 箱', status: 'neutral' },
          { label: '无约束误写', value: '-5 箱 (入库!)', status: 'danger' },
          { label: '加 CHECK 后', value: '拦截并保持 5 箱', status: 'ok' }
        ],
        nodes: ['前端校验 (易被绕过)', '数据库 CHECK(Stock>=0) 门闸', '外键 FK(CustomerID) 门闸', '合法值 0/8 放行, -5/C999 拒绝']
      },
      knowledge: {
        title: '数据库最后一道防线：CHECK 与 FOREIGN KEY 门闸',
        concept: '应用层校验可被绕过，必须在数据库引擎层用约束强制守底线',
        steps: [
          '无约束副本：写入 Stock = -5 与 CustomerID = C999 全部“静默成功”',
          '启用 CHECK (Stock >= 0) 门闸：-5 被数据库直接拒绝，回查仍为 5；0 与 8 合法放行',
          '启用 FOREIGN KEY 门闸：未建档客户 C999 拒绝下单，已建档 C1 正常放行'
        ],
        demoData: { initStock: 5, badStock: -5, validStocks: [0, 8], badCust: 'C999', goodCust: 'C1' }
      },
      delivery: {
        badge: 'T04/T05 完整性防线双对照通过',
        outcomes: ['验证 CHECK(Stock>=0) 拦阻 -5 并放行 0/8', '验证 FK 拦阻幽灵客户 C999', '理解数据库层兜底不可替代'],
        foreshadow: '下节预告 E10：自己机子上跑通的建表脚本，发给同伴换台空库怎么全报错？'
      }
    },
    {
      id: 'E10', num: 10, stage: 2, stageName: '第二阶段 · 建库规范与数据安全', ticket: 'T04', room: '机房',
      title: '实验二 · 创建和管理数据库与表', storyTitle: '从零开始的建库生活',
      subtitle: '把试运行三表做成同伴换台空库也能跑通、同库再跑也不坏的可交接脚本',
      roles: ['chen', 'tang', 'lu', 'xu'],
      artwork: '../art/generated/e14_seven_table_blueprint.png',
      fallbackArt: '../art/generated/e14_seven_table_blueprint.png',
      accent: '#2563EB',
      vizType: 'schema_evolution',
      incident: {
        headline: '我的电脑能跑，换同伴空库报错，自己重跑又报对象已存在',
        alertCode: 'DDL-DRIFT · 不可复跑与漏步假成功',
        summary: '试运行三表（1/2/4 行）缺幂等检查与结构演进脚本；只查三表却不执行 ALTER TABLE ADD Origin，字段根本没加上。',
        metrics: [
          { label: '试运行三表', value: '1 / 2 / 4 行', status: 'neutral' },
          { label: '结构演进', value: 'ALTER ADD Origin', status: 'warn' },
          { label: '同伴互换', value: '空库/重跑皆通', status: 'ok' }
        ],
        nodes: ['校验三表存在与行数', 'ALTER TABLE ADD Origin', '定向回填 P1.Origin=黔阳', '同伴空库复跑验收']
      },
      knowledge: {
        title: '可交接 DDL 脚本与在线结构演进',
        concept: '真实状态机：核查≠修改；ALTER ADD 后旧行默认为 NULL 再定向回填',
        steps: [
          '步骤1 仅只读核查三表结构与行数（不修改 Schema）',
          '步骤2 真正执行 ALTER TABLE Product ADD Origin NVARCHAR(50)，旧记录 Origin 为 NULL',
          '步骤3 定向 UPDATE 补齐 Origin，并用前置存在性判断保证安全可复跑'
        ],
        demoData: { tables: ['Coop (1)', 'Product (2)', 'Orders (4)'], newCol: 'Origin' }
      },
      delivery: {
        badge: '实验二 · 跨机互换建库脚本通过',
        outcomes: ['完成三表安全建表与 Origin 字段演进', '通过同伴空库首跑与同库重跑检验', '杜绝“只查未改却报成功”的假验证'],
        foreshadow: '下节预告 E11：合作社换了个手机号，怎么要在宽表里连改八行还漏了两行？'
      }
    },
    {
      id: 'E11', num: 11, stage: 2, stageName: '第二阶段 · 建库规范与数据安全', ticket: 'T03', room: '教室',
      title: '设计异常与函数依赖', storyTitle: '为什么一个电话要改八遍',
      subtitle: '从宽表里三个互相矛盾的合作社电话，解剖三类设计异常、函数依赖与候选码',
      roles: ['chen', 'tang', 'zhou', 'lu'],
      artwork: '../art/generated/e11_eight_phone_numbers_board.png',
      fallbackArt: '../art/generated/e02_excel_chaos_desk.png',
      accent: '#F97316',
      vizType: 'fd_anomalies',
      incident: {
        headline: '同一家桥头合作社，宽表里躺着 3 个互相打架的电话号码',
        alertCode: 'ANOMALY-3X · 插入/更新/删除三类异常',
        summary: '宽表把合作社、商品、订单全糊在一张表里：改电话漏改几行（更新异常）、没订单建不了新社（插入异常）、删最后一单连合作社信息一起蒸了（删除异常）。',
        metrics: [
          { label: '更新异常', value: '改 1 漏 2 电话打架', status: 'danger' },
          { label: '插入异常', value: '无单无法录新社', status: 'warn' },
          { label: '删除异常', value: '删单连社一起丢', status: 'danger' }
        ],
        nodes: ['宽表重复存储 CoopPhone', '函数依赖 CoopID → CoopPhone', '传递/部分依赖暴露', '最小覆盖与候选码推导']
      },
      knowledge: {
        title: '函数依赖（FD）与三类设计异常解剖',
        concept: '由数据冗余引发的插/删/改异常，根源是非主属性对候选码的部分或传递依赖',
        steps: [
          '定位函数依赖链：(OrderID, ProductID) → Qty；ProductID → CoopID → CoopPhone',
          '追踪异常：CoopPhone 不直接依赖主键，却随每条订单明细反复抄写',
          '计算属性闭包 X+ 与最小函数依赖集，锁定真正的候选码'
        ],
        demoData: { fds: ['OrderID, ProductID → Qty', 'ProductID → Price, CoopID', 'CoopID → CoopName, CoopPhone'] }
      },
      delivery: {
        badge: 'T03 函数依赖诊断书完成',
        outcomes: ['用真实湘农宽表复现三类设计异常', '画出完整函数依赖有向图', '掌握属性闭包与候选码推导法'],
        foreshadow: '下节预告 E12：手滑少敲了一行 WHERE，测试商城全店冰糖橙瞬间变成 ¥1.00！'
      }
    },
    {
      id: 'E12', num: 12, stage: 2, stageName: '第二阶段 · 建库规范与数据安全', ticket: 'T05', room: '机房',
      title: '实验三 · 表的数据操作', storyTitle: '全场一元，老板知道吗',
      subtitle: '保留误改现场、独立副本恢复与“先查后改”数据安全实操',
      roles: ['chen', 'tang', 'xu', 'su'],
      artwork: '../art/generated/e12_one_yuan_flash_alert.png',
      fallbackArt: '../art/generated/e12_one_yuan_flash_alert.png',
      accent: '#EF4444',
      vizType: 'dml_where_guard',
      incident: {
        headline: 'UPDATE Product SET Price = 1（忘写 WHERE）→ 3 rows affected！',
        alertCode: 'DML-BLAST · 无条件 UPDATE 击穿全表',
        summary: '只想把试用装调价 1 元，忘了写 WHERE ProductID = ...，结果整张商品表三款水果齐刷刷变成 ¥1.00。',
        metrics: [
          { label: '误改影响行数', value: '3 rows affected', status: 'danger' },
          { label: '正确目标行数', value: '1 row affected', status: 'ok' },
          { label: '铁律', value: '先 SELECT 再 UPDATE', status: 'warn' }
        ],
        nodes: ['漏写 WHERE 全表标红 ¥1.00', 'ROLLBACK / 独立副本复原', '先 SELECT 锁定 1 行', '带主键 WHERE 定向修改']
      },
      knowledge: {
        title: '安全 DML 四步法：事务包裹 + 先查后改 + 核对影响行数',
        concept: 'BEGIN TRAN → SELECT 核对范围 → UPDATE/DELETE WHERE 主键 → 核对行数再 COMMIT',
        steps: [
          '反例演示：无 WHERE 瞬间污染全部 3 行商品价格，立即触发红色告警',
          '补救动作：在事务内 ROLLBACK 或从独立演练副本恢复原价，绝不硬凑覆盖',
          '规范实操：先用相同 WHERE 跑 SELECT 确认命中 1 行，再执行 UPDATE 并核对 1 row affected'
        ],
        demoData: { items: [{ id: 'P1', name: '黔阳冰糖橙', price: 68 }, { id: 'P2', name: '麻阳柑橘', price: 52 }, { id: 'P3', name: '山南红心柚', price: 45 }] }
      },
      delivery: {
        badge: '实验三 · DML 安全操练通关',
        outcomes: ['独立副本复现并安全恢复全表误改', '严格践行“先 SELECT 后 UPDATE/DELETE”', '完成 P4 新增与安全删除闭环'],
        foreshadow: '下节预告 E13：小陈说别折腾了能跑就行，小唐说不拆表迟早炸雷——到底该升到第几范式？'
      }
    },
    {
      id: 'E13', num: 13, stage: 2, stageName: '第二阶段 · 建库规范与数据安全', ticket: 'T03', room: '教室',
      title: '范式与候选码', storyTitle: '我们真的要推倒重来吗',
      subtitle: '工单 T03 · 从宽表重构争议到 1NF / 2NF / 3NF / BCNF 逐级判定',
      roles: ['chen', 'tang', 'lu', 'xu'],
      artwork: '../art/generated/e11_eight_phone_numbers_board.png',
      fallbackArt: '../art/generated/e14_seven_table_blueprint.png',
      accent: '#8B5CF6',
      vizType: 'normal_form_ladder',
      incident: {
        headline: '一列塞“橙子×2,柚子×1”无法统计，宽表重构引发两人激烈争论',
        alertCode: 'NF-VIOLATION · 违反 1NF/2NF/3NF 阶梯',
        summary: '宽表单元格塞多值违反 1NF，商品名称只依赖部分复合码违反 2NF，合作社电话传递依赖违反 3NF，必须系统诊断。',
        metrics: [
          { label: '1NF 门槛', value: '属性原子不可分', status: 'warn' },
          { label: '2NF 门槛', value: '消除部分依赖', status: 'warn' },
          { label: '3NF/BCNF', value: '消除传递/主依赖', status: 'ok' }
        ],
        nodes: ['0NF 含多值串宽表', '1NF 拆为原子列', '2NF 剥离部分依赖', '3NF/BCNF 消除传递依赖']
      },
      knowledge: {
        title: '1NF → 2NF → 3NF → BCNF 逐级净化阶梯',
        concept: '逐级消除非原子值、部分函数依赖、传递函数依赖与非超码决定因素',
        steps: [
          '1NF：把“冰糖橙×2,红心柚×1”拆成独立明细行，保证每格原子值',
          '2NF：把只依赖 ProductID 的商品名/现价剥离出 (OrderID, ProductID) 复合码表',
          '3NF/BCNF：把 CoopID → CoopPhone 拆入独立合作社表，消除传递依赖'
        ],
        demoData: { levels: ['1NF 原子性', '2NF 去部分依赖', '3NF 去传递依赖', 'BCNF 决定因素皆超码'] }
      },
      delivery: {
        badge: 'T03 范式诊断分级表定稿',
        outcomes: ['逐级指出宽表违反 1NF/2NF/3NF 的精确列', '统一双人对“重构价值”的技术共识', '为下节无损拆表做好准备'],
        foreshadow: '下节预告 E14：拆成七张表容易，如果拆坏了拼回来多出虚假记录怎么办？'
      }
    },
    {
      id: 'E14', num: 14, stage: 2, stageName: '第二阶段 · 建库规范与数据安全', ticket: 'T03', room: '机房',
      title: '模式分解', storyTitle: '拆散容易，拼回来呢',
      subtitle: '以无损连接与保持函数依赖检验 3NF 拆表方案，定稿湘农鲜达七表结构',
      roles: ['chen', 'tang', 'xu', 'lu'],
      artwork: '../art/generated/e14_seven_table_blueprint.png',
      fallbackArt: '../art/generated/e14_seven_table_blueprint.png',
      accent: '#285E9B',
      vizType: 'lossless_decomposition',
      incident: {
        headline: '错误拆表后自然连接拼回，竟然凭空多出不存在的“幽灵订单”！',
        alertCode: 'LOSSY-JOIN · 有损分解产生伪元组',
        summary: '随便按直觉把大表一分为二，交集属性不是任一子表的超码，连接拼回时直接冒出虚假组合记录。',
        metrics: [
          { label: '有损拆法', value: '拼回多出伪元组', status: 'danger' },
          { label: '无损判据', value: 'R1∩R2 → R1 或 R2', status: 'ok' },
          { label: '最终定稿', value: '湘农鲜达 7 表蓝图', status: 'ok' }
        ],
        nodes: ['检验交集超码性', 'Chase 表格无损验证', '保持函数依赖校验', '七表蓝图双人联合署名']
      },
      knowledge: {
        title: '无损连接与保持函数依赖：七表蓝图正式定稿',
        concept: '分解必须同时满足“拼回不失真（无损连接）”且尽量“约束不丢失（保持 FD）”',
        steps: [
          '反例对比：无公共码的错误拆表在自然连接后行数暴增，出现假数据',
          '无损检验：确认子表交集是至少一方的超码（或 Chase 算法出现全 a 行）',
          '定稿湘农鲜达 7 表核心结构（Coop/Product/Customer/Orders/OrderItem/Shipment/Refund）'
        ],
        demoData: { tables7: ['Coop', 'Product', 'Customer', 'Orders', 'OrderItem', 'Shipment', 'Refund'] }
      },
      delivery: {
        badge: 'T03 七表蓝图联合署名通过',
        outcomes: ['证明 3NF 分解的无损连接与保持依赖', '完成陈一航与唐悦首次联合署名定稿', 'T03 规范化大工单圆满收官'],
        foreshadow: '下节预告 E15：表拆干净了，老周马上来要跨表月报——多表怎么拼着算才不翻车？'
      }
    },
    {
      id: 'E15', num: 15, stage: 3, stageName: '第三阶段 · 查询、调优与编程', ticket: 'T05,T06', room: '机房',
      title: '简单查询、连接、子查询与统计', storyTitle: '老周又来要数据了',
      subtitle: '跨工单 T05/T06 · 从单表统计到多表连接、子查询与双口径月报分母',
      roles: ['chen', 'tang', 'zhou', 'xu'],
      artwork: '../art/generated/e17_missing_third_coop.png',
      fallbackArt: '../../../../public/e24/assets/handoff.jpg',
      accent: '#0EA5E9',
      vizType: 'sql_pipeline',
      incident: {
        headline: '老周要“各合作社月均销售额”，许岚用红笔圈出了“全部”二字',
        alertCode: 'QUERY-SCOPE · 连接方式与统计口径分叉',
        summary: '面对七表结构，直接单表统计缺名称，随便 INNER JOIN 漏掉零单社，子查询与聚合混用更易出错。',
        metrics: [
          { label: '逻辑执行序', value: 'FROM→WHERE→GROUP', status: 'neutral' },
          { label: '连接类型', value: 'INNER vs LEFT JOIN', status: 'warn' },
          { label: '关键审核', value: '先定分母再写 SQL', status: 'ok' }
        ],
        nodes: ['FROM / JOIN 拼表', 'WHERE 行级过滤', 'GROUP BY 分组聚合', 'HAVING / SELECT / ORDER BY']
      },
      knowledge: {
        title: 'SQL 查询逻辑执行顺序与多表连接流水线',
        concept: '书写以 SELECT 开头，但引擎执行从 FROM/JOIN 起步，WHERE 早于 GROUP BY',
        steps: [
          'FROM 与 JOIN 先构建中间虚拟表（决定零匹配行留不留）',
          'WHERE 过滤明细行，GROUP BY 按合作社归组并计算 SUM/COUNT/AVG',
          'HAVING 筛分组结果，最终 SELECT 投影并 ORDER BY 输出'
        ],
        demoData: { stages: ['FROM/JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'SELECT', 'ORDER BY'] }
      },
      delivery: {
        badge: 'T05/T06 多表查询方案交付',
        outcomes: ['掌握 SQL 六步逻辑执行顺序', '区分相关/非相关子查询与连接适用场景', '建立“先核业务口径再写聚合”意识'],
        foreshadow: '下节预告 E16：这份月报数字看着挺漂亮，发出去之前敢不敢逐行核一遍？'
      }
    },
    {
      id: 'E16', num: 16, stage: 3, stageName: '第三阶段 · 查询、调优与编程', ticket: 'T05', room: '机房',
      title: '实验四 · 简单查询', storyTitle: '这份报表看起来很完美',
      subtitle: '月报发送前，先核对订单明细、WHERE 与 HAVING 边界及单表统计范围',
      roles: ['chen', 'tang', 'su', 'zhou'],
      artwork: '../art/generated/e17_missing_third_coop.png',
      fallbackArt: '../../../../public/e24/assets/handoff.jpg',
      accent: '#14B8A6',
      vizType: 'where_vs_having',
      incident: {
        headline: '把取消单算进总销量，把分组条件错写进 WHERE 直接报错',
        alertCode: 'FILTER-MISPLACE · WHERE 与 HAVING 边界混淆',
        summary: '看似完美的月报里混进了已取消订单，且试图在 WHERE 中写 SUM(Amount)>100 触发语法错误。',
        metrics: [
          { label: 'WHERE 职责', value: '分组前过滤单行', status: 'ok' },
          { label: 'HAVING 职责', value: '分组后过滤聚合值', status: 'ok' },
          { label: '空值陷阱', value: 'COUNT(*) vs COUNT(col)', status: 'warn' }
        ],
        nodes: ['原始明细 (含取消单/NULL)', 'WHERE 剔除取消单', 'GROUP BY 聚合汇总', 'HAVING 筛达标分组']
      },
      knowledge: {
        title: 'WHERE vs HAVING 与 NULL 聚合计数陷阱',
        concept: '行级条件放 WHERE 提前减负；聚合条件放 HAVING；聚合函数自动忽略 NULL',
        steps: [
          '先用 WHERE Status = "Paid" 剔除取消单，避免脏数据混入总额',
          '按维度 GROUP BY 后，再用 HAVING SUM(Amount) >= 100 筛选高产出组',
          '对比 COUNT(*)（计入 NULL 行）与 COUNT(Amount)（忽略 NULL）防止分母偏差'
        ],
        demoData: { totalRows: 8, cancelled: 2, nullAmt: 1, validRows: 5 }
      },
      delivery: {
        badge: '实验四 · 单表核对报表签发',
        outcomes: ['准确区分 WHERE 与 HAVING 的执行时机', '排查取消单与 NULL 对统计的影响', '养成发送前抽样核对明细的习惯'],
        foreshadow: '下节预告 E17：三家签约合作社，为什么报表里的“平均销售额”凭空多出了 50 元？'
      }
    },
    {
      id: 'E17', num: 17, stage: 3, stageName: '第三阶段 · 查询、调优与编程', ticket: 'T06', room: '机房',
      title: '实验五 · 高级查询', storyTitle: '消失的第三家合作社',
      subtitle: '口径决定数字：多表外连接、WHERE 过滤陷阱、空值补零与子查询综合实验',
      roles: ['chen', 'tang', 'xu', 'zhou'],
      artwork: '../art/generated/e17_missing_third_coop.png',
      fallbackArt: '../art/generated/e17_missing_third_coop.png',
      accent: '#F59E0B',
      vizType: 'join_denominator',
      incident: {
        headline: 'A社 100 元、B社 200 元、C社 0 元：社均到底是 150 还是 100？',
        alertCode: 'DENOM-TRAP · OUTER JOIN 被 WHERE 退化',
        summary: '山南合作社（COOP_C）当月只有取消单（有效成交 0 元）。若用 INNER JOIN 或把状态过滤错放 WHERE，C 社直接消失，均价虚高成 150 元！',
        metrics: [
          { label: 'INNER JOIN (漏C社)', value: '(100+200)/2 = 150元', status: 'danger' },
          { label: 'LEFT JOIN + ISNULL', value: '(100+200+0)/3 = 100元', status: 'ok' },
          { label: '全 0 边界防护', value: '0 行分母=0 (禁替1)', status: 'warn' }
        ],
        nodes: ['COOP_A: 100元', 'COOP_B: 200元', 'COOP_C: 0元 (仅取消单)', 'ON 过滤保C社 vs WHERE 过滤吞C社']
      },
      knowledge: {
        title: '双口径分母对比与 ON / WHERE 过滤位置决定论',
        concept: '外连接右表过滤必须写在 ON 子句；ISNULL/COALESCE 补零；0 行时分母严格为 0 不可替 1',
        steps: [
          '错误写法：LEFT JOIN 后在 WHERE 写 o.Status="Paid"，NULL 行被滤掉，退化为 INNER JOIN（均值 150）',
          '正确写法：将 o.Status="Paid" 移入 ON 条件，保留 C 社并用 COALESCE(SUM,0) 补零（均值 100）',
          '极端边界：当三社有效成交全为 0 时，INNER JOIN 返回 0 行、分母为 0（不可强行除以 1）'
        ],
        demoData: { coops: [{ id: 'COOP_A', name: '桥头社', amt: 100 }, { id: 'COOP_B', name: '青溪社', amt: 200 }, { id: 'COOP_C', name: '山南社', amt: 0 }] }
      },
      delivery: {
        badge: '实验五 · 双口径助农月报验收通过',
        outcomes: ['同时给出“已成交社均 150 元”与“签约全社均 100 元”并标明口径', '掌握 ON vs WHERE 外连接防退化技巧', '验证全 0 边界 0/0 防护与个人库归属安全'],
        foreshadow: '下节预告 E18：助农直播预热刚上量，商家后台怎么一直卡在转圈圈？'
      }
    },
    {
      id: 'E18', num: 18, stage: 3, stageName: '第三阶段 · 查询、调优与编程', ticket: 'T07', room: '机房',
      title: '视图与索引', storyTitle: '客户还在等那个转圈圈',
      subtitle: '运营专用视图、更新限制与索引读写权衡（七表体系 · 直播前夜调优）',
      roles: ['chen', 'tang', 'su', 'lu'],
      artwork: '../art/generated/e18_spinning_loader_night_tuning.png',
      fallbackArt: '../art/generated/e14_seven_table_blueprint.png',
      accent: '#06B6D4',
      vizType: 'btree_index_race',
      incident: {
        headline: '直播预热后台卡成转圈圈：全表扫描扫穿 10 万条订单！',
        alertCode: 'FULL-SCAN · 缺索引导致读延迟飙升',
        summary: '运营频繁按合作社+日期查明细，无索引时引擎逐页全表扫描；盲目给每列建索引又拖慢了下单写入速度。',
        metrics: [
          { label: '全表扫描', value: '逐行扫 100% 页', status: 'danger' },
          { label: 'B+ 树索引查找', value: '3 跳精准命中', status: 'ok' },
          { label: '写入权衡', value: '索引过多拖慢 INSERT', status: 'warn' }
        ],
        nodes: ['运营脱敏视图 View', '全表扫描 (高 IO 转圈)', 'B+ 树 Root→Branch→Leaf', '读写权衡精准建索引']
      },
      knowledge: {
        title: '视图安全封装 + B+ 树索引寻址 vs 全表扫描',
        concept: '视图简化查询并隔离敏感列（含聚合/多表的视图不可直接更新）；索引提速读、增加写维护成本',
        steps: [
          '用视图封装运营报表，隐藏底表手机号与成本字段，明确不可更新视图边界',
          '动态对比：全表扫描 O(N) 逐页遍历 vs B+ 树索引 O(log N) 三跳直达目标页',
          '权衡策略：高频查询条件列建复合索引，避免低选择度列与过度建索引'
        ],
        demoData: { scanPages: 1200, indexHops: 3, viewCols: ['OrderID', 'CoopName', 'Amount', 'Status'] }
      },
      delivery: {
        badge: 'T07 直播前夜索引调优验收',
        outcomes: ['建立安全运营视图并验证更新限制', '用执行计划对比全表扫描与索引查找', '在读提速与写开销间达成合理平衡'],
        foreshadow: '下节预告 E19：跨社混合订单发生部分退货，财务要求“逐社逐笔算清楚”！'
      }
    },
    {
      id: 'E19', num: 19, stage: 3, stageName: '第三阶段 · 查询、调优与编程', ticket: 'T07', room: '机房',
      title: '游标', storyTitle: '每一家，都要算清楚',
      subtitle: '跟踪跨社订单退货的游标逐社结算，并用集合查询完成对账与架构取舍',
      roles: ['chen', 'tang', 'su', 'lu'],
      artwork: '../art/generated/e18_spinning_loader_night_tuning.png',
      fallbackArt: '../art/generated/e17_missing_third_coop.png',
      accent: '#10B981',
      vizType: 'cursor_vs_set',
      incident: {
        headline: '一笔订单横跨两家合作社又退了一箱，逐行游标忘了 CLOSE/DEALLOCATE！',
        alertCode: 'CURSOR-LEAK · 逐行遍历慢且未释放句柄',
        summary: '用游标逐条处理跨社退货结算时，循环边界与资源释放容易遗漏，且数据量增大后性能远不如集合查询。',
        metrics: [
          { label: '游标生命周期', value: 'DECLARE→OPEN→FETCH→CLOSE', status: 'warn' },
          { label: '集合对账', value: '单次 GROUP BY 核算', status: 'ok' },
          { label: '工程取舍', value: '优先集合, 必要时游标', status: 'neutral' }
        ],
        nodes: ['DECLARE / OPEN 游标', 'WHILE @@FETCH_STATUS=0', 'CLOSE & DEALLOCATE 释放', '集合 SQL 交叉核账']
      },
      knowledge: {
        title: '游标五步生命周期 vs 集合思维对账',
        concept: '游标适合必须逐行有状态处理的场景；统计汇总优先集合操作，且游标必配 CLOSE+DEALLOCATE',
        steps: [
          '演示游标指针逐行滑过跨社退货明细，实时累加各社应付余额',
          '严格执行尾端清理：CLOSE 释放结果集，DEALLOCATE 释放内存定义',
          '与集合 GROUP BY 结果交叉核对，理解“何时必须用游标、何时应改集合”'
        ],
        demoData: { rows: ['COOP_A +68', 'COOP_B +52', 'COOP_A -68 (退货)', 'COOP_C +45'] }
      },
      delivery: {
        badge: 'T07 跨社退货双账核对一致',
        outcomes: ['规范编写游标五步闭环零泄漏', '完成游标逐行账与集合总账双向校验', '明确数据库集合优先的工程原则'],
        foreshadow: '下节预告 E20：10 块钱平分给三家，账上怎么莫名其妙少了一分钱？'
      }
    },
    {
      id: 'E20', num: 20, stage: 3, stageName: '第三阶段 · 查询、调优与编程', ticket: 'T08A', room: '机房',
      title: 'T-SQL 基础、数据类型与表达式', storyTitle: '少了一分钱',
      subtitle: '工单 T08A（上）· 拆解 10 元三等分 9.99 尾差与 60/100=0 整数除法截断双谜案',
      roles: ['chen', 'tang', 'lu', 'su'],
      artwork: '../art/generated/e20_missing_one_cent_ledger.png',
      fallbackArt: '../art/generated/e20_missing_one_cent_ledger.png',
      accent: '#FBBF24',
      vizType: 'tsql_precision',
      incident: {
        headline: '10.00 ÷ 3 × 3 = 9.99 丢了一分钱！60 / 100 竟然算出 0%！',
        alertCode: 'PRECISION-LOSS · 整数截断与分摊尾差',
        summary: '促销满减 10 元按三家均摊，每家 3.33 合计只有 9.99；完成率写 60/100 因 INT/INT 整数除法直接截断成 0！',
        metrics: [
          { label: '整数除法', value: '60 / 100 = 0 (坑!)', status: 'danger' },
          { label: '定点转换', value: '60.0 / 100 = 0.60', status: 'ok' },
          { label: '10元三等分', value: '3.33+3.33+3.34=10.00', status: 'ok' }
        ],
        nodes: ['INT / INT 截断为 0', 'FLOAT 二进制精度漂移', 'DECIMAL(10,2) 精确账务', '尾差归末项配平 0.01']
      },
      knowledge: {
        title: 'T-SQL 数值精度、隐式转换与财务尾差配平',
        concept: '金额严禁 FLOAT，必用 DECIMAL；比率计算避免 INT/INT；分摊尾差采用“前 N-1 项截断 + 末项减法补齐”',
        steps: [
          '对比 60 / 100 = 0 与 CAST(60 AS DECIMAL(10,2)) / 100 = 0.60',
          '动态分摊 10.00 元：前两家各得 3.33，最后一家以 10.00 - 6.66 = 3.34 吃掉 0.01 尾差',
          '用变量、表达式与 NULL 三值逻辑（ISNULL/COALESCE）守护财务结算'
        ],
        demoData: { total: 10.00, parts: [3.33, 3.33, 3.34], intDiv: '60 / 100 = 0', decDiv: '60.0 / 100 = 0.60' }
      },
      delivery: {
        badge: 'T08A(上) 财务精度核验零尾差',
        outcomes: ['根治 INT/INT 整数除法截断问题', '实现 DECIMAL 精确金额与末项尾差配平', '堵住财务对账“少一分钱”漏洞'],
        foreshadow: '下节预告 E21：岚姐笑着说“需求只改一点点”——可加了个 GO 之后变量全失忆了！'
      }
    },
    {
      id: 'E21', num: 21, stage: 3, stageName: '第三阶段 · 查询、调优与编程', ticket: 'T08A', room: '机房',
      title: '批处理、控制流与函数', storyTitle: '岚姐说需求只改一点点',
      subtitle: '工单 T08A（下）· 反手帮苏瑾找出退款脚本的边界漏洞与 GO 批次作用域陷阱',
      roles: ['chen', 'tang', 'xu', 'su'],
      artwork: '../art/generated/e20_missing_one_cent_ledger.png',
      fallbackArt: '../../../../public/e24/assets/handoff.jpg',
      accent: '#A855F7',
      vizType: 'batch_scope_flow',
      incident: {
        headline: 'GO 切断了局部变量生命周期，负数/超额退款绕过了 IF 分支！',
        alertCode: 'BATCH-BOUNDARY · GO 作用域断层与边界漏检',
        summary: '脚本中间插了一句 GO，下面引用 @RefundAmt 立刻报错未声明；且退款函数没拦截 0 元、负数与超原单额，被实习生反手捉虫。',
        metrics: [
          { label: 'GO 作用', value: '客户端批分隔符', status: 'warn' },
          { label: '变量寿命', value: '跨 GO 立刻销毁', status: 'danger' },
          { label: '边界拦截', value: '0 / 负数 / 超额退', status: 'ok' }
        ],
        nodes: ['Batch 1: DECLARE @Amt', '=== GO 批次隔离墙 ===', 'Batch 2: @Amt 未声明!', '重构控制流与安全函数']
      },
      knowledge: {
        title: 'GO 批处理隔离墙、IF/ELSE 控制流与自定义函数',
        concept: 'GO 不是 T-SQL 语句而是工具分隔符；标量/表值函数封装复用逻辑，入口必做边界校验',
        steps: [
          '演示 Batch 1 声明的变量撞上 GO 墙后在 Batch 2 失效',
          '梳理退款分支：<=0 拒绝、>原单实付金额拒绝、合法金额放行',
          '封装只读计算函数，并通过苏瑾的边界测试用例集'
        ],
        demoData: { cases: [{ input: -10, expect: '拒绝(负数)' }, { input: 0, expect: '拒绝(零额)' }, { input: 999, expect: '拒绝(超原单)' }, { input: 68, expect: '通过' }] }
      },
      delivery: {
        badge: 'T08A(下) 苏瑾摘耳机认输验收',
        outcomes: ['彻底厘清 GO 批次作用域边界', '修复退款逻辑 4 类极端边界漏洞', '交付可复用的 T-SQL 结算函数'],
        foreshadow: '下节预告 E22：一次正常下单，库存怎么莫名其妙扣了两次？'
      }
    },
    {
      id: 'E22', num: 22, stage: 4, stageName: '第四阶段 · 自动化、高并发与结课交接', ticket: 'T08B', room: '机房',
      title: '存储过程与触发器', storyTitle: '苏瑾的最终测试',
      subtitle: '一次下单，为什么扣了两次库存？职责划界与多行集合验证',
      roles: ['chen', 'tang', 'su', 'lu'],
      artwork: '../art/generated/e22_double_deduction_trigger_test.png',
      fallbackArt: '../art/generated/e22_double_deduction_trigger_test.png',
      accent: '#EC4899',
      vizType: 'proc_trigger_guard',
      incident: {
        headline: '下 1 单扣 2 次库存！批量插 2 行订单触发器却只扣了第 1 行！',
        alertCode: 'DOUBLE-DEDUCT · 过程与触发器职责重叠 + 标量假设',
        summary: '存储过程里扣了一次库存，INSERT 触发器里又扣了一次；而且触发器写成 SELECT @Qty = Qty FROM inserted，一次插多行直接漏扣。',
        metrics: [
          { label: '重复扣减', value: 'Proc(-1) + Trig(-1) = -2', status: 'danger' },
          { label: '多行漏扣', value: 'inserted 标量赋值陷阱', status: 'danger' },
          { label: '正确架构', value: '单一职责 + 集合聚合', status: 'ok' }
        ],
        nodes: ['下单请求 (1箱)', '存储过程扣库存 (-1)', '触发器重复扣 (-1) 告警!', '划界去重 + GROUP BY inserted']
      },
      knowledge: {
        title: '存储过程 vs 触发器职责划界与多行 inserted 集合写法',
        concept: '禁止同一业务动作在过程和触发器双重执行；触发器必须按集合（GROUP BY ProductID）处理 inserted/deleted',
        steps: [
          '暴露双扣事故：单次下单脉冲同时触发存储过程扣减与触发器扣减',
          '重构划界：存储过程负责业务入口与库存校验扣减，触发器专注不可绕过的审计日志/兜底',
          '多行集合测试：一次 INSERT 2 行明细，验证集合触发器零漏算'
        ],
        demoData: { initStock: 10, orderQty: 2, doubleResult: 6, fixedResult: 8 }
      },
      delivery: {
        badge: 'T08B 苏瑾最终测试全绿通过',
        outcomes: ['消除存储过程与触发器双扣库存事故', '把标量触发器重构为多行集合安全写法', '建立清晰的数据层自动化职责边界'],
        foreshadow: '下节预告 E23：助农直播夜高潮来临——只剩最后一箱冰糖橙，两人同时按下支付！'
      }
    },
    {
      id: 'E23', num: 23, stage: 4, stageName: '第四阶段 · 自动化、高并发与结课交接', ticket: 'T09', room: '机房',
      title: '事务与并发控制', storyTitle: '最后一箱冰糖橙',
      subtitle: '直播只剩一箱，能接几单？初始 5 箱 / 4 笔订单与四条主线正式汇合',
      roles: ['chen', 'tang', 'xu', 'lu', 'su', 'zhou'],
      artwork: '../art/generated/e23_live_stream_last_box.png',
      fallbackArt: '../art/generated/e23_live_stream_last_box.png',
      accent: '#EF4444',
      vizType: 'concurrency_race',
      incident: {
        headline: '直播最后一箱，T1 与 T2 同时读到 Stock=1，两人双双下单成功！',
        alertCode: 'OVERSELL-RACE · 并发竞态超卖 & 幻读 4→5',
        summary: '初始库存 5 箱、起始订单 4 笔；演练最后一箱时无锁并发让两个会话都通过检查；隔离级别对照中观察同一事务订单数从 4 笔突变为 5 笔。',
        metrics: [
          { label: '基准起点', value: '5 箱 / 4 笔订单', status: 'neutral' },
          { label: '无锁并发', value: 'T1 & T2 双扣超卖!', status: 'danger' },
          { label: 'UPDLOCK/高隔离', value: 'T1 成, T2 排队拒绝', status: 'ok' }
        ],
        nodes: ['T1 读 Stock=1 / 订单 4笔', 'T2 同时读 Stock=1', '加锁队列阻断竞争', 'ACID 事务原子提交/回滚']
      },
      knowledge: {
        title: 'ACID 事务、双会话并发时间轴与隔离级别对照',
        concept: '脏读 / 不可重复读 / 幻读（4 笔变 5 笔）；用事务 + 行更新锁（UPDLOCK）/ 合适隔离级别守住最后一箱',
        steps: [
          '无锁竞态：T1 与 T2 并发读到余量 1，同时扣减导致超卖或负库存',
          '隔离级别演练：在 5 箱 / 4 笔订单基线上，演示 READ COMMITTED 下的幻读（4→5）与 SERIALIZABLE 阻断',
          '加锁方案：T1 获取更新锁期间 T2 阻塞等待，T1 提交后 T2 读到余量 0 优雅提示售罄'
        ],
        demoData: { baseStock: 5, baseOrders: 4, phantomOrders: 5, lastBox: 1 }
      },
      delivery: {
        badge: 'T09 直播夜零超卖防线交付',
        outcomes: ['在 5 箱 / 4 笔订单基线上完成隔离级别对照', '用事务与锁机制根治最后一箱双成功超卖', '四条业务与技术主线正式汇合'],
        foreshadow: '下节预告 E24（最终话）：陆工今天休假了，只留下一杯深蓝保温杯和一张黄色便签……'
      }
    },
    {
      id: 'E24', num: 24, stage: 4, stageName: '第四阶段 · 自动化、高并发与结课交接', ticket: 'T10', room: '机房',
      title: '数据库维护与安全管理', storyTitle: '陆工今天休假',
      subtitle: '备份还原、时间点恢复、最小权限核验与学期项目独立交接（四表 XiangNong_Lab）',
      roles: ['chen', 'tang', 'xu', 'su', 'zhou'], // 严禁包含 lu！陆工仅结尾电话出现
      artwork: '../art/generated/e24_glass_door_pull_epilogue.png',
      fallbackArt: '../art/generated/e24_glass_door_pull_epilogue.png',
      accent: '#FFB35B',
      vizType: 'backup_pit_recovery',
      luLeaveStrict: true,
      incident: {
        headline: '陆工休假空工位，四表 XiangNong_Lab 突发误删订单事故！',
        alertCode: 'PITR-RESCUE · 时间点恢复与最小权限实战',
        summary: '办公室后排左工位空着，只剩深蓝保温杯与黄色便签。实习生必须在无导师现场兜底的情况下，用完整+差异+两段日志四份备份精准抢回误删前一刻的数据。',
        metrics: [
          { label: '核心库口径', value: '四表 XiangNong_Lab', status: 'neutral' },
          { label: '四份备份链', value: 'Full→Diff→Log1→Log2', status: 'warn' },
          { label: '终极目标', value: 'STOPAT 精准止损', status: 'ok' }
        ],
        nodes: ['01-03 完整/差异/日志备份', '05 记下误删前恢复时间', '设备→添加 NORECOVERY 串行还原', '时间点 RECOVERY 找回数据 + 最小权限核验']
      },
      knowledge: {
        title: '四表 XiangNong_Lab 完整备份链、时间点恢复与最小权限',
        concept: 'Full(NORECOVERY) → Diff(NORECOVERY) → Log1(NORECOVERY) → Log2(STOPAT + RECOVERY) + 最小权限隔离',
        steps: [
          '核对四表结构（Product/Customer/Orders/OrderItem）与四份备份文件完整链条',
          '完整/差异还原走“设备→…→添加”并保持 NORECOVERY；时间点恢复切换来源为“数据库”填入 05 步骤恢复时间并执行 RECOVERY',
          '切回原库校验数据复原与最小权限账户（只读/受限写拒绝越权），完成独立值班交接'
        ],
        demoData: { tables4: ['Product', 'Customer', 'Orders', 'OrderItem'], chain: ['Full.bak', 'Diff.bak', 'Log1.trn', 'Log2.trn (STOPAT)'] }
      },
      delivery: {
        badge: 'T10 终极独立值班通过 · 陆工电话点赞',
        outcomes: ['独立完成四表时间点恢复与最小权限核验', '终幕接通陆工休假慰问电话，许岚合上蓝文件夹', '推门而来，拉门而出——一学期实习圆满收官'],
        foreshadow: '学期结语：从 E01 推错玻璃门到 E24 从容拉门离开，你们已经是能独当一面的数据库工程师。'
      }
    }
  ];

  global.AG10_ANIMATION_DATA = {
    version: '1.0.0',
    generatedBy: 'art-director',
    roles: ROLES,
    episodes: EPISODES
  };
})(window);
