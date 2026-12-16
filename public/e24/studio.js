;(function(g){
'use strict'
const U=g.UI24,C=g.X24,lab=g.Platform24.lab()
const {S,R,$,$$,esc,btn,opts,mapOpts,icon,prettySize,grid,tag,toast,current}=U
const PROTECTED_LEGACY_DBS=Object.freeze([
  'XiangNong_Lab',
  'XiangNong_Lab_Full',
  'XiangNong_Lab_Diff',
  'XiangNong_Lab_Time',
  'XN24_01'
])
const isProtectedName=name=>typeof name==='string'&&PROTECTED_LEGACY_DBS.some(x=>x.toLowerCase()===name.toLowerCase())
const isReadOnlyDb=d=>!!(d&&(d.isProtectedLegacy||d.ownership==='protected_five'||d.ownership==='legacy_verified_lab'||d.writeAllowed===false||d.owned===false))
const canReadDb=d=>{
  if(!d||d.state!=='ONLINE')return false
  if(d.readAllowed===true)return true
  if(d.readAllowed===false)return false
  if(d.ownership==='schema_mismatch'||d.ownership==='foreign')return false
  return true
}
const tab=()=>S.sql.tabs.find(t=>t.key===S.sql.active)
const busy=()=>R.busy||!!S.pending
const canRun=()=>!R.paused&&!busy()&&!R.dialog&&!R.menu&&!R.popup&&current()==='ssms'&&!!R.sqlReady
const tabBody=t=>t.text??LAB24[t.script]?.body??''
const dirty=t=>t.text!=null&&t.text!==(LAB24[t.script]?.body??'')

function disabledReason(actionKey,dbName=''){
  const m=S.meta
  if(actionKey==='sql-run'){
    if(busy())return '正在执行上一个操作，请稍候。'
    if(!R.sqlReady)return '尚未连接到本机 SQL Server 服务，请检查服务状态或切换模拟环境。'
    return ''
  }
  if(actionKey==='sql-refresh'||actionKey==='history'){
    return busy()?'正在执行上一个操作，请稍候。':''
  }
  if(actionKey==='create'){
    if(busy())return '正在执行上一个操作，请稍候。'
    if(!R.sqlReady)return '尚未连接到本机 SQL Server 服务，暂时无法新建数据库。'
    const rootDb=C.dbAt(m,m.root)
    if(rootDb)return rootDb.disabledReasons?.createDatabase||rootDb.capabilities?.createDatabase?.reason||'目标数据库已经存在，请使用新的实验环境。'
    if(m.databases?.some(d=>d.name.toLowerCase()===String(m.root||'').toLowerCase()))return '目标数据库已经存在，请使用新的实验环境。'
    return ''
  }
  const d=C.dbAt(m,dbName||m.root)
  if(actionKey==='backup'){
    if(busy())return '正在执行上一个操作，请稍候。'
    if(!R.sqlReady)return '尚未连接到本机 SQL Server 服务，暂时无法执行备份。'
    if(!d)return '本次实验尚未创建独立数据库。'
    if(d.disabledReasons?.backup)return d.disabledReasons.backup
    if(d.capabilities?.backup?.allowed===false&&d.capabilities.backup.reason)return d.capabilities.backup.reason
    if(isReadOnlyDb(d))return '当前是已有实验数据库，已进入只读保护。'
    if(d.name!==m.root)return '仅允许对本轮原练习库执行备份。'
    if(d.state!=='ONLINE')return '数据库当前未联机，暂时无法执行备份。'
    if(!d.round&&!d.schemaMatch?.matched)return '请先在原练习库完成建表与初始化，再执行备份。'
    return ''
  }
  if(actionKey==='selectReadOnly'){
    if(!d)return '本次实验尚未创建独立数据库。'
    if(d.state!=='ONLINE')return '数据库当前未联机，暂不能查询。'
    if(d.disabledReasons?.selectReadOnly)return d.disabledReasons.selectReadOnly
    if(d.capabilities?.selectReadOnly?.allowed===false&&d.capabilities.selectReadOnly.reason)return d.capabilities.selectReadOnly.reason
    if(!canReadDb(d))return '该数据库结构未通过四表核验，暂不支持课堂查询。'
    return ''
  }
  if(actionKey==='props'){
    if(!d)return '本次实验尚未创建独立数据库。'
    return ''
  }
  return ''
}

function make(script='',name='',text){
  return {key:C.token(),script,name:name||LAB24[script]?.name||'SQLQuery.sql',text,scroll:0,left:0,sel:[0,0],page:'results',result:null}
}
function fresh(){
  const first=make('00')
  return {db:'master',tabs:[first],active:first.key,seq:0,tree:true,panel:'both',rows:46,width:28,
    expand:{server:true,databases:true},selected:'databases'}
}
function remember(){
  const el=$('#sqlEditor')
  if(!el)return
  const t=S.sql.tabs.find(t=>t.key===el.dataset.key)
  if(!t)return
  t.scroll=el.scrollTop;t.left=el.scrollLeft;t.sel=[el.selectionStart,el.selectionEnd]
}
function open(script='',name='',text,db){
  if((script==='08'||script==='99')&&S.path==='A'){
    toast('该脚本仅限教师端演示使用。')
    return
  }
  remember()
  let t=script&&S.sql.tabs.find(x=>x.script===script)
  if(!t){
    t=make(script,name||(!script?'SQLQuery'+(++S.sql.seq)+'.sql':''),text)
    S.sql.tabs.push(t)
  }
  S.sql.active=t.key
  if(db)S.sql.db=db
  else if(script&&!['00','03','04','07'].includes(script)&&C.dbAt(S.meta,S.meta.root))S.sql.db=S.meta.root
  S.sql.panel='both'
  R.dialog=R.popup=null
  U.openApp(Course24.software)
}
function row(key,depth,kind,title,db='',item='',expandable=false,tooltip=''){
  const yes=S.sql.expand[key],sel=S.sql.selected===key
  const context=kind==='db'||kind==='table'||kind==='folder'||key==='server'
  return `<div class="node ${sel?'chosen':''}" role="treeitem" data-node="${esc(key)}" data-db="${esc(db)}" data-item="${esc(item)}" data-kind="${kind}"
    style="--depth:${depth}" ${expandable?'aria-expanded="'+!!yes+'"':''}>
    ${expandable?btn('tree-toggle',yes?'−':'+',key,'expand','aria-label="'+(yes?'折叠':'展开')+esc(title)+'"'):'<span class="indent"></span>'}
    ${btn('tree-pick',icon(kind)+esc(title),key,'node-title','title="'+esc(tooltip||title)+'"')}
    ${context?btn('tree-menu','⋮',key,'dots','aria-label="'+esc(title)+' 菜单"'):''}</div>`
}
function oeStatusNote(m){
  if(m.mockFixture)return '<div class="oe-note oe-warn">当前为离线夹具验证环境（未连接真实 SQL Server）。</div>'
  if(S.path==='C')return '<div class="oe-note">当前为独立教学模拟环境（不修改本机 SQL Server）。</div>'
  if(!R.sqlReady)return '<div class="oe-note oe-warn">尚未连接到本机 SQL Server 服务。请检查本机服务状态或切换模拟环境。</div>'
  const rootDb=C.dbAt(m,m.root)
  if(rootDb&&isReadOnlyDb(rootDb)){
    return `<div class="oe-note oe-readonly">当前是已有实验数据库（${esc(m.root)}），已进入只读保护。可展开表列、查看前 1000 行、属性与备份历史；如需完整实操，请开始新的独立实验。</div>`
  }
  if(!rootDb){
    return `<div class="oe-note">本次实验尚未创建独立数据库（目标库：${esc(m.root)}）。请先执行 00 检查环境，再新建数据库。</div>`
  }
  if(m.root!=='XiangNong_Lab'){
    return `<div class="oe-note oe-active">独立实验空间 ${esc(m.root)} 已就绪（已有受保护数据库不受影响）。</div>`
  }
  return ''
}
function explorer(){
  const m=S.meta,E=S.sql.expand
  const serverLabel=m.mockFixture?m.server+' (离线夹具)':S.path==='C'?'LOCAL-SIM (SQL Server 教学演练)':m.server+' (SQL Server '+m.version+')'
  let out=row('server',0,'server',serverLabel,'','',true)
  if(E.server){
    out+=row('databases',1,'folder','数据库','','',true)
    if(E.databases){
      out+=row('system',2,'folder','系统数据库','','',true)
      if(E.system)out+=row('master',3,'file','master','master')
      for(const d of m.databases||[]){
        const n=d.name,on=d.state==='ONLINE',ro=isReadOnlyDb(d),readable=canReadDb(d)
        const suffix=!on?(d.state==='RESTORING'?' (正在还原…)':' ('+d.state+')'):
          d.ownership==='schema_mismatch'?' (结构不匹配)':ro?' (只读)':''
        const tip=ro?'当前是已有实验数据库，已进入只读保护。可展开查看表结构、前 1000 行、属性与备份历史。':
          d.ownership==='schema_mismatch'?'该数据库结构未通过四表核验，仅作状态提示。':n
        out+=row(n,2,'db',n+suffix,n,'',on&&readable,tip)
        if(!E[n]||!on||!readable)continue
        for(const [t,title] of [['tables','表'],['views','视图'],['principals','安全性']]){
          const key=n+'.'+t
          out+=row(key,3,t==='principals'?'lock':'folder',title,n,'',true)
          if(!E[key])continue
          if(t==='principals'){
            for(const [id,label] of [['user','用户'],['role','角色']]){
              const group=key+'.'+id
              out+=row(group,4,'folder',label,n,'',true)
              if(E[group])for(const p of (d.principals||[]).filter(p=>(p.kind==='DATABASE_ROLE')===(id==='role'))){
                out+=row(n+'.'+p.principal,5,'lock',p.principal,n,p.principal)
              }
            }
          }else for(const obj of (d[t]||[])){
            const k=n+'.'+obj
            out+=row(k,4,'table','dbo.'+obj,n,obj,true)
            if(E[k])for(const col of (d.columns?.[obj]||[]))out+=row(k+'.'+col,5,'file',col,n)
          }
        }
      }
    }
    out+=row('server-security',1,'lock','安全性','','',true)
    if(E['server-security'])out+=row('logins',2,'folder','登录名（本课不管理）')
  }
  const refReason=disabledReason('sql-refresh')
  return `<aside class="explorer"><div class="oe-head">对象资源管理器 ${btn('tree','×','','','aria-label="隐藏对象树"')}</div>
    <div class="oe-tools">${btn('sql-refresh','连接　▾','','',refReason?'disabled title="'+esc(refReason)+'"':'')}<i></i>${btn('sql-refresh',icon('server'),'','','aria-label="连接当前实例" title="'+esc(refReason||'连接')+'" '+(refReason?'disabled':''))}${btn('sql-refresh',icon('refresh'),'','','title="'+esc(refReason||'刷新')+'" aria-label="刷新对象资源管理器" '+(refReason?'disabled':''))}<span class="spacer"></span></div>
    <div class="tree" role="tree" data-scroll="tree">${out}</div>
    ${oeStatusNote(m)}</aside>
    <div class="sash cols" data-sash="cols" title="拖动改变对象树宽度"></div>`
}
function paint(text){
  const re=/(--[^\n]*|\/\*[\s\S]*?\*\/)|(N?'(?:''|[^'])*')|(@{1,2}[\w]+)|\b(SELECT|TOP|FROM|WHERE|AND|ON|OFF|AS|IF|IS|NOT|IN|SET|OR|CREATE|DATABASE|ORDER|BY|GROUP|DATE|DESC|ASC|TABLE|REFERENCES|USE|GO|INDEX|ALTER|DROP|ADD|UPDATE|USER|GRANT|REVOKE|WITHOUT|LOGIN|ROLE|VIEW|UNION|ALL|INTO|INSERT|DECLARE|VALUES|PRIMARY|FOREIGN|KEY|DEFAULT|CHECK|BEGIN|TRY|CATCH|COMMIT|TRANSACTION|END|ROLLBACK|WAITFOR|DELAY|ELSE|THROW|EXEC|EXECUTE|REVERT|UNIQUE|CASE|WHEN|THEN|INT|NULL|DECIMAL|JOIN|FULL|BACKUP|LOG|WITH|RESTORE|NORECOVERY|RECOVERY|STOPAT|SUM|LEFT|COUNT|CAST|CHAR|CONVERT|NVARCHAR|VARCHAR|DATETIME2|GETDATE|USER_NAME|DB_NAME)\b/gi
  let p=0,html=''
  for(const x of text.matchAll(re)){
    html+=esc(text.slice(p,x.index))+`<span class="${x[1]?'comment':x[2]?'quoted':x[3]?'variable':'keyword'}">${esc(x[0])}</span>`
    p=x.index+x[0].length
  }
  return html+esc(text.slice(p))+'\n'
}
function editor(t){
  const text=tabBody(t)
  return `<div class="code-area">
    <div class="gutter" aria-hidden="true"><pre>${text.split('\n').map((_,i)=>i+1).join('\n')}</pre></div>
    <div class="code-inner"><pre class="paint" aria-hidden="true">${paint(text)}</pre>
    <textarea id="sqlEditor" autocapitalize="off" autocomplete="off" spellcheck="false" wrap="off" data-key="${t.key}" aria-label="SQL 编辑器">${esc(text)}</textarea></div></div>`
}
function syncCode(){
  const e=$('#sqlEditor')
  if(!e)return
  $('.paint').scrollTop=e.scrollTop;$('.paint').scrollLeft=e.scrollLeft
  $('.gutter').scrollTop=e.scrollTop
}
function attach(){
  const el=$('#sqlEditor')
  const t=tab()
  if(el){
    if(el.value!==tabBody(t))el.value=tabBody(t)
    el.setSelectionRange(...t.sel)
    el.scrollTop=t.scroll;el.scrollLeft=t.left
    syncCode()
    el.addEventListener('scroll',syncCode)
  }
  const active=$('.sql-tabs .current')
  if(active)active.scrollIntoView({block:'nearest',inline:'nearest'})
  const studioEl=$('.studio')
  if(studioEl)g.SSMSLayout24?.attach?.(studioEl,{state:S,runtime:R,ready:R.sqlReady})
  const stepperHost=$('#permStepperHost')
  if(stepperHost&&t?.script==='08'&&t.page==='stepper'&&g.PermStepper24?.isAllowed?.(S)){
    g.PermStepper24.open(stepperHost,{
      state:S,
      result08:t.result,
      onRun08:()=>run(),
      onClose:()=>{t.page='results';U.render()}
    })
  }
}
function typed(el){
  const t=tab()
  t.text=el.value;t.changed=true
  $('.paint').innerHTML=paint(el.value)
  $('.gutter pre').textContent=el.value.split('\n').map((_,i)=>i+1).join('\n')
  $('.sql-tabs .current .modified').textContent=dirty(t)?'*':''
  const prior=$('#previous')
  if(prior)prior.hidden=false
  remember();syncCode()
}
const tableMarkup=(rs,i)=>`<div class="result-set" data-grid="${i}">${grid(rs.columns,rs.rows)}${rs.truncated?'<div class="warning">仅显示前 1000 行</div>':''}</div>`
function results(t){
  const result=t.result,view=t.page
  const messages=result?.messages?.map(x=>`<div class="${x.kind==='error'?'sql-error':''}">${x.number?'消息 '+esc(x.number)+(x.severity?'，级别 '+esc(x.severity):'')+(x.line?'，第 '+esc(x.line)+' 行':'')+'　':''}${esc(x.text)}</div>`).join('')
  const sets=result?.results||[]
  const showPermTab=t.script==='08'&&g.PermStepper24?.isAllowed?.(S)
  return `<div class="results">
    <div class="res-tabs">${btn('result-page',icon('table')+' 结果','results',view==='results'?'on':'')}
    ${btn('result-page','消息'+(result?.error?' ●':''),'messages',view==='messages'?'on':'')}
    ${showPermTab?btn('result-page',icon('lock')+' 六步预测演示','stepper',view==='stepper'?'on':''):''}
    ${result?`<span class="mini-result-source">目标库：${esc(result.db)}</span><b id="previous" ${t.changed?'':'hidden'}>上次运行</b>`:''}
    <span class="spacer"></span>${btn('panel',S.sql.panel==='results'?'还原窗口':'放大结果','results')}</div>
    <div class="res-body ${view==='stepper'?'is-stepper':''}" data-scroll="results-${t.key}-${view}">
    ${view==='stepper'&&showPermTab?'<div id="permStepperHost" class="perm-stepper-host"></div>':
      `${result?.mismatch?`<p class="warning">待核对 · ${esc(result.mismatch)}</p>`:''}
      ${!result?'<p class="idle">执行查询后，在这里查看结果和消息。</p>':view==='messages'?`<div class="messages">${messages||'未收到其他服务器消息。'}</div>`:sets.length?sets.map(tableMarkup).join(''):'<p class="idle">无结果集，请查看消息。</p>'}`}
    </div></div>`
}
function availableDbNames(){
  return ['master',...(S.meta.databases||[]).filter(d=>canReadDb(d)).map(d=>d.name)]
}
function syncActiveDb(){
  const names=availableDbNames()
  const cur=String(S.sql.db||'')
  const matched=names.find(n=>n.toLowerCase()===cur.toLowerCase())
  if(matched){S.sql.db=matched;return {names,db:matched}}
  const rootMatch=names.find(n=>n.toLowerCase()===String(S.meta.root||'').toLowerCase())
  S.sql.db=rootMatch||'master'
  return {names,db:S.sql.db}
}
function render(){
  const q=S.sql,t=tab(),e=t.result
  const {names}=syncActiveDb()
  const runReason=disabledReason('sql-run')
  const refreshReason=disabledReason('sql-refresh')
  const histReason=disabledReason('history')
  const status=busy()?'正在执行，请等待实际结果…':!R.sqlReady?'尚未连接到本机 SQL Server 服务，请检查服务状态或切换模拟环境':!e?'就绪':e.error?'执行失败':e.mismatch?'结果待核对':t.changed?'草稿未执行':S.meta.mockFixture?'离线夹具验证已完成':S.path==='C'?'查询已完成（模拟）':'查询已成功执行'
  const connText=S.meta.mockFixture?'离线夹具验证':S.path==='C'?'教学模拟环境':'Windows 身份验证'
  const curDbObj=C.dbAt(S.meta,q.db)
  const dbBadge=curDbObj&&isReadOnlyDb(curDbObj)?' (只读)':''
  const footInstance=S.path==='C'?'本地演练实例 · 四表实验环境':`${S.meta.server} · SQL Server ${S.meta.version}`
  return `<div class="studio ${S.path==='C'?'offline':''}" style="--split:${q.rows}%;--oe:${q.width}%">
    <div class="ss-menu">${[['file','文件(F)'],['edit','编辑(E)'],['view','视图(V)'],['query','查询(Q)'],['tools','工具(T)'],['help','帮助(H)']].map(x=>btn('sql-menu',x[1],x[0])).join('')}
      <span class="spacer"></span>${tag()}</div>
    <div class="ss-tools">${btn('sql-new',icon('new')+' 新建查询')}${btn('sql-load',icon('folder')+' 打开文件','','','title="打开文件 (Ctrl+O)"')}
    ${btn('sql-save',icon('save'),'','','title="保存当前 SQL 到本机" aria-label="保存脚本"')}<i></i>
    <select id="queryDb" aria-label="可用数据库" title="查询所用的数据库">${opts(mapOpts(names),q.db)}</select>
    ${btn('sql-run',icon('run')+' 执行(X)','','run',`title="${esc(runReason||'执行 (F5)')}" ${runReason?'disabled':''}`)}
    <i></i>${btn('sql-refresh',icon('refresh'),'','','title="'+esc(refreshReason||'刷新数据库状态与备份历史')+'" aria-label="刷新状态" '+(refreshReason?'disabled':''))}${btn('history','备份历史','','',`title="${esc(histReason||'查看备份历史记录')}" ${histReason?'disabled':''}`)}
    <span class="spacer"></span>${btn('tree',q.tree?'隐藏树':'对象树')}${btn('panel',q.panel==='code'?'还原':'放大代码','code')}
    </div>
    <div class="studio-body ${q.tree?'':'no-tree'}">
    ${q.tree?explorer():''}
    <div class="sql-work">
      <div class="sql-tabs" data-scroll="tabs">${q.tabs.map(x=>`<div class="sql-tab ${x===t?'current':''}">${btn('sql-tab',esc(x.name)+'<span class="modified">'+(dirty(x)?'*':'')+'</span>',x.key,'tab-title','title="'+esc(x.name)+'"')}${btn('sql-close','×',x.key,'tab-close','aria-label="关闭 '+esc(x.name)+'"')}</div>`).join('')}</div>
      <div class="query-stack show-${q.panel}">${editor(t)}<div class="sash rows" data-sash="rows" title="拖动改变结果高度"></div>${results(t)}</div>
      <div class="status-strip ${e?.error?'failed':''}"><span>${esc(status)}</span><span class="spacer"></span>${e?.elapsedMs!=null?esc(e.elapsedMs)+' ms　|　':''}数据库: ${esc(q.db+dbBadge)}　|　${connText}</div>
    </div></div>
    <div class="ss-foot"><span>${esc(footInstance)}　·　当前空间：${esc(S.meta.root)}</span>
    ${S.meta.safe?`<span class="recovery-note">05 记录　${esc(S.meta.safe)}</span>`:''}
    <span class="spacer"></span>${btn('ask-sql','问同事')}${btn('open','值班手册','files')}</div></div>`
}
function menuItems(p){
  const n=C.dbAt(S.meta,p.db)
  const runReason=disabledReason('sql-run')
  const bkReason=disabledReason('backup',p.db)
  const createReason=disabledReason('create')
  const selReason=disabledReason('selectReadOnly',p.db)
  switch(p.name){
    case 'file':return [['新建查询','sql-new','Ctrl+N'],['打开文件…','sql-load','Ctrl+O'],['另存为…','sql-save','Ctrl+S']]
    case 'edit':return [['全选','select-all','Ctrl+A'],['恢复课内原稿','sql-original','',!tab().script,'',!tab().script?'当前为新建空白查询，没有课内脚本原稿。':''],['复制结果表','copy-results','',!tab().result?.results?.length,'',!tab().result?.results?.length?'当前没有可复制的查询结果表。':'']]
    case 'view':return [['对象资源管理器','tree','F7 见控场'],['结果窗格','panel','Ctrl+R',false,'code'],['放大结果','panel','',false,'results']]
    case 'query':return [['执行','sql-run','F5',!!runReason,'',runReason],['新建查询','sql-new'],['还原文件原稿','sql-original','',!tab().script,'',!tab().script?'当前为新建空白查询，没有课内脚本原稿。':'']]
    case 'tools':return [['备份历史','history'],['操作记录','trace'],['刷新','sql-refresh']]
    case 'help':return [['值班手册','open','',false,'files'],['问同事','ask-sql']]
    case 'folder':return [['刷新','sql-refresh']]
    case 'tasks':return [['备份…','backup','',!!bkReason,p.db,bkReason],['还原','submenu','›',false,'restore-sub']]
    case 'restore-sub':return [['数据库…','restore','',false,p.db]]
    case 'server':return [['新建查询','sql-new'],['刷新','sql-refresh']]
    case 'databases':return [['新建数据库…','create','',!!createReason,'',createReason],['还原数据库…','restore'],['-'],['刷新','sql-refresh']]
    case 'table':return [['选择前 1000 行','top-rows','',!!selReason,'',selReason],['查看列','tree-toggle','',false,p.node],['刷新','sql-refresh']]
    case 'db':return n?.state==='RESTORING'?[['任务','submenu','›',false,'tasks'],['备份历史…','history','',false,p.db],['刷新','sql-refresh']]:
      [['新建查询','sql-new','',!!selReason,p.db,selReason],['任务','submenu','›',false,'tasks'],['备份历史…','history','',false,p.db],['-'],['刷新','sql-refresh'],['属性','props','',false,p.db]]
  }
  return []
}
function positionMenus(){
  $$('.pop-menu').forEach((el,i)=>{
    const p=R.popup[i],prev=i?$$('.pop-menu')[i-1]:null
    const w=el.offsetWidth,h=el.offsetHeight
    let x=prev?prev.offsetLeft+prev.offsetWidth-2:p.x
    if(x+w>innerWidth-5)x=prev?prev.offsetLeft-w+3:innerWidth-w-6
    el.style.left=Math.max(4,x)+'px'
    el.style.top=Math.max(4,Math.min(innerHeight-h-6,p.y))+'px'
  })
}
function popRender(){
  $('#popover').innerHTML=(R.popup||[]).map((p,i)=>`<div class="pop-menu" role="menu" data-depth="${i}">${menuItems(p).map(([text,a,hint,off,val,reason])=>{
    if(text==='-')return '<hr>'
    const label=`<span class="menu-main">${esc(text)}${off&&reason?`<small class="menu-reason">${esc(reason)}</small>`:''}</span>`
    const tip=off&&reason?`title="${esc(reason)}"`:''
    return btn(a,label+'<span class="menu-hint">'+esc(hint||'')+'</span>',val||'',(a==='submenu'?'has-sub':'')+(off&&reason?' has-reason':''),`role="menuitem" ${tip} ${off?'disabled':''}`)
  }).join('')}</div>`).join('')
  positionMenus()
}
function pop(el,ev){
  if(R.paused||R.dialog||R.menu||busy()||R.filePopup)return
  const node=el.closest('[data-node]')
  const rect=el.getBoundingClientRect()
  const xy=ev?.type==='contextmenu'&&ev.clientX?{x:ev.clientX,y:ev.clientY}:{x:rect.left,y:rect.bottom}
  const context=node?{...node.dataset,name:['server','databases'].includes(node.dataset.node)?node.dataset.node:node.dataset.kind}:{name:el.dataset.v}
  if(node){
    S.sql.selected=node.dataset.node
    $$('.node').forEach(n=>n.classList.toggle('chosen',n===node))
  }
  R.popup=[{...context,...xy}]
  popRender()
}
function closePop(){R.popup=null;$('#popover').replaceChildren()}
function submenu(el){
  if(!R.popup||!el.closest('[data-depth]'))return
  const i=Number(el.closest('[data-depth]').dataset.depth)
  if(R.popup[i+1]?.name===el.dataset.v)return
  const rect=el.getBoundingClientRect()
  R.popup=R.popup.slice(0,i+1)
  R.popup.push({...R.popup[i],name:el.dataset.v,y:rect.top-3})
  popRender()
}
function setPanel(type){
  S.sql.panel=S.sql.panel===type?'both':type
}
function closeTab(key){
  const q=S.sql,t=q.tabs.find(x=>x.key===key)
  if(dirty(t)&&!confirm('放弃该标签中的修改？'))return
  q.tabs=q.tabs.filter(x=>x!==t)
  if(!q.tabs.length)q.tabs.push(make('00'))
  if(q.active===key)q.active=q.tabs.at(-1).key
  q.panel='both'
}
function context(ev){
  const n=ev.target.closest('[data-node]')
  if(!n||!['server','folder','db','table'].includes(n.dataset.kind))return
  ev.preventDefault();pop(n,ev)
}
function run(){
  if(!canRun())return
  remember()
  syncActiveDb()
  const t=tab(),[a,b]=t.sel,body=tabBody(t),text=a===b?body:body.slice(a,b)
  const req={op:'exec',db:S.sql.db,script:t.script,text}
  let isIncident=false
  try{isIncident=C.sqlId(text,LAB24,S.meta.root).id==='06'}catch{}
  if(isIncident&&C.dbAt(S.meta,S.meta.root)?.round&&S.sql.db===S.meta.root&&!S.meta.before){
    R.dialog={type:'incident',req};U.render();return
  }
  submit(req)
}

function errorResult(msg,unknown=false){
  return {error:true,unknown,results:[],messages:[{kind:'error',text:String(msg)}]}
}
function markStatus(text){
  R.pendingText=text
  if(R.paused)$('#pendingState').textContent=text
}
async function track(pending){
  let errors=0
  while(S.pending?.job===pending.job){
    try{
      const r=await lab.progress(pending)
      if(r.done)return r.result
      errors=0
    }catch(e){
      errors++
      markStatus('状态待核实，正在重连…')
      if(errors>=3)return errorResult(e.message+'。未自动重提。请先核对数据库和备份历史。',true)
    }
    await new Promise(resolve=>setTimeout(resolve,320))
  }
}
function finish(pending,result){
  const prevMeta=S.meta,req=pending.req
  S.pending=null
  R.busy=false
  if(!result)return
  if(result.meta){
    S.meta=result.meta
    if(S.path!=='C')R.sqlReady=true
  }
  if(result.unknown)R.sqlReady=false
  if(!result.error){
    if(req.op==='create'){S.sql.db=S.meta.root;S.sql.expand[S.meta.root]=true;S.sql.selected=S.meta.root}
    if(result.id==='01')S.sql.expand[S.meta.root+'.tables']=false
    if(result.id==='08'){
      const key=S.meta.root+'.principals'
      S.sql.expand[key]=S.sql.expand[key+'.user']=S.sql.expand[key+'.role']=true
    }
    if(req.op==='restore')S.sql.selected=req.target
    if(req.op==='backup')S.sql.lastDevice=req.file
    if(req.op==='backup'||req.op==='restore'){
      try{
        g.dispatchEvent(new CustomEvent('e24:files-changed',{
          detail:{reason:req.op,spaceId:S.spaceId||S.meta.spaceId||'default',experimentId:S.experimentId||S.sid||'',file:req.file||''}
        }))
      }catch{}
    }
  }
  result.meta=S.meta
  const event=lab.record(S,req,result),record=event.receipt
  const t=S.sql.tabs.find(x=>x.key===pending.key)||tab()
  const title=({create:'新建数据库',model:'修改恢复模式',restore:'还原数据库',backup:'备份数据库',exec:'执行查询'})[req.op]
  const from=S.meta.mockFixture?'离线夹具验证':S.path==='C'?'教学模拟':result.error&&result.blocked?'提交前检查':'SQL Server · 教师机'
  const messages=[...result.messages]
  if(!result.error)messages.push({kind:'info',text:title+'完成。'+(record?.note||'')})
  if(result.completed!=null)messages.push({kind:'info',text:'已完成批次 '+result.completed+(result.error?'。已停止，后续批次未执行。':'。')})
  t.result={messages,id:result.id,error:result.error,mismatch:result.mismatch,results:result.results,elapsedMs:result.elapsedMs,db:result.db||req.target||req.db,from}
  t.changed=pending.draft!==tabBody(t)
  t.page=result.error?'messages':'results'
  if(S.sql.active===t.key)S.sql.panel='both'
  markStatus(result.error?'已返回异常，请恢复查看消息。':'已返回结果，恢复后查看。')
  const notify=!(R.paused||R.quiet||pending.step!==S.step||pending.channel!==R.channel)
  g.Story24.onExperiment(event,notify)
  if(!result.error&&!result.cancelled&&!result.unknown&&g.Events24&&g.StoryAG13?.classifyOperation){
    try{
      const classified=g.StoryAG13.classifyOperation(S,req,result,event)
      if(classified&&classified.payload?.verified){
        g.Events24.emit(classified.eventType,classified.payload,{state:S,runtime:R,notify})
      }
    }catch{}
  }
  if(req.op!=='exec'&&current()==='ssms'&&!R.menu&&!R.dialog&&!R.paused){
    if(result.error&&pending.dialog){
      R.dialog={...pending.dialog,error:messages.find(x=>x.kind==='error')?.text||'操作失败，请查消息。',sub:null}
    }else R.dialog={type:'feedback',title,failed:!!result.error,body:result.error?messages[0].text:outcome(S.meta,req)}
  }
  if(S.path==='C')g.ClassSaves?.operation(prevMeta,result)
  U.save()
  if(!R.paused){
    U.render()
    const el=$('.res-body')
    if(el)el.scrollLeft=el.scrollTop=0
    if(!R.dialog&&current()!=='ssms')toast('SSMS · '+title+(result.error?'未完成，请看消息':'已返回，请查看结果'))
  }
}
function outcome(m,r){
  if(r.op==='backup'){
    const h=(m.history||[]).find(x=>x.file===r.file)
    if(!h)return `数据库“${m.root}”的备份已完成。\n备份文件：${r.file||''}`
    const diskBytes=h.diskBytes??C.diskEntry(m,h.file)?.bytes
    const sizeText=Number.isFinite(diskBytes)?prettySize(diskBytes):''
    const verifyLine=r.verify?(S.path==='C'?'\n校验状态：已完成备份校验（模拟）':'\n校验状态：已完成 RESTORE VERIFYONLY 验证'):''
    return `数据库“${h.databaseName||m.root}”的${C.kinds[h.type]||''}备份已完成。\n备份文件：${h.file}\n完成时间：${h.finish||'—'}${sizeText?'　｜　文件大小：'+sizeText:''}${verifyLine}`
  }
  const d=C.dbAt(m,r.target||r.db)
  if(!d)return `${r.target||r.db||''}\n操作已完成。`
  return `${d.name}\n${d.state==='RESTORING'?'正在还原（RESTORING），还不能查询。':'联机（ONLINE）'}　${C.models[d.model]||d.model}${r.point?'\n目标时间　'+r.point:''}`
}
async function submit(req,fromDialog=null){
  if(R.paused||!R.sqlReady||busy()||R.menu||R.popup||current()!=='ssms'||R.dialog!==fromDialog)return
  R.dialog=null
  U.interrupt()
  const p={job:crypto.randomUUID(),sid:S.sid,req,step:S.step,channel:R.channel,key:tab().key,draft:tabBody(tab()),dialog:fromDialog}
  let prepared
  try{
    prepared=lab.validate(S,req)
    if(req.op==='exec')req.script=prepared.id
  }catch(e){
    const result=errorResult(e.message);result.blocked=true;finish(p,result)
    return
  }
  if(R.paused)return
  let task
  try{task=lab.submit(S,p)}
  catch(e){finish(p,errorResult(e.message));return}
  if(task.result){finish(p,task.result);return}
  R.busy=true;S.pending=p
  markStatus('已提交，等待 SQL Server 返回。');U.save()
  const {accepted}=task
  U.render()
  try{await accepted}catch(e){
    if(/未结束|编号冲突/.test(e.message)){finish(p,errorResult(e.message,true));return}
  }
  const result=await track(p)
  if(S.pending?.job===p.job)finish(p,result)
}
async function resumeTracking(){
  const p=S.pending
  if(!p||S.path==='C')return
  R.busy=true;markStatus('正在核实先前提交的操作。')
  const res=await track(p)
  if(S.pending?.job===p.job)finish(p,res)
}
async function refresh(){
  if(R.paused||busy()||R.dialog||R.menu||R.popup)return
  if(S.path==='C'){toast('教学模拟 · 已刷新本轮快照');U.render();return}
  R.busy=true
  try{
    const data=await lab.connect(S)
    lab.synchronize(S,data);R.sqlReady=true
    toast('数据库状态与历史已刷新')
  }catch(e){R.sqlReady=false;toast(e.message+' 可从授课栏切换独立模拟。')}
  finally{R.busy=false;U.save();if(!R.paused)U.render()}
}
function action(a,v,el,event,ctx){
  const q=S.sql
  if(a==='sql-menu'||a==='tree-menu'){pop(el,event);return true}
  if(a==='submenu'){submenu(el);return true}
  if(a==='tree-toggle'||a==='tree-pick'){
    q.selected=v
    if(a==='tree-pick'&&el.closest('[aria-expanded]')&&event?.detail===1){
      $$('.node').forEach(n=>n.classList.toggle('chosen',n.dataset.node===v))
      U.defer();return true
    }
    if(el.closest('[aria-expanded]')||a==='tree-toggle')q.expand[v]=!q.expand[v]
    else if(el.closest('[data-node]')?.dataset.kind==='lock'){
      const db=el.closest('[data-node]').dataset.db
      if(db)g.Dialogs24.show('props',db,'security')
    }
  }else if(a==='sql-tab'){remember();q.active=v}
  else if(a==='sql-close'){if(!busy())closeTab(v)}
  else if(a==='sql-new'){open('','','',v||q.db);return true}
  else if(a==='top-rows'){open('','SQLQuery'+(++q.seq)+'.sql','SELECT TOP (1000) *\nFROM [dbo].['+ctx.item+'];',ctx.db);run();return true}
  else if(a==='sql-save'){U.download(tab().name,tabBody(tab()));return true}
  else if(a==='sql-original'){tab().text=null;tab().changed=true;tab().scroll=0;tab().sel=[0,0]}
  else if(a==='sql-load'){g.Dialogs24.show('load');return true}
  else if(a==='sql-run'){run();return true}
  else if(a==='sql-refresh'){refresh();return true}
  else if(a==='select-all'){$('#sqlEditor')?.select();return true}
  else if(a==='copy-results'){
    const text=tab().result.results.map(s=>[s.columns,...s.rows].map(r=>r.join('\t')).join('\n')).join('\n\n')
    navigator.clipboard?.writeText(text).then(()=>toast('已复制当前结果表'),()=>toast('请在结果区选择后按 Ctrl+C'))
    return true
  }
  else if(a==='tree')q.tree=!q.tree
  else if(a==='panel')setPanel(v)
  else if(a==='result-page')tab().page=v
  else if(['create','props','backup','restore','history','trace'].includes(a)){g.Dialogs24.show(a,v||ctx?.db);return true}
  else return false
  U.render();return true
}
function keys(e){
  const k=e.key
  if(k==='F5'||k==='Enter'&&(e.ctrlKey||e.metaKey)){
    e.preventDefault()
    if(!e.repeat&&canRun())run()
    return true
  }
  if(e.ctrlKey&&['n','s','o','r'].includes(k.toLowerCase())){
    e.preventDefault()
    action(({n:'sql-new',s:'sql-save',o:'sql-load',r:'panel'})[k.toLowerCase()],'code',e.target,e)
    return true
  }
}
function change(el){
  if(el.id!=='queryDb')return false
  S.sql.db=el.value;U.render();return true
}
function input(el){
  if(el.id!=='sqlEditor')return false
  typed(el);U.defer();return true
}
function resize(d,e){
  const clamp=x=>Math.min(78,Math.max(19,x))
  if(d.kind==='rows'){
    S.sql.rows=clamp((d.rect.bottom-e.clientY)/d.rect.height*100)
    $('.studio').style.setProperty('--split',S.sql.rows+'%')
  }else if(d.kind==='cols'){
    S.sql.width=Math.min(60,clamp((e.clientX-d.rect.x)/d.rect.width*100))
    $('.studio').style.setProperty('--oe',S.sql.width+'%')
  }
}
g.Studio24={keys,change,input,resize,fresh,tab,tabBody,remember,open,render,attach,typed,pop,submenu,closePop,popRender,context,run,submit,refresh,resumeTracking,action,busy,canRun,PROTECTED_LEGACY_DBS,isProtectedName,isReadOnlyDb,canReadDb,disabledReason}
})(globalThis)
