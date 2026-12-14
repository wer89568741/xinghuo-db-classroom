import { delivery, individualTask, labPlan, requirements } from './course.ts'
import { findMaterials, materialScope, materialVersion } from './materials.ts'

const source = findMaterials(['K172'])[0]
const credit = [source?.course, source?.id, source?.source, materialVersion, materialScope].filter(Boolean).join('　')
const title = '实验二　创建和管理数据库与表 · 个人记录'
const notice = '仅在自己的练习库操作。用代号区分实例和库，勿填姓名、账号、密码或真实订单。未核对的项目保留“待验”。'
const boundary = '手工记录仅供复核。实际执行结果请另附脱敏的 SSMS 反馈和回查。'

export function taskText() {
  return [individualTask(), notice, credit].join('\n\n')
}

// 一份字段表同时用于空白文本、离线填写页与导出。表单不引用课堂存档。
type Field = [id: string, label: string, prompt?: string]
function runFields(id: string, label: string): Field[] {
  return [
    [id + 'Version', label + ' · 脚本版本'],
    [id + 'Instance', '实例代号'],
    [id + 'Db', '练习库代号'],
    [id + 'Evidence', label + ' · 起点、成功证据或首个失败点', '写下执行步骤、原始反馈、对象与行数回查，注明凭据编号。'],
  ]
}
const fields: Field[][] = [
  [
    ['server', 'SQL Server 版本'], ['ssms', 'SSMS 版本'],
    ['instance', '本机实例代号'], ['database', '本人练习库代号'],
    ['access', '权限与窗口核对', '当前实例、目标库和所需权限是否匹配？无法确认时先请教师核对。'],
    ['plan', '表间依赖与建表顺序', '三张表如何关联？从哪张表开始？'],
  ],
  [
    ['schema', '三张试运行表的结构与选型', '记录字段、类型、键和设计理由，附个人脚本。'],
    ...runFields('first', '本人首次运行'),
  ],
  [
    ['change', '改表前后', '记录版本、修改项目、改前和改后行数，核对原记录。'],
    ['valid', '正常写入', '输入、预测、原始反馈、实际回查'],
    ['stock', '库存异常', '只改变一个输入，写下预测、原始反馈和回查。'],
    ['owner', '订单归属异常', '另用一份合法起点，写下输入、预测、原始反馈和回查。'],
  ],
  [
    ['handoff', '交接说明', '同伴从另一份空库按说明执行。记录环境版本和复跑步骤，原作者先不提示。'],
    ...runFields('peer', '同伴异库复跑'),
  ],
  [
    ['revised', '是否修订脚本'],
    ['revision', '修订说明', '说明卡点、原因与修复。若未修订，保留本人首次记录。'],
    ...runFields('new', '新版首次运行（有修订时）'),
    ...runFields('again', '同版本同库再次运行'),
    ['compare', '两次结果比较', '原库不清空。核对对象、重复行、原记录与错误，解释再次执行会发生什么。'],
  ],
  [
    ['detail', '订单明细设计', '注明本次脚本版本、实例与库代号，说明各字段及规则依据。'],
    ['normal', '合法对照', '写下起点、输入、预测、原始反馈与回查。'],
    ['zero', '购买量为零', '使用存在的商品。单独记录输入、预测、原始反馈和回查，再解释原因。'],
    ['missing', '商品不存在', '使用正常购买量。另记输入、预测、原始反馈和回查，再解释原因。'],
  ],
]

export function evidenceText() {
  const sections = labPlan.map(([time, label, instructions], i) =>
    [time + ' 分钟　' + label, instructions, ...fields[i].map(([, name, tip]) =>
      name + (tip ? '　' + tip : '') + '\n　____________________________________________')].join('\n'))
  return [title, notice, boundary, requirements, ...sections, delivery, credit].join('\n\n')
}

