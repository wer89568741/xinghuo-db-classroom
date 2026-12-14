// E10 / K172。时间取技术校订版教案第 10 次课，业务数据对齐 lesson/engine.ts。
// 单文件供学生在机房离线打开。仅生成跟做材料，不连接教师存档或数据库。
type Step = {
  name: string
  minutes: number
  title: string
  instructions: string
  fields: [string, string, string][]
}

const steps: Step[] = [
  {
    name: '任务说明', minutes: 8, title: '把建库脚本交给同桌',
    instructions: `
      <p>第一课的两张纸单对不上。今天为湘农鲜达建三张试运行表，让每张订单都能找到客户。</p>
      <ol>
        <li>打开 SSMS，连接教师指定的个人练习实例。目标引擎为 SQL Server 2019，SSMS 版本从“帮助 / 关于”另查。</li>
        <li>在查询窗口核对实例与当前库。只在获准范围内建库。权限不明或目标不符时，先请教师核对。</li>
      </ol>
      <pre>SELECT SERVERPROPERTY('ProductVersion'),
       SERVERPROPERTY('ServerName'), DB_NAME();</pre>
      <p class="note">本课把 SCT 选课案例迁移到商城，使用合成数据。投屏中的沙盒实算仅供对照。请另附机房的 SQL Server 实测证据。</p>`,
    fields: [
      ['version', '引擎与 SSMS 的实际版本', '分开记录版本号。未连接时写待验。'],
      ['access', '实例、练习库代号与权限', '用代号替换真实名称，确认建库、建表及改表权限。'],
      ['order', '准备先建哪张表？', '写下三张表的依赖关系和建表顺序。'],
    ],
  },
  {
    name: '第一关', minutes: 30, title: '从空库建三张表',
    instructions: `
      <p>在 SSMS 新建脚本，写好版本号。用 <code>CREATE DATABASE</code> 建个人练习库，以 <code>GO</code> 分批。执行 <code>USE</code> 切换，再用 <code>SELECT DB_NAME();</code> 核对目标库。</p>
      <p>确认是自己的空库后，写 <code>CREATE TABLE</code> 和样例插入语句。各表以自己的编号作主键。商品名用 Unicode 字符串，库存按整箱记录，允许售罄。订单的客户编号必须存在。</p>
      <table>
        <thead><tr><th>表与字段</th><th>起始数据</th></tr></thead>
        <tbody>
          <tr><td><b>Product</b><br>ProductID, ProductName, Stock</td><td>P1，黔阳冰糖橙，5 箱</td></tr>
          <tr><td><b>Customer</b><br>CustomerID</td><td>C1、C2</td></tr>
          <tr><td><b>Orders</b><br>OrderID, CustomerID</td><td>订单 1、3 属于 C1<br>订单 2、4 属于 C2</td></tr>
        </tbody>
      </table>
      <p class="check">分别查 <code>COUNT(*)</code>，商品、客户、订单应为 1 / 2 / 4 行。再查四单的客户归属。</p>`,
    fields: [
      ['schema', '类型、键与规则', '解释你的类型、非空、主键、外键和库存检查选择。'],
      ['first', '本人首次运行', '脚本版本、实例及库代号、空库起点，三表行数和客户归属。'],
      ['firstResult', '执行反馈', '写首个报错位置和原始提示，或成功证据及脱敏截图编号。'],
    ],
  },
  {
    name: '第二关', minutes: 25, title: '补上产地，保住旧记录',
    instructions: `
      <p>先查 P1 的名称、库存和三表行数。用 <code>ALTER TABLE</code> 为商品表增加可空的 <code>Origin</code> 列，查看旧行。再用 <code>UPDATE</code> 只给 P1 填入 <code>N'黔阳'</code>。</p>
      <pre>SELECT ProductID, ProductName, Stock, Origin
FROM dbo.Product WHERE ProductID = 'P1';</pre>
      <p class="check">复查三表行数、原商品名与库存，再确认产地。将改表和填值步骤回写到脚本。</p>
      <h3>每次只改一个输入</h3>
      <p>每轮从同一合法起点的独立练习副本开始，P1 库存为 5，第 5 单不存在。先预测，再执行，最后回查。</p>
      <ul>
        <li>分别把 P1 库存改为 0 和 -5，查实际库存。</li>
        <li>分别给 C1 和 C999 插入第 5 单，查订单数和归属。</li>
      </ul>`,
    fields: [
      ['origin', '加列前、加列后、填值后', '记录三次的行数与 P1，区分缺列、空值和已填值。'],
      ['zero', '库存 0', '预测、实际消息、回查库存与解释。'],
      ['negative', '库存 -5', '预测、实际消息、回查库存与解释。'],
      ['customer', '第 5 单的客户', '分别记录 C1 和 C999 的预测、反馈、订单数和归属。'],
    ],
  },
  {
    name: '第三关', minutes: 20, title: '交换脚本，复跑两次',
    instructions: `
      <ol>
        <li><b>回写脚本。</b>核对建库、切库、建表、插数、改表、填值和回查。给出版本和运行说明。异常测试另放，保留原始数据。</li>
        <li><b>异库交叉跑。</b>互换脚本，原作者先不提示。同桌先检查语句和目标，再在自己获准的新库执行。记录首错并反馈，修订后换新版本重验。</li>
        <li><b>同库再跑。</b>确认脚本能判断已有库、表、列及样例键，再在原库不清空的情况下用同一版本执行第二次。遇到不符先停下核对。</li>
      </ol>
      <p class="check">保留两次回查。对比行数、重复行、原记录、订单归属与 P1 的产地。只核对行数会漏掉什么？</p>`,
    fields: [
      ['peer', '同桌异库首跑', '版本、实例和库代号、起点、首错或成功证据，附脱敏截图编号。'],
      ['fix', '首错与修订', '原始提示、出错行、原因和修订办法。一次跑通就写验证依据。'],
      ['revised', '修订版首次运行', '如有改动，记新版、实例和新库代号、执行结果与回查。'],
      ['again', '同版本同库再次运行', '版本、实例和库代号。比较两次反馈、对象及数据，解释差异。'],
    ],
  },
  {
    name: '收束', minutes: 7, title: '交付脚本和验证记录',
    instructions: `
      <p>用自己的结果回答三个问题。三张表的数据对得上吗？改表后原记录还在吗？同桌能独立复跑吗？</p>
      <h3>课后作业</h3>
      <ol>
        <li>提交最终版 <code>.sql</code> 和三次改动记录，随原实验报告附上脱敏的执行截图和回查记录。</li>
        <li>写约 100 字复盘交叉跑时的首错与修复。若首次通过，说明如何核验。</li>
        <li>预习 6.9，思考约束和数据类型有什么不同。</li>
      </ol>
      <p class="note"><b>拓展练习</b>　设计订单明细。先试合法样例，再分别试购买量为零和商品不存在。一次只改一项，记录预测、原始反馈和回查。</p>`,
    fields: [
      ['history', '三次改动记录', '按版本写明改了什么、为什么改、怎样复核。'],
      ['summary', '交叉验收复盘', '约 100 字。未完成的部分写明卡点和下一步。'],
      ['extension', '订单明细迁移（选做）', '设计依据、合法对照、数量为零、商品不存在，分别留证。'],
    ],
  },
]

