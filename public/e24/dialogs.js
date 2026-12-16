;(function(g){
'use strict'
const U=g.UI24,C=g.X24,T=g.Studio24,F=g.Explorer24,P=g.Platform24
const {S,R,$,$$,esc,btn,opts,mapOpts,icon,prettySize,grid,tag,toast}=U
const title={create:'新建数据库',props:'数据库属性',backup:'备份数据库',restore:'还原数据库',history:'备份历史记录',load:'打开文件',incident:'执行改价演练',trace:'本轮操作记录'}
const HISTORY_STATES={
  current_round:'本次实验新建备份',
  prior_round:'历史实验备份',
  native_ssms:'原生 SSMS 已有备份',
  history_without_file:'仅有历史（文件已缺失）',
  file_without_complete_history:'磁盘文件（待核验历史）',
  chain_verified:'已通过恢复链校验'
}
const CHAIN_LABELS={
  chain_verified:'已通过恢复链校验',
  unverified:'尚未验证恢复链',
  chain_broken:'恢复链校验未通过',
  missing_file:'备份文件已缺失'
}
const FILE_STATUS_LABELS={
  ok:'正常',
  missing:'文件缺失',
  moved:'文件已移走',
  permission_denied:'权限不足',
  history_incomplete:'待核验'
}
const field=(label,body)=>`<div class="field"><span>${label}</span><div>${body}</div></div>`
const box=(name,label,value,disabled=false,reason='')=>`<label class="check" ${disabled&&reason?'title="'+esc(reason)+'"':''}><input type="checkbox" data-w="${name}" ${value?'checked':''} ${disabled?'disabled':''}><span>${label}${disabled&&reason?`<small class="inline-reason">（${esc(reason)}）</small>`:''}</span></label>`
const radio=(name,label,value,current,disabled=false,reason='')=>`<label class="check" ${disabled&&reason?'title="'+esc(reason)+'"':''}><input type="radio" data-w="${name}" name="${name}" value="${value}" ${current===value?'checked':''} ${disabled?'disabled':''}><span>${label}${disabled&&reason?`<small class="inline-reason">（${esc(reason)}）</small>`:''}</span></label>`
const choice=(key,values,value,label,disabled=false,reason='')=>`<select data-w="${key}" aria-label="${label}" ${disabled?'disabled':''} ${disabled&&reason?'title="'+esc(reason)+'"':''}>${opts(values,value)}</select>`
const input=(key,val,label,ext='')=>`<input data-w="${key}" aria-label="${label}" value="${esc(val)}" ${ext}>`
const set=(label,body)=>`<fieldset><legend>${label}</legend>${body}</fieldset>`
const winBtn=(a,title,v='',disabled=false,primary=false,reason='')=>btn(a,title,v,'win-btn'+(primary?' primary':''),(disabled?'disabled':'')+(disabled&&reason?' title="'+esc(reason)+'"':''))
const textVal=(text)=>`<div class="readonly" title="${esc(text)}"><bdi>${esc(text)}</bdi></div>`
const note=text=>`<div class="win-note">${text}</div>`
const pages={
  create:{general:'常规',options:'选项'},
  props:{general:'常规',files:'文件',options:'选项',security:'权限'},
  backup:{general:'常规',media:'介质选项',options:'备份选项'},
  restore:{general:'常规',files:'文件',options:'选项'}
}

function fmtBytes(n){
  return Number.isFinite(n)?`${prettySize(n)}（${n.toLocaleString('zh-CN')} 字节）`:'—'
}
function samePath(a,b){
  return typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase()
}
function isProtectedTarget(target){
  if(!target)return false
  const existing=C.dbAt(S.meta,target)
  if(S.path==='C')return !!(existing&&T.isReadOnlyDb(existing))
  if(existing)return T.isReadOnlyDb(existing)
  if(S.meta.protectedDbsPresent?.some(n=>n.toLowerCase()===target.toLowerCase()))return true
  if(T.isProtectedName(target)){
    const isStandardSpace=String(S.meta.root||'').toLowerCase()==='xiangnong_lab'
    if(!isStandardSpace)return true
    const rootDb=C.dbAt(S.meta,S.meta.root)
    return rootDb?.ownership!=='active_round'
  }
  return false
}

function normalizeHistory(m){
  const list=[]
  const seenFiles=new Set()
  const rootDb=C.dbAt(m,m.root)
  for(const h of m.history||[]){
    if(h.file)seenFiles.add(h.file.toLowerCase())
    const disk=(m.disk||[]).find(f=>samePath(f.file,h.file))
    const diskBytes=Number.isFinite(h.diskBytes)?h.diskBytes:Number.isFinite(disk?.bytes)?disk.bytes:null
    const fileStatus=h.fileStatus||disk?.status||(disk?.error?'missing':Number.isFinite(diskBytes)?'ok':'missing')
    const missing=fileStatus==='missing'||fileStatus==='moved'||fileStatus==='permission_denied'
    const historyState=h.historyState||(missing?'history_without_file':h.chainStatus==='chain_verified'?'chain_verified':rootDb&&T.isReadOnlyDb(rootDb)?'native_ssms':'current_round')
    const chainStatus=h.chainStatus||(missing?'missing_file':historyState==='chain_verified'?'chain_verified':'unverified')
    const chainReason=h.chainReason||(chainStatus==='chain_verified'?'已通过文件头与恢复链校验。':missing?'备份文件已缺失或被移走，无法用于还原。':'该备份文件存在，但尚未验证恢复链。')
    list.push({
      ...h,
      databaseName:h.databaseName||m.root,
      diskBytes,
      logicalSize:Number.isFinite(h.logicalSize)?h.logicalSize:null,
      fileStatus,
      historyState,
      historyStateLabel:h.historyStateLabel||HISTORY_STATES[historyState]||'已有备份记录',
      chainStatus,
      chainReason
    })
  }
  for(const f of m.disk||[]){
    if(!f.file||seenFiles.has(f.file.toLowerCase()))continue
    const missing=f.status==='missing'||f.status==='moved'||f.status==='permission_denied'
    const historyState=f.historyState||(missing?'history_without_file':'file_without_complete_history')
    const chainStatus=f.chainVerified?'chain_verified':missing?'missing_file':'unverified'
    list.push({
      id:'disk:'+f.name,
      type:f.backupType||(f.name?.toLowerCase().endsWith('.trn')?'L':''),
      copy:false,
      label:f.name,
      file:f.file,
      position:1,
      size:null,
      logicalSize:null,
      start:'',
      finish:f.modified||'',
      databaseName:f.databaseName||'',
      diskBytes:Number.isFinite(f.bytes)?f.bytes:null,
      fileStatus:f.status||'history_incomplete',
      historyState,
      historyStateLabel:HISTORY_STATES[historyState]||'仅有磁盘文件（历史不完整）',
      chainStatus,
      chainReason:f.error||(f.chainVerified?'已通过文件头与恢复链校验。':missing?'备份文件已缺失或被移走，无法用于还原。':'该备份文件存在，但尚未验证恢复链。'),
      source:'disk_header'
    })
  }
  return list
}

async function inspectBackupFiles(files,target='',point=''){
  if(S.path==='C'||!P.request){
    const res=await F.inspect(files)
    const sets=(res.history||S.meta.history||[]).filter(h=>!files?.length||files.some(f=>samePath(f,h.file)))
    return buildClientInspect(files,sets,target,point,res)
  }
  try{
    const data=await P.request('backup/inspect',{
      sid:S.sid,
      engineKey:S.meta.engineKey,
      spaceId:S.spaceId||S.meta.spaceId||'default',
      files,
      target:target||undefined,
      point:point||undefined
    })
    if(data&&Array.isArray(data.backupSets)){
      if(Array.isArray(data.files)&&data.files.length){
        const map=new Map((S.meta.disk||[]).map(x=>[x.file.toLowerCase(),x]))
        for(const f of data.files)map.set(f.file.toLowerCase(),f)
        S.meta.disk=[...map.values()]
      }
      return data
    }
  }catch(e){
    if(!/404|未找到|Not Found/i.test(e.message))throw e
  }
  const res=await F.inspect(files)
  const sets=(res.history||S.meta.history||[]).filter(h=>!files?.length||files.some(f=>samePath(f,h.file)))
  return buildClientInspect(files,sets,target,point,res)
}

function buildClientInspect(files,sets,target,point,res){
  const chainErrors=[],targetConflicts=[]
  const checked=res?.checked||sets.map(h=>h.id)
  for(const f of files||[]){
    const entry=(S.meta.disk||[]).find(x=>samePath(x.file,f))
    if(!entry||entry.status==='missing'||entry.status==='moved'||entry.error){
      chainErrors.push({code:'MISSING_FILE',message:entry?.error||'备份文件已缺失或被移走，无法用于还原。',file:f})
    }
  }
  if(sets.length){
    try{
      const existing=target?C.dbAt(S.meta,target):null
      C.plan(S.meta,sets.map(h=>h.id),point,existing?.applied||[])
    }catch(e){
      chainErrors.push({code:'CHAIN_ERROR',message:e.message})
    }
  }else if(files?.length){
    chainErrors.push({code:'UNVERIFIED',message:'该备份文件存在，但尚未验证恢复链。'})
  }
  if(target){
    if(isProtectedTarget(target)){
      targetConflicts.push({code:'PROTECTED_DB',message:`目标数据库“${target}”属于受保护的已有实验数据库，禁止覆盖或还原。请使用新的实验环境。`})
    }else{
      const existing=C.dbAt(S.meta,target)
      if(existing&&existing.state==='ONLINE'){
        targetConflicts.push({code:'TARGET_EXISTS',message:'目标数据库已经存在，请使用新的实验环境。'})
      }
    }
  }
  const chainValid=!chainErrors.length&&sets.length>0
  const chainStatus=chainErrors.some(x=>x.code==='MISSING_FILE')?'missing_file':chainValid?'chain_verified':'chain_broken'
  return {
    root:S.meta.root,
    engineKey:S.meta.engineKey,
    files:S.meta.disk||[],
    backupSets:sets.map(h=>({...h,chainStatus:chainValid?'chain_verified':chainStatus,historyState:chainValid?'chain_verified':(h.historyState||'current_round')})),
    fileList:[],
    chainValid,
    chainStatus,
    chainErrors,
    targetConflicts,
    checked
  }
}

function show(type,name='',page='general'){
  if(R.paused||R.menu||T.busy())return
  const m=S.meta,base=m.root,db=C.dbAt(m,name||base)
  const w={type,page,name:name||base}
  if(type==='create')Object.assign(w,{target:base,model:'FULL'})
  if(type==='props')w.model=db?.model
  if(type==='load')w.selected='00'
  if(type==='history')Object.assign(w,{filterState:'all',filterDb:name||'',verifyInfo:null})
  if(type==='backup'){
    const file=S.sql.lastDevice||C.device(m,'D')
    Object.assign(w,{kind:'D',name:base,verify:false,checksum:false,copy:false,tail:false,
      targets:[file],picked:0,compression:'default',label:base+'-完整 数据库 备份'})
  }
  if(type==='restore'){
    Object.assign(w,{source:'history',database:'',devices:[],checked:[],point:'',target:'',
      recover:'yes',relocate:true,tail:false,tailNorecovery:false,replace:false,ids:[],files:['',''],
      inspectResult:null})
    if(db?.state==='RESTORING'&&name){w.target=name;targetChanged(w)}
  }
  w.error=''
  R.dialog=w
  U.render()
}

function targetChanged(w){
  w.files=w.target?C.targets(S.meta,w.target):['','']
  w.relocate=true
  w.reviewed={}
  recommend(w)
}
function inPool(w){
  if(w.source==='history'){
    if(!w.database)return []
    const byDb=normalizeHistory(S.meta).filter(h=>!h.databaseName||h.databaseName.toLowerCase()===w.database.toLowerCase())
    return F.filterHistoryList?F.filterHistoryList(byDb).items:byDb
  }
  if(w.inspectResult?.backupSets?.length){
    return w.inspectResult.backupSets
  }
  return normalizeHistory(S.meta).filter(h=>w.devices.some(d=>samePath(d,h.file))&&w.checked.includes(h.id))
}
function recommend(w){
  const pool=inPool(w)
  if(w.source==='device'){
    const applied=C.dbAt(S.meta,w.target)?.applied||[]
    w.ids=pool.filter(h=>!applied.includes(h.id)&&h.fileStatus!=='missing'&&h.fileStatus!=='moved'&&h.fileStatus!=='permission_denied').map(h=>h.id)
  }else{
    w.ids=C.recommend(S.meta,w.target===S.meta.root?S.meta.root+'_Time':w.target,w.point,pool)
  }
}
function resetSource(w){
  w.point=''
  w.recover='yes'
  const pool=inPool(w)
  w.target=pool.length?S.meta.root:''
  targetChanged(w)
}

function modelDisabledReason(w){
  if(w.type!=='props')return ''
  const db=C.dbAt(S.meta,w.name)
  if(db?.disabledReasons?.changeRecoveryModel)return db.disabledReasons.changeRecoveryModel
  if(db?.capabilities?.changeRecoveryModel?.allowed===false&&db.capabilities.changeRecoveryModel.reason)return db.capabilities.changeRecoveryModel.reason
  if(T.isReadOnlyDb(db))return '当前是已有实验数据库，已进入只读保护。'
  if(w.name!==S.meta.root)return '仅允许修改本轮原练习库的恢复模式。'
  const hasOwnBackup=(S.meta.history||[]).some(h=>['current_round','chain_verified'].includes(h.historyState)||(!h.historyState&&(!h.databaseName||h.databaseName===S.meta.root)))
  if(hasOwnBackup)return '首次备份后已建立日志链，为保护日志链已锁定恢复模式。'
  return ''
}
function modelSelect(w){
  const reason=modelDisabledReason(w)
  return field('恢复模式',choice('model',Object.fromEntries(Object.entries(C.models).map(([k,v])=>[k,v+' ('+k+')'])),w.model,'恢复模式',!!reason,reason))+
    note(({SIMPLE:'简单模式不支持事务日志备份。',FULL:'完整模式建立数据备份基线后，按计划备份事务日志。',BULK_LOGGED:'可备份日志。含最小日志记录的大容量变更时，相关日志段不能停在段内。'})[w.model]||'')+
    (reason?`<div class="win-banner warn">${esc(reason)}</div>`:'')
}
function fileRows(db,files,edit){
  return `<div class="file-list">${['数据','日志'].map((label,i)=>`<div><strong>${label}文件</strong>　${esc(db.logical?.[i]||'')}
    <div class="flex">${edit?input('file'+i,files[i]||'','还原为'+label+'文件','class="file-field"'):textVal(files[i]||'')}${edit?winBtn('browse-restore','…',i):''}</div></div>`).join('')}</div>`
}
function ownershipLabel(db){
  if(!db)return '未创建'
  if(db.ownership==='active_round')return '本轮独立实验数据库（可读写）'
  if(db.ownership==='protected_five')return '受保护的已有实验数据库（只读保护）'
  if(db.ownership==='legacy_verified_lab')return '已有四表实验数据库（只读保护）'
  if(db.ownership==='schema_mismatch')return '结构不匹配数据库（不可用于课堂操作）'
  if(db.ownership==='foreign')return '非本课数据库（只读隔离）'
  return db.owned===false?'已有实验数据库（只读保护）':'本轮实验数据库'
}
function properties(w){
  const m=S.meta,db=C.dbAt(m,w.name)
  if(w.page==='options')return set('数据库选项',modelSelect(w)+field('兼容级别',textVal('本课保留实例默认值')))
  if(w.type==='create'){
    const createReason=T.disabledReason('create')
    return (createReason?`<div class="win-banner warn">${esc(createReason)}</div>`:'')+
      field('数据库名称',input('target',w.target,'数据库名称','maxlength="50" '+(createReason?'disabled':'')))+
      note('当前实验空间目标库名为　<b>'+esc(m.root)+'</b>（同名库已存在时绝不覆盖）。')+field('所有者',textVal('当前 Windows 登录'))+
      set('数据库文件',fileRows({logical:[m.root,m.root+'_log']},C.targets(m,m.root),false))+
      note('本课使用实例默认路径。数据库名或物理文件重名时立即停止。')
  }
  if(!db)return note('本次实验尚未创建独立数据库。')
  const ro=T.isReadOnlyDb(db)
  if(w.page==='files')return (ro?'<div class="win-banner info">当前是已有实验数据库，已进入只读保护。以下为物理文件路径只读视图。</div>':'')+
    set('数据库文件',fileRows(db,db.files||[],false))
  if(w.page==='security')return (ro?'<div class="win-banner info">当前是已有实验数据库，已进入只读保护。以下为权限只读视图。</div>':'')+
    set('用户与数据库角色',(db.members||[]).length?grid(['用户','所属数据库角色'],db.members.map(x=>[x.memberName,x.roleName])):note('当前没有课堂练习身份。'))+
    set('对象级显式权限',(db.grants||[]).length?grid(['授予对象','对象','权限','状态'],db.grants.map(x=>[x.grantee,x.obj,x.permission,x.state])):note('未查到客服角色、客服或对账用户直接获得的对象权限。角色成员资格仍需单独核对。'))+
    (db.name===m.root&&!ro&&S.path!=='A'?winBtn('open-script','打开 08 权限演示','08'):'')
  return (ro?'<div class="win-banner info">当前是已有实验数据库，已进入只读保护。可查看结构、属性、前 1000 行与备份历史；如需写入请开始新的独立实验。</div>':'')+
    set('数据库',field('名称',textVal(db.name))+field('状态',textVal(db.state==='ONLINE'?'联机 (ONLINE)':db.state))+field('恢复模式',textVal(C.models[db.model]||db.model))+field('归属与保护',textVal(ownershipLabel(db))))+
    set('四表核验与练习信息',field('四表结构核验',textVal(db.schemaMatch?.summary||(db.round?'四表结构已初始化':'待建表初始化')))+field('05 记录',textVal(db.safe||'无'))+field('06 事故后记录',textVal(db.before||'无')))
}

function targetList(files,picked,restore=false){
  const active=files[picked]
  const items=files.map((f,i)=>btn('device-pick',esc(f),i,'device-name '+(picked===i?'picked':''),`role="option" aria-selected="${picked===i}" title="${esc(f)}"`)).join('')
  return `<div class="target-box"><div class="device-list" role="listbox" aria-label="${restore?'备份媒体':'备份目标'}">${items}</div>
    <div>${winBtn('device-add','添加(D)…')}${winBtn('device-remove',restore?'移除(R)':'删除(R)','',!active,false,!active?'请先在列表中选中一条路径。':'')}${winBtn('device-content','内容(C)','',!active,false,!active?'请先在列表中选中一条路径。':'')}</div></div>`
}
function backupView(w){
  const d=C.dbAt(S.meta,w.name||S.meta.root)
  const bkReason=T.disabledReason('backup',w.name||S.meta.root)
  const banner=bkReason?`<div class="win-banner warn">${esc(bkReason)}</div>`:''
  if(!d)return banner+note('本次实验尚未创建独立数据库，暂时无法配置备份。')
  if(w.page==='media')return banner+set('覆盖介质',radio('write','备份到现有介质集(A)','append','append')+
    '<div class="media-indent">'+radio('writeSub','追加到现有备份集(P)','append','append')+
    radio('writeSub','覆盖所有现有备份集(O)','replace','append',true,'本课保留已有备份介质，不支持覆盖。')+'</div>'+
    radio('write','备份到新介质集并清除所有现有备份集的内容','new','append',true,'本课保留已有备份介质，不支持清除。'))+
    set('可靠性',box('verify','完成后验证备份(V)',w.verify)+box('checksum','写入介质前执行校验和(H)',w.checksum)+box('continue','出现校验和错误时继续',false,true,'演练要求遇到校验错误立即停止。'))+
    set('事务日志',radio('logaction','截断事务日志(G)','truncate',w.tail?'tail':'truncate',w.kind!=='L'||w.copy,w.kind!=='L'?'仅事务日志备份可选。':'仅复制备份不截断日志。')+
      radio('logaction','备份日志尾部，并使数据库处于还原状态(L)','tail',w.tail?'tail':'truncate',w.kind!=='L'||w.copy,w.kind!=='L'?'仅事务日志备份可选。':'仅复制备份不截断日志。')+
      (w.tail?note('该项会使源库不可用。请改用常规日志备份。'):''))+
    note('使用未占用的新文件名，保留已有介质。')
  if(w.page==='options')return banner+set('备份集',field('名称(N)',input('label',w.label,'备份集名称','maxlength="64"'))+
    field('说明(D)',textVal('第 24 课 · 本轮独立练习标记'))+
    field('备份集过期时间',textVal('默认值')))+
    set('压缩',field('设置备份压缩',choice('compression',{default:'使用默认服务器设置',compress:'压缩备份',plain:'不压缩备份'},w.compression,'压缩选项')))+
    set('加密',box('encrypt','加密备份',false,true,'本课不启用加密证书。'))+
    note('比较文件大小时同时记录压缩方式。小库中差异备份未必更小。')
  return banner+set('源',field('数据库(T)',choice('db',{[w.name]:w.name},w.name,'源数据库'))+
    field('恢复模式(M)',textVal(C.models[d.model]||d.model))+
    field('备份类型(K)',choice('kind',C.kinds,w.kind,'备份类型'))+
    box('copy','仅复制备份(Y)',w.copy,w.kind==='I','差异备份不支持仅复制选项。')+
    '<div class="component-label">备份组件</div>'+
    radio('component','数据库(B)','db','db',w.kind==='L','事务日志备份不按组件区分。')+
    '<div class="field"><span>'+radio('component','文件和文件组(G)','file','db',true,'本课按整库备份。')+'</span><div class="flex">'+textVal('')+winBtn('none','…','',true,'','本课按整库备份。')+'</div></div>')+
    set('目标',field('备份到(U)',choice('disk',{disk:'磁盘'},'disk','备份到'))+targetList(w.targets,w.picked))+
    note(w.copy?'仅复制的完整备份不建立新差异基线。':w.kind==='L'&&d.model==='SIMPLE'?'当前为简单恢复模式，不支持事务日志备份。':'删除只移除目标行，磁盘原件仍保留。')
}

function evaluateRestoreState(w){
  const m=S.meta,pool=inPool(w),selected=pool.filter(h=>w.ids.includes(h.id))
  const errors=[],conflicts=[],warnings=[]
  const rootDb=C.dbAt(m,m.root)
  const readOnlySpace=rootDb&&T.isReadOnlyDb(rootDb)
  const existingTarget=w.target?C.dbAt(m,w.target):null
  let planOk=false
  let planErr=''
  if(selected.length){
    try{C.plan(m,selected.map(h=>h.id),w.point||'',existingTarget?.applied||[]);planOk=true}
    catch(e){planErr=e?.message||''}
  }
  if(w.inspectResult?.chainErrors?.length){
    for(const e of w.inspectResult.chainErrors){
      if(planOk&&(e.code==='CHAIN_ERROR'||e.code==='CHAIN_INVALID'))continue
      if(!errors.includes(e.message))errors.push(e.message)
    }
  }
  if(planErr&&!errors.includes(planErr)){
    errors.push(planErr)
  }
  if(selected.length&&!(existingTarget?.state==='RESTORING'&&(existingTarget.applied||[]).length)){
    const hasFull=selected.some(h=>h.type==='D')
    if(!hasFull){
      const msg='所选备份集缺少基准完整备份，无法单独还原差异或事务日志备份。请先勾选或添加对应的完整备份文件。'
      if(!errors.includes(msg))errors.push(msg)
    }
  }
  if(w.inspectResult?.targetConflicts?.length&&(!w.target||(w.inspectResult.checkedTarget||'')===w.target)){
    for(const c of w.inspectResult.targetConflicts){
      if(!conflicts.includes(c.message))conflicts.push(c.message)
    }
  }
  if(w.target){
    if(isProtectedTarget(w.target)){
      const msg=`目标数据库“${w.target}”属于受保护的已有实验数据库，禁止覆盖或还原。请使用新的实验环境。`
      if(!conflicts.includes(msg))conflicts.push(msg)
    }else{
      const existing=C.dbAt(m,w.target)
      if(existing&&existing.state==='ONLINE'){
        const msg='目标数据库已经存在，请使用新的实验环境。'
        if(!conflicts.includes(msg))conflicts.push(msg)
      }else if(existing&&T.isReadOnlyDb(existing)){
        const msg='当前是已有实验数据库，已进入只读保护。'
        if(!conflicts.includes(msg))conflicts.push(msg)
      }
    }
  }
  if(w.replace){
    const msg='本课还原到新库并保留原库在线，禁止勾选“覆盖现有数据库 (WITH REPLACE)”。'
    if(!conflicts.includes(msg))conflicts.push(msg)
  }
  let hasMissingMsdb=false
  let hasUnverified=false
  for(const h of selected){
    if(h.fileStatus==='missing'||h.fileStatus==='moved'){
      const msg='备份文件已缺失或被移走，无法用于还原。'
      if(!errors.includes(msg))errors.push(msg)
    }else if(h.fileStatus==='permission_denied'){
      const msg='当前账号缺少备份目录读取权限，请检查目录权限。'
      if(!errors.includes(msg))errors.push(msg)
    }else{
      if(h.fileStatus==='history_incomplete'||h.historyState==='file_without_complete_history')hasMissingMsdb=true
      if(!planOk&&h.chainStatus==='chain_broken'){
        const msg=h.chainReason||'所选备份集恢复链校验未通过，请补充完整备份或重新选择。'
        if(!errors.includes(msg))errors.push(msg)
      }else if(!planOk&&h.chainStatus!=='chain_verified'){
        hasUnverified=true
      }
    }
  }
  if(hasMissingMsdb){
    warnings.push('所选备份文件缺少完整的 msdb 备份历史记录（这不代表文件已损坏），但尚未通过恢复链校验。建议点击“重新校验文件头”确认恢复链，核验通过前不可视为安全可还原。')
  }else if(hasUnverified&&selected.length&&S.path!=='C'){
    warnings.push('所选备份集尚未完成文件头与恢复链校验，核验通过前不可直接判定为安全可还原。')
  }
  let chainStatus=w.inspectResult?.chainStatus||'unverified'
  if(errors.length)chainStatus=errors.some(x=>x.includes('缺失')||x.includes('移走'))?'missing_file':'chain_broken'
  else if(selected.length&&((planOk&&!hasMissingMsdb)||selected.every(h=>h.chainStatus==='chain_verified')))chainStatus='chain_verified'
  else if(hasMissingMsdb||hasUnverified)chainStatus='unverified'
  return {selected,errors,conflicts,warnings,chainStatus,readOnlySpace}
}

function planRows(w){
  const applied=C.dbAt(S.meta,w.target)?.applied||[],pool=inPool(w)
  return `<div class="plan" data-scroll="plan"><table class="grid"><thead><tr><th>还原</th><th>位置</th><th>名称</th><th>类型</th><th>完成日期</th><th>备份集大小</th><th>实际磁盘大小</th><th>恢复链状态</th><th>文件</th></tr></thead><tbody>
    ${pool.map(h=>{
      const missing=h.fileStatus==='missing'||h.fileStatus==='moved'||h.fileStatus==='permission_denied'
      const diskBytes=Number.isFinite(h.diskBytes)?h.diskBytes:C.diskEntry(S.meta,h.file)?.bytes
      const chainCls=h.chainStatus==='chain_verified'?'ok':h.chainStatus==='chain_broken'||missing?'bad':'warn'
      const chainTxt=CHAIN_LABELS[h.chainStatus]||'尚未验证恢复链'
      return `<tr class="${w.ids.includes(h.id)?'included':''} ${missing?'row-missing':''}">
        <td>${applied.includes(h.id)?'已用':`<input type="checkbox" aria-label="选择备份 ${esc(h.id)}" data-id="${esc(h.id)}" data-w="set" ${w.ids.includes(h.id)?'checked':''} ${missing?'disabled title="备份文件已缺失或不可读，无法勾选。"':''}>`}</td>
        <td>${esc(h.position||1)}</td>
        <td>${esc(h.label||h.file?.split('\\').at(-1)||'')}</td>
        <td>${esc(C.kinds[h.type]||'未知')}${h.copy?' (仅复制)':''}</td>
        <td>${esc((h.finish||'').slice(0,19)||'—')}</td>
        <td>${Number.isFinite(h.size)?prettySize(h.size):'—'}</td>
        <td>${missing?'<span class="danger">缺失</span>':Number.isFinite(diskBytes)?prettySize(diskBytes):'—'}</td>
        <td><span class="badge badge-${chainCls}" title="${esc(h.chainReason||chainTxt)}">${esc(chainTxt)}</span></td>
        <td title="${esc(h.file)}">${esc(h.file)}</td></tr>`
    }).join('')}
    </tbody></table>${pool.length?'':note(w.source==='device'?'请点击上方“…” → “添加”选择真实备份文件，读取文件头与恢复链。':'请在上方选择源数据库，或切换“设备”选择真实备份文件。')}</div>`
}
function restoreTable(w,d){
  const list=w.inspectResult?.fileList
  const rowsData=[0,1].map(i=>({
    logical:list?.[i]?.logicalName||d?.logical?.[i]||(i?S.meta.root+'_log':S.meta.root),
    type:i?'日志':'数据',
    orig:list?.[i]?.physicalName||d?.files?.[i]||''
  }))
  return `<div class="move-table" data-scroll="move"><table class="grid"><colgroup><col><col><col><col></colgroup>
    <thead><tr><th>逻辑文件名</th><th>文件类型</th><th>原始文件名</th><th class="move-dest">还原为<span class="col-grip" role="separator" aria-label="调整还原为列宽" aria-orientation="vertical" tabindex="0" title="拖动调整列宽，双击自动适应"></span></th></tr></thead>
    <tbody>${rowsData.map((r,i)=>`<tr>
    <td>${esc(r.logical)}</td><td>${r.type}</td><td title="${esc(r.orig)}">${esc(r.orig.split('\\').at(-1)||'—')}</td>
    <td><div class="flex">${input('file'+i,w.files[i],'还原为'+r.type+'文件','class="file-field" maxlength="249" title="'+esc(w.files[i])+'"')}${winBtn('browse-restore','…',i,!w.target,false,!w.target?'请先在“常规”页填写目标数据库名称。':'')}</div></td></tr>`).join('')}</tbody></table></div>`
}
function restoreView(w){
  const m=S.meta,d=C.dbAt(m,m.root),found=C.dbAt(m,w.target)
  const check=evaluateRestoreState(w)
  const protectTarget=isProtectedTarget(w.target)
  const readOnlyBanner=check.readOnlySpace?'<div class="win-banner info">当前是已有实验数据库，已进入只读保护。可浏览真实备份文件并验证文件头与恢复链；如需执行真实还原，请先开始新的独立实验。</div>':''
  if(w.page==='files'){
    return readOnlyBanner+set('还原数据库文件为',box('relocate','将所有文件重新定位到文件夹',w.relocate)+
      field('数据文件文件夹',textVal(m.paths.data))+field('日志文件文件夹',textVal(m.paths.log)))+
      '<div class="component-label">数据库文件</div>'+restoreTable(w,d)+
      note('核对“还原为”列。数据文件和日志文件均须属于新目标，避免与现有数据库文件冲突。')+
      `<div class="restore-paths">${w.files.map((p,i)=>`<p><b>${i?'日志':'数据'}</b>　${esc(p)}</p>`).join('')}</div>`
  }
  if(w.page==='options'){
    const replaceReason=protectTarget?'受保护的已有数据库禁止覆盖 (WITH REPLACE)。':'本课不默认勾选覆盖，请还原到独立新库。'
    return readOnlyBanner+set('还原选项',box('replace','覆盖现有数据库(WITH REPLACE)(O)',w.replace,protectTarget,protectTarget?replaceReason:'')+
      (w.replace?'<div class="win-banner danger">已勾选覆盖现有数据库(WITH REPLACE)。本课要求另库还原，提交时将被安全拦截。</div>':'')+
      box('replication','保留复制设置(WITH KEEP_REPLICATION)(P)',false,true,'本课不涉及复制拓扑。')+
      box('limited','限制访问还原的数据库(WITH RESTRICTED_USER)(R)',false,true,'本课保持默认访问权限。')+
      field('恢复状态(E)',choice('recover',{yes:'RESTORE WITH RECOVERY',no:'RESTORE WITH NORECOVERY'},w.recover,'恢复状态'))+
      note(w.recover==='yes'?'回滚未提交的事务，使数据库联机可用。之后无法继续还原差异或事务日志。':'不回滚未提交的事务，数据库保持“正在还原 (RESTORING)”状态，可以继续接差异或事务日志。'))+
      set('结尾日志备份',box('tail','还原前进行结尾日志备份(T)',w.tail)+
        box('tailNorecovery','保持源数据库处于正在还原状态 (WITH NORECOVERY)(L)',w.tailNorecovery,!w.tail,'需先勾选结尾日志备份。'))+
      set('服务器连接',box('closeExisting','关闭到目标数据库的现有连接',false,true,'本课不强制断开现有连接。'))+
      set('提示',box('prompt','还原每个备份之前进行提示',false,true,'本课按计划一次核对。'))
  }
  const historyMode=w.source==='history'
  const dbChoices={'':''}
  for(const x of m.databases||[])dbChoices[x.name]=x.name
  if(!dbChoices[m.root])dbChoices[m.root]=m.root
  const deviceDbName=w.inspectResult?.backupSets?.[0]?.databaseName||m.root
  const options=Object.fromEntries(C.suffixes.slice(1).map(s=>[m.root+s,m.root+s]))
  const chainPills=check.selected.map(h=>`<span class="chain-step">${esc(C.kinds[h.type]||'未知')}${h.position>1?' #'+h.position:''}</span>`).join(' <span class="chain-arrow">→</span> ')
  const curOnly=F.isCurrentRunOnly?F.isCurrentRunOnly():true
  let histScopeNote=''
  if(historyMode&&w.database&&F.filterHistoryList){
    const byDb=normalizeHistory(m).filter(h=>!h.databaseName||h.databaseName.toLowerCase()===w.database.toLowerCase())
    const stats=F.filterHistoryList(byDb)
    if(stats.filteredToCurrentRun&&stats.historicalCount>0){
      histScopeNote=`<div class="dlg-scope-bar"><span>当前处于本轮实验文件视图，已隐藏 ${stats.historicalCount} 条历史备份记录 — 并非备份目录为空。</span>${winBtn('dlg-scope-all','显示历史实验文件')}</div>`
    }else if(!stats.filteredToCurrentRun&&stats.historicalCount>0){
      histScopeNote=`<div class="dlg-scope-bar"><span>当前显示全部备份记录（本轮 ${stats.currentRunCount} 条，历史 ${stats.historicalCount} 条）。</span>${winBtn('dlg-scope-current','仅显示本次实验文件')}</div>`
    }
  }
  return readOnlyBanner+set('源',
    `<div class="restore-source">${radio('source','数据库(D)','history',w.source)}${choice('database',dbChoices,w.database,'源数据库',!historyMode,'切换到“数据库”源后可选。')}
      ${radio('source','设备(E)','device',w.source)}<div class="flex">${input('selected-devices',w.devices.join('；'),'设备路径','readonly '+(historyMode?'disabled':''))+winBtn('devices','…','',historyMode,false,'请先选择“设备(E)”单选框。')}</div>
      <span class="db-from">数据库(A)</span>${choice('device-db',w.devices.length?{[deviceDbName]:deviceDbName}:{'':''},deviceDbName,'设备中的数据库',historyMode||!w.devices.length,'请先添加备份设备文件。')}</div>`)+
    set('目标',field('数据库(B)',input('target',w.target,'目标数据库','maxlength="60" list="targetNames" autocomplete="off" placeholder="例如 '+esc(m.root)+'_Full"')+`<datalist id="targetNames">${opts(options,'')}</datalist>`)+
      field('还原到(R)',`<div class="flex">${textVal(w.point||'上次进行的备份')+winBtn('timeline','时间线(T)…','',!inPool(w).length,false,'请先选择包含备份集的源。')}</div>`))+
    set('还原计划',`<div class="plan-title"><span>要还原的备份集(C)${found?.state==='RESTORING'?'　正在还原':''}</span>
      <span class="spacer"></span>${w.devices.length&&!historyMode?winBtn('re-inspect','重新校验文件头'):''}${winBtn('recommend','重新选择','',!inPool(w).length,false,'暂无可选备份集。')}</div>${histScopeNote}${planRows(w)}
      <div class="chain-summary">
        <div class="chain-head"><b>恢复链状态：</b><span class="badge badge-${check.chainStatus==='chain_verified'?'ok':check.chainStatus==='unverified'?'warn':'bad'}">${esc(CHAIN_LABELS[check.chainStatus]||'尚未验证恢复链')}</span>${chainPills?`<span class="chain-flow">${chainPills}</span>`:''}</div>
        ${check.errors.map(msg=>`<div class="chain-err">● ${esc(msg)}</div>`).join('')}
        ${check.conflicts.map(msg=>`<div class="chain-err">● ${esc(msg)}</div>`).join('')}
        ${(check.warnings||[]).map(msg=>`<div class="chain-warn">▲ ${esc(msg)}</div>`).join('')}
      </div>`)
}

function historyView(w){
  const m=S.meta
  const allUnfiltered=normalizeHistory(m)
  const scopeStats=F.filterHistoryList?F.filterHistoryList(allUnfiltered):{filteredToCurrentRun:false,currentRunCount:allUnfiltered.length,historicalCount:0,totalCount:allUnfiltered.length,items:allUnfiltered}
  const all=scopeStats.items
  const curOnly=scopeStats.filteredToCurrentRun
  const counts={all:all.length}
  for(const k of Object.keys(HISTORY_STATES))counts[k]=0
  const dbNames=new Set()
  for(const h of allUnfiltered){
    if(h.databaseName)dbNames.add(h.databaseName)
  }
  for(const h of all){
    counts[h.historyState]=(counts[h.historyState]||0)+1
  }
  for(const d of m.databases||[])dbNames.add(d.name)
  const filtered=all.filter(h=>(w.filterState==='all'||h.historyState===w.filterState)&&(!w.filterDb||h.databaseName===w.filterDb))
  const modePill=S.path==='C'
    ?'<span class="dlg-mode-badge is-sim">教学模拟 · 虚拟路径</span>'
    :'<span class="dlg-mode-badge is-real">真实数据库 · 实际磁盘</span>'
  const scopeMsg=curOnly
    ?(scopeStats.historicalCount>0
      ?`当前处于本轮实验文件视图，已隐藏 ${scopeStats.historicalCount} 条历史实验记录 — 并非物理目录为空。`
      :`当前仅显示本次实验产生的备份记录（本轮 ${scopeStats.currentRunCount} 条）。`)
    :`当前显示全部备份记录（本轮 ${scopeStats.currentRunCount} 条，历史 ${scopeStats.historicalCount} 条）。`
  const dbOpts={'':'全部数据库',...Object.fromEntries([...dbNames].map(x=>[x,x]))}
  const pills=[['all','全部'],...Object.entries(HISTORY_STATES)].map(([k,lbl])=>
    btn('hist-filter',`${esc(lbl)} <b>${counts[k]||0}</b>`,k,'hist-pill'+(w.filterState===k?' on':'')+' state-'+k)
  ).join('')
  return `<div class="dlg-scope-bar">
      ${modePill}
      <label class="check dlg-scope-check"><input type="checkbox" data-w="dlg-scope-current-run" ${curOnly?'checked':''}><span>仅显示本次实验文件</span></label>
      <span class="dlg-scope-msg">${esc(scopeMsg)}</span>
      <span class="spacer"></span>
      ${curOnly?winBtn('dlg-scope-all','显示历史实验文件'):winBtn('dlg-scope-current','仅显示本次实验文件')}
    </div>
    <div class="hist-toolbar">
      <div class="hist-pills">${pills}</div>
      <div class="hist-controls">
        ${choice('hist-db',dbOpts,w.filterDb,'按数据库筛选')}
        ${winBtn('hist-refresh','刷新历史','',w.loading,false,'正在刷新…')}
      </div>
    </div>
    ${w.verifyInfo?`<div class="win-banner ${w.verifyInfo.ok?'ok':'warn'}">${esc(w.verifyInfo.text)}</div>`:''}
    ${!all.length?note(curOnly&&scopeStats.historicalCount>0?`本次实验尚未产生备份记录（已隐藏 ${scopeStats.historicalCount} 条历史记录，并非物理目录为空）。点击上方“显示历史实验文件”可查看历史记录。`:'本次实验尚未产生备份记录。执行完整、差异或日志备份后将在此显示。'):
      !filtered.length?note('当前筛选条件下没有匹配记录，可点击上方“全部”查看所有状态的备份历史与磁盘文件。'):
      `<div class="history-list">${filtered.map(h=>{
        const missing=h.fileStatus==='missing'||h.fileStatus==='moved'||h.fileStatus==='permission_denied'
        const canVerify=!missing&&h.file&&h.chainStatus!=='chain_verified'
        const chainCls=h.chainStatus==='chain_verified'?'ok':h.chainStatus==='chain_broken'||missing?'bad':'warn'
        return `<section class="hist-card state-${esc(h.historyState)}">
          <div class="hist-card-head">
            <span class="badge badge-state-${esc(h.historyState)}">${esc(h.historyStateLabel)}</span>
            <span class="badge badge-${chainCls}">${esc(CHAIN_LABELS[h.chainStatus]||'尚未验证恢复链')}</span>
            <b>${esc(h.databaseName||'未识别库')} · ${esc(C.kinds[h.type]||'未知类型')}${h.copy?'（仅复制）':''}</b>
            ${h.position>1?`<span class="hist-pos">位置 #${esc(h.position)}</span>`:''}
            <span class="spacer"></span>
            ${canVerify?winBtn('hist-verify','验证文件头与恢复链',h.file,w.loading):''}
          </div>
          <div class="hist-meta-grid">
            <div><span>备份集名称：</span><b>${esc(h.label||'—')}</b></div>
            <div><span>物理文件：</span><code title="${esc(h.file)}">${esc(h.file||'—')}</code></div>
            <div><span>开始时间：</span>${esc(h.start||'—')}</div>
            <div><span>完成时间：</span>${esc(h.finish||'—')}</div>
            <div><span>实际磁盘大小：</span>${missing?'<span class="danger">'+esc(FILE_STATUS_LABELS[h.fileStatus]||'文件缺失')+'</span>':fmtBytes(h.diskBytes)}</div>
            <div><span>逻辑备份大小：</span>${fmtBytes(h.logicalSize)}</div>
            <div><span>备份集大小（压缩/占用）：</span>${fmtBytes(h.size)}</div>
            <div><span>恢复链说明：</span>${esc(h.chainReason)}</div>
          </div>
          ${(h.checkpoint||h.base||h.first||h.last||h.guid)?`<dl>${[['CheckpointLSN',h.checkpoint],['DatabaseBackupLSN',h.base],['FirstLSN',h.first],['LastLSN',h.last],['备份集 GUID',h.guid],['差异基线 GUID',h.baseGuid]].map(([k,v])=>v?`<dt>${k}</dt><dd>${esc(v)}</dd>`:'').join('')}</dl>`:''}
        </section>`
      }).join('')}</div>`}`
}

function serverDisplay(){
  return S.path==='C'&&S.meta.server==='离线课堂'?'LOCAL-SIM':S.meta.server
}
function mainBody(w){
  if(w.type==='load'){
    const entries=Object.entries(LAB24).filter(([k])=>S.path!=='A'||(k!=='08'&&k!=='99'))
    const chosen=entries.some(([k])=>k===w.selected)?w.selected:(entries[0]?.[0]||'00')
    w.selected=chosen
    return `<div class="load-grid"><div class="load-head">${icon('folder')}　数据库实验　/　第 24 课　/　SQL 文件</div>
    ${entries.map(([k,f])=>btn('pick-script',icon('file')+esc(f.name),k,'load-item '+(chosen===k?'selected':''))).join('')}
    </div>${field('文件名(N)',input('file-label',LAB24[chosen].name,'所选脚本','readonly class="load-filename"'))}${field('文件类型(T)',textVal('SQL 脚本 (*.sql)'))}`
  }
  if(w.type==='trace')return S.trace.length?`<div class="trace-log">${[...S.trace].reverse().map(x=>`<p><b>${esc(x.at)}　${esc(x.action)}　${esc(x.outcome)}</b><br>${esc(x.db)}　${esc(x.note)}</p>`).join('')}</div>`:note('本轮还没有操作记录。')
  if(w.type==='history')return historyView(w)
  if(w.type==='backup')return backupView(w)
  if(w.type==='restore')return restoreView(w)
  if(w.type==='incident')return `<h3>确认在原练习库提交四行改价？</h3><p>${esc(w.req.db)}　·　${S.path==='C'?'教学模拟环境':'SQL Server 实测'}</p>
    <p>05 记录的正常时间　<b>${esc(S.meta.safe||'尚未记录，请先完成 05')}</b></p>
    <p>仅本轮合成数据。保留事故现场，后续恢复到独立副本。</p>`
  if(w.type==='feedback')return `<div class="feedback ${w.failed?'danger':''}">${esc(w.body)}</div>`
  return properties(w)
}

function timeView(w){
  const s=w.sub,hist=inPool(w)
  const parse=x=>Date.parse(x?.replace(' ','T'))
  const lastMs=parse(hist.at(-1)?.finish)||Date.now()
  const span=Number(s.span)*60000
  const padRight=Math.round(span*0.06)
  const end=lastMs+padRight,start=end-span
  const pos=x=>Math.max(1,Math.min(99,(parse(x)-start)*100/span))
  const dt=s.date+' '+s.time
  const marks=[0,.25,.5,.75,1].map(p=>`<span>${C.clock(new Date(start+span*p)).slice(s.span==='1440'?5:11,19)}</span>`).join('')
  const activeMode=s.mode==='point'
  return `<b>还原到</b>
    ${radio('sub-mode','上次所做备份(L)','last',s.mode)}
    ${radio('sub-mode','特定日期和时间(S)','point',s.mode)}
    <div class="time-fields"><label>日期 ${input('sub-date',s.date,'特定日期','type="date" '+(activeMode?'':'disabled'))}</label>
      <label>时间 ${input('sub-time',s.time,'特定时间','type="time" step="1" '+(activeMode?'':'disabled'))}</label></div>
    ${field('时间线间隔(I)',choice('sub-span',{1:'1 分钟',5:'5 分钟',15:'15 分钟',60:'小时',360:'6 小时',1440:'天'},s.span,'时间间隔'))}
    <div class="axis">
    <div class="ticks">${marks}</div>
    ${['D','I','L'].map(k=>`<div class="lane"><span>${C.kinds[k]}</span><div class="rail">${hist.filter(h=>h.type===k&&parse(h.finish)>=start).map(h=>`<button type="button" data-act="mark" data-v="${esc(h.finish.slice(0,19))}" style="left:${pos(h.finish)}%" title="${esc((h.label||'')+' '+h.finish)}" class="dot dot-${k}" aria-label="${esc(h.finish)}"></button>`).join('')}${activeMode&&Number.isFinite(pos(dt))?`<i style="left:${pos(dt)}%"></i>`:''}</div></div>`).join('')}
    <div class="range-line"><input aria-label="时间线滑块" type="range" data-w="range" min="0" max="${span/1000}" value="${Math.floor((activeMode&&Number.isFinite(parse(dt))?parse(dt)-start:lastMs-start)/1000)}" data-start="${start}" ${activeMode?'':'disabled'}></div></div>
    ${note('按本机服务器的日期和时间选择。'+(S.meta.safe?'05 记录　<b>'+esc(S.meta.safe)+'</b>':'请填入 05 输出的本机正常时间。')+'　时间间隔只改变视野。')}`
}
function locator(p){
  const dir=F.byPath(p.path),write=p.mode==='write'
  const stats=F.getFilterStats?F.getFilterStats(p.path):{filteredToCurrentRun:true,currentRunCount:0,historicalCount:0,visibleItems:F.filesAt(p.path)}
  const curOnly=stats.filteredToCurrentRun
  const allFiles=stats.visibleItems
  const files=allFiles.filter(x=>p.filter==='all'||x.name.toLowerCase().endsWith('.'+p.filter))
  const children=F.children(p.path)
  const selectedEntry=files.find(x=>x.name===p.file)
  const message=dir?.mount?.error||files.find(x=>x.status==='permission_denied')?.error
  const modeBadge=S.path==='C'
    ?'<span class="dlg-mode-badge is-sim">教学模拟 · 虚拟路径</span>'
    :'<span class="dlg-mode-badge is-real">真实数据库 · 实际磁盘</span>'
  const scopeMsg=curOnly
    ?(stats.historicalCount>0
      ?`当前处于本轮实验文件视图，已隐藏 ${stats.historicalCount} 个历史实验文件 — 并非物理目录为空`
      :`当前仅显示本次实验产生的文件（本轮 ${stats.currentRunCount} 个项目）`)
    :`当前显示全部实验文件（本轮 ${stats.currentRunCount} 个，历史 ${stats.historicalCount} 个）`
  const emptyLocText=dir?.mount
    ?(curOnly&&stats.historicalCount>0
      ?`本次实验尚未产生符合条件的备份文件（已隐藏 ${stats.historicalCount} 个历史实验文件，并非物理目录为空）。点击上方“显示历史实验文件”可查看。`
      :curOnly
        ?'本次实验尚未产生符合条件的备份文件（当前仅显示本次实验产生的文件）。'
        :'此授权目录中没有符合当前文件类型筛选的备份文件。')
    :'请在左侧逐层展开本地磁盘，进入授权的 SQL Server 备份目录。'
  return `<div class="locator-title">${icon('server')} ${esc(serverDisplay())}　<span>${write?'定位备份目标文件':'定位备份文件（与“此电脑”共享文件筛选）'}</span><span class="spacer"></span>${modeBadge}</div>
    ${field('所选路径(P)',`<div class="flex">${input('pick-path',dir?.id||'此电脑','所选路径','readonly')}${winBtn('loc-up','↑','',!dir,false,!dir?'已位于最顶层目录。':'')}${winBtn('loc-refresh','刷新','',!!p.loading,false,'正在刷新目录…')}</div>`)}
    ${dir?.mount?`<div class="dlg-scope-bar">
      <label class="check dlg-scope-check"><input type="checkbox" data-w="dlg-scope-current-run" ${curOnly?'checked':''}><span>仅显示本次实验文件</span></label>
      <span class="dlg-scope-msg">${esc(scopeMsg)}</span>
      <span class="spacer"></span>
      ${curOnly?winBtn('dlg-scope-all','显示历史实验文件'):winBtn('dlg-scope-current','仅显示本次实验文件')}
    </div>`:''}
    <div class="locator">
      <div class="loc-folders" data-scroll="loc-folders-${p.mode}">${F.tree(p.path,'loc-dir',S.meta.server)}</div>
      <div class="loc-files" data-scroll="loc-${esc(p.path)}"><table class="grid">
        <thead><tr><th>名称</th><th>类型</th><th>实际大小</th><th>修改日期</th><th>状态</th></tr></thead>
        <tbody>${children.map(d=>`<tr><td>${btn('loc-dir',DesktopIcons.icon(d.kind)+esc(d.name),d.id)}</td><td>文件夹</td><td></td><td></td><td></td></tr>`).join('')}
        ${files.map(x=>{
          const st=x.status||(x.error?'missing':'ok')
          const unreadable=st==='missing'||st==='moved'||st==='permission_denied'
          const reason=unreadable?(x.error||(st==='permission_denied'?'当前账号缺少备份目录读取权限，请检查目录权限。':'备份文件已缺失或被移走，无法用于还原。')):
            st==='history_incomplete'?'该备份文件存在，未查到完整 msdb 历史（不代表文件损坏）；选择后将核验文件头与恢复链。':x.file
          const badgeCls=unreadable?'bad':st==='history_incomplete'?'muted':'ok'
          const statusLbl=st==='history_incomplete'?'待核验':(x.statusLabel||FILE_STATUS_LABELS[st]||'正常')
          return `<tr class="${p.file===x.name?'picked':''} ${unreadable?'row-missing':''}" data-medium="${esc(x.file)}" title="${esc(reason)}">
            <td>${btn('loc-file',DesktopIcons.icon('media')+esc(x.name),x.name,'',unreadable?'disabled title="'+esc(reason)+'"':'')}</td>
            <td>${esc(x.fileType||x.type||(x.name.toLowerCase().endsWith('.trn')?'事务日志备份 (.trn)':'数据库备份 (.bak)'))}</td>
            <td data-bytes="${x.bytes??''}" title="${F.fmt(x.bytes)}">${unreadable?'不可用':F.size(x.bytes)}</td>
            <td data-time="${esc(x.modified)}">${esc(F.stamp(x.modified))}</td>
            <td><span class="badge badge-${badgeCls}">${esc(statusLbl)}</span></td></tr>`
        }).join('')}</tbody></table>
        ${children.length||files.length?'':note(emptyLocText)}</div>
    </div>
    ${selectedEntry&&selectedEntry.status==='history_incomplete'&&!p.error?'<div class="win-banner warn">该备份文件存在，但未在 msdb 中查到完整备份历史（这不代表文件已损坏）。点击“确定”后将读取文件头并核验恢复链，核验通过前不可视为安全可还原。</div>':''}
    ${message&&!p.error?`<div class="win-alert">${esc(message)}</div>`:''}
    ${field('文件名(N)',input('pick-name',p.file,'文件名','maxlength="90" autocomplete="off"'))}
    ${field('文件类型(T)',choice('pick-filter',{all:'备份文件 (*.bak, *.trn)',bak:'数据库备份 (*.bak)',trn:'事务日志备份 (*.trn)'},p.filter,'文件类型'))}`
}
function subBody(w){
  const m=S.meta,s=w.sub
  if(s.type==='timeline')return timeView(w)
  if(s.type==='devices'){
    return field('备份媒体类型(M)',choice('mediaType',{file:'文件'},'file','备份媒体类型'))+
      set('备份媒体',targetList(s.files,s.picked,true))+
      note('点击“添加(D)…”逐层浏览授权目录并选择真实 .bak / .trn 文件；支持添加多份文件或多备份集介质。')
  }
  if(s.type==='dest')return set('还原为',field('实例文件夹',textVal(s.idx?m.paths.log:m.paths.data))+
    field('新文件名',textVal(C.targets(m,w.target)[s.idx].split('\\').at(-1))))+note('新文件名须与目标库匹配。')
  return set('备份目标',radio('destination','文件名(F)','disk','disk')+
    `<div class="flex backup-path">${input('sub-output',s.output,'备份目标文件名','maxlength="249"')+winBtn('device-browse','…')}</div>`+
    radio('destination','备份设备(B)','other','disk',true,'本课使用磁盘文件路径。')+choice('unused',{'':''},'','备份设备',true,'本课使用磁盘文件路径。'))
}
function contentView(s){
  const rows=s.sets||F.info(s.path)
  const disk=C.diskEntry(S.meta,s.path)
  return field('设备名称',textVal(s.path))+
    field('磁盘文件大小',textVal(Number.isFinite(disk?.bytes)?fmtBytes(disk.bytes):'文件缺失或未读取'))+
    (rows.length?grid(['位置','名称','类型','数据库','备份集大小','完成时间','恢复链状态'],rows.map(h=>[h.position||1,h.label||'—',C.kinds[h.type]||'未知',h.databaseName||S.meta.root,Number.isFinite(h.size)?prettySize(h.size):'—',h.finish||'—',CHAIN_LABELS[h.chainStatus]||'尚未验证恢复链'])):
      note('该文件尚未读取到已验证的备份集头信息，或尚无已登记的课堂备份集。'))
}
const subNames={timeline:'备份时间线',devices:'选择备份设备',dest:'定位数据库文件',add:'选择备份目标',content:'设备内容',picker:'定位备份文件'}
function nested(w,s,level){
  const child=s.child,name=subNames[s.type],locked=!!s.loading
  const body=s.type==='picker'?locator(s):s.type==='content'?contentView(s):subBody(w)
  return `<div class="win-shade nested" style="z-index:${54+level}">
    <section role="dialog" aria-modal="true" class="win-dialog sub sub-${s.type}" aria-label="${name}" ${child?'inert':''}>
      <div class="win-head">${icon('file')} ${name}${s.type==='picker'?' - '+esc(serverDisplay()):''}<span class="spacer"></span>${btn('dlg-back','×','','','aria-label="关闭"')}</div>
      <div class="win-main" data-scroll="sub-${s.type}">${body}</div>
      ${s.error?`<div class="win-alert" role="alert">${esc(s.error)}</div>`:''}
      <div class="win-foot">${locked?'<span>正在核对文件头与恢复链…</span>':''}<span class="spacer"></span>${winBtn('sub-ok','确定','',locked,true,locked?'正在核对文件…':'')}${s.type==='content'?'':winBtn('dlg-back','取消')}</div></section>
      ${child?nested(w,child,level+1):''}</div>`
}

function dialogOkDisabledReason(w){
  if(w.loading)return '正在核对文件，请稍候。'
  if(T.busy())return '正在执行上一个操作，请稍候。'
  if(!R.sqlReady&&['create','backup','restore'].includes(w.type))return '尚未连接到本机 SQL Server 服务，暂时无法提交。'
  if(w.type==='create')return T.disabledReason('create')
  if(w.type==='backup')return T.disabledReason('backup',w.name||S.meta.root)
  if(w.type==='restore'){
    const st=evaluateRestoreState(w)
    if(st.readOnlySpace)return '当前是已有实验数据库，已进入只读保护。'
    if(isProtectedTarget(w.target))return '目标数据库属于受保护的已有实验数据库，禁止覆盖或还原。'
  }
  return ''
}

function render(){
  const w=R.dialog
  if(!w)return ''
  const group=pages[w.type],one=['feedback','history','trace'].includes(w.type)
  const footer=w.type==='load'?'打开(O)':w.type==='incident'?'确认执行 06':w.type==='history'?'关闭':'确定'
  const readOnly=w.type==='props'&&w.model===C.dbAt(S.meta,w.name)?.model
  const caption=title[w.type]||w.title
  const okReason=one||readOnly?'':dialogOkDisabledReason(w)
  return `<div class="win-shade"><section role="dialog" aria-modal="true" class="win-dialog win-${w.type}" aria-label="${esc(caption)}" ${w.sub?'inert':''}>
    <div class="win-head">${icon('db')} ${esc(caption)}<span class="win-db-title">${['backup','props'].includes(w.type)?' - '+esc(w.name):w.type==='restore'&&w.target?' - '+esc(w.target):''}</span>
      <span class="spacer"></span>${btn('dlg-x','×','','','aria-label="关闭对话框"')}</div>
    <div class="win-content ${group?'two':''}">${group?`<aside><b>选择页</b>${Object.entries(group).map(([k,label])=>btn('dlg-page',icon('file')+label,k,w.page===k?'selected':'')).join('')}
      <div class="dialog-connection"><b>连接</b><p>${icon('server')} ${esc(serverDisplay())}</p><b>当前空间</b><p>${esc(S.meta.root)}</p><b>进度</b><p><i></i> ${w.loading?'正在核对文件…':'就绪'}</p></div></aside>`:''}
      <div class="win-main" data-scroll="dialog-${w.type}-${w.page}">${mainBody(w)}</div></div>
    ${w.error?`<div class="win-alert" role="alert">${esc(w.error)}</div>`:''}
    <div class="win-foot">${w.type==='restore'?`<span>${w.recover==='yes'?'RECOVERY':'NORECOVERY'}</span>`:''}${okReason?`<span class="foot-reason">${esc(okReason)}</span>`:''}<span class="spacer"></span>
      ${winBtn('dlg-ok',footer,'',!!okReason,true,okReason)}
      ${one||readOnly?'':winBtn('dlg-x','取消')}</div></section>
      ${w.sub?nested(w,w.sub,1):''}</div>`
}

const active=w=>w.sub?.child||w.sub||w
function inputChanged(el){
  const w=R.dialog,key=el.dataset.w,v=el.value
  if(!w||!key||R.paused)return
  const s=active(w)
  s.error=''
  el.closest('.win-dialog')?.querySelector('.win-alert[role=alert]')?.remove()
  if(key==='target'){
    const value=v.trim()
    if(w.target===value)return
    w.target=value
    if(w.type==='restore'){
      targetChanged(w)
      const tEl=$('.win-db-title')
      if(tEl)tEl.textContent=value?' - '+value:''
      const checks=$$('.win-restore input[data-w="set"]')
      for(const box of checks)box.checked=w.ids.includes(box.dataset.id)
    }
  }else if(key==='file0'||key==='file1'){
    w.files[+key.at(-1)]=v.trim()
    const path=$$('.restore-paths p')[+key.at(-1)]
    if(path)path.lastChild.textContent='　'+v
  }else if(key==='pick-name'){s.file=v;$$('[data-medium]').forEach(row=>row.classList.toggle('picked',samePath(row.dataset.medium,s.path+v)))}
  else if(key==='sub-output')s.output=v
  else if(key==='label')w.label=v
  else if(['sub-date','sub-time'].includes(key)){
    s[key.slice(4)]=v
    moveLine(s)
  }else if(key==='range')moveSlider(s,el)
}
function moveLine(s){
  const el=$('[data-w=range]')
  if(!el)return
  const sec=Math.floor((Date.parse(s.date+'T'+s.time)-Number(el.dataset.start))/1000)
  if(!Number.isFinite(sec))return
  el.value=sec
  for(const line of $$('.rail i'))line.style.left=(100*Number(el.value)/Number(el.max))+'%'
}
function moveSlider(s,el){
  const dt=C.clock(new Date(Number(el.dataset.start)+Number(el.value)*1000))
  s.date=dt.slice(0,10);s.time=dt.slice(11)
  $('[data-w=sub-date]').value=s.date;$('[data-w=sub-time]').value=s.time
  moveLine(s)
}
function change(el){
  const w=R.dialog,key=el.dataset.w,v=el.type==='checkbox'?el.checked:el.value
  if(!w||!key||R.paused)return
  const s=active(w)
  if(['text','date','time','range'].includes(el.type)){inputChanged(el);return}
  s.error=''
  if(key==='hist-db'){w.filterDb=v;U.render();return}
  if(key==='dlg-scope-current-run'){
    if(F.setFileScope)F.setFileScope(!!v,{triggerRefresh:false})
    if(!v&&S.meta?.fileFilterMeta?.filteredToCurrentRun){
      checkMedia(w,s,undefined,()=>{})
      return
    }
    if(w.type==='restore'&&w.source==='history')recommend(w)
    U.render();return
  }
  if(key==='kind'){
    w.kind=v;w.copy=w.tail=false
    w.label=S.meta.root+'-'+C.kinds[v]+(v==='L'?' 日志 备份':' 数据库 备份')
  }else if(key==='source'){w.source=v;resetSource(w)}
  else if(key==='database'){w.database=v;resetSource(w)}
  else if(key==='set'){
    const chosen=new Set(w.ids)
    if(v)chosen.add(el.dataset.id);else chosen.delete(el.dataset.id)
    w.ids=inPool(w).filter(h=>chosen.has(h.id)).map(h=>h.id)
    w.reviewed={}
  }else if(key==='relocate'){
    w.relocate=v;w.files=v?C.targets(S.meta,w.target):[...(C.dbAt(S.meta,S.meta.root)?.files||['',''])]
  }else if(key==='pick-filter'){s.filter=v;s.file=''}
  else if(key.startsWith('sub-'))s[key.slice(4)]=v
  else if(key==='logaction')w.tail=v==='tail'
  else if(key==='tail'&&!v&&w.tailNorecovery){w.error='请先取消“保持源数据库处于正在还原状态”。'}
  else {w[key]=v;if(key==='copy')w.tail=false}
  U.render()
}
function closeSub(w){
  if(w.sub?.child)w.sub.child=null
  else w.sub=null
}
async function checkMedia(w,s,files,then,opts={}){
  if(R.paused||s.loading)return
  s.loading=true;s.error=''
  U.render()
  try{
    const result=opts.headerInspect?await inspectBackupFiles(files,w.target,w.point):await F.inspect(files)
    if(w!==R.dialog||active(w)!==s||R.paused)return
    then(result)
  }catch(e){s.error=e.message;if(w===R.dialog)R.failedOperation=true}
  finally{
    s.loading=false
    if(w===R.dialog&&!R.paused)U.render()
  }
}
function acceptSub(w){
  const s=active(w)
  if(s.loading)return
  if(s.type==='timeline'){
    const when=s.date+' '+(s.time.length===5?s.time+':00':s.time)
    if(s.mode==='point'){
      const d=new Date(when.replace(' ','T'))
      C.assert(!isNaN(+d)&&C.clock(d)===when,'请输入有效日期及 24 小时制时分秒，如 09:01:02。')
    }
    w.point=s.mode==='point'?when:''
    w.reviewed={};recommend(w)
  }else if(s.type==='picker'){
    const mount=F.byPath(s.path)?.mount
    C.assert(mount&&!mount.error,mount?.error||'请先在目录树中选择授权的 SQL Server 备份文件夹。')
    const file=s.path+s.file.trim()
    if(s.mode==='write'){
      C.fileCheck(S.meta,{file,kind:w.kind})
      w.sub.output=file
    }else{
      const lookup=F.rawFilesAt?F.rawFilesAt(s.path):F.filesAt(s.path)
      const trimmed=s.file.trim().toLowerCase()
      const entry=lookup.find(x=>samePath(x.file,file))||lookup.find(x=>String(x.name||'').toLowerCase()===trimmed)
      C.assert(entry,'文件不存在或不在授权备份目录中。请刷新后重新选择。')
      const st=entry.status||(entry.error?'missing':'ok')
      C.assert(st!=='missing'&&st!=='moved',entry.error||'备份文件已缺失或被移走，无法用于还原。')
      C.assert(st!=='permission_denied',entry.error||'当前账号缺少备份目录读取权限，请检查目录权限。')
      C.assert(!w.sub.files.some(f=>samePath(f,entry.file)),'此介质已在设备列表中。')
      w.sub.picked=w.sub.files.push(entry.file)-1
    }
  }else if(s.type==='devices'){
    C.assert(s.files.length,'请先添加一个授权目录中的真实备份文件。')
    checkMedia(w,s,s.files,data=>{
      w.devices=[...s.files]
      w.inspectResult=data
      w.checked=data.checked||(data.backupSets||[]).map(h=>h.id)
      w.database=data.backupSets?.[0]?.databaseName||S.meta.root
      resetSource(w);closeSub(w)
    },{headerInspect:true})
    return
  }else if(s.type==='dest'){
    w.files[s.idx]=C.targets(S.meta,w.target)[s.idx]
    w.relocate=true
  }else if(s.type==='add'){
    const file=s.output.trim()
    C.fileCheck(S.meta,{file,kind:w.kind})
    C.assert(!w.targets.some(f=>samePath(f,file)),'此文件已在备份目标列表中。')
    w.picked=w.targets.push(file)-1
  }
  closeSub(w)
}
function accept(w){
  const {type,target,name,model,kind,verify,checksum,copy,compression,label,source,devices,ids,files,point,relocate,tail,replace}=w
  if(type==='load'){T.open(w.selected);return}
  if(type==='incident'){T.submit({...w.req,confirmIncident:true},w);return}
  if(type==='props'&&model!==C.dbAt(S.meta,name)?.model){
    const reason=modelDisabledReason(w)
    C.assert(!reason,reason)
    T.submit({op:'model',db:name,model},w);return
  }
  if(type==='create'){
    const reason=T.disabledReason('create')
    C.assert(!reason,reason)
    T.submit({op:'create',model,target},w);return
  }
  if(type==='backup'){
    const reason=T.disabledReason('backup',name)
    C.assert(!reason,reason)
    C.assert(w.targets.length===1,'请只保留一个新的备份目标。选中旧行后点“删除”，磁盘文件会保留。')
    T.submit({op:'backup',db:name,kind,file:w.targets[0],verify,checksum,copy,compression,label,tail},w);return
  }
  if(type==='restore'){
    const st=evaluateRestoreState(w)
    C.assert(!st.readOnlySpace,'当前是已有实验数据库，已进入只读保护。如需执行真实还原，请开始新的独立实验。')
    C.assert(!isProtectedTarget(target),`目标数据库“${target}”属于受保护的已有实验数据库，禁止覆盖或还原。请使用新的实验环境。`)
    C.assert(!replace,'本课还原到新库并保留原库在线，严禁勾选“覆盖现有数据库 (WITH REPLACE)”。')
    C.assert(!st.conflicts.length,st.conflicts[0])
    C.assert(!st.errors.length,st.errors[0])
    C.assert(ids.length,'请先选择备份来源并核对要还原的备份集。')
    C.assert(C.suffixes.slice(1).some(s=>target===S.meta.root+s),'请在“目标”中填写另库名称（如 '+S.meta.root+'_Full），不能覆盖原库。')
    C.assert(w.reviewed?.files&&w.reviewed?.options,'请核对“文件”中的两条“还原为”路径及“选项”中的恢复状态。')
    T.submit({op:'restore',source,target,devices,ids,files,point,relocate,tail:tail||w.tailNorecovery,replace:false,recover:w.recover==='yes'},w);return
  }
  R.dialog=null;U.render()
}

async function refreshHistoryDialog(w){
  if(R.paused||w.loading)return
  w.loading=true;w.error='';w.verifyInfo=null
  U.render()
  try{
    if(S.path!=='C'&&P.request){
      try{
        const data=await P.request('backup/history',{sid:S.sid,spaceId:S.spaceId||S.meta.spaceId||'default',db:w.filterDb||undefined})
        if(data?.history)S.meta.history=data.history
        if(data?.disk)S.meta.disk=data.disk
      }catch{
        await F.inspect()
      }
    }else{
      await F.inspect()
    }
    if(w===R.dialog)w.verifyInfo={ok:true,text:'备份历史与磁盘文件清单已刷新。'}
  }catch(e){
    if(w===R.dialog)w.error=e.message
  }finally{
    w.loading=false
    if(w===R.dialog&&!R.paused)U.render()
  }
}

async function verifyHistoryFile(w,file){
  if(R.paused||w.loading||!file)return
  w.loading=true;w.error='';w.verifyInfo=null
  U.render()
  try{
    const data=await inspectBackupFiles([file])
    if(w!==R.dialog)return
    if(data.chainValid){
      for(const h of S.meta.history||[]){
        if(samePath(h.file,file)){h.chainStatus='chain_verified';h.historyState='chain_verified';h.chainReason='已通过文件头与恢复链校验。'}
      }
      for(const f of S.meta.disk||[]){
        if(samePath(f.file,file))f.chainVerified=true
      }
      w.verifyInfo={ok:true,text:`已通过文件头与恢复链校验（${data.backupSets?.length||1} 个备份集）：${file}`}
    }else{
      const reason=data.chainErrors?.[0]?.message||'恢复链校验未通过。'
      w.verifyInfo={ok:false,text:`校验未通过：${reason}`}
    }
  }catch(e){
    if(w===R.dialog)w.error=e.message
  }finally{
    w.loading=false
    if(w===R.dialog&&!R.paused)U.render()
  }
}

function action(a,v){
  const w=R.dialog
  if(!w||R.paused)return false
  const s=active(w)
  if(s.loading&&a!=='dlg-back'&&a!=='dlg-x')return true
  try{
    if(a==='dlg-back'&&w.sub)closeSub(w)
    else if(a==='sub-ok'&&w.sub)acceptSub(w)
    else if(a==='dlg-scope-all'||a==='dlg-scope-current'){
      const curOnly=a==='dlg-scope-current'
      if(F.setFileScope)F.setFileScope(curOnly,{triggerRefresh:false})
      if(!curOnly&&S.meta?.fileFilterMeta?.filteredToCurrentRun){
        checkMedia(w,s,undefined,()=>{})
        return true
      }
      if(w.type==='restore'&&w.source==='history')recommend(w)
    }
    else if(s.type==='picker'){
      s.error=''
      if(a==='loc-dir'||a==='loc-up'){
        const path=a==='loc-up'?F.byPath(s.path)?.parent:v
        if(path==='home'||F.byPath(path)){
          s.path=path;s.file=''
          if(F.byPath(path)?.mount){checkMedia(w,s,undefined,()=>{});return true}
        }
      }else if(a==='loc-file'){
        s.file=v
        $('.sub-picker .win-alert[role=alert]')?.remove()
        const inp=$('[data-w=pick-name]')
        if(inp)inp.value=v
        $$('[data-medium]').forEach(tr=>tr.classList.toggle('picked',samePath(tr.dataset.medium,s.path+v)))
        U.render()
        return true
      }else if(a==='loc-refresh'){checkMedia(w,s,undefined,()=>{});return true}
    }else if(s.type==='devices'||s.type==='backup'&&w===s){
      const read=s.type==='devices',list=read?s.files:w.targets
      if(a==='device-pick')s.picked=Number(v)
      else if(a==='device-remove'&&list[s.picked]){
        list.splice(s.picked,1);s.picked=list.length-1;s.error=''
      }else if(a==='device-content'&&list[s.picked]){
        const path=list[s.picked]
        checkMedia(w,s,[path],data=>{
          s[read?'child':'sub']={type:'content',path,sets:data?.backupSets||F.info(path)}
        },{headerInspect:true})
        return true
      }else if(a==='device-add'){
        if(read)s.child={type:'picker',mode:'read',filter:'all',path:'home',file:''}
        else w.sub={type:'add',output:S.meta.paths.backup[0]}
      }else if(w===s)return mainAction(w,a,v)
    }else if(s.type==='add'&&a==='device-browse'){
      s.child={type:'picker',mode:'write',filter:'all',path:'home',file:''}
    }else if(s.type==='timeline'&&a==='mark'){
      Object.assign(s,{mode:'point',date:v.slice(0,10),time:v.slice(11)})
    }else if(!w.sub)return mainAction(w,a,v)
  }catch(e){s.error=e.message;if(w===R.dialog)R.failedOperation=true}
  U.render()
  return true
}
function mainAction(w,a,v){
  const m=S.meta
  if(a==='dlg-ok'){accept(w);return true}
  if(a==='dlg-x')R.dialog=null
  else if(a==='dlg-page'){
    w.page=v;w.error=''
    if(w.type==='restore'&&w.target&&w.ids.length)(w.reviewed??={})[v]=true
  }else if(a==='hist-filter'){w.filterState=v;w.verifyInfo=null}
  else if(a==='hist-refresh'){refreshHistoryDialog(w);return true}
  else if(a==='hist-verify'){verifyHistoryFile(w,v);return true}
  else if(a==='re-inspect'&&w.devices?.length){
    checkMedia(w,w,w.devices,data=>{
      w.inspectResult=data
      w.checked=data.checked||(data.backupSets||[]).map(h=>h.id)
      recommend(w)
    },{headerInspect:true})
    return true
  }else if(a==='pick-script'){
    w.selected=v;$$('.load-item').forEach(el=>el.classList.toggle('selected',el.dataset.v===v))
    const label=$('.load-filename');if(label)label.value=LAB24[v].name
    return true
  }else if(a==='open-script'){T.open(v);return true}
  else if(a==='devices')w.sub={type:'devices',files:[...w.devices],picked:w.devices.length-1}
  else if(a==='browse-restore')w.sub={type:'dest',idx:+v}
  else if(a==='timeline'){
    const pool=inPool(w)
    const dt=w.point||pool.at(-1)?.finish||m.now||C.clock()
    const times=pool.map(h=>Date.parse((h.finish||'').replace(' ','T'))).filter(Number.isFinite)
    const diffSec=times.length>=2?(Math.max(...times)-Math.min(...times))/1000:0
    const autoSpan=diffSec<=45?'1':diffSec<=240?'5':diffSec<=720?'15':'60'
    w.sub={type:'timeline',mode:w.point?'point':'last',date:dt.slice(0,10),time:dt.slice(11,19),span:autoSpan}
  }else if(a==='recommend'){w.reviewed={};recommend(w)}
  else return false
  U.render()
  return true
}
// 保留前面三列的实际宽度。拖动最右侧列边界，或双击按最长路径展开。
function attachColumns(w){
  const box=$('.move-table'),handle=box?.querySelector('.col-grip')
  if(!handle)return
  const gridEl=box.querySelector('table'),original=gridEl.offsetWidth
  const headers=$$('thead th',gridEl),min=headers.at(-1).offsetWidth
  const extra=Math.max(0,...$$('.file-field',gridEl).map(el=>el.scrollWidth-el.clientWidth+22))
  const cap=Math.max(extra,original)
  const cols=$$('col',gridEl)
  headers.slice(0,3).forEach((th,i)=>cols[i].style.width=th.offsetWidth+'px')
  function size(value,follow=true){
    w.wider=Math.max(0,Math.min(cap,Math.round(value)))
    gridEl.style.width=original+w.wider+'px'
    handle.setAttribute('aria-valuemin',min)
    handle.setAttribute('aria-valuemax',min+cap)
    handle.setAttribute('aria-valuenow',min+w.wider)
    if(follow)box.scrollLeft=w.wider
    for(const f of $$('.file-field',gridEl))f.scrollLeft=f.scrollWidth
  }
  size(w.wider||0,false)
  let drag
  handle.onpointerdown=e=>{
    if(R.paused||e.button!==0)return
    e.preventDefault()
    drag={x:e.clientX,start:w.wider}
    handle.setPointerCapture(e.pointerId)
  }
  handle.onpointermove=e=>{
    if(drag&&R.dialog===w&&!R.paused)size(drag.start+e.clientX-drag.x)
  }
  handle.onpointerup=handle.onlostpointercapture=()=>{drag=null}
  handle.ondblclick=()=>{if(!R.paused)size(w.wider?0:extra)}
  handle.onkeydown=e=>{
    if(R.paused||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
    e.preventDefault()
    size(e.key==='Home'?0:e.key==='End'?extra:w.wider+(e.key==='ArrowLeft'?-48:48))
  }
}
function attach(){
  const w=R.dialog
  if(!w)return
  if(w.type==='restore'&&w.page==='files')attachColumns(w)
  for(const el of $$('.file-field,[data-w="pick-path"],[data-w="selected-devices"],[data-w="sub-output"]'))el.scrollLeft=el.scrollWidth
  const tree=$('.loc-folders .on')
  if(tree){
    const box=tree.closest('.loc-folders')
    box.scrollTop=Math.max(0,tree.offsetTop-box.clientHeight/2)
    box.scrollLeft=Math.max(0,tree.scrollWidth-box.clientWidth)
  }
}
g.Dialogs24={show,render,change,action,input:inputChanged,attach,HISTORY_STATES,CHAIN_LABELS,normalizeHistory}
})(globalThis)