function html(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function input([id, label, tip]: Field) {
  const control = id === 'revised'
    ? '<select id="revised"><option value="">待核对</option><option>无修订</option><option>已修订</option></select>'
    : tip
    ? `<textarea id="${id}" rows="3" placeholder="${html(tip)}"></textarea>`
    : `<input id="${id}" type="text">`
  return `<label${tip ? ' class="wide"' : ''}><span>${html(label)}</span>${control}</label>`
}

// 生成独立文件，无需教师机服务。所有回答只存在于本次页面和主动导出的文本中。
export function personalPage() {
  const nav = labPlan.map(([time, label], i) =>
    `<a href="#step${i}"><span>${time} 分</span>${label}</a>`).join('')
  const body = labPlan.map(([time, label, instructions], i) =>
    `<section id="step${i}"><h2>${time} 分钟　${label}</h2><p>${html(instructions)}</p>
    <div class="fields">${fields[i].map(input).join('')}</div></section>`).join('')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>${title}</title>
<style>
* { box-sizing:border-box }
body { margin:0; font:16px/1.65 "Segoe UI","Microsoft YaHei UI",sans-serif; background:#f0f4f3; color:#203043 }
header { background:#203043; color:white; padding:1.3rem 0 }
header div,main { width:min(74rem,92%); margin:auto }
main { display:grid; grid-template-columns:15rem minmax(0,1fr); align-items:start; gap:2rem; margin-block:1.5rem 4rem }
aside { position:sticky; top:1.5rem }
nav { padding-left:.85rem; border-left:3px solid #b8d4c9 }
a { display:flex; text-decoration:none; color:#203043; padding:.6rem; font-weight:600 }
a span { width:6.5rem; color:#086450; font-variant-numeric:tabular-nums }
a:hover { background:#dceae5 }
h1,h2,p { margin:0 }
h1 { font-size:clamp(1.25rem,2vw,1.7rem) }
h2 { font-size:1.24rem; color:#086450 }
article { background:#fff; padding:clamp(1rem,3vw,2.2rem) }
section { border-top:1px solid #dce4e4; padding:1.5rem 0; margin-top:1.5rem }
section p,footer,aside p { color:#566775 }
.fields { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:.9rem; margin-top:1rem }
label { font-weight:600; grid-column:span 2 }
#step0 label { grid-column:span 3 }
label.wide,#step0 label.wide { grid-column:1/-1 }
button,input,textarea,select { font:inherit; border-radius:.42rem; padding:.52rem .75rem; width:100% }
input,textarea,select { margin-top:.25rem; border:1px solid #a8c2bc; display:block; font-weight:400; resize:vertical }
button { background:#086450; color:white; border:0; cursor:pointer; font-weight:650; margin-block:1rem .55rem }
:focus-visible { outline:3px solid #ed812b; outline-offset:2px }
output { display:block; color:#934518 }
footer,aside p,output { font-size:.92rem }
footer { margin-top:1.1rem }
@media(max-width:880px),(max-height:620px) {
  main { display:flex; flex-direction:column; gap:1rem }
  aside,article { position:static; width:100% }
  nav { display:grid; grid-template-columns:repeat(auto-fit,minmax(12rem,1fr)); padding:0; border:none }
  article button { display:block }
}
@media(min-width:881px) and (min-height:621px) { article button { display:none } }
@media(max-width:680px) { label,#step0 label { grid-column:1/-1 } }
</style>
</head>
<body>
<header><div><h1>${title}</h1><p>工单 04　从空库交出一份同伴能复跑的脚本</p></div></header>
<main>
<aside>
  <nav aria-label="按时间跳转">${nav}</nav>
  <button type="button">导出记录</button>
  <p>本页离线填写，不会自动保存。离开前请导出文本，未填项标为待验。</p>
  <output role="status"></output>
</aside>
<article>
  <p id="notice">${html(notice)}</p><p id="boundary">${html(boundary)}</p>
  <p><b>试运行需求　</b>${html(requirements)}</p>
  <form autocomplete="off" spellcheck="false">${body}</form>
  <p id="delivery">${html(delivery)}</p><footer>${html(credit)}</footer>
  <button type="button">导出记录</button>
</article>
</main>
<script>
const read = id => document.getElementById(id).value.trim()
const content = selector => document.querySelector(selector).textContent
let dirty = false
function compareHandoff() {
  const required = ['firstVersion','firstInstance','firstDb','peerVersion','peerInstance','peerDb','peerEvidence']
  if (required.some(k => !read(k))) return '异库复跑待验。请保留原库代号与同伴复跑记录。'
  if (read('firstInstance') === read('peerInstance') && read('firstDb') === read('peerDb'))
    return '异库复跑待验。两次记录指向同一个库。'
  if (read('firstVersion') !== read('peerVersion') && read('newVersion') !== read('peerVersion'))
    return '异库复跑待验。请核对同伴脚本与本人交接的版本。'
  return '同伴记录的库与原库不同。请核对空库起点和复跑证据。'
}
function compareRuns() {
  const keys = ['Version','Instance','Db']
  const hasNew = keys.some(k => read('new' + k)) || read('newEvidence')
  if (read('revised') === '无修订' && hasNew)
    return '版本待核。选择了无修订，但填写了新版记录。'
  if (!read('revised') && !hasNew) return '同库重跑待验。请先注明脚本是否有修订。'
  const revised = read('revised') === '已修订' || hasNew
  const first = revised ? 'new' : 'first'
  if (keys.some(k => !read(first + k) || !read('again' + k)) || !read(first+'Evidence') || !read('againEvidence'))
    return '同库重跑待验。需要同一版本、实例、库的首次与再次运行记录。'
  if (keys.some(k => read(first+k) !== read('again'+k)))
    return '同库重跑待验。两次的脚本版本、实例或库代号不一致。'
  if (revised && (!read('firstVersion') || read('firstVersion') === read('newVersion')))
    return '版本待核。请区分原版与修订版。'
  return '两次记录的版本和库代号相同，执行结果仍需核对原始凭据。'
}
function exportNotes() {
  const summary = compareHandoff() + ' ' + compareRuns()
  const lines = [document.title,content('#notice'),content('#boundary'),summary]
  for (const step of document.querySelectorAll('section')) {
    lines.push('',step.querySelector('h2').textContent)
    for (const label of step.querySelectorAll('label')) {
      const value = label.querySelector('input,textarea,select').value.trim()
      lines.push(label.querySelector('span').textContent + '　' + (value || '待验'))
    }
  }
  lines.push('',content('#delivery'),content('footer'))
  const blob = new Blob(['\\ufeff', lines.join('\\n').replace(/\\r?\\n/g,'\\r\\n')], {type:'text/plain;charset=utf-8'})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = '第10次课-个人实验记录.txt'
  a.click()
  dirty = false
  setTimeout(() => URL.revokeObjectURL(a.href),5000)
  document.querySelector('output').textContent = summary
}
document.querySelectorAll('button').forEach(button => button.addEventListener('click',exportNotes))
document.querySelector('form').addEventListener('input',() => {
  dirty = true
  document.querySelector('output').textContent = ''
})
window.addEventListener('beforeunload', event => {
  if (dirty) {
    event.preventDefault()
    event.returnValue = true
  }
})
</script>
</body>
</html>`
}
