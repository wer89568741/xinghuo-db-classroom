// 第 24 课 · 四表操作手册（XiangNong_Lab 及独立实验空间）共用规则：网页、离线推演与本机 SQL Server 共享校验。
;(function (g) {
'use strict'
const models = {FULL:'完整', SIMPLE:'简单', BULK_LOGGED:'大容量日志'}
const kinds = {D:'完整', I:'差异', L:'事务日志'}
const suffixes = ['','_Full','_Diff','_Time']
const PROTECTED_LEGACY_DBS = Object.freeze([
  'XiangNong_Lab',
  'XiangNong_Lab_Full',
  'XiangNong_Lab_Diff',
  'XiangNong_Lab_Time',
  'XN24_01'
])
const REASONS = Object.freeze({
  protectedReadOnly:'当前是已有实验数据库，已进入只读保护，禁止更改。',
  noActiveDb:'本次实验尚未创建独立数据库。',
  backupSourceOnly:'仅允许对本轮原练习库执行备份。',
  needInitBeforeBackup:'请先在原练习库完成建表与初始化，再执行备份。',
  simpleNoLog:'当前为简单恢复模式，不支持事务日志备份。',
  modelLockedAfterBackup:'首次备份后已建立日志链，为保护日志链已锁定恢复模式。',
  targetExists:'已有同名目标数据库，请使用新的实验环境。',
  unverifiedChain:'该备份文件存在，但尚未验证恢复链。',
  fileMissing:'找不到该备份文件（文件已缺失或被移走，无法用于还原）。',
  permissionDenied:'当前账号缺少备份目录读取权限，请检查目录权限。',
  realFileReadOnly:'真实备份文件已进入只读保护，不能在此删除、重命名或移动。',
  schemaMismatch:'该数据库结构与四表练习手册不匹配，已禁止执行本课脚本。',
  foreignDb:'该数据库不属于本课实验范围，仅可保留原状。'
})
const HISTORY_STATE_LABELS = Object.freeze({
  current_round:'本轮新建备份',
  prior_round:'先前轮次备份',
  native_ssms:'原生 SSMS 已有备份',
  history_without_file:'仅有历史（文件已缺失）',
  file_without_complete_history:'仅有磁盘文件（历史不完整）',
  chain_verified:'已通过恢复链校验'
})
const fields = {
  Product:['ProductID','ProductName','Price','Stock'],
  Customer:['CustomerID','Name','Phone','City'],
  Orders:['OrderID','CustomerID','OrderTime','Status'],
  OrderItem:['OrderID','ProductID','Quantity','UnitPrice'],
  vw_DeliveryLookup:['订单号','状态','城市','脱敏电话']
}
const tables = ['Product','Customer','Orders','OrderItem']
const products = [
  ['P1','黔阳冰糖橙',59,40],
  ['P2','湘西猕猴桃',39,60],
  ['P3','安化黑茶',88,20],
  ['P4','宁乡花猪肉',68,35]
]
const clients = {C1:'张三', C2:'李四', C3:'王五'}
const business = [
  ['O24048','C1','2026-12-14 09:00:00','已完成',[['P1',2,59],['P2',1,39]]],
  ['O24049','C2','2026-12-14 10:30:00','已完成',[['P3',1,88]]],
  ['O24050','C3','2026-12-14 15:20:00','已发货',[['P4',2,68]]],
  ['O24051','C2','','待发货',[['P1',2,59],['P3',1,88]]],
  ['O24052','C3','','待发货',[['P2',3,39],['P4',1,68]]]
]
const assert=(cond,msg)=>{if(!cond) throw Error(msg)}
const group=(columns,rows)=>({columns,rows})
const objects=(rs)=>rs ? rs.rows.map(r=>Object.fromEntries(rs.columns.map((c,i)=>[c,r[i]]))):[]
const find=(sets,col)=>sets?.find(s=>s.columns.includes(col))
const listing=(sets,col)=>objects(find(sets,col))
const isProtectedLegacyDb=name=>typeof name==='string'&&PROTECTED_LEGACY_DBS.some(x=>x.toLowerCase()===name.toLowerCase())
const hasFourTables=db=>!!(db&&(db.schemaMatch?.matched===true||db.round==='StudentLab_v1'||(Array.isArray(db.tables)&&tables.every(t=>db.tables.includes(t)))))
function isReadVerified(db){
  if(!db||db.state!=='ONLINE')return false
  if(typeof db.readAllowed==='boolean')return db.readAllowed
  if(db.ownership==='schema_mismatch'||db.ownership==='foreign')return false
  return hasFourTables(db)
}
function isWriteAllowed(db){
  if(!db)return false
  if(typeof db.writeAllowed==='boolean')return db.writeAllowed
  if(db.isProtectedLegacy||db.ownership==='protected_five'||db.ownership==='legacy_verified_lab'||db.ownership==='schema_mismatch'||db.ownership==='foreign')return false
  return db.owned===true
}
function adaptScript(sql,root){
  if(!root||root==='XiangNong_Lab')return String(sql)
  return String(sql).replaceAll('XiangNong_Lab',root)
}
function buildCapabilities(meta,db){
  const root=meta?.root||'XiangNong_Lab'
  const online=db?.state==='ONLINE'
  const isSource=db?.name===root
  const readOk=isReadVerified(db)
  const writeOk=isWriteAllowed(db)
  const hasInit=hasFourTables(db)
  const hasHistory=(meta?.history||[]).some(h=>(!h.databaseName||h.databaseName===root)&&h.historyState!=='file_without_complete_history')
  const make=(allowed,reason='')=>({allowed:!!allowed,reason:allowed?'':reason})
  const notOnline='该数据库当前为 '+(db?.state||'未知')+' 状态，暂不可访问。'
  const readReason=!online?notOnline:db?.ownership==='schema_mismatch'?REASONS.schemaMismatch:db?.ownership==='foreign'?REASONS.foreignDb:REASONS.needInitBeforeBackup
  const writeReason=!writeOk?(db?.isProtectedLegacy||db?.ownership==='protected_five'||db?.ownership==='legacy_verified_lab'?REASONS.protectedReadOnly:REASONS.noActiveDb):''
  const caps={
    expand:make(online,notOnline),
    selectReadOnly:make(readOk,readReason),
    compareScripts:make(readOk,readReason),
    properties:make(!!db,'未找到该数据库。'),
    backupHistory:make(!!db,'未找到该数据库。'),
    backup:make(
      online&&isSource&&writeOk&&hasInit,
      !online?notOnline:!writeOk?writeReason:!isSource?REASONS.backupSourceOnly:REASONS.needInitBeforeBackup
    ),
    restoreTo:make(
      !isSource&&writeOk&&(!db||db.state==='RESTORING'),
      isSource?REASONS.targetExists:!writeOk?writeReason:REASONS.targetExists
    ),
    writeScripts:make(
      online&&isSource&&writeOk,
      !online?notOnline:!writeOk?writeReason:REASONS.backupSourceOnly
    ),
    changeRecoveryModel:make(
      online&&isSource&&writeOk&&!hasHistory,
      !online?notOnline:!writeOk?writeReason:!isSource?REASONS.backupSourceOnly:REASONS.modelLockedAfterBackup
    ),
    createDatabase:make(false,REASONS.targetExists)
  }
  const disabledReasons={}
  for(const [k,v] of Object.entries(caps))if(!v.allowed&&v.reason)disabledReasons[k]=v.reason
  return {capabilities:caps,disabledReasons}
}
function token(n=6) {
  return Array.from(crypto.getRandomValues(new Uint8Array(Math.ceil(n/2))),b=>b.toString(16).padStart(2,'0')).join('').slice(0,n).toUpperCase()
}
function clock(t=new Date(),ms=false) {
  return new Date(t.getTime()-t.getTimezoneOffset()*60000).toISOString().slice(0,ms?23:19).replace('T',' ')
}
const dbAt=(meta,name)=>meta.databases.find(d=>d.name===name)
const backupAt=(meta,id)=>meta.history.find(h=>h.id===String(id))
function requireOnline(meta,name) {
  assert(name!=='master','当前选中 master。请在查询窗口左上角切换到原练习库 '+meta.root+'，再执行脚本。')
  const d=dbAt(meta,name)
  assert(d, '找不到数据库 '+name+'。请先新建或完成还原并刷新对象资源管理器。')
  assert(d.state==='ONLINE',name+' 当前为 '+d.state+'，不能查询。请检查还原顺序并完成 RECOVERY。')
  return d
}
function batches(sql) {
  let quote='',depth=0, start=1, raw=[],visible=[],out=[]
  const flush=()=>{
    const key=visible.join('\n').split('\n').map(s=>s.trimEnd()).filter(s=>s.trim()).join('\n').trim()
    if(key) out.push({sql:raw.join('\n'),key,start})
    raw=[];visible=[]
  }
  const lines=String(sql).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').split('\n')
  lines.forEach((line,n)=>{
    const outside=!quote&&!depth
    let code=''
    for(let i=0;i<line.length;i++){
      const c=line[i], pair=line.slice(i,i+2)
      if(depth) {
        if(pair==='/*'){depth++;i++}
        else if(pair==='*/'){depth--;i++;code+=' '}
      }else if(quote) {
        code+=c
        if(c===quote){if(line[i+1]===quote){code+=quote;i++}else quote=''}
      }else if(pair==='--') break
      else if(pair==='/*'){depth++;i++;code+=' '}
      else {code+=c; if(c==="'"||c==='"'||c==='[')quote=c==='['?']':c}
    }
    if(outside&&!quote&&!depth&&/^\s*GO(?:\s+\d+)?\s*$/i.test(code)){
      assert(!/\d/.test(code),'本课不执行 GO 重复计数，请一次运行一份脚本。')
      flush();start=n+2
    }else {raw.push(line);visible.push(code)}
  })
  assert(!quote&&!depth,'存在未闭合的字符串、标识符或注释。')
  flush()
  return out
}
function sqlId(text, scripts, root='XiangNong_Lab') {
  const all=batches(text)
  assert(all.length,'请选择可执行的完整文件或一条只读查询。')
  for(const [id,{body}] of Object.entries(scripts)){
    const base=batches(body)
    if(base.length===all.length&&base.every((b,i)=>all[i].key===b.key))return {id,batches:base}
    if(root&&root!=='XiangNong_Lab'){
      const adapted=batches(adaptScript(body,root))
      if(adapted.length===all.length&&adapted.every((b,i)=>all[i].key===b.key))return {id,batches:adapted}
    }
  }
  assert(all.length===1,'只支持完整课内脚本（00–08）或一条只读 SELECT 查询，未提交任何批次。')
  return {id:'read',read:readOnly(all[0].key)}
}
function readOnly(key) {
  const bad='可打开 00–08 原文件整页执行，或用 SELECT 查询四张练习表。自定义写入和残缺脚本不执行。'
  if(/^SELECT\s+DB_NAME\s*\(\s*\)\s*;?$/i.test(key))return {sql:'SELECT DB_NAME() AS 当前数据库;',info:true}
  if(/^SELECT\s+(?:GETDATE\s*\(\s*\)|CONVERT\s*\(\s*varchar\s*\(\s*19\s*\)\s*,\s*GETDATE\s*\(\s*\)\s*,\s*120\s*\)(?:\s+AS\s+[\w\u4e00-\u9fff]+)?)\s*;?$/i.test(key))
    return {sql:'SELECT CONVERT(varchar(19),GETDATE(),120) AS 恢复时刻;',time:true}
  const match=/^SELECT\s+(?:TOP\s*(?:\((\d{1,4})\)|(\d{1,4}))\s+)?(\*|(?:COUNT\s*\(\s*\*\s*\)|SUM\s*\(\s*(?:Stock|Quantity)\s*\))|[\w\u4e00-\u9fff\[\]]+(?:\s*,\s*[\w\u4e00-\u9fff\[\]]+)*)\s+FROM\s+(?:(?:dbo|\[dbo\])\s*\.\s*)?(\[?\w+\]?)(?:\s+WHERE\s+(\[?\w+\]?)\s*=\s*(?:N?'([A-Za-z0-9_\u4e00-\u9fff]{1,32})'|(\d{1,8})))?(?:\s+ORDER\s+BY\s+(\[?\w+\]?)(?:\s+(ASC|DESC))?)?\s*;?$/i.exec(key)
  assert(match,bad)
  const [,top,top2,data,from,where,val,num,order,dir]=match
  const lookup=(list,name)=>{
    const col=list.find(x=>[x.toLowerCase(),'['+x.toLowerCase()+']'].includes(name.toLowerCase()))
    assert(col,bad);return col
  }
  const table=lookup(Object.keys(fields),from)
  const get=name=>lookup(fields[table],name)
  const agg=/^(COUNT|SUM)\s*\(\s*(\w+|\*)\s*\)$/i.exec(data)
  const columns=agg?[]:data==='*'?fields[table]:data.split(',').map(k=>get(k.trim()))
  const sum=agg&&agg[2]!=='*'?get(agg[2]):null
  const filter=where?get(where):null, value=val??num, sort=order?get(order):null
  const limit=Math.min(1000,Number(top||top2||1000)),desc=dir?.toUpperCase()==='DESC'
  assert(!agg||!order,'聚合查询请移除 ORDER BY。')
  const colSql=agg?(sum?'SUM(['+sum+']) AS 合计':'COUNT(*) AS 行数'):columns.map(c=>'['+c+']').join(',')
  const sql=`SELECT TOP (${limit}) ${colSql} FROM dbo.[${table}]`+
    (filter?` WHERE [${filter}]=N'${value}'`:'')+(sort?` ORDER BY [${sort}] ${desc?'DESC':'ASC'}`:'')+';'
  return {table,columns,limit,filter,value,sort,desc,sql,agg:!!agg,sum}
}
const normPath=p=>String(p||'').replace(/\\{2,}/g,'\\')
function device(meta,kind,dir=meta.paths.backup[0]) {
  const root=meta.root
  const logNo=meta.history.filter(h=>h.type==='L'&&(!h.databaseName||h.databaseName===root)).length+1
  const baseDir=normPath(String(dir||'')+'\\')
  const preferred=kind==='D'?`${baseDir}${root}.bak`:kind==='I'?`${baseDir}${root}_diff.bak`:`${baseDir}${root}_Log${logNo}.trn`
  return normPath(preferred)
}
function targets(meta,target) {
  return [normPath(meta.paths.data+'\\'+target+'.mdf'),normPath(meta.paths.log+'\\'+target+'_log.ldf')]
}
function isClassroomFileName(leaf,root=''){
  if(typeof leaf!=='string'||!leaf)return false
  if(/^XH24_T[A-F0-9]+/i.test(leaf))return false
  if(root&&new RegExp('^'+root.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:[._-][A-Za-z0-9._\\-\\u4e00-\\u9fff]{1,64})?\\.(?:bak|trn)$','i').test(leaf))return true
  return /^(?:XiangNong_Lab(?:_(?:0[2-9]|[1-9]\d{1,3}))?|XN24_01|XN24_S[1-9]\d{0,3})(?:[._-][A-Za-z0-9._\-\u4e00-\u9fff]{1,64})?\.(?:bak|trn)$/i.test(leaf)
}
function isCurrentRunFile(entry,ctx={}){
  if(!entry||typeof entry!=='object')return false
  const expId=ctx.experimentId?String(ctx.experimentId):''
  const spaceId=ctx.spaceId?String(ctx.spaceId):''
  if(expId&&entry.experimentId){
    return String(entry.experimentId)===expId
  }
  if(typeof entry.isCurrentRun==='boolean')return entry.isCurrentRun
  if(entry.runScope==='current_run')return true
  if(entry.runScope==='historical')return false
  if(entry.historyState==='current_round')return true
  if(entry.historyState==='prior_round'||entry.historyState==='native_ssms'||entry.historyState==='file_without_complete_history')return false
  if(spaceId&&entry.spaceId&&spaceId!=='default')return String(entry.spaceId)===spaceId
  return false
}
function filterFilesByScope(files,opts={}){
  const scope=opts.scope==='all'?'all':'current_run'
  const experimentId=opts.experimentId?String(opts.experimentId):''
  const spaceId=opts.spaceId?String(opts.spaceId):''
  const list=Array.isArray(files)?files:[]
  const annotated=list.map(f=>{
    const cur=isCurrentRunFile(f,{experimentId,spaceId})
    return {
      ...f,
      isCurrentRun:cur,
      runScope:cur?'current_run':'historical'
    }
  })
  const currentItems=annotated.filter(f=>f.isCurrentRun)
  const historicalItems=annotated.filter(f=>!f.isCurrentRun)
  const items=scope==='all'?annotated:currentItems
  return {
    scope,
    filteredToCurrentRun:scope==='current_run',
    currentRunCount:currentItems.length,
    historicalCount:historicalItems.length,
    totalCount:annotated.length,
    items,
    experimentId,
    spaceId
  }
}
// 只接受服务给出的授权目录与本课单层文件名。任何页面传入的地址都不能扩大范围。
function courseFile(meta,path,kind) {
  if(typeof path!=='string'||!Object.hasOwn(kinds,kind))return false
  const leaf=path.slice(path.lastIndexOf('\\')+1)
  const ext=kind==='L'?'\\.trn':'\\.bak'
  const dirs=[...(meta.paths?.backup||[]),...((meta.mounts||[]).map(m=>m.path))]
  const inDir=dirs.some(p=>p&&p+leaf===path)
  if(!inDir)return false
  return new RegExp('^'+meta.root.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:[._-][A-Za-z0-9._\\-\\u4e00-\\u9fff]{1,64})?'+ext+'$','i').test(leaf)
}
const diskEntry=(m,file)=>m.disk?.find(x=>x.file===file||x.id===file)
function available(meta,h){
  assert(h&&courseFile(meta,h.file,h.type),'备份不在获准的本轮课堂目录中。')
  const file=diskEntry(meta,h.file)
  if(file?.status==='permission_denied')assert(false,file.error||REASONS.permissionDenied)
  if(file?.status==='missing'||file?.status==='moved')assert(false,file.error||REASONS.fileMissing)
  assert(file&&!file.error&&file.bytes>0,file?.error||REASONS.fileMissing)
  return file
}
function fileCheck(meta,r){
  const dirs=[...(meta.paths?.backup||[]),...((meta.mounts||[]).map(m=>m.path))]
  const dir=dirs.find(p=>typeof r.file==='string'&&p&&r.file.startsWith(p))
  assert(dir,'仅使用本实例已核对的备份目录。')
  assert(courseFile(meta,r.file,r.kind),'文件名请以 '+meta.root+' 开头，日志用 .trn，完整/差异用 .bak。')
  const same=p=>typeof p==='string'&&p.toLowerCase()===r.file.toLowerCase()
  const isSim=meta.engineKey==='offline'||meta.mode==='simulation'
  assert(!meta.history.some(h=>(!isSim||h.isCurrentRun!==false)&&same(h.file))&&!meta.existingFiles?.some(same)&&!meta.disk?.some(f=>(!isSim||f.isCurrentRun!==false)&&same(f.file)&&f.status!=='missing'&&f.status!=='moved'),
    '同名文件已存在或有备份记录。保留原文件，请删除目标行，添加未使用的新文件名。')
}
const decimal=s=>/^\d+$/.test(String(s)) ? BigInt(s) : -1n
function sameBase(d,i){
  return !!(d&&i&&d.type==='D'&&!d.copy&&i.type==='I'&&d.guid&&i.baseGuid&&d.guid===i.baseGuid&&
    decimal(d.checkpoint)>0n&&decimal(i.base)===decimal(d.checkpoint)&&decimal(i.diffBase)===decimal(d.checkpoint))
}
function plan(meta,ids,point='',prefix=[]) {
  assert(Array.isArray(ids)&&ids.length<=40&&Array.isArray(prefix),'还原计划不可用。')
  const seq=[...prefix,...ids].map(id=>backupAt(meta,id))
  assert(seq.length&&seq.every(Boolean),'请选择本轮还原所需的备份集。')
  const first=seq[0]
  assert(first.type==='D','不能单独还原差异或日志到新库。请先选完整基线（常见消息 3118）。')
  let next=decimal(first.last),log=false,diff=false
  for(const [i,h] of seq.entries()){
    assert(!h.damaged && h.fork===first.fork && h.family===first.family,'备份集不可用或不在同一恢复分支。')
    if(!i) continue
    if(h.type==='I'){
      assert(!log&&!diff,'请先还原匹配的差异，再接事务日志。差异不必逐份累加。')
      assert(sameBase(first,h),'差异基线不符。检查完整 CheckpointLSN 和差异 DatabaseBackupLSN、DifferentialBaseGUID。')
      diff=true
    }else{
      assert(h.type==='L','完整备份只能选作本次序列起点。')
      assert(decimal(h.first)<=next,'日志链缺口。此日志的起点太晚（4305），请补上中间日志。')
      assert(decimal(h.last)>next,'日志太早（4326），不能靠这份日志联机。')
      log=true
    }
    next=decimal(h.last)
  }
  if(point){
    assert(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(point),'请输入完整的日期与 24 小时制时间，如 2026-12-15 10:29:15。')
    if(meta.before)assert(point<meta.before,'所选时间不早于事故改价时间，请填入 05 记录的正常时间。')
    assert(log&&seq.at(-1).finish>=point,'所选日志还未覆盖该时间。请先完成日志二并核对目标日期时间。')
    assert(seq.filter(h=>h.type!=='L').every(h=>h.finish<point),'所选完整/差异备份比目标时刻晚，请改选更早的基线。')
    const covering=seq.find(h=>h.type==='L'&&h.finish>=point)
    assert(!covering?.bulk,'含最小日志记录变更的日志段不能在段内做时点还原（4327）。')
    assert(covering===seq.at(-1),'目标时刻后还有多余日志，请取消勾选。')
  }
  return {seq,log,diff}
}
function recommend(meta,target,point='',pool=meta.history){
  const valid=pool.filter(h=>h.fileStatus!=='missing'&&h.fileStatus!=='moved'&&h.fileStatus!=='permission_denied'&&h.historyState!=='file_without_complete_history')
  const base=valid.filter(h=>h.type==='D'&&!h.copy&&(!point||h.finish<point)).at(-1)
  if(!base)return []
  const seq=[base], dest=target.slice(meta.root.length)
  if(dest!=='_Full'){
    const inc=valid.filter(h=>sameBase(base,h)&&(!point||h.finish<point)).at(-1)
    if(inc)seq.push(inc)
    if(dest==='_Time'||point){
      for(const h of valid.filter(h=>h.type==='L'&&!h.copy)){
        if(decimal(h.last)<=decimal(seq.at(-1).last))continue
        seq.push(h);if(point&&h.finish>=point)break
      }
    }
  }
  const applied=dbAt(meta,target)?.applied||[]
  return seq.map(h=>h.id).filter(id=>!applied.includes(id))
}
function validate(meta,r,scripts) {
  const base=meta.root
  assert(r&&typeof r.op==='string','缺少操作。')
  if(r.op==='create'){
    assert(!suffixes.some(s=>dbAt(meta,base+s)),REASONS.targetExists)
    assert(meta.checked===true,'请先成功执行 00-检查环境.sql，再新建课堂库。')
    assert(r.target===base&&!dbAt(meta,base),REASONS.targetExists)
    assert(Object.hasOwn(models,r.model),'恢复模式未选。')
    return {}
  }
  if(r.op==='exec'){
    assert(typeof r.text==='string'&&r.text.length<=48000,'编辑区内容过长或为空。')
    const out=sqlId(r.text,scripts,base)
    if(r.db!=='master')requireOnline(meta,r.db)
    if(['01','02','05','06','08'].includes(out.id)){
      const src=requireOnline(meta,base)
      assert(isWriteAllowed(src),REASONS.protectedReadOnly)
    }
    if(out.id==='03'){
      for(const s of suffixes.slice(0,2)){
        const d=requireOnline(meta,base+s)
        assert(isReadVerified(d),d.name+' 未通过四表结构核验，不能执行对比脚本。')
      }
      return out
    }
    if(out.id==='04'){
      for(const s of suffixes.slice(0,3)){
        const d=requireOnline(meta,base+s)
        assert(isReadVerified(d),d.name+' 未通过四表结构核验，不能执行对比脚本。')
      }
      return out
    }
    if(out.id==='07'){
      for(const s of suffixes){
        const d=requireOnline(meta,base+s)
        assert(isReadVerified(d),d.name+' 未通过四表结构核验，不能执行对比脚本。')
      }
      return out
    }
    if(out.id!=='00'&&!out.read?.info&&!out.read?.time){
      const db=requireOnline(meta,r.db)
      if(out.id==='read'){
        assert(isReadVerified(db),db.ownership==='schema_mismatch'?REASONS.schemaMismatch:db.ownership==='foreign'?REASONS.foreignDb:'请先在原库 '+base+' 执行 01-建表与初始化.sql。')
      }else{
        assert(db.name===base,'请在左上角数据库下拉框选中原库 '+base+'。')
        assert(out.id==='01'||hasFourTables(db),'请先在原库 '+base+' 执行 01-建表与初始化.sql。')
      }
    }
    if(out.id==='01'){
      const db=requireOnline(meta,base)
      assert(!db.tables?.length,'只在新建的空库运行一次，已有表时请停止。')
      assert(db.model==='FULL','请先在数据库属性的“选项”页将恢复模式设为完整（FULL）。')
    }
    return out
  }
  const db=requireOnline(meta,base)
  assert(isWriteAllowed(db),REASONS.protectedReadOnly)
  if(r.op==='model'){
    assert(r.db===base&&Object.hasOwn(models,r.model),REASONS.backupSourceOnly)
    const activeHistory=meta.history.filter(h=>(!h.databaseName||h.databaseName===base)&&h.historyState!=='file_without_complete_history')
    assert(!activeHistory.length,REASONS.modelLockedAfterBackup)
    return {}
  }
  assert(hasFourTables(db),REASONS.needInitBeforeBackup)
  if(r.op==='backup'){
    assert(r.db===base&&Object.hasOwn(kinds,r.kind),REASONS.backupSourceOnly)
    assert(!r.tail&&!r.replace,'本课保持原库在线，请勿覆盖介质或备份尾日志使原库离线。')
    assert(r.kind!=='I'||!r.copy,'差异备份不可选“仅复制”。')
    assert(r.kind!=='L'||db.model!=='SIMPLE',REASONS.simpleNoLog)
    assert(r.kind==='D'||meta.history.some(b=>b.type==='D'&&!b.copy&&(!b.databaseName||b.databaseName===base)),'请先完成第一次常规完整备份，再做差异或日志备份。')
    assert(typeof r.label==='string'&&/^[A-Za-z0-9 ._\-\u4e00-\u9fff]{1,64}$/.test(r.label),'备份集名称限 1–64 个字符。')
    assert(['default','compress','plain'].includes(r.compression),'请选择压缩方式。')
    fileCheck(meta,r)
    return {}
  }
  assert(r.op==='restore','网页不支持该操作。')
  const slot=suffixes.findIndex(s=>base+s===r.target)
  assert(slot>0,'目标须为 '+base+'_Full、'+base+'_Diff 或 '+base+'_Time，绝不覆盖原库。')
  assert(!r.tail&&!r.replace,'本课还原到新库并保留原库在线，请取消“覆盖现有数据库”和“结尾日志备份”。')
  const current=dbAt(meta,r.target)
  if(current&&(current.isProtectedLegacy||current.ownership==='protected_five'||current.owned===false)){
    assert(false,REASONS.targetExists)
  }
  assert(!current||current.state==='RESTORING'&&current.applied?.length,'目标库已联机，不能继续前滚（3117）。')
  assert(!current||isWriteAllowed(current),REASONS.protectedReadOnly)
  assert(Array.isArray(r.ids)&&r.ids.length&&new Set(r.ids).size===r.ids.length&&typeof r.recover==='boolean','请选择备份集及恢复状态。')
  const names=targets(meta,r.target)
  assert(r.relocate&&r.files?.length===2&&names.every((n,i)=>n===r.files[i]),'请核对“文件”页的“还原为”列，确保 .mdf 与 .ldf 都指向新库名。')
  if(r.source==='device')assert(Array.isArray(r.devices)&&r.ids.every(id=>r.devices.includes(backupAt(meta,id)?.file)),'所选设备未包含勾选的备份集。')
  else assert(r.source==='history','请选择备份来源。')
  const result=plan(meta,r.ids,r.point,current?.applied||[])
  for(const id of r.ids)available(meta,backupAt(meta,id))
  // 课堂要求前两份副本从文件设备选择，时间点副本从本库备份历史生成。
  if(slot===3){
    assert(r.source==='history','时间点恢复请在“源”选择数据库，选本轮原库后打开时间线。')
    assert(r.recover,'本课 _Time 由完整、差异和连续日志一次另库还原，最后须选择 RECOVERY。')
    const logs=result.seq.filter(h=>h.type==='L')
    // SQL Server can finish the first log exactly at the differential's LastLSN.
    // recommend() then correctly omits it. Require proof of that boundary, not a gap.
    const inc=result.seq.find(h=>h.type==='I')
    const covered=inc&&logs.length===1&&logs[0].first===inc.last&&meta.history.some(h=>
      h.type==='L'&&h.source==='msdb'&&h.isCurrentRun&&!h.copy&&!h.damaged&&
      h.databaseName===base&&h.family===inc.family&&h.fork===inc.fork&&
      h.last===inc.last&&decimal(h.first)>0n&&decimal(h.first)<decimal(h.last)&&h.finish<r.point)
    assert(result.diff&&(logs.length>=2||covered),'请按本轮时间线核对完整、差异和连续日志。仅当首段已由差异备份覆盖时才可省略。')
  }else{
    assert(r.source==='device','请用“设备 → … → 添加”定位本轮备份文件，再逐层确定。')
    assert(r.ids.length===1,'本课分两次还原。每次选择一份设备文件和一个备份集。')
    if(slot===1)assert(r.recover,'_Full 用于两库回查，请选 RESTORE WITH RECOVERY。')
    if(slot===2&&current)assert(r.recover,'_Diff 补差异这一步请用 RESTORE WITH RECOVERY 使副本联机。')
  }
  assert(slot===3||!result.log,'日志时间点还原请使用目标库 '+base+'_Time。')
  assert(slot!==1||!result.diff,base+'_Full 只用于验证完整备份，请仅勾选完整备份。')
  if(r.recover){
    if(slot===2)assert(result.diff,base+'_Diff 还需应用差异备份。若分两次还原，第一步请选 RESTORE WITH NORECOVERY。')
    if(slot===3)assert(meta.safe&&r.point===meta.safe&&result.log,base+'_Time 请在“时间线…”中指定 05 记录的正常时间并接续日志。')
  }
  return {...result,current,slot}
}
g.X24={
  models,kinds,fields,tables,suffixes,products,clients,business,
  PROTECTED_LEGACY_DBS,REASONS,HISTORY_STATE_LABELS,
  isProtectedLegacyDb,hasFourTables,isReadVerified,isWriteAllowed,adaptScript,buildCapabilities,isClassroomFileName,
  isCurrentRunFile,filterFilesByScope,
  assert,group,objects,find,listing,token,clock,dbAt,backupAt,requireOnline,batches,sqlId,readOnly,
  device,targets,courseFile,diskEntry,available,fileCheck,sameBase,plan,recommend,validate
}
})(globalThis)