const styles = `
* { box-sizing: border-box }
body { margin:0; color:#172849; background:white; font:17px/1.65 "Microsoft YaHei UI","PingFang SC",sans-serif }
header,nav,main { width:min(1160px,92%); margin:auto }
header { display:flex; align-items:center; justify-content:space-between; gap:15px; padding:22px 0 }
h1,h2,h3,p { margin:0 }
h1 { font-size:clamp(22px,2.1vw,30px); line-height:1.4 }
h1 span { display:block; color:#535e77; font-size:15px; font-weight:500; margin-bottom:4px }
h2 { font-size:clamp(27px,3vw,39px); line-height:1.35; margin-bottom:22px }
h3 { font-size:21px; margin-top:18px }
button { font:inherit; font-weight:700; color:#3742ad; border:0; background:none; cursor:pointer; padding:10px 16px; border-radius:7px }
button:hover { background:#ecedff }
:focus-visible { outline:3px solid #bf4b08; outline-offset:3px }
#export { color:white; background:#3944ad; flex:none }
#export:hover { background:#242f94 }
nav { position:sticky; top:0; z-index:1; display:flex; background:#f3f5fc; border-bottom:1px solid #d5dceb }
nav button { flex:1; padding:12px 0; border-radius:0; color:#44516e; font-size:18px }
nav small { margin-left:10px; font-size:15px; font-weight:400 }
nav [aria-current] { color:#26379e; background:#eaedff; box-shadow:inset 0 -4px #f67629 }
output:not(:empty) { display:block; background:#fff3e7; color:#823504; padding:10px 15px; margin-top:12px }
section:not([hidden]) { display:grid; grid-template-columns:minmax(0,1.45fr) minmax(300px,1fr); gap:5%; padding:30px 0 }
article p,ol,ul { margin:0 0 16px }
li+li { margin-top:10px }
li::marker { font-weight:bold; color:#b54500 }
ol,ul { padding-left:1.45em }
pre,code { font:0.96em/1.55 Consolas,"Microsoft YaHei UI",monospace; color:#243990 }
pre { padding:14px 18px; background:#f2f5fc; white-space:pre-wrap; overflow-wrap:anywhere }
.note { color:#515f77; font-size:16px }
.check { border-left:4px solid #ff7736; padding-left:14px; font-weight:600 }
table { width:100%; border-collapse:collapse; margin-bottom:18px; font-size:16px }
th,td { text-align:left; border-bottom:1px solid #ccd5e9; padding:8px 12px; overflow-wrap:anywhere }
th { background:#f2f5fc }
aside { border-left:1px solid #d5dceb; padding-left:8% }
aside h3 { margin:0 }
label { display:block; margin-top:14px; font-weight:600 }
textarea { display:block; width:100%; margin-top:5px; scroll-margin-top:96px; border:1px solid #a4afc6; border-radius:6px; padding:9px 11px; resize:vertical; font-family:inherit; font-size:16px; line-height:1.55; color:#172849 }
textarea::placeholder { color:#68748c }
textarea[aria-invalid] { outline:3px solid #bf4b08; outline-offset:3px; background:#fff6ee }
aside:has([aria-invalid])::after { content:"请清除疑似凭据或个人信息后再导出。"; display:block; color:#823504; margin-top:8px }
footer { display:flex; justify-content:space-between; border-top:1px solid #d5dceb; padding:12px 0 26px }
#next { margin-left:auto }
@media(min-width:1060px) and (max-height:820px) {
  header { padding:11px 0 }
  h1 { font-size:24px }
  nav button { padding-block:8px }
  section:not([hidden]) { padding:16px 0 }
  h2 { font-size:32px; margin-bottom:14px }
  article p,ol,ul { margin-bottom:10px }
  th,td { padding:5px 10px }
  label { margin-top:8px }
  textarea { padding:5px 10px; margin-top:3px }
  footer { padding:0 }
}
@media(max-width:820px) {
  section:not([hidden]) { display:block; padding:20px 0 }
  aside { padding:20px 0 0; border-left:0; border-top:1px solid #d5dceb }
  nav small { display:block; margin:0; font-size:13px }
  nav button { font-size:15px; padding-block:9px }
  header { padding:14px 0; gap:8px }
  #export { font-size:15px; padding:9px }
  h1 span { font-size:13px }
  th,td { padding:7px 5px; font-size:15px }
  table { table-layout:fixed }
}
@media(max-width:590px) {
  header { flex-wrap:wrap }
  h1 { font-size:20px; text-wrap:balance }
  nav button { font-size:14px }
}
`

