export const VERSION = 'db-e09.1'
export const GROUPS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const
export type Group = (typeof GROUPS)[number]

export const people = {
  chen: { name: '陈一航', job: '实习生', seat: 'A', position: '0% 0%' },
  tang: { name: '唐悦', job: '实习生', seat: 'B', position: '50% 0%' },
  su:   { name: '苏瑾', job: '测试工程师', position: '100% 0%' },
  lu:   { name: '陆工', job: '技术导师', position: '0% 100%' },
  xu:   { name: '许岚', job: '研发主管', position: '50% 100%' },
  zhou: { name: '老周', job: '产品经理', position: '100% 100%' },
} as const
export type Actor = keyof typeof people
export type Hero = 'chen' | 'tang'
export const intro = [
  { who: 'zhou', text: '周五就要开团了，合作社还等着我回电话。仓库能直接导单了吗？' },
  { who: 'chen', text: '我试了十遍，库存填个负数，网页根本不让过。' },
  { who: 'tang', text: '第十一遍我点的提交。我们俩都签了“测试通过”。' },
  { who: 'su', text: '你俩守了半天正门。那我从仓库批量导入，还能拦得住吗？' },
] as const

export const sides = ['plain', 'guarded'] as const
export type Side = (typeof sides)[number]
export type Case = {
  id: 'negative' | 'zero' | 'restock' | 'unknown' | 'known'
  kind: 'stock' | 'order'
  title: string
  input: string
  prompt: string
  speaker: Actor
  sql: string
  hints: [string, string, string]
}

function stock(value: string) {
  return `UPDATE Product\nSET Stock = ${value}\nWHERE ProductID = 'P1';`
}
function order(value: string) {
  return `INSERT INTO Orders\n  (OrderID, CustomerID)\nVALUES (5, '${value}');`
}

export const cases: Case[] = [
  {
    id: 'negative', kind: 'stock', title: '负库存', input: '-5', speaker: 'su',
    prompt: '网页拦住了负数。绕过网页直接写入，数据库会接受吗？',
    sql: stock('-5'),
    hints: ['仓库读到的箱数，在现实里搬得出来吗？', '检查约束可以限制一列的取值范围。', '比较库存和零的关系，再想想卖空的那一刻。'],
  },
  {
    id: 'zero', kind: 'stock', title: '售罄', input: '0', speaker: 'tang',
    prompt: '要是库存只能大于零，卖完最后一箱怎么办？',
    sql: stock('0'),
    hints: ['最后一箱卖完，仓库还剩几箱？', '检查约束的边界要不要包含零？', '比较“大于”和“大于等于”。哪一种能记录售罄？'],
  },
  {
    id: 'restock', kind: 'stock', title: '补货', input: '8', speaker: 'lu',
    prompt: '仓库盘点后共有 8 箱。两边都能记录这次正常库存吗？',
    sql: stock('8'),
    hints: ['写完以后，你会去哪里核实箱数？', '只测试非法输入，能证明检查约束合适吗？', '读一下 SET 右边的值。它是最终箱数，还是新增箱数？'],
  },
  {
    id: 'unknown', kind: 'order', title: '陌生客户', input: 'C999', speaker: 'zhou',
    prompt: '麻烦补录第 5 单，客户写的是 C999。咱们能找到收货人吗？',
    sql: order('C999'),
    hints: ['在客户清单里，找得到第 5 单的收货人吗？', '外键需要到另一张表核对引用的编号。', '从订单上的客户号出发，看看客户表有没有对应行。'],
  },
  {
    id: 'known', kind: 'order', title: '已知客户', input: 'C1', speaker: 'su',
    prompt: '这次把客户换成 C1。从同样的 4 单起步，该查什么来证明补单成功？',
    sql: order('C1'),
    hints: ['多了一单，就一定有人收货吗？', '有外键时也要回查订单的归属。', '先查第 5 单的客户，再单独数找不到客户的订单。'],
  },
]

export function ruleName(item: Case, side: Side) {
  return (side === 'plain' ? '无' : '有') + (item.kind === 'stock' ? '库存检查' : '客户外键')
}

export const labPlan = [
  ['0–10', '确认环境', '核对 SQL Server、SSMS 版本和实例、库名、权限。先画出三张表的依赖和建表顺序。'],
  ['10–35', '独立建表', '从空库建立商品、客户和订单三张试运行表。说明字段的选择，加入合法样例，记录行数。'],
  ['35–50', '调整结构', '保留已有记录，修改一处结构，分别尝试正常与异常写入。记录原始反馈和回查结果。'],
  ['50–65', '交换复跑', '交换脚本，由同伴在另一份空库按说明复跑。原作者先不提示，记录首个卡点或成功证据。'],
  ['65–75', '同库再跑', '若修订，另记新版首次运行。同版本同库再跑，检查对象、重复行和原记录。'],
  ['75–90', '独立迁移', '订单明细先试合法样例，再分别试数量为零、商品不存在。先预测，后回查并解释。'],
] as const

export const instruction = '用合成数据独立建库，交一份同伴能复跑的 SQL Server 脚本。逐次记录环境、版本、原始反馈和回查。'
export const requirements = '按编号和名称登记商品，库存按整箱记录，允许售罄。每位客户有独立编号，每张订单有唯一单号，须能找到对应客户。用 P1 的 5 箱冰糖橙、客户 C1 和 C2、订单 1 至 4 作为初始样例。'
export const delivery = '随原实验报告提交个人脚本、异库复跑和同库重跑记录、修订说明及订单明细迁移依据。未验证项标“待验”。'
export function individualTask() {
  const rows = labPlan.map(([time, label, text]) =>
    `${time} 分钟  ${label}\n${text}\n记录　____________________________________________`)
  return ['实验二　创建和管理数据库与表', instruction, '试运行需求　' + requirements, ...rows, delivery].join('\n\n')
}
