// 断网教学模拟（严格对齐四表学生操作手册 XiangNong_Lab 及独立空间与 00–07、08 演示）。
;(function(g){
'use strict'
const C=g.X24,{assert,group,dbAt,requireOnline}=C
const clone=o=>structuredClone(o)
const number=x=>Number(Number(x).toFixed(2))
const total=xs=>number(xs.reduce((s,n)=>s+Number(n),0))
const msg=text=>({kind:'info',text})

function makeSpace(root,spaceId,sid){
  const subdir=spaceId&&spaceId!=='simulation'&&spaceId!=='default'?spaceId+'\\':''
  return {
    spaceId:spaceId||'simulation',
    label:root===g.Course24.database?'模拟数据库（'+root+'）':'模拟独立空间 '+root,
    rootDb:root,
    databases:C.suffixes.map(s=>root+s),
    backupPrefix:root,
    backupSubdir:subdir,
    mode:'simulation',
    ownership:'simulation',
    readOnly:false,
    isDefault:spaceId==='simulation'||spaceId==='default',
    isProtectedLegacy:false,
    createdAt:C.clock(),
    sid:sid||null
  }
}

function buildSchemaMatch(d){
  const found=C.tables.filter(t=>d.tables?.includes(t))
  const missing=C.tables.filter(t=>!found.includes(t))
  const matched=missing.length===0
  return {
    matched,
    tablesFound:found,
    missingTables:missing,
    columnMismatches:[],
    hasPrimaryKeys:matched,
    hasForeignKeys:matched,
    summary:matched?(d.round==='StudentLab_v1'?'四表结构已核验（含模拟课堂标记）':'四表结构已核验'):'尚未建表或四表不完整'
  }
}

function enrichDb(m,d){
  const schemaMatch=buildSchemaMatch(d)
  const owned=d.owned!==false
  const isProtected=!owned&&C.isProtectedLegacyDb(d.name)
  const ownership=owned?'active_round':isProtected?'protected_five':schemaMatch.matched?'legacy_verified_lab':'schema_mismatch'
  d.exists=true
  d.owned=owned
  d.hasExtendedProperty=d.round==='StudentLab_v1'
  d.schemaMatch=schemaMatch
  d.ownership=ownership
  d.isProtectedLegacy=!owned&&(ownership==='protected_five'||ownership==='legacy_verified_lab')
  d.writeAllowed=owned&&(d.name===m.root||d.state==='RESTORING')
  d.readAllowed=d.state==='ONLINE'&&(ownership==='active_round'||schemaMatch.matched)
  const {capabilities,disabledReasons}=C.buildCapabilities(m,d)
  d.capabilities=capabilities
  d.disabledReasons=disabledReasons
  return d
}

function enrichAll(m){
  const expId=m.experimentId||m.context?.round||''
  const expName=m.experimentName||''
  m.experimentId=expId
  m.mode='simulation'
  for(const d of m.databases)enrichDb(m,d)
  for(const h of m.history){
    const entry=C.diskEntry(m,h.file)
    h.databaseName=h.databaseName||m.root
    h.logicalSize=h.logicalSize??h.size
    h.diskBytes=entry?.bytes??null
    h.fileStatus=entry?.status||'ok'
    h.historyState=h.chainStatus==='chain_verified'?'chain_verified':(h.historyState||'current_round')
    h.historyStateLabel=C.HISTORY_STATE_LABELS[h.historyState]||'本轮新建备份'
    h.chainStatus=h.chainStatus||'unverified'
    h.chainReason=h.chainReason||(h.chainStatus==='chain_verified'?'模拟文件头与恢复链已校验（未连接真实 SQL Server）':'教学模拟备份集（未连接真实 SQL Server）')
    h.source='simulation'
    h.sourceMode='simulation'
    h.mode='simulation'
    h.experimentId=h.experimentId||expId
    h.experimentName=h.experimentName||expName
    h.backupSetId=h.backupSetId||h.id
    h.isCurrentRun=!expId||h.experimentId===expId
    h.runScope=h.isCurrentRun?'current_run':'historical'
  }
  for(const e of m.disk||[]){
    e.experimentId=e.experimentId||expId
    e.experimentName=e.experimentName||expName
    e.mode='simulation'
    e.source='simulation'
    e.sourceMode='simulation'
    e.sim=true
    e.fileStatus=e.fileStatus||e.status||'ok'
    e.chainStatus=e.chainVerified?'chain_verified':(e.chainStatus||'unverified')
    e.backupSetId=e.backupSetId||(Array.isArray(e.historyIds)?e.historyIds[0]:'')
    e.isCurrentRun=!expId||e.experimentId===expId
    e.runScope=e.isCurrentRun?'current_run':'historical'
  }
  const curCount=(m.disk||[]).filter(e=>e.isCurrentRun!==false).length
  const histCount=Number(m.fileFilterMeta?.historicalCount||0)
  const prevScope=m.fileFilterMeta?.scope==='all'?'all':'current_run'
  m.fileFilterMeta={
    scope:prevScope,
    filteredToCurrentRun:prevScope==='current_run',
    currentRunCount:curCount,
    historicalCount:histCount,
    totalCount:curCount+histCount,
    experimentId:expId,
    spaceId:m.spaceId||'simulation'
  }
  return m
}

const normPath=p=>String(p||'').replace(/\\{2,}/g,'\\')
function newSim(sid=crypto.randomUUID(),root=g.Course24.database,spaceId='simulation',opts={}){
  const config=g.Course24,home=normPath(config.simulationRoot)
  const expId=opts?.experimentId||sid
  const expName=opts?.experimentName||''
  const subdir=spaceId&&spaceId!=='simulation'&&spaceId!=='default'?spaceId+'\\':''
  const backupPath=normPath(home+'Backup\\'+subdir)
  const mounts=[{id:'backup-0',path:backupPath,label:subdir?spaceId:'Backup',readOnly:true,error:'',status:'ok'}]
  if(subdir)mounts.unshift({id:'backup-root',path:normPath(home+'Backup\\'),label:'Backup',readOnly:true,error:'',status:'ok'})
  return {
    root,spaceId,experimentId:expId,experimentName:expName,mode:'simulation',
    mockFixture:false,activeSpace:makeSpace(root,spaceId,sid),
    context:{...config.scope('simulation',sid,'sim-'+sid+(spaceId&&spaceId!=='simulation'?'-'+spaceId:'')),experimentId:expId},
    disk:[],historicalDisk:[],mounts,version:'教学模拟',server:'LOCALHOST\\SQLEXPRESS (教学模拟)',edition:'四表操作手册版',engineKey:'offline',
    actions:[],databases:[],restores:[],history:[],safe:'',before:'',ticks:0,events:[],checked:false,canCreate:true,existingFiles:[],
    fileFilterMeta:{scope:'current_run',filteredToCurrentRun:true,currentRunCount:0,historicalCount:0,totalCount:0,experimentId:expId,spaceId},
    paths:{data:normPath(home+'Data\\'),log:normPath(home+'Data\\'),backup:[backupPath]}
  }
}
function tick(m,step=1000){
  // 模拟业务钟独立于授课计时和机器时区，新模拟首步取主管邮件日期时间，之后按模拟操作前进。
  if(!m.ticks&&Array.isArray(m.actions))m.ticks=Date.UTC(2026,11,16,8,45)
  else if(!Array.isArray(m.actions))m.ticks=Math.max(Date.now(),m.ticks+step)
  else m.ticks+=step
  m.now=Array.isArray(m.actions)?new Date(m.ticks).toISOString().slice(0,23).replace('T',' '):C.clock(new Date(m.ticks),true)
  return m.now
}
function emptyDb(m,name,model){
  return enrichDb(m,{name,model,owned:true,state:'ONLINE',files:C.targets(m,name),logical:[m.root,m.root+'_log'],
    tables:[],views:[],principals:['dbo','db_owner','db_datareader'].map(n=>({principal:n,kind:n==='dbo'?'SQL_USER':'DATABASE_ROLE'})),
    members:[],grants:[],round:'',applied:[],columns:{},storefront:[],orders:[]})
}
function initial(m,d){
  d.round='StudentLab_v1'
  d.tables=[...C.tables]
  d.columns=Object.fromEntries(C.tables.map(k=>[k,C.fields[k]]))
  // 对照 01 的表定义。约束是课程数据，不执行保存的 SQL。
  d.constraints={
    Product:{primary:['ProductID'],checks:[['Stock','>=',0]],nullable:[]},
    Customer:{primary:['CustomerID'],nullable:['Phone','City']},
    Orders:{primary:['OrderID'],references:{CustomerID:'Customer.CustomerID'},nullable:[]},
    OrderItem:{primary:['OrderID','ProductID'],references:{OrderID:'Orders.OrderID',ProductID:'Product.ProductID'},checks:[['Quantity','>',0]],nullable:[]}
  }
  d.data={
    Product:clone(C.products),
    Customer:[['C1','张三','00000000001','长沙市'],['C2','李四','00000000002','株洲市'],['C3','王五','00000000003','湘潭市']],
    Orders:[],OrderItem:[]
  }
  for(let i=0;i<3;i++)order(d,i,C.business[i][2])
}
function order(d,i,stamp){
  const data=d.data,[id,cid,,status,lines]=C.business[i]
  assert(!data.Orders.some(row=>row[0]===id),id+' 已存在，请勿重复下单。')
  assert(data.Orders.length===i,'订单状态不符，请检查前一步骤。')
  for(const [pid,qty,price] of lines){
    const p=data.Product.find(row=>row[0]===pid)
    assert(p&&p[2]===price&&p[3]>=qty,'商品单价或库存状态不符，取消整笔订单。')
    if(i>=3)p[3]-=qty
    data.OrderItem.push([id,pid,qty,price])
  }
  data.Orders.push([id,cid,stamp,status])
}
function reflect(d){
  const {Product,Orders,Customer}=d.data
  d.storefront=Product.map(([id,name,price,stock])=>({id,name,price,stock}))
  d.orders=Orders.map(([id,cid,time,status])=>({id,customer:Customer.find(c=>c[0]===cid)?.[1]||cid,time,status}))
}
const summaryRow=d=>[d.data.Orders.length,d.data.OrderItem.length,total(d.data.Product.map(p=>p[3]))]
const productSet=d=>group(['ProductID','ProductName','Price','Stock'],d.data.Product.map(p=>[p[0],p[1],p[2],p[3]]))
const ordersSet=d=>group(['OrderID','CustomerID','OrderTime','Status'],d.data.Orders.map(o=>[o[0],o[1],o[2],o[3]]))

function compare(m,n){
  const names=C.suffixes.slice(0,n).map(s=>m.root+s)
  const dbs=names.map(name=>requireOnline(m,name))
  const s1=group(['数据库','订单数量','明细数量','库存总数'],dbs.map(d=>[d.name,...summaryRow(d)]))
  const s2=group(['数据库','李四订单','王五订单'],dbs.map(d=>[d.name,
    d.data.Orders.filter(o=>o[0]==='O24051').length,
    d.data.Orders.filter(o=>o[0]==='O24052').length]))
  const pCols=['ProductID','ProductName','原库售价','原库库存','完整售价','完整库存']
  if(n>=3)pCols.push('完整加差异售价','完整加差异库存')
  if(n>=4)pCols.push('时间点售价','时间点库存')
  const s3=group(pCols,dbs[0].data.Product.map((p,idx)=>{
    const row=[p[0],p[1],p[2],p[3]]
    for(let k=1;k<n;k++){const pk=dbs[k].data.Product[idx];row.push(pk[2],pk[3])}
    return row
  }))
  const out=[s1,s2,s3]
  if(n>=3){
    const targetDb=dbs[n-1],oid=n===3?'O24051':'O24052'
    const o=targetDb.data.Orders.find(x=>x[0]===oid)
    const cust=o?targetDb.data.Customer.find(c=>c[0]===o[1])?.[1]:''
    const items=targetDb.data.OrderItem.filter(x=>x[0]===oid).map(([no,pid,qty,up])=>{
      const pn=targetDb.data.Product.find(p=>p[0]===pid)?.[1]||pid
      return [no,cust,o[2],pn,qty,up,number(qty*up),o[3]]
    })
    out.push(group(['订单编号','顾客姓名','下单时间','商品名称','购买数量','成交单价','商品金额','订单状态'],items))
    out.push(group(['订单编号','订单总金额'],items.length?[[oid,total(items.map(r=>r[6]))]]:[]))
  }
  return out
}

function permissions(d){
  const source=d.data.Orders.find(o=>o[0]==='O24051')
  assert(source,'请先完成李四下单（02），再演示客服权限。')
  const c=d.data.Customer.find(x=>x[0]===source[1])
  if(!d.views.length){
    d.views.push('vw_DeliveryLookup')
    d.columns.vw_DeliveryLookup=C.fields.vw_DeliveryLookup
    d.principals.push({principal:'xn_kefu',kind:'SQL_USER'},{principal:'xn_audit',kind:'SQL_USER'},{principal:'kefu_role',kind:'DATABASE_ROLE'})
    d.members.push({roleName:'kefu_role',memberName:'xn_kefu'},{roleName:'db_datareader',memberName:'xn_audit'})
  }
  d.data.vw_DeliveryLookup=[[source[0],source[3],c[3],c[2].slice(0,3)+'****'+c[2].slice(-4)]]
  const proof=[],sets=[]
  let me='dbo'
  d.grants=[{grantee:'kefu_role',obj:'vw_DeliveryLookup',permission:'SELECT',state:'GRANT'}]
  for(const [actor,op,obj,verb] of [
    ['xn_kefu','查配送视图','vw_DeliveryLookup','SELECT'],
    ['xn_kefu','查顾客表','Customer','SELECT'],
    ['xn_kefu','试改订单','Orders','UPDATE'],
    ['xn_audit','查顾客表','Customer','SELECT'],
    ['xn_audit','试删明细','OrderItem','DELETE'],
    ['xn_kefu','回收后查配送视图','vw_DeliveryLookup','SELECT']
  ]){
    if(proof.length===5)d.grants=[]
    me=actor
    const roles=d.members.filter(r=>r.memberName===me).map(r=>r.roleName)
    const allow=verb==='SELECT'&&(roles.includes('db_datareader')||d.grants.some(gr=>roles.includes(gr.grantee)&&gr.obj===obj))
    if(allow)sets.push(group(['执行身份',...C.fields[obj]],d.data[obj].map(row=>[me,...row])))
    proof.push([proof.length+1,me,op,allow?0:229,allow?'允许':obj+' 的 '+verb+' 权限被拒绝（模拟）'])
    me='dbo'
  }
  return [...sets,group(['序号','执行身份','操作','消息编号','原始反馈'],proof),
    group(['原身份','还原后身份','未结事务','客服成员','对账成员','回收后授权数'],[['dbo',me,0,1,1,d.grants.length]])]
}

function read(m,d,db,q){
  if(q.time)return group(['恢复时刻'],[[m.now.slice(0,19)]])
  if(q.info)return group(['当前数据库'],[[db]])
  assert(d?.data?.[q.table],'找不到对象 dbo.'+q.table+'。请核对所选数据库。')
  const get=key=>C.fields[q.table].indexOf(key)
  let arr=d.data[q.table].filter(r=>!q.filter||String(r[get(q.filter)]).toLowerCase()===String(q.value).toLowerCase())
  if(q.agg)return q.sum?group(['合计'],[[arr.length?total(arr.map(r=>r[get(q.sum)])):null]]):group(['行数'],[[arr.length]])
  if(q.sort)arr.sort((a,b)=>(q.desc?-1:1)*String(a[get(q.sort)]).localeCompare(String(b[get(q.sort)]),'zh-CN',{numeric:true}))
  return group(q.columns,arr.slice(0,q.limit).map(row=>q.columns.map(c=>row[get(c)])))
}

function runFile(m,r,p){
  const d=dbAt(m,r.db),id=p.id
  if(id==='00')return [
    group(['当前实例','引擎版本','默认备份目录','服务器时间'],[['离线课堂（教学模拟）','SQL Server 2019 教学模拟',m.paths.backup[0],m.now.slice(0,19)]]),
    group(['已存在的同名库','状态'],m.databases.map(x=>[x.name,x.state]))
  ]
  if(id==='read')return [read(m,d,r.db,p.read)]
  if(id==='03')return compare(m,2)
  if(id==='04')return compare(m,3)
  if(id==='07')return compare(m,4)
  if(id==='08')return permissions(d)
  const results=[]
  if(id==='01'){
    initial(m,d)
    reflect(d)
    m.events.push({time:m.now,db:clone(d)})
    return [group(['订单数量','明细数量','库存总数'],[summaryRow(d)]),productSet(d),ordersSet(d)]
  }
  if(id==='02'){
    order(d,3,m.now.slice(0,19))
    reflect(d)
    m.events.push({time:m.now,db:clone(d)})
    return [group(['订单数量','明细数量','库存总数'],[summaryRow(d)]),productSet(d),ordersSet(d),group(['本单金额'],[[206]])]
  }
  if(id==='05'){
    order(d,4,m.now.slice(0,19))
    reflect(d)
    m.events.push({time:m.now,db:clone(d)})
    m.safe=tick(m,2000).slice(0,19)
    return [group(['请记住这个恢复时间'],[[m.safe]]),group(['订单数量','明细数量','库存总数'],[summaryRow(d)]),productSet(d),ordersSet(d),group(['本单金额'],[[185]])]
  }
  if(id==='06'){
    assert(d.data.Orders.some(o=>o[0]==='O24052')&&d.data.Orders.length===5,'请核对练习进度，应先完成王五下单（05）。')
    assert(d.data.Product.every((p,i)=>p[2]===C.products[i][2]),'练习数据不符，已取消改价。')
    m.before=tick(m,2000).slice(0,19)
    for(const row of d.data.Product)row[2]=1
    reflect(d)
    m.events.push({time:m.now,db:clone(d)})
    return [productSet(d),group(['事故发生后的查询时间'],[[tick(m).slice(0,19)]])]
  }
  return results
}

function backup(m,r,guid){
  const src=dbAt(m,m.root),prev=m.history.at(-1)
  const anchor=m.history.filter(h=>h.type==='D'&&!h.copy).at(-1)
  const lastLog=m.history.filter(h=>h.type==='L'&&!h.copy).at(-1)
  const start=prev?.last||'45000000000000001'
  const seq=BigInt(start),stamp=String(seq+10n)
  const pages=Math.ceil(new TextEncoder().encode(JSON.stringify(r.kind==='L'?m.events:src.data)).length/8192)
  const size=(pages+({D:400,I:112,L:12})[r.kind])*8192
  const expId=m.experimentId||m.context?.round||''
  const expName=m.experimentName||''
  const nextId=String(m.history.length+1)
  const h={type:r.kind,file:r.file,id:nextId,backupSetId:nextId,label:r.label,copy:!!r.copy,position:1,checks:!!r.checksum,
    guid:guid||crypto.randomUUID(),family:src.round,fork:src.round,first:r.kind==='L'?lastLog?.last||anchor?.checkpoint||start:start,
    last:String(seq+20n),base:anchor?.checkpoint||'0',checkpoint:stamp,diffBase:r.kind==='I'?anchor.checkpoint:null,
    baseGuid:r.kind==='I'?anchor.guid:null,start:m.now,finish:tick(m),size,logicalSize:size,
    databaseName:m.root,fileStatus:'ok',historyState:'current_round',historyStateLabel:C.HISTORY_STATE_LABELS.current_round,
    chainStatus:'unverified',chainReason:'教学模拟备份集（未连接真实 SQL Server）',source:'simulation',sourceMode:'simulation',
    mode:'simulation',experimentId:expId,experimentName:expName,isCurrentRun:true,runScope:'current_run',
    snapshot:clone(src),events:r.kind==='L'?clone(m.events):[]}
  m.history.push(h)
  const entry=virtualFile(h,m)
  h.diskBytes=entry.bytes
  m.disk.push(entry)
  return [group(['名称','类型','备份集编号','位置','模拟备份集字节数','模拟文件字节数','文件修改时间','完成时间','模拟文件','CheckpointLSN','DatabaseBackupLSN','FirstLSN','LastLSN','BackupSetGUID','DifferentialBaseGUID'],
    [[h.label,C.kinds[h.type],h.id,h.position,h.size,entry.bytes,entry.modified,h.finish,h.file,h.checkpoint,h.base,h.first,h.last,h.guid,h.baseGuid]])]
}

function restore(m,r,p){
  const last=p.seq.at(-1)
  const snapshot=r.point?last.events.filter(e=>e.time.slice(0,19)<=r.point).at(-1)?.db:last.snapshot
  assert(snapshot,'本段日志内没有匹配目标时刻的快照，请核对 05 恢复时间。')
  const copy=clone(snapshot)
  copy.name=r.target;copy.files=[...r.files];copy.state=r.recover?'ONLINE':'RESTORING'
  copy.applied=p.seq.map(h=>h.id)
  for(const [i,id] of r.ids.entries()){
    const type=C.backupAt(m,id).type
    m.restores.push({dest:r.target,backupId:id,recovered:String(r.recover&&i===r.ids.length-1),restoreType:type,point:type==='L'?r.point||null:null})
  }
  if(!r.recover){copy.tables=[];copy.views=[];copy.principals=[];copy.storefront=[];copy.orders=[]}
  m.databases=m.databases.filter(d=>d.name!==copy.name)
  m.databases.push(enrichDb(m,copy))
}

function virtualFile(h,m){
  // 只模拟块分配和介质开销。与实际磁盘和 msdb 均无联系。
  const bytes=(Math.ceil(Number(h.size)/65536)+1)*65536
  const idx=h.file.lastIndexOf('\\')
  const dir=idx>=0?h.file.slice(0,idx+1):(m?.paths?.backup?.[0]||'')
  const name=idx>=0?h.file.slice(idx+1):h.file
  const ext=name.toLowerCase().endsWith('.trn')?'.trn':'.bak'
  const mount=m?.mounts?.find(x=>x.path===dir)||m?.mounts?.[0]
  const expId=h.experimentId||m?.experimentId||m?.context?.round||''
  const expName=h.experimentName||m?.experimentName||''
  return {
    id:h.file,file:h.file,name,dir,mountId:mount?.id||'backup-0',ext,
    fileType:ext==='.trn'?'事务日志备份 (.trn)':'数据库备份 (.bak)',
    bytes,modified:h.finish,mtimeMs:Date.parse(h.finish.replace(' ','T')+'Z'),
    attributes:'模拟备份文件',readOnly:true,source:'simulation',sourceMode:'simulation',mode:'simulation',
    status:'ok',fileStatus:'ok',statusLabel:'模拟正常',error:'',
    historyState:h.historyState||'current_round',historyIds:[h.id],backupSetId:h.id,
    databaseName:h.databaseName||m?.root||'',backupType:h.type||'',
    chainVerified:h.chainStatus==='chain_verified',chainStatus:h.chainStatus||'unverified',
    spaceId:m?.spaceId||'simulation',experimentId:expId,experimentName:expName,
    isCurrentRun:true,runScope:'current_run',
    guid:h.guid,sim:true
  }
}

function formatHistoricalSimFiles(m,rawHistorical,targetDir=''){
  const expId=m.experimentId||m.context?.round||''
  const list=Array.isArray(rawHistorical)?rawHistorical:(Array.isArray(m.historicalDisk)?m.historicalDisk:[])
  const out=[]
  for(const f of list){
    if(!f||!f.file)continue
    if(expId&&f.experimentId&&String(f.experimentId)===String(expId))continue
    const dir=f.dir||f.file.slice(0,f.file.lastIndexOf('\\')+1)
    if(targetDir&&dir.toLowerCase()!==targetDir.toLowerCase())continue
    const name=f.name||f.file.slice(f.file.lastIndexOf('\\')+1)
    const ext=name.toLowerCase().endsWith('.trn')?'.trn':'.bak'
    out.push({
      ...f,
      id:(f.experimentId?f.experimentId+':':'hist:')+f.file,
      file:f.file,name,dir,ext,
      fileType:f.fileType||(ext==='.trn'?'事务日志备份 (.trn)':'数据库备份 (.bak)'),
      attributes:f.experimentName?'历史模拟备份（'+f.experimentName+'）':'历史模拟备份文件',
      readOnly:true,source:'simulation',sourceMode:'simulation',mode:'simulation',
      status:f.status||'ok',fileStatus:f.fileStatus||f.status||'ok',statusLabel:f.statusLabel||'历史模拟备份',
      historyState:'prior_round',historyStateLabel:C.HISTORY_STATE_LABELS.prior_round,
      isCurrentRun:false,runScope:'historical',sim:true
    })
  }
  return out
}

function inspect(meta,files=[],extra={}){
  const m=clone(meta)
  const list=Array.isArray(files)?files:[]
  const scope=extra.scope==='all'?'all':'current_run'
  const expId=extra.experimentId||m.experimentId||m.context?.round||''
  const diskEntries=[],backupSets=[],chainErrors=[],targetConflicts=[],checked=[]
  for(const file of list){
    const entry=C.diskEntry(m,file)
    if(!entry||entry.status==='missing'||entry.status==='moved'){
      chainErrors.push({code:'FILE_MISSING',message:C.REASONS.fileMissing,file})
      continue
    }
    diskEntries.push(entry)
    const matched=m.history.filter(h=>h.file===file)
    if(!matched.length){
      chainErrors.push({code:'HISTORY_INCOMPLETE',message:C.REASONS.unverifiedChain,file})
      continue
    }
    for(const h of matched){
      if(entry.guid&&h.guid&&entry.guid!==h.guid){
        chainErrors.push({code:'GUID_MISMATCH',message:'模拟文件的备份集标识不符。',file})
      }else{
        backupSets.push(h)
        checked.push(h.id)
      }
    }
  }
  if(extra.target){
    const cur=dbAt(m,extra.target)
    if(cur&&cur.state!=='RESTORING'){
      targetConflicts.push({code:'TARGET_EXISTS',message:C.REASONS.targetExists})
    }
  }
  let chainValid=chainErrors.length===0&&backupSets.length>0
  if(chainValid&&backupSets.length){
    try{
      const current=extra.target?dbAt(m,extra.target):null
      C.plan(m,backupSets.map(h=>h.id),extra.point||'',current?.applied||[])
    }catch(e){
      chainValid=false
      chainErrors.push({code:'CHAIN_INVALID',message:e.message})
    }
  }
  if(chainValid){
    for(const h of backupSets){
      h.chainStatus='chain_verified'
      h.historyState='chain_verified'
      h.historyStateLabel=C.HISTORY_STATE_LABELS.chain_verified
      h.chainReason='模拟恢复链校验通过（未连接真实 SQL Server）'
    }
    for(const e of diskEntries){
      e.chainVerified=true
      e.chainStatus='chain_verified'
      e.historyState='chain_verified'
    }
  }
  const currentDisk=(m.disk||[]).map(e=>({...e,experimentId:e.experimentId||expId,mode:'simulation',sourceMode:'simulation',isCurrentRun:true,runScope:'current_run'}))
  const histDisk=formatHistoricalSimFiles(m,extra.historicalFiles)
  const visibleItems=scope==='all'?[...currentDisk,...histDisk]:currentDisk
  const fileFilterMeta={
    scope,filteredToCurrentRun:scope==='current_run',
    currentRunCount:currentDisk.length,historicalCount:histDisk.length,
    totalCount:currentDisk.length+histDisk.length,
    experimentId:expId,spaceId:m.spaceId||'simulation'
  }
  return {
    root:m.root,engineKey:m.engineKey,experimentId:expId,spaceId:m.spaceId||'simulation',mode:'simulation',
    files:clone(diskEntries),backupSets:clone(backupSets),
    fileList:m.root?[{logicalName:m.root,physicalName:C.targets(m,m.root)[0],type:'D',size:8388608},{logicalName:m.root+'_log',physicalName:C.targets(m,m.root)[1],type:'L',size:8388608}]:[],
    chainValid,
    chainStatus:chainErrors.some(x=>x.code==='FILE_MISSING')?'missing_file':chainValid?'chain_verified':'chain_broken',
    chainErrors,targetConflicts,checked,
    scope,filteredToCurrentRun:scope==='current_run',
    currentRunCount:currentDisk.length,historicalCount:histDisk.length,totalCount:currentDisk.length+histDisk.length,
    items:clone(visibleItems),fileFilterMeta,
    disk:clone(currentDisk),historicalDisk:clone(histDisk),mounts:clone(m.mounts),history:clone(m.history)
  }
}

function backupHistory(m,db,opts={}){
  const rows=db?m.history.filter(h=>(h.databaseName||m.root)===db):m.history
  const counts={current_round:0,prior_round:0,native_ssms:0,history_without_file:0,file_without_complete_history:0,chain_verified:0}
  for(const h of rows)if(Object.hasOwn(counts,h.historyState))counts[h.historyState]++
  return {root:m.root,experimentId:m.experimentId||m.context?.round||'',mode:'simulation',scope:opts?.scope==='all'?'all':'current_run',history:clone(rows),disk:clone(m.disk),counts}
}

function fsList(m,dirPath,opts={}){
  const opt=(typeof dirPath==='object'&&dirPath!==null)?dirPath:(opts||{})
  const targetDir=(typeof dirPath==='string'&&dirPath)?dirPath:(opt.path||m.mounts[0]?.path||m.paths.backup[0])
  const scope=opt.scope==='all'?'all':'current_run'
  const expId=opt.experimentId||m.experimentId||m.context?.round||''
  const folders=m.mounts.filter(x=>x.path!==targetDir&&x.path.startsWith(targetDir)).map(x=>({name:x.label,path:x.path,mountId:x.id}))
  const currentFiles=(m.disk||[]).filter(f=>f.dir===targetDir).map(f=>({
    ...f,experimentId:f.experimentId||expId,mode:'simulation',sourceMode:'simulation',isCurrentRun:true,runScope:'current_run'
  }))
  const histFiles=formatHistoricalSimFiles(m,opt.historicalFiles,targetDir)
  const visible=scope==='all'?[...currentFiles,...histFiles]:currentFiles
  return {
    mounts:clone(m.mounts),currentPath:targetDir,folders,
    files:clone(visible),items:clone(visible),
    scope,filteredToCurrentRun:scope==='current_run',
    currentRunCount:currentFiles.length,historicalCount:histFiles.length,
    totalCount:currentFiles.length+histFiles.length,
    experimentId:expId,spaceId:m.spaceId||'simulation',mode:'simulation',readOnly:true
  }
}

function fsProperties(m,file){
  const entry=C.diskEntry(m,file)
  assert(entry,'未找到该模拟备份文件。')
  const history=m.history.filter(h=>h.file===file)
  return {entry:clone(entry),history:clone(history),readOnlyNote:'模拟备份文件仅供教学演示，不对应本机真实磁盘文件。'}
}

function envStatus(m,sid){
  const space=m.activeSpace||makeSpace(m.root,m.spaceId||'simulation',sid)
  return {
    adapterId:'db-env-adapter',courseId:g.Course24.id,episodeId:g.Course24.episode,
    checkedAt:C.clock(),nonDestructive:true,mockFixture:false,mode:'simulation',
    sqlConnected:false,overallStatus:'ready',issueCount:0,blockingCount:0,
    statusBannerText:'模拟数据库（教学模拟模式 · '+m.root+'）',
    honestNotice:'当前使用内置四表教学模拟沙盒，未连接本机 SQL Server。所有数据库、备份文件与 LSN 均为教学模拟数据。',
    protectedLegacyDetected:false,protectedDbsPresent:[],canCreateSpace:true,
    activeSpace:space,recommendedActions:['use_simulation'],
    checks:[{
      id:'sim-mode',title:'教学模拟沙盒',status:'ready',affectsTeaching:false,
      summary:'四表模拟引擎就绪（'+m.root+'）',
      detail:'当前处于离线教学模拟模式，不连接本机 SQL Server，也不写入任何真实数据库或磁盘文件。',
      actionHint:'如需实连本机 SQL Server，可在环境面板切换为真实数据库模式。',
      canContinueRehearsal:true,category:'lab'
    }]
  }
}

function spaces(m,sid){
  return [m.activeSpace||makeSpace(m.root,m.spaceId||'simulation',sid)]
}

function createSpace(sid,prefix=''){
  const root=/^XN24_S[1-9]\d{0,3}$/i.test(prefix)?prefix:'XN24_S2'
  const m=newSim(sid,root,root)
  return {space:m.activeSpace,meta:m,envStatus:envStatus(m,sid)}
}

function resume(m,sid,spaceId,opts={}){
  // 兼容原九幕模拟存档，已存在的虚拟磁盘状态不会由历史反向补全。
  assert(m.engineKey==='offline','真实实验不能当作模拟快照。')
  m.mockFixture=false
  m.mode='simulation'
  m.experimentId=opts?.experimentId||m.experimentId||sid
  if(opts?.experimentName!==undefined)m.experimentName=opts.experimentName
  else m.experimentName=m.experimentName||''
  m.spaceId=m.spaceId||spaceId||'simulation'
  m.activeSpace=m.activeSpace||makeSpace(m.root,m.spaceId,sid)
  m.mounts=(m.mounts||m.paths.backup.map((path,i)=>({id:'backup-'+i,path}))).map(x=>({
    label:x.label||'Backup',readOnly:true,error:'',status:'ok',...x
  }))
  m.disk=(m.disk||m.history.map(h=>virtualFile(h,m))).map(e=>{
    if(e.name&&e.fileType&&e.status)return e
    const h=m.history.find(x=>x.file===e.file)
    return h?{...virtualFile(h,m),...e}:e
  })
  m.historicalDisk=Array.isArray(m.historicalDisk)?m.historicalDisk:[]
  m.context={...Course24.scope('simulation',sid,'sim-'+sid+(m.spaceId!=='simulation'?'-'+m.spaceId:'')),experimentId:m.experimentId}
  enrichAll(m)
  return m
}
function simulate(meta,request,scripts=g.LAB24,replay){
  const m=clone(meta),p=C.validate(m,request,scripts)
  if(replay)m.ticks=replay.at-1000
  else if(Array.isArray(m.actions)){
    // 对齐 story.js 的剧情班次。异常顺序也不得让业务时钟倒退。
    const log2=m.history.some(h=>h.type==='L')
    const slot=p.id||(request.op==='backup'?request.kind+(request.kind==='L'&&log2?'2':''):request.op==='restore'?request.target.slice(m.root.length):'')
    const hm={'00':[9,15],D:[9,40],'02':[9,42],I:[10,18],_Full:[10,25],L:[11,5],'05':[11,8],'06':[14,8],L2:[14,32],_Time:[14,35],'08':[16,10]}[slot]
    if(hm)m.ticks=Math.max(m.ticks,Date.UTC(2026,11,16,...hm)-1000)
  }
  tick(m)
  const at=m.ticks
  let results=[]
  if(request.op==='exec'){
    results=runFile(m,request,p)
    if(p.id==='00')m.checked=true
  }
  else if(request.op==='create')m.databases.push(emptyDb(m,m.root,request.model))
  else if(request.op==='backup')results=backup(m,request,replay?.guid)
  else if(request.op==='model')dbAt(m,m.root).model=request.model
  else if(request.op==='restore')restore(m,request,p)
  // 只记录已成功的受限操作。查询文本、任意 SQL 和真实文件均不进入操作记录。
  if(Array.isArray(m.actions)&&p.id!=='read'){
    const a={at,op:p.id||request.op}
    if(a.op==='create'||a.op==='model')a.model=request.model
    if(a.op==='backup'){
      const h=m.history.at(-1)
      Object.assign(a,{kind:h.type,guid:h.guid,copy:h.copy,checksum:h.checks,name:m.disk.at(-1).name,label:h.label})
    }
    if(a.op==='restore')Object.assign(a,{slot:p.slot,ids:request.ids.map(String),recover:request.recover})
    m.actions.push(a)
  }
  enrichAll(m)
  if(!results.length){
    const d=dbAt(m,request.target||request.db)
    results.push(group(['数据库','状态','恢复模式','数据文件','日志文件'],[[d.name,d.state,d.model,...d.files]]))
  }
  return {error:false,sim:true,meta:m,id:p.id,results:clone(results),messages:[msg('教学模拟 · 四表操作手册快照（未连接 SQL Server，文件与 LSN 为示意）。')]}
}
g.Sim24={newSim,simulate,compare,resume,inspect,backupHistory,fsList,fsProperties,envStatus,spaces,createSpace}
})(globalThis)