const script = String.raw`
const tabs = [...document.querySelectorAll('nav button')]
const panels = [...document.querySelectorAll('section')]
const fields = [...document.querySelectorAll('textarea')]
const statusLine = document.querySelector('output')
const previous = document.getElementById('previous')
const next = document.getElementById('next')
let current = 0
let dirty = false
function show(index) {
  current = index
  panels.forEach((panel,i) => panel.hidden = i !== current)
  tabs.forEach((tab,i) => {
    if (i === current) tab.setAttribute('aria-current','step')
    else tab.removeAttribute('aria-current')
  })
  previous.hidden = index === 0
  next.hidden = index === panels.length - 1
  window.scrollTo(0,0)
}
tabs.forEach((button,i) => button.addEventListener('click', () => show(i)))
previous.addEventListener('click', () => { if (current > 0) show(current - 1) })
next.addEventListener('click', () => { if (current < panels.length - 1) show(current + 1) })
show(0)
function sensitive(value) {
  const text = value.normalize('NFKC')
  return /(?:password|passwd|pwd|secret|token|api[_ -]?key|access[_ -]?key|user\s*(?:id|name)|uid|姓名|学号|用户名|账户|账号|密码|口令|密钥|令牌)\s*["']?\s*[:=是为]|(?:^|\s)sa\s*[:=/]|sk-[a-z0-9]{8,}|bearer\s+\S+|-----BEGIN [^-]*PRIVATE KEY-----/i.test(text)
    || /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b1[3-9]\d{9}\b/i.test(text)
}
document.getElementById('export').addEventListener('click', () => {
  const blocked = fields.find(field => sensitive(field.value))
  if (blocked) {
    show(panels.indexOf(blocked.closest('section')))
    blocked.focus()
    statusLine.textContent = '未导出。请清除标记处的疑似凭据或个人信息。'
    blocked.setAttribute('aria-invalid','true')
    blocked.setAttribute('aria-describedby','status')
    return
  }
  const lines = [document.title, '手工记录，须另附脱敏的 SSMS 执行与回查证据。空项为待验。']
  for (const panel of panels) {
    lines.push('',panel.querySelector('h2').textContent)
    for (const field of panel.querySelectorAll('textarea')) {
      lines.push(field.labels[0].textContent.trim() + '　' + (field.value.trim() || '待验'))
    }
  }
  const file = new Blob(['\ufeff',lines.join('\n').replace(/\r?\n/g,'\r\n')], {type:'text/plain;charset=utf-8'})
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = '湘农鲜达-第10课-个人记录.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),5000)
  dirty = false
  statusLine.textContent = '已请求下载 TXT。请检查下载文件，修改后需重新导出。'
  window.scrollTo(0,0)
})
document.addEventListener('input', event => {
  dirty = true
  statusLine.textContent = ''
  event.target.removeAttribute('aria-invalid')
  event.target.removeAttribute('aria-describedby')
})
window.addEventListener('beforeunload', event => {
  if (dirty) { event.preventDefault(); event.returnValue = true }
})
`

