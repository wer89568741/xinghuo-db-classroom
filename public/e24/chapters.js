// E24 课程适配器。所有模板均经四表模拟引擎顺序执行并经 Proof24 校验。
;(function(g){
'use strict'
const C=g.X24, sim=g.Sim24, proof=g.Proof24
const {assert,dbAt}=C
const freeze=rows=>Object.freeze(rows.map(row=>Object.freeze(row)))
const chapters=freeze([
  ['独立值班','办公室、主管邮件和空白实验','查看任务，做课前预测'],
  ['从零建立练习库','空白实验，环境检查脚本已就绪','检查环境、建库、建四表并做完整备份'],
  ['李四下单','原库、四表、完整备份，3 单、4 明细、库存 155','新增 206 元订单，做差异备份'],
  ['另库还原','李四订单、完整与差异备份，4 单、6 明细、库存 152','还原两个副本，核对李四订单'],
  ['记录安全时刻','原库、两个还原库、两份备份与对比结果','备份日志一，王五下单并记下恢复时间'],
  ['全店一元事故','原库、两个还原库、完整和差异备份、日志一、王五订单、正常恢复时间','执行 06，演示误改价'],
  ['时间点恢复','全店一元、正常恢复时间、两份数据备份和日志一','备份日志二，按时间恢复并对比四库'],
  ['客服最小权限','四库对比通过，时间点副本保留王五订单与正常原价','演示脱敏视图、拒绝访问与回收权限'],
  ['下班前的交接','四库对比、订单核对及权限回收记录','回复交接邮件，随后接听陆工电话']
].map(([title,ready,action],i)=>({step:i+1,title,ready,action})))

// 每行描述一次已经完成的操作，step 为该存档恢复后的幕号。
// 王五订单与安全时间同属 05 原子操作，不能人为拆出未提交的中间态。
const recipe=[
  ['00',2,'环境检查完成'],
  ['create',2,'原练习库已创建'],
  ['model',2,'完整恢复模式已设定','01'],
  ['01',2,'四表初始化完成'],
  ['full',3,'完整备份完成','02'],
  ['02',3,'李四下单完成'],
  ['diff',4,'差异备份完成'],
  ['restoreFull',4,'完整另库还原完成','03'],
  ['03',4,'两库对比完成'],
  ['waitingDiff',4,'等待接续差异备份'],
  ['restoreDiff',4,'差异副本已联机','04'],
  ['04',5,'三库对比完成'],
  ['log1',5,'日志备份一完成','05'],
  ['05',6,'王五已下单 · 误改价之前','06'],
  ['06',7,'误改价之后'],
  ['log2',7,'等待时间点还原'],
  ['restoreTime',7,'四库对比之前','07'],
  ['07',8,'四库对比完成','08'],
  ['08',9,'权限验证与回收完成']
]
const points=freeze(recipe.map(([id,step,title])=>({id,step,title})))
const start=[null,null,null,'full','diff','04','05','06','07','08']
const backupKinds={full:'D',diff:'I',log1:'L',log2:'L'}
const restoreSlots={restoreFull:1,waitingDiff:2,restoreDiff:2,restoreTime:3}
const backupName=kind=>'湘农鲜达'+C.kinds[kind]+'备份'
function requestFor(m,a){
  const db=m.root
  if(/^0[0-8]$/.test(a.op))return {op:'exec',db:a.op==='00'?'master':db,
    script:a.op,text:C.adaptScript(g.LAB24[a.op].body,db),confirmIncident:a.op==='06'}
  if(a.op==='create')return {op:a.op,target:db,model:a.model}
  if(a.op==='model')return {op:a.op,db,model:a.model}
  if(a.op==='backup')return {op:a.op,db,kind:a.kind,copy:a.copy,checksum:a.checksum,
    compression:'default',file:m.paths.backup[0]+a.name,label:a.label}
  assert(a.op==='restore','无法识别这一步模拟操作。')
  const target=db+C.suffixes[a.slot]
  return {op:a.op,target,source:a.slot===3?'history':'device',recover:a.recover,
    relocate:true,files:C.targets(m,target),ids:a.ids,devices:a.ids.map(id=>C.backupAt(m,id)?.file),
    point:a.slot===3?m.safe:''}
}
function standard(m,id){
  if(id==='create'||id==='model')return {op:id,model:id==='create'?'SIMPLE':'FULL'}
  const kind=backupKinds[id],slot=restoreSlots[id]
  if(kind)return {op:'backup',kind,name:C.device(m,kind).split('\\').at(-1),
    label:backupName(kind),copy:false,checksum:true}
  if(slot)return {op:'restore',slot,recover:id!=='waitingDiff',
    ids:slot===3?C.recommend(m,m.root+'_Time',m.safe):[id==='restoreDiff'?'2':'1']}
  return {op:id}
}

function message(s,key,id,body,step,at){
  const thread=s.messages[key]??=[]
  thread.push({id,body,step,at,origin:'',cue:''})
  s.reads[key]=thread.length
}
// 复用原剧情规则的静态消息，禁止触发消息总线、音频或延迟回调。
function historyFor(s,req,res,receipt,step){
  const story=g.StoryAG13
  if(!story)return
  const event=story.classifyOperation(s,req,res,{receipt})
  if(!event?.payload.verified)return
  const {eventType,payload}=event,ctx={state:s,eventType}
  const log=s.eventLog
  for(const rule of story.RULES){
    if(![rule.event].flat().includes(eventType))continue
    const key=rule.eventKey?.(payload,ctx)||rule.id+'::'+eventType
    if(log.fired[key])continue
    const at=s.meta.now
    log.fired[key]={ruleId:rule.id,eventType,at,mode:'simulation',step}
    log.history.push({eventKey:key,eventType,at,ruleId:rule.id,mode:'simulation',verified:true,status:'dispatched'})
    for(const item of rule.build(payload,ctx)?.steps||[]){
      if(item.type==='message')message(s,item.channel,item.roleId,item.body,step,at.slice(11,16))
    }
  }
}
function reset(s){
  assert(s?.path==='C'&&s.sid&&s.meta?.mode==='simulation'&&s.meta.engineKey==='offline','只能在独立教学模拟中恢复章节。')
  s.meta=sim.newSim(s.sid,s.meta.root,s.meta.spaceId,{experimentId:s.experimentId||s.sid,experimentName:s.experimentName})
  s.book={};s.trace=[];s.reviewDue=false
  s.signed=null;s.deferred=null;s.pending=null
  s.eventLog={runId:s.sid,fired:{},history:[],pendingTriggers:[]}
  s.incident=false;s.groupCursor=0;s.phone=-1
  s.messages={};s.reads={};s.seen={};s.mailRead={}
}
function setMail(s,step){
  assert(Number.isInteger(step)&&step>=1&&step<=9,'请选择有效章节。')
  s.step=step
  s.mail=step>=9?'handoff':step>=7?'time':step>=4?'proof':'task'
  if(step>=2){s.seen.arrival=s.seen.arrivalMail=s.mailRead.task=true}
  if(step>=5)s.mailRead.proof=true
  if(step>=8)s.mailRead.time=true
}
function run(s,a,step,replay){
  const req=requestFor(s.meta,a)
  const result=sim.simulate(s.meta,req,g.LAB24,replay)
  s.meta=result.meta
  const receipt=proof.capture(s,req,result)
  if(!replay)assert(!result.mismatch,result.mismatch)
  if(step){
    historyFor(s,req,result,receipt,step)
    if(req.kind==='D')s.seen.order51=true
    if(result.id==='07'&&receipt)s.seen.access=true
    if(result.id==='08'&&receipt)s.seen['handoff-su']=true
  }
  if(result.id==='06')s.incident=true
}
function build(s,step,pointId){
  assert(Number.isInteger(step)&&step>=1&&step<=9,'请选择有效章节。')
  const idx=recipe.findIndex(([id])=>id===(pointId||start[step]))
  assert(!pointId||idx>=0&&recipe[idx][1]===step,'该实验步骤与章节不符。')
  reset(s)
  s.phase=step===1?'office':'desk';s.step=step
  s.nextScript=pointId?recipe[idx][3]||'':step===2?'00':step===6?'06':''
  setMail(s,step)
  for(let i=0;i<=idx;i++){
    const [id]=recipe[i]
    run(s,standard(s.meta,id),i===0?2:recipe[i-1][1])
  }
  s.groupCursor=s.incident?4:0
  if(s.sql){
    const db=s.meta.databases.length?s.meta.root:'master'
    s.sql.db=db
    if(db!=='master'){s.sql.selected=db;(s.sql.expand??={})[db]=true}
    if(s.meta.history.length)s.sql.lastDevice=s.meta.history.at(-1).file
  }
  return s
}

function label(prev,m){
  if(!prev||!m||m.mode!=='simulation'||m.experimentId!==prev.experimentId)return ''
  const a=m.actions?.at(-1)
  if(!a||m.actions.length!==prev.actions?.length+1)return ''
  if(a.op==='backup'){
    if(a.kind==='L')return '日志备份 '+m.history.filter(h=>h.type==='L').length+' 完成'
    return C.kinds[a.kind]+'备份完成'
  }
  if(a.op==='restore')return !a.recover?'等待接续差异备份':['','完整另库还原完成','差异副本已联机','时间点恢复完成'][a.slot]
  if(a.op==='model')return '恢复模式改为'+C.models[a.model]
  return points.find(p=>p.id===a.op)?.title||''
}
function summary(s){
  const m=s.meta,d=dbAt(m,m.root)
  if(!d)return m.checked?'已检查环境，等待建库':'尚未建库'
  if(!d.data)return '已建库，等待初始化'
  const price=m.before?'原库一元':m.safe?'原价已记录':'原价正常'
  const state=m.databases.some(x=>x.state==='RESTORING')?' · 等待接续':''
  return d.data.Orders.length+' 单 · '+m.databases.length+' 库 · '+m.disk.length+' 份备份 · '+price+state
}

// 便携版仅传递经过白名单限制的模拟指令与业务时钟。导入不接受 SQL、路径、调用目标或任意对象。
const invalid='存档含有不完整或不合法的模拟实验记录。'
function keys(a,list){
  assert(a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===list.length&&
    list.every(k=>Object.hasOwn(a,k)),invalid)
}
function validTime(n){
  return Number.isSafeInteger(n)&&n>=Date.UTC(2000,0,1)&&n<=Date.UTC(2200,0,1)
}
function validateAction(a,m){
  const base=['at','op']
  assert(validTime(a?.at)&&a.at>=m.ticks+1000&&typeof a.op==='string',invalid)
  if(a.op==='create'||a.op==='model'){
    keys(a,[...base,'model'])
    assert(typeof a.model==='string'&&Object.hasOwn(C.models,a.model),invalid)
  }else if(a.op==='backup'){
    keys(a,[...base,'kind','guid','copy','checksum','name','label'])
    assert(typeof a.kind==='string'&&Object.hasOwn(C.kinds,a.kind)&&typeof a.guid==='string'&&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(a.guid)&&
      !m.history.some(h=>h.guid===a.guid)&&typeof a.copy==='boolean'&&typeof a.checksum==='boolean'&&
      typeof a.name==='string'&&a.name.length<=120&&!/[\\/]/.test(a.name)&&typeof a.label==='string',invalid)
  }else if(a.op==='restore'){
    keys(a,[...base,'slot','ids','recover'])
    assert([1,2,3].includes(a.slot)&&typeof a.recover==='boolean'&&Array.isArray(a.ids)&&
      a.ids.length>0&&a.ids.length<=40&&a.ids.every(id=>typeof id==='string'&&/^[1-9]\d{0,2}$/.test(id)),invalid)
  }else{
    keys(a,base)
    assert(/^0[0-8]$/.test(a.op),invalid)
  }
}
function portableName(kind,n){
  const suffix=kind==='L'?'_Log'+n+'.trn':(kind==='I'?'_diff':'')+(n===1?'':'_'+n)+'.bak'
  return g.Course24.database+suffix
}
function unpack(packet,s,step=s.step??1){
  // 所有校验均在临时对象完成；任何错误不得污染正在演示的现场。
  return Object.assign(s,rebuild(packet,{...s},true,step))
}
function rebuild(packet,s,portable,step){
  assert(packet?.version===1,'此实验存档版本不兼容，请用原版本重新导出。')
  keys(packet,['version','actions','now'])
  assert(Array.isArray(packet.actions)&&packet.actions.length<=256,invalid)
  reset(s)
  if(portable)setMail(s,step)
  const counts={D:0,I:0,L:0}
  for(const a of packet.actions){
    validateAction(a,s.meta)
    let eventStep=0
    if(portable){
      // 便携文件中的真实步骤可能与当前幕不同。按实际操作重建，不提前写入下一幕的事故或验收。
      if(a.op==='backup')eventStep=a.kind==='D'?2:a.kind==='I'?3:counts.L?7:5
      else if(a.op==='restore')eventStep=a.slot===3?7:4
      else eventStep=({'02':3,'03':4,'04':4,'05':5,'06':6,'07':7,'08':8})[a.op]||2
    }
    if(portable&&a.op==='backup'){
      assert(a.name===portableName(a.kind,++counts[a.kind])&&a.label===backupName(a.kind),invalid)
      const local={...a,name:s.meta.root+a.name.slice(g.Course24.database.length)}
      run(s,local,eventStep,local)
    }else run(s,a,eventStep,a)
  }
  assert(packet.now===0&&!s.meta.ticks||validTime(packet.now)&&packet.now>=s.meta.ticks,invalid)
  s.groupCursor=s.incident?4:0
  s.meta.ticks=packet.now
  if(packet.now)s.meta.now=new Date(packet.now).toISOString().slice(0,23).replace('T',' ')
  return s
}
function validateMeta(m){
  assert(m?.mode==='simulation'&&m.engineKey==='offline'&&Array.isArray(m.actions),'此旧实验没有模拟操作记录，请另选新版教学模拟存档。')
  const s={sid:m.context.round,experimentId:m.experimentId,experimentName:m.experimentName,path:'C',meta:m}
  const copy=rebuild({version:1,actions:m.actions,now:m.ticks},s,false).meta
  // 目录筛选、历史轮次和文件链校验标记仅属本机视图。核对业务记录、文件、LSN、还原及事件。
  for(const key of ['safe','before','checked','databases','restores','events','actions','paths'])
    assert(JSON.stringify(m[key])===JSON.stringify(copy[key]),invalid)
  assert(m.history.length===copy.history.length&&m.disk.length===copy.disk.length,invalid)
  for(let i=0;i<m.history.length;i++){
    for(const key of ['type','id','file','first','last','base','checkpoint','baseGuid','diffBase','guid','start','finish','snapshot','events','size'])
      assert(JSON.stringify(m.history[i][key])===JSON.stringify(copy.history[i][key]),invalid)
    for(const key of ['name','file','dir','guid','bytes','modified','experimentId','mode','status','sim'])
      assert(m.disk[i][key]===copy.disk[i][key],invalid)
  }
  return true
}
function pack(m){
  validateMeta(m)
  // 跨电脑时由目标课程生成虚拟文件名与标签，避免携带自定义名中的个人信息。
  const counts={D:0,I:0,L:0}
  const actions=structuredClone(m.actions)
  for(const a of actions){
    if(a.op!=='backup')continue
    a.name=portableName(a.kind,++counts[a.kind])
    a.label=backupName(a.kind)
  }
  return {version:1,actions,now:m.ticks}
}
g.Chapters24=Object.freeze({chapters,points,build,label,summary,validateMeta,pack,unpack})
})(globalThis)
