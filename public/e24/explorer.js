// 文件资源管理器与应用选择器共用此目录模型。只根据挂载清单合成父目录，不向服务发送地址栏文本。
;(function(g){
'use strict'
const U=g.UI24,{S,R,$,$$,btn,esc,tag,prettySize,current,toast}=U
const {icon}=g.DesktopIcons,{apps}=g.Platform24
const READONLY_MSG='真实备份文件已进入只读保护，不能在此删除、重命名或移动。'
const STATUS_LABELS={
  ok:'正常',
  missing:'文件缺失',
  moved:'文件已移走',
  permission_denied:'权限不足',
  history_incomplete:'历史不完整'
}
const HISTORY_LABELS={
  current_round:'本轮新建备份',
  prior_round:'先前轮次备份',
  native_ssms:'原生 SSMS 已有备份',
  history_without_file:'仅有历史（文件已缺失）',
  file_without_complete_history:'仅有磁盘文件（历史不完整）',
  chain_verified:'已通过恢复链校验'
}
let provider
let pendingRefresh=false
let refreshRetryTimer=null
const configure=p=>{provider=p}
const full=()=>!!Object.keys(S.desk.bin).length
const normDir=p=>{
  const s=String(p||'').trim().replaceAll('/','\\')
  return s?(s.endsWith('\\')?s:s+'\\'):''
}
const normFile=p=>String(p||'').trim().replaceAll('/','\\')
const samePath=(a,b)=>normFile(a).toLowerCase()===normFile(b).toLowerCase()
const startsPath=(fullPath,prefix)=>normDir(fullPath).toLowerCase().startsWith(normDir(prefix).toLowerCase())
const isDir=x=>x?.dir===true

function mounted(){
  const nodes=new Map()
  const keyOf=id=>id.toLowerCase()
  for(const m of provider.mounts()){
    const mPath=normDir(m.path)
    if(!mPath)continue
    let parent='home'
    for(const part of mPath.split('\\').filter(Boolean)){
      const drive=parent==='home',id=(drive?'':parent)+part+'\\'
      const k=keyOf(id)
      const item=nodes.get(k)||{id,name:drive?'本地磁盘 ('+part+')':part,parent,kind:drive?'drive':'folder',dir:true}
      if(samePath(id,mPath))item.mount=m
      nodes.set(k,item);parent=item.id
    }
  }
  return [...nodes.values()]
}
const byPath=path=>mounted().find(n=>samePath(n.id,path))
const mounts=()=>provider.mounts()
const branch=path=>mounted().filter(n=>startsPath(path,n.id))
const children=path=>mounted().filter(n=>path==='home'?n.parent==='home':samePath(n.parent,path))
function filesAt(path){
  const node=byPath(path)
  if(!node?.mount)return []
  return provider.media().filter(f=>{
    if(f.dir)return samePath(f.dir,node.id)
    const fName=f.name||normFile(f.file).split('\\').at(-1)||''
    return samePath(node.id+fName,f.file)
  })
}
function info(file){
  const direct=provider.history?.(file)||[]
  if(direct.length)return direct
  if(!file)return []
  return (S.meta?.history||[]).filter(h=>samePath(h.file,file))
}
const origin='练习文件'
function folders(){
  return [...provider.folders,{id:'practice',name:origin}].map(f=>({...f,dir:true,kind:'folder',type:'文件夹',parent:'home'}))
}
function locationOf(id){
  if(id==='home')return {id,name:'此电脑',kind:'pc'}
  if(id==='bin')return {id,name:'回收站',kind:full()?'bin-full':'bin'}
  return folders().find(f=>f.id===id)||byPath(id)
}
function label(id){
  const node=byPath(id)
  const raw=node?node.id:id==='home'||id==='bin'?locationOf(id).name:'此电脑\\'+(locationOf(id)?.name||'')
  return String(raw||'').replace(/\\{2,}/g,'\\')
}
function resolve(raw){
  const q=raw.trim().replaceAll('/','\\').replace(/\\+$/,'').toLowerCase()
  return ['home','bin',...folders().map(f=>f.id),...mounted().map(n=>n.id)].find(id=>
    [label(id).replace(/\\$/,''),locationOf(id)?.name].some(s=>s?.toLowerCase()===q&&(id==='home'||!byPath(id)||s.includes(':'))))
}
function state(id=current()){
  const v=S.desk.views[id]??={path:id==='bin'?'bin':'home',back:[],forward:[],sel:[],sort:'name',descending:false,search:''}
  if(!locationOf(v.path)&&provider.ready()){v.path='home';v.sel=[]}
  return v
}
const title=id=>locationOf(state(id).path)?.name||'此电脑'
function exercises(recycled){
  return S.desk.exercises.filter(f=>Boolean(S.desk.bin[f.id])===recycled)
    .map(f=>({...f,kind:'note',practice:true,type:'文本文档',deleted:S.desk.bin[f.id],from:origin}))
}
function entries(path){
  if(path==='home')return [...folders(),...children(path)]
  if(path==='bin'||path==='practice')return exercises(path==='bin')
  const dir=locationOf(path)
  return dir?.items?.()||[...children(path).map(n=>({...n,type:'文件夹'})),...filesAt(path)]
}
function entryStatus(x){
  if(x.status)return x.status
  if(x.code==='EACCES'||x.code==='EPERM')return 'permission_denied'
  if(x.code==='ENOENT')return 'missing'
  if(x.error)return /权限|拒绝/.test(x.error)?'permission_denied':/找不到|缺失|不存在|移走/.test(x.error)?'missing':'history_incomplete'
  return 'ok'
}
function attrText(x){
  if(x.practice)return '虚拟练习'
  if(isDir(x))return x.mount?'只读目录':'目录'
  if(x.attributes)return x.attributes
  return x.kind==='media'?(S.path==='C'?'只读 · 模拟备份':'只读 · 真实备份'):'只读'
}
function fullAttrText(x){
  if(x.practice)return '虚拟练习文件（可在练习文件夹与回收站中模拟删除和还原）'
  if(isDir(x))return x.mount?'只读 · 获准 SQL Server 备份目录':'只读 · 课堂目录'
  if(x.attributes)return x.attributes
  return x.kind==='media'?(S.path==='C'?'只读 · 模拟备份文件':'只读 · 真实备份文件'):'只读'
}
function typeText(x){
  return x.fileType||x.type||''
}
function sortValue(x,key){
  if(key==='type')return typeText(x)
  if(key==='modified')return Number.isFinite(x.mtimeMs)?x.mtimeMs:(x.modified||'')
  if(key==='bytes')return Number.isFinite(x.bytes)?x.bytes:-1
  if(key==='attributes')return attrText(x)
  return x[key]??''
}
function rows(v){
  const list=entries(v.path).filter(x=>x.name.toLowerCase().includes(v.search.trim().toLowerCase()))
  if(v.path==='home')return list
  const cmp=(a,b)=>typeof a==='number'&&typeof b==='number'?a-b:String(a||'').localeCompare(String(b||''),'zh-CN',{numeric:true})
  return list.sort((a,b)=>Number(isDir(b))-Number(isDir(a))||(v.descending?-1:1)*(cmp(sortValue(a,v.sort),sortValue(b,v.sort))||cmp(a.name,b.name)))
}
const selection=(v)=>rows(v).filter(x=>v.sel.includes(x.id))
const fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-CN')+' 字节':'—'
const size=n=>Number.isFinite(n)?(n<1024?fmt(n):prettySize(n)):''
const stamp=t=>t?.slice(0,19).replaceAll('-','/')||''

function statusBadge(x){
  if(isDir(x)||x.practice||x.kind!=='media')return ''
  const st=entryStatus(x)
  if(st==='ok'){
    if(x.chainVerified||x.historyState==='chain_verified')return '<span class="fs-badge fs-badge-ok" title="已通过恢复链校验">已验链</span>'
    return ''
  }
  const lbl=x.statusLabel||STATUS_LABELS[st]||st
  const cls=st==='history_incomplete'?'fs-badge-warn':'fs-badge-err'
  return `<span class="fs-badge ${cls}" title="${esc(x.error||lbl)}">${esc(lbl)}</span>`
}
function sizeCell(x){
  if(isDir(x))return ''
  const st=entryStatus(x)
  if(st==='missing'||st==='moved')return `<span class="danger">${esc(x.statusLabel||STATUS_LABELS[st])}</span>`
  if(st==='permission_denied')return '<span class="danger">权限不足</span>'
  if(x.error&&!Number.isFinite(x.bytes))return '<span class="danger">不可用</span>'
  return size(x.bytes)
}
function folderAlerts(v,dir){
  const alerts=[]
  const push=(level,text)=>{if(text&&!alerts.some(a=>a.text===text))alerts.push({level,text})}
  if(v.error)push('error',v.error)
  if(dir?.mount){
    if(dir.mount.error)push('error',dir.mount.error)
    else if(dir.mount.status==='permission_denied')push('error','当前账号缺少备份目录读取权限，请检查目录权限。')
    else if(dir.mount.status==='missing')push('error','获准备份目录不存在或不可访问，请检查 SQL Server 默认备份路径。')
    const list=filesAt(v.path)
    const missing=list.filter(f=>['missing','moved'].includes(entryStatus(f)))
    const denied=list.filter(f=>entryStatus(f)==='permission_denied')
    const incomplete=list.filter(f=>entryStatus(f)==='history_incomplete')
    if(missing.length)push('error',missing.length===1&&missing[0].error?missing[0].error:'检测到部分备份文件已缺失或被移走，相关条目不可用于还原。')
    if(denied.length&&!dir.mount.error&&dir.mount.status!=='permission_denied')push('error',denied.length===1&&denied[0].error?denied[0].error:'当前账号缺少部分备份文件的读取权限，请检查目录权限。')
    if(incomplete.length)push('warn','检测到磁盘备份文件缺少完整的 msdb 备份历史记录；可查看属性，但在恢复链校验通过前不可标记为安全可还原。')
  }
  return alerts
}

function prepare(){
  const d=S.desk
  if(d.seeded)return
  d.exercises=provider.practice.map(f=>({...f,bytes:new TextEncoder().encode(f.body).length,modified:Platform24.timestamp()}))
  d.seeded=true
}
function shown(id){
  prepare()
  const v=state(id)
  v.address=false;v.error=''
  if(id==='pc'&&(pendingRefresh||byPath(v.path)?.mount)&&!provider.busy()){
    pendingRefresh=false
    refresh({keepSelection:true,silent:true})
  }
}
function onFocus(){
  const v=state('pc')
  if(pendingRefresh&&byPath(v.path)?.mount&&provider.ready()&&!provider.busy()){
    pendingRefresh=false
    refresh({keepSelection:true,silent:true})
  }
}
async function inspect(files){
  if(R.paused||provider.busy())throw Error('操作未结束。请稍后刷新。')
  const before=provider.version(),round=S.sid
  const result=await provider.refresh(files)
  if(S.sid!==round||provider.version()!==before||provider.busy())throw Error('实验状态已更新，请重新选择文件。')
  if(result&&Array.isArray(result.disk)&&Array.isArray(result.mounts)&&Array.isArray(result.history))provider.update(result)
  return result
}
async function refresh({keepSelection=true,silent=false}={}){
  const v=state('pc'),path=v.path
  if(!byPath(path)||R.paused||!provider.ready())return
  const ticket=R.fileState={path}
  if(!silent)v.error=''
  try{
    await inspect()
    if(keepSelection&&v.path===path){
      const validIds=new Set(entries(path).map(f=>f.id))
      v.sel=v.sel.filter(id=>validIds.has(id))
    }
  }catch(e){
    if(v.path===path&&!silent)v.error='刷新未完成。'+e.message
  }finally{
    if(ticket===R.fileState){
      R.fileState=null
      const visible=S.desk.stack.includes('pc')
      if(!R.paused&&v.path===path&&visible&&!R.dialog&&!R.menu)U.render()
    }
  }
}
function scheduleLiveRefresh(attempt=0){
  clearTimeout(refreshRetryTimer)
  refreshRetryTimer=null
  if(!provider?.ready()||R.paused){pendingRefresh=true;return}
  if(provider.busy()){
    if(attempt<16)refreshRetryTimer=setTimeout(()=>scheduleLiveRefresh(attempt+1),250)
    else pendingRefresh=true
    return
  }
  pendingRefresh=false
  refresh({keepSelection:true,silent:true})
}
function handleFilesChanged(e){
  if(!provider||!S.desk?.views)return
  const detail=e?.detail||{}
  const v=state('pc')
  const reason=detail.reason||''
  if(reason==='space-switch'||reason==='mode-switch'){
    v.error=''
    if(!locationOf(v.path)&&provider.ready()){
      const firstMount=mounts()[0]?.path
      v.path=firstMount&&locationOf(firstMount)?normDir(firstMount):'home'
      v.sel=[]
    }
    if(S.desk.stack.includes('pc')&&!R.paused&&!R.dialog&&!R.menu)U.render()
  }
  const inMount=!!byPath(v.path)?.mount
  const pcVisible=S.desk.stack.includes('pc')||S.desk.opened.includes('pc')
  if(!pcVisible||!inMount){
    pendingRefresh=true
    return
  }
  scheduleLiveRefresh()
}
if(typeof g.addEventListener==='function')g.addEventListener('e24:files-changed',handleFilesChanged)

function navigate(id,path,how=''){
  const v=state(id)
  if(path==='bin'&&id!=='bin'){U.openApp('bin');return}
  if(id==='bin'&&path!=='bin'){U.openApp('pc');navigate('pc',path);return}
  v.address=false;v.error=''
  const target=locationOf(path)
  if(!target){v.error='找不到此位置。此电脑只显示已获准的课堂目录。';U.render();return}
  const canonical=target.id
  if(canonical!==v.path){
    if(how==='back')v.forward.push(v.path)
    else{v.back.push(v.path);if(!how)v.forward=[]}
    v.path=canonical;v.sel=[];v.anchor='';v.search='';v.sort='name';v.descending=false
  }
  R.fsMenu=null;R.focus=''
  U.render()
  if(byPath(canonical)?.mount){pendingRefresh=false;refresh({keepSelection:false,silent:false})}
}
function tool(act,glyph,txt,val='',disabled=false,show=false,tip=''){
  const titleText=tip||txt
  return btn(act,icon(glyph)+(show?' '+txt:''),val,'fs-tool',`aria-label="${esc(txt)}" title="${esc(titleText)}" ${disabled?'disabled':''}`)
}
// 选择器仅使用已授权的卷和逐层展开的祖先。可选目录与资源管理器中的挂载点一致。
function tree(path,act='fs-go',top='此电脑'){
  const line=(item,depth)=>{
    const inside=startsPath(path,item.id),has=children(item.id).length>0
    const body=`<span class="tree-caret">${has?(inside?'⌄':'›'):''}</span>${icon(item.kind)}<span>${esc(item.name)}</span>`
    return btn(act,body,item.id,'fs-tree-node '+(samePath(item.id,path)?'on':''),`style="--level:${depth}" title="${esc(item.id)}" aria-label="${esc(item.name)}"`)+
      (inside?children(item.id).map(n=>line(n,depth+1)).join(''):'')
  }
  return `<div class="fs-tree">${btn(act,'<span class="tree-caret">⌄</span>'+icon('pc')+esc(top),'home','fs-tree-node '+(path==='home'?'on':''))}${children('home').map(d=>line(d,1)).join('')}</div>`
}
function sidebar(id,v){
  const link=item=>btn('fs-go',icon(item.kind)+esc(item.name),item.id,v.path===item.id?'on':'')
  return `<nav class="fs-nav" data-scroll="nav-${id}">${folders().map(link).join('')}<hr>
    ${tree(v.path)}<hr>${link(locationOf('bin'))}</nav>`
}
function address(v){
  const dir=locationOf(v.path)||locationOf('home')
  if(v.address)return `<input class="fs-address-edit" aria-label="地址" value="${esc(label(v.path))}">`
  const parts=byPath(v.path)?branch(v.path):v.path==='home'?[]:[dir]
  return `<div class="fs-crumbs">${btn('fs-address','…','','crumb-ellipsis','hidden title="查看完整路径"')}${btn('fs-go',icon('pc')+' 此电脑','home')}${parts.map(n=>`<span>›</span>${btn('fs-go',esc(n.name),n.id)}`).join('')}
    ${btn('fs-address','<span></span>','','crumb-fill','title="编辑地址 (Ctrl+L)" aria-label="地址"')}</div>`
}
function details(v){
  const isBin=v.path==='bin'
  const fields=isBin
    ?[['name','名称'],['from','原位置'],['deleted','删除日期'],['bytes','大小']]
    :[['name','名称'],['modified','修改日期'],['type','类型'],['bytes','大小'],['attributes','属性']]
  const list=rows(v)
  return `<table class="fs-table"><thead><tr>${fields.map(([key,lbl])=>`<th class="col-${key}" aria-sort="${v.sort===key?v.descending?'descending':'ascending':'none'}">${btn('fs-sort',lbl+(v.sort===key?(v.descending?' ﹀':' ︿'):''),key)}</th>`).join('')}</tr></thead>
    <tbody>${list.map(x=>{
      const st=entryStatus(x)
      const rowCls=st==='missing'||st==='moved'||st==='permission_denied'?'fs-row-err':st==='history_incomplete'?'fs-row-warn':''
      return `<tr class="${rowCls}" tabindex="0" data-entry="${esc(x.id)}" aria-selected="${v.sel.includes(x.id)}" title="${esc(x.error||x.file||x.name)}">
      <td><span>${icon(x.kind)}<span class="fs-name-text">${esc(x.name)}</span>${statusBadge(x)}</span></td>
      ${isBin?`<td>${esc(x.from)}</td><td>${esc(stamp(x.deleted))}</td>`:`<td data-time="${esc(x.modified||'')}">${esc(stamp(x.modified))}</td><td>${esc(typeText(x))}</td>`}
      <td ${Number.isFinite(x.bytes)?`data-bytes="${x.bytes}"`:''} title="${fmt(x.bytes)}">${sizeCell(x)}</td>
      ${isBin?'':`<td class="col-attributes" title="${esc(fullAttrText(x))}">${esc(attrText(x))}</td>`}</tr>`
    }).join('')}</tbody></table>
    ${list.length?'':`<p class="fs-empty">${v.search?'没有符合条件的项目。':isBin?'回收站为空。':'此文件夹为空。'}</p>`}`
}
function home(v){
  const list=rows(v)
  return [['文件夹',true],['设备和驱动器',false]].map(([lbl,folder])=>{
    const group=list.filter(x=>(x.kind==='folder')===folder)
    const driveSub=x=>{
      const subMounts=mounts().filter(m=>startsPath(m.path,x.id))
      if(subMounts.some(m=>m.status==='permission_denied'))return '<small class="danger">目录权限不足 · 点击查看</small>'
      if(subMounts.some(m=>m.status==='missing'))return '<small class="danger">目录不可访问 · 点击查看</small>'
      return S.path==='C'?'<small>模拟备份目录 · 只读浏览</small>':'<small>获准 SQL Server 备份目录 · 只读浏览</small>'
    }
    return `<h3 class="fs-group">⌄　${lbl} (${group.length})</h3><div class="fs-tiles">${group.map(x=>
      `<div tabindex="0" role="button" data-entry="${esc(x.id)}" aria-selected="${v.sel.includes(x.id)}">${icon(x.kind)}<div>${esc(x.name)}${folder?'':driveSub(x)}</div></div>`).join('')}
      ${group.length||folder?'':'<p class="fs-empty">未连接课堂文件空间。</p>'}</div>`
  }).join('')
}
function view(id){
  const v=state(id),dir=locationOf(v.path)||locationOf('home'),bin=id==='bin',sel=selection(v)
  const parent=dir.parent,readOnly=!bin&&v.path!=='practice'
  const alerts=folderAlerts(v,dir)
  const delTip=readOnly&&sel.length?READONLY_MSG:'删除'
  return `<div class="fs" data-fs="${id}">
    <div class="fs-location">${tool('fs-back','back','返回','',!v.back.length)}${tool('fs-forward','forward','前进','',!v.forward.length)}${tool('fs-go','up','向上',parent||'',!parent,false,'上一级')}${tool('fs-refresh','refresh','刷新 (F5)')}
      <div class="fs-address" title="${esc(label(v.path))}">${address(v)}</div>
      <label class="fs-search">${icon('search')}<input type="search" data-fs-search aria-label="搜索当前文件夹" value="${esc(v.search)}" placeholder="在 ${esc(dir.name)} 中搜索"></label></div>
    <div class="fs-command">${bin?tool('fs-recover','restore','还原所选项目','',!sel.length,true)+tool('fs-empty','trash','清空回收站','',!full(),true):
      tool('fs-delete','trash','删除','',readOnly||!sel.length,true,delTip)}
      ${tool('fs-props','info','属性','',sel.length!==1,true)}
      ${v.path==='home'?'':'<i></i>'+tool('fs-sort-menu','sort','排序','',false,true)}
      <span class="spacer"></span><span class="fs-layout">${icon('list')} ${v.path==='home'?'平铺':'详细信息'}</span></div>
    <div class="fs-panels">${sidebar(id,v)}
      <section class="fs-content">${alerts.length?`<div class="fs-alerts">${alerts.map(a=>`<div class="fs-error fs-alert-${a.level}" role="alert">${esc(a.text)}</div>`).join('')}</div>`:''}
        <div class="fs-items" data-scroll="fs-${esc(id+'-'+v.path)}">${v.path==='home'?home(v):details(v)}</div>
      </section></div>
    <footer class="fs-status"><span>${rows(v).length} 个项目</span>
      <span class="fs-count">${countText(v)}</span><span class="spacer"></span>
      ${byPath(v.path)?.mount?`<span class="fs-path-hint" title="${esc(label(v.path))}">${esc(label(v.path))}</span>`:''}
      <span>${R.fileState?.path===v.path?'正在刷新…':bin?'仅虚拟练习文件':readOnly?'课堂文件只读保护':'虚拟练习文件'}</span></footer>
  </div>`
}
function countText(v){
  const sel=selection(v)
  return sel.length?'已选择 '+sel.length+' 个项目　'+(sel.every(f=>Number.isFinite(f.bytes))?size(sel.reduce((n,f)=>n+f.bytes,0)):''):''
}
function select(id,entry,e){
  const v=state(id),ids=rows(v).map(f=>f.id)
  if(e?.shiftKey&&ids.includes(v.anchor)){
    const a=ids.indexOf(v.anchor),b=ids.indexOf(entry)
    v.sel=ids.slice(Math.min(a,b),Math.max(a,b)+1)
  }else{
    v.anchor=entry
    v.sel=e?.ctrlKey?(v.sel.includes(entry)?v.sel.filter(s=>s!==entry):[...v.sel,entry]):entry?[entry]:[]
  }
  const root=$('[data-fs="'+id+'"]')
  if(!root)return
  for(const el of $$('[data-entry]',root))el.setAttribute('aria-selected',v.sel.includes(el.dataset.entry))
  $('.fs-count',root).textContent=countText(v)
  const readOnly=id!=='bin'&&v.path!=='practice'
  for(const b of $$('[data-act=fs-delete],[data-act=fs-recover],[data-act=fs-props]',root)){
    b.disabled=b.dataset.act==='fs-props'?v.sel.length!==1:!v.sel.length||!['practice','bin'].includes(v.path)
    if(b.dataset.act==='fs-delete')b.title=readOnly&&v.sel.length?READONLY_MSG:'删除'
  }
}
function itemOf(el){return el?.closest?.('[data-fs]')?.dataset.fs}
function attach(){
  for(const el of $$('.fs')){
    const id=itemOf(el),v=state(id)
    const crumbs=$('.fs-crumbs',el)
    if(crumbs){
      const more=$('.crumb-ellipsis',crumbs),items=[...crumbs.children].slice(1,-2)
      while(items.length&&crumbs.scrollWidth>crumbs.clientWidth+1){
        more.hidden=false
        items.shift().hidden=true
        if(items.length)items.shift().hidden=true
      }
      if(crumbs.scrollWidth>crumbs.clientWidth)crumbs.scrollLeft=crumbs.scrollWidth
    }
    const nav=$('.fs-nav',el),chosen=$('.on',nav)
    if(chosen){
      const box=nav.getBoundingClientRect(),at=chosen.getBoundingClientRect()
      if(at.top<box.top||at.bottom>box.bottom)nav.scrollTop+=at.top-box.top-box.height*.5
    }
    const input=$('.fs-address-edit',el)
    if(input&&current()===id&&!R.dialog&&!R.filePopup){input.focus();input.select()}
    $('.fs-items',el).addEventListener('click',e=>{
      if(R.paused||R.dialog||R.filePopup||R.menu||e.target.closest('button'))return
      select(id,e.target.closest('[data-entry]')?.dataset.entry||'',e)
    })
    for(const node of $$('[data-entry]',el))node.classList.toggle('selected',v.sel.includes(node.dataset.entry))
  }
}
function openEntry(id,x){
  if(!x)return
  if(isDir(x)){navigate(id,x.id);return}
  if(!apps.openFile(x))properties(id,x)
}
function double(e){
  const el=e.target.closest('[data-entry]')
  if(!el||R.paused||R.dialog||R.filePopup||R.menu)return false
  const id=itemOf(el),v=state(id)
  openEntry(id,entries(v.path).find(x=>x.id===el.dataset.entry))
  return true
}
function properties(id,x){
  if(!x)return
  R.filePopup={id,kind:'properties',item:x,where:label(state(id).path)}
  U.render()
}
function popup(){
  const {kind,item:x,where}=R.filePopup
  const props=kind==='properties',empty=kind==='empty'
  const titleText=props?x.name+' 属性':empty?'清空回收站':'删除文件'
  const item=(name,value)=>`<dt>${esc(name)}</dt><dd>${esc(value)}</dd>`
  let propBody=''
  if(props){
    const st=entryStatus(x)
    const hist=x.file?info(x.file):[]
    const fullPath=x.file||(isDir(x)&&byPath(x.id)?x.id:where)
    const sizeText=Number.isFinite(x.bytes)
      ?size(x.bytes)+'（'+fmt(x.bytes)+'）'
      :isDir(x)?'':st==='missing'||st==='moved'?'不可用（文件已缺失或被移走）':st==='permission_denied'?'不可用（缺少读取权限）':x.error?'不可用':''
    const histLabel=x.historyStateLabel||HISTORY_LABELS[x.historyState]||(hist.length?'已有 msdb 备份历史记录':'仅有磁盘文件（历史不完整）')
    const chainText=x.chainVerified||x.historyState==='chain_verified'?'已通过恢复链校验':'尚未验证恢复链'
    const dbName=x.databaseName||hist[0]?.databaseName||''
    propBody=`<div class="fs-properties"><b>常规</b><section>
      <h3>${icon(x.kind)}<span>${esc(x.name)}</span>${statusBadge(x)}</h3><dl>
      ${item('文件名称',x.name)}
      ${item('文件类型',typeText(x)||x.name)}
      ${item('所在路径',fullPath)}
      ${sizeText?item('实际文件大小',sizeText):''}
      ${x.modified?item('修改日期',stamp(x.modified)):''}
      ${x.deleted?item('原位置',x.from)+item('删除日期',stamp(x.deleted)):''}
      ${item('属性',fullAttrText(x))}
      ${x.kind==='media'?item('文件状态',(x.statusLabel||STATUS_LABELS[st]||st)+(x.error?' — '+x.error:'')):''}
      ${x.kind==='media'&&dbName?item('关联数据库',dbName):''}
      ${x.kind==='media'?item('备份历史',histLabel+(hist.length?'（'+hist.length+' 个备份集）':'')):''}
      ${x.kind==='media'?item('恢复链状态',chainText):''}
      ${x.body?item('内容',x.body):''}
      </dl>${x.practice?'':`<p class="fs-readonly-note">${esc(READONLY_MSG)}</p>`}</section></div>`
  }
  return `<div class="fs-shade"><section role="dialog" aria-modal="true" aria-label="${esc(titleText)}" class="fs-popup">
    <header>${icon(props?x.kind:'bin')} ${esc(titleText)}<span class="spacer"></span>${tool('fs-cancel','close','关闭')}</header>
    ${props?propBody:`<p>${empty?'确定永久删除回收站中的所有虚拟练习文件吗？':'确定将所选虚拟练习文件移到回收站吗？'}<br>不会更改电脑上的实际文件。</p>`}
    <footer>${tag()}<span class="spacer"></span>${btn('fs-accept','确定')}${btn('fs-cancel','取消')}</footer></section></div>`
}
function commit(){
  const {id,kind,ids}=R.filePopup
  if(kind==='empty'){
    S.desk.exercises=S.desk.exercises.filter(f=>!S.desk.bin[f.id])
    S.desk.bin={}
  }else if(kind==='delete'){
    // 严格只允许删除虚拟练习文件，绝不触碰任何真实文件
    for(const f of S.desk.exercises)if(ids.includes(f.id))S.desk.bin[f.id]=Platform24.timestamp()
  }
  if(kind!=='properties')state(id).sel=[]
  R.filePopup=null
}
function context(e){
  const id=itemOf(e.target)
  if(!id)return false
  e.preventDefault()
  if(R.paused||R.dialog||R.menu||R.filePopup)return true
  const entry=e.target.closest('[data-entry]')?.dataset.entry
  if(!entry||!state(id).sel.includes(entry))select(id,entry)
  R.fsMenu={id,x:e.clientX,y:e.clientY}
  contextView()
  return true
}
function contextView(){
  const {id,x,y,sort}=R.fsMenu,v=state(id),sel=selection(v)
  const row=(a,lbl,val='',disabled=false,tip='')=>btn(a,lbl,val,'',`${disabled?'disabled':''}${tip?` title="${esc(tip)}"`:''}`)
  const sortCols=id==='bin'
    ?[['name','名称'],['deleted','删除日期'],['bytes','大小']]
    :[['name','名称'],['modified','修改日期'],['type','类型'],['bytes','大小'],['attributes','属性']]
  const menu=sort
    ?sortCols.map(([k,lbl])=>row('fs-sort',(v.sort===k?(v.descending?'↓　':'↑　'):'　　')+lbl,k)).join('')
    :!sel.length
      ?row('fs-refresh','刷新')+(id==='bin'?row('fs-empty','清空回收站','',!full()):'')
      :(id==='bin'
        ?row('fs-recover','还原')
        :row('fs-open','打开','',sel.length!==1)
          +(v.path==='practice'
            ?row('fs-delete','删除')
            :'<hr>'+row('fs-rename','重命名（只读保护）','',true,READONLY_MSG)
              +row('fs-move','移动（只读保护）','',true,READONLY_MSG)
              +row('fs-delete','删除（只读保护）','',true,READONLY_MSG)))
        +'<hr>'+row('fs-props','属性','',sel.length!==1)
  $('#popover').innerHTML=`<div class="fs-menu" role="menu">${menu}</div>`
  const el=$('.fs-menu')
  el.style.left=Math.max(3,Math.min(innerWidth-el.offsetWidth-4,x))+'px'
  el.style.top=Math.max(3,Math.min(innerHeight-el.offsetHeight-4,y))+'px'
}
function closeMenu(){R.fsMenu=null;$('.fs-menu')?.remove()}
function dismiss(e){
  if(R.fsMenu&&!e.target.closest('.fs-menu'))closeMenu()
  if(!e.target.closest('.fs-address'))for(const el of $$('.fs-address-edit')){
    const v=state(itemOf(el))
    v.address=false;el.closest('.fs-address').innerHTML=address(v)
  }
}
function back(){
  if(R.filePopup){R.filePopup=null;U.render();return true}
  if(R.fsMenu){closeMenu();return true}
  if(R.startMenu){R.startMenu=false;U.render();return true}
  return false
}
function action(a,val,el,e){
  if(R.paused)return false
  if(R.filePopup){
    if(a==='fs-accept')commit()
    else if(a==='fs-cancel')R.filePopup=null
    U.render();return true
  }
  if(!a.startsWith('fs-'))return false
  const id=R.fsMenu?.id||itemOf(el)||current()
  if(!['pc','bin'].includes(id))return true
  const v=state(id),sel=selection(v)
  closeMenu()
  if(a==='fs-go')navigate(id,val)
  else if(a==='fs-back'&&v.back.length)navigate(id,v.back.pop(),'back')
  else if(a==='fs-forward'&&v.forward.length)navigate(id,v.forward.pop(),'forward')
  else if(a==='fs-refresh'){v.error='';pendingRefresh=false;U.render();if(id==='pc')refresh({keepSelection:true,silent:false})}
  else if(a==='fs-address'){v.address=true;U.render()}
  else if(a==='fs-open'&&sel.length===1)openEntry(id,sel[0])
  else if(a==='fs-sort-menu'){
    const b=el.getBoundingClientRect()
    R.fsMenu={id,x:b.x,y:b.bottom,sort:true};contextView()
  }else if(a==='fs-sort'){
    v.descending=val===v.sort&&!v.descending;v.sort=val;U.render()
  }else if(a==='fs-props'&&sel.length===1)properties(id,sel[0])
  else if(a==='fs-delete'){
    if(v.path==='practice'&&sel.length&&sel.every(f=>f.practice)){
      R.filePopup={id,kind:'delete',ids:sel.map(f=>f.id)};U.render()
    }else if(sel.length){
      toast(READONLY_MSG,4500)
    }
  }else if(a==='fs-rename'||a==='fs-move'){
    toast(READONLY_MSG,4500)
  }else if(a==='fs-empty'&&v.path==='bin'&&full()){
    R.filePopup={id,kind:'empty'};U.render()
  }else if(a==='fs-recover'&&v.path==='bin'){
    sel.forEach(f=>{if(f.practice)delete S.desk.bin[f.id]})
    v.sel=[];U.render()
  }
  return true
}
function input(el){
  if(!el.hasAttribute('data-fs-search'))return false
  const id=itemOf(el),v=state(id),parent=el.closest('[data-fs]')
  v.search=el.value
  $('.fs-items',parent).innerHTML=v.path==='home'?home(v):details(v)
  $('.fs-status>span',parent).textContent=rows(v).length+' 个项目'
  select(id,'');U.defer()
  return true
}
function keys(e){
  const k=e.key
  if(R.filePopup||R.fsMenu||R.startMenu){
    if(k==='Escape'){e.preventDefault();back();return true}
    if(k==='F5'||e.ctrlKey&&k==='Enter')e.preventDefault()
    return true
  }
  if(R.dialog||R.menu||!['pc','bin'].includes(current()))return false
  const id=current(),v=state(id)
  if((e.ctrlKey&&k.toLowerCase()==='l')||k==='F4'){
    e.preventDefault();v.address=true;U.render();return true
  }
  if(e.target.matches('.fs-address-edit')&&(k==='Enter'||k==='Escape')){
    e.preventDefault();navigate(id,k==='Enter'?resolve(e.target.value):v.path);return true
  }
  if(e.target.matches('input,textarea')&&k!=='F5')return false
  if(k==='Enter'&&e.target.closest('[data-entry]')){
    e.preventDefault()
    const x=rows(v).find(f=>f.id===e.target.closest('[data-entry]').dataset.entry)
    if(e.altKey)properties(id,x);else openEntry(id,x)
    return true
  }
  if(e.ctrlKey&&k.toLowerCase()==='a'&&v.path!=='home'){
    e.preventDefault();v.sel=rows(v).map(f=>f.id);U.render();return true
  }
  if(k==='F2'||(e.ctrlKey&&k.toLowerCase()==='x')){
    const sel=selection(v)
    if(sel.length&&!sel.every(f=>f.practice)){
      e.preventDefault();toast(READONLY_MSG,4500);return true
    }
  }
  if(e.altKey&&k==='ArrowUp'){e.preventDefault();navigate(id,locationOf(v.path)?.parent||v.path);return true}
  if(e.altKey&&k==='ArrowLeft'){e.preventDefault();return action('fs-back','',e.target,e)}
  if(e.altKey&&k==='ArrowRight'){e.preventDefault();return action('fs-forward','',e.target,e)}
  const act=k==='F5'?'fs-refresh':k==='Delete'?'fs-delete':k==='Backspace'?'fs-back':null
  if(act){e.preventDefault();return action(act,'',e.target,e)}
  return false
}
g.Explorer24={configure,view,attach,shown,onFocus,title,action,input,keys,context,contextView,dismiss,back,double,popup,full,
  tree,mounts,byPath,children,filesAt,inspect,info,fmt,stamp,size,refresh}
})(globalThis)