export function handout(): string {
  const nav = steps.map(({ name, minutes }, i) =>
    `<button type="button" aria-controls="part${i}">${name}<small>${minutes} 分钟</small></button>`).join('')
  const pages = steps.map(({ title, instructions, fields }, i) => `
    <section id="part${i}" aria-labelledby="title${i}"${i ? ' hidden' : ''}>
      <article><h2 id="title${i}">${title}</h2>${instructions}</article>
      <aside>
        <h3>我的记录</h3>
        <p class="note">本页不自动保存，请及时导出。勿填姓名、账号、密码或真实订单。未做项留空。</p>
        ${fields.map(([id, label, prompt]) => `<label for="${id}">${label}</label>
          <textarea id="${id}" rows="${id === 'summary' ? 4 : 2}" autocomplete="off" spellcheck="false" placeholder="${prompt}"></textarea>`).join('')}
      </aside>
    </section>`).join('')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="E10 / T04 / K172　机房三关跟做单，SCT 迁移至湘农鲜达，合成数据">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>湘农鲜达 第10课 实验二 个人跟做单</title>
<style>${styles}</style>
</head>
<body>
<header>
  <h1><span>湘农鲜达　　第 10 课　　个人跟做单</span>实验二　创建和管理数据库、数据库表</h1>
  <button id="export" type="button">导出记录 TXT</button>
</header>
<nav aria-label="实验进度">${nav}</nav>
<main>
  <output id="status" aria-live="polite"></output>
  ${pages}
  <footer><button type="button" id="previous">上一步</button><button type="button" id="next">下一步</button></footer>
</main>
<script>${script}</script>
</body>
</html>`
}
