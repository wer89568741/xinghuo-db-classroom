// 数据库课程执行适配器。其余界面通过 Platform24.lab() 使用，运行模式、实验空间与课程分别选择。
;(function(g){
'use strict'
const {request,registerLab,env,fs,backup}=g.Platform24,C=g.X24
const offline=s=>s.path==='C'
const basename=p=>p.slice(p.lastIndexOf('\\')+1)
function toCommand(m,r){
  const {file,devices,files,...command}=r
  if(r.op==='backup'){
    const mount=(m.mounts||[])
      .filter(d=>d.path&&typeof file==='string'&&d.path+basename(file)===file)
      .sort((a,b)=>b.path.length-a.path.length)[0]
    C.assert(mount&&!mount.error,mount?.error||'备份目录不可用，请刷新。')
    command.location={id:mount.id,name:basename(file)}
  }else if(r.op==='restore'){
    command.deviceIds=m.history.filter(h=>devices?.includes(h.file)).map(h=>h.id)
    const missing=(devices||[]).filter(f=>!m.history.some(h=>h.file===f))
    if(missing.length){
      command.deviceLocations=missing.map(f=>{
        const mount=(m.mounts||[])
          .filter(d=>d.path&&typeof f==='string'&&d.path+basename(f)===f)
          .sort((a,b)=>b.path.length-a.path.length)[0]
        C.assert(mount&&!mount.error,mount?.error||'备份目录不可用，请刷新。')
        return {id:mount.id,name:basename(f)}
      })
    }
    command.outputs=files.map((p,i)=>({id:i?'log':'data',name:basename(p)}))
  }
  return {...command,engineKey:m.engineKey,spaceId:m.spaceId||undefined}
}
function connect(s){
  if(offline(s)){
    const meta=Sim24.resume(s.meta,s.sid,s.spaceId)
    return Promise.resolve({meta,envStatus:Sim24.envStatus(meta,s.sid),spaces:Sim24.spaces(meta,s.sid),busy:false})
  }
  return request('connect',{sid:s.sid,...(s.spaceId&&s.spaceId!=='simulation'?{spaceId:s.spaceId}:{})})
}
// 接续同一轮时只采用服务确认的库、空间和介质。旧证据不能跨实例、工作空间或库重建复用。
function synchronize(s,data){
  const prev=s.meta,m=data.meta
  C.assert(!data.busy,'该轮还有未结束的操作，请稍后刷新。')
  C.assert(m.context?.round===s.sid&&m.context.course===Course24.id&&m.context.episode===Course24.episode&&
    m.context.mode===(offline(s)?'simulation':'local'),'服务返回的实验轮次、模式或课程不匹配。')
  C.assert(!prev?.engineKey||prev.engineKey==='offline'||m.engineKey==='offline'||prev.engineKey===m.engineKey,
    '实例或登录身份已改变，请开始独立新实验。')
  const old=C.dbAt(prev,prev.root),next=C.dbAt(m,m.root)
  const prevSpace=prev.spaceId||prev.activeSpace?.spaceId||''
  const nextSpace=m.spaceId||m.activeSpace?.spaceId||data.envStatus?.activeSpace?.spaceId||(offline(s)?'simulation':'default')
  if(prev.context?.workspace!==m.context.workspace||prev.root!==m.root||prevSpace!==nextSpace||
    old?.round!==next?.round||old?.dbGuid!==next?.dbGuid||old?.owned!==next?.owned){
    s.book={};s.signed=null;s.deferred=null;s.reviewDue=false
    delete s.sql.lastDevice
  }
  m.spaceId=nextSpace
  s.meta=m
  s.spaceId=nextSpace
  s.envMode=offline(s)?'simulation':'real'
  if(offline(s))s.viewMode='simulation'
  else if(data.envStatus?.activeSpace?.isProtectedLegacy||data.envStatus?.activeSpace?.readOnly)s.viewMode='view_existing'
  else s.viewMode='active_space'
  if(s.sql.db!=='master'&&C.dbAt(m,s.sql.db)?.state!=='ONLINE')s.sql.db='master'
  if(s.signed&&Proof24.checklist(s).some(x=>x.id!=='ship'&&!x.proof))s.signed=null
}
function validate(s,r){
  const p=C.validate(s.meta,r,LAB24)
  if(p.id==='06')C.assert(s.meta.safe&&r.confirmIncident,'请先记下 05 的服务器时间，再确认改价演练。')
  return p
}
function submit(s,p){
  if(offline(s))return {result:Sim24.simulate(s.meta,p.req)}
  const command=toCommand(s.meta,p.req)
  return {accepted:request('submit',{sid:s.sid,job:p.job,spaceId:s.spaceId||undefined,request:command})}
}
async function inspect(s,files,extra={}){
  const {meta:m,sid}=s
  if(offline(s)){
    if(Array.isArray(files)&&files.length){
      return Sim24.inspect(m,files,extra)
    }
    return {disk:m.disk,mounts:m.mounts,history:m.history,checked:[]}
  }
  if(Array.isArray(files)&&files.length){
    const data=await backup.inspect({sid,engineKey:m.engineKey,spaceId:s.spaceId||undefined,files,...extra})
    C.assert(data.root===m.root&&data.engineKey===m.engineKey,'工作空间已切换，请刷新。')
    return data
  }
  const data=await request('files',{sid,engineKey:m.engineKey,spaceId:s.spaceId||undefined})
  C.assert(data.root===m.root&&data.engineKey===m.engineKey,'工作空间已切换，请刷新。')
  return data
}
function envStatus(s){
  if(offline(s))return Promise.resolve(Sim24.envStatus(s.meta,s.sid))
  return env.status(s.sid,s.spaceId&&s.spaceId!=='simulation'?s.spaceId:undefined)
}
function envSpaces(s){
  if(offline(s))return Promise.resolve({activeSpaceId:s.spaceId||'simulation',defaultRoot:Course24.database,spaces:Sim24.spaces(s.meta,s.sid),protectedDbs:[]})
  return env.spaces(s.sid)
}
function createSpace(s,prefix){
  if(offline(s))return Promise.resolve(Sim24.createSpace(s.sid,prefix))
  return env.createSpace(s.sid,prefix)
}
function selectSpace(s,spaceId){
  if(offline(s)){
    const meta=Sim24.resume(s.meta,s.sid,spaceId)
    return Promise.resolve({activeSpace:meta.activeSpace,meta,envStatus:Sim24.envStatus(meta,s.sid)})
  }
  return env.selectSpace(s.sid,spaceId)
}
function setMode(s,mode){
  if(!g.Platform24.service)return Promise.resolve({mode,envStatus:Sim24.envStatus(s.meta,s.sid)})
  return env.setMode(s.sid,mode)
}
function backupHistory(s,db){
  if(offline(s))return Promise.resolve(Sim24.backupHistory(s.meta,db))
  return backup.history({sid:s.sid,spaceId:s.spaceId||undefined,...(db?{db}:{})})
}
function fsList(s,dirPath){
  if(offline(s))return Promise.resolve(Sim24.fsList(s.meta,dirPath))
  return fs.list({sid:s.sid,spaceId:s.spaceId||undefined,...(dirPath?{path:dirPath}:{})})
}
function fsProperties(s,file){
  if(offline(s))return Promise.resolve(Sim24.fsProperties(s.meta,file))
  return fs.properties({sid:s.sid,spaceId:s.spaceId||undefined,file})
}
function record(s,r,result){
  const receipt=Proof24.capture(s,r,result)
  return {type:result.error?'failed':result.mismatch?'mismatch':receipt?'verified':'completed',
    operation:r.op,script:result.id,receipt,round:s.sid}
}
function modeLabel(s,ready){
  if(offline(s))return '模拟数据库 · 教学模拟'
  if(!ready)return '实连未就绪'
  if(s.meta?.mockFixture)return '离线夹具验证（非真实 SQL Server）'
  const root=s.meta?.root||Course24.database
  const src=C.dbAt(s.meta,root)
  if(s.viewMode==='view_existing'||src?.isProtectedLegacy)return 'SQL Server 实测 · 已有库只读'
  if(root!==Course24.database)return 'SQL Server 实测 · 独立空间 '+root
  return 'SQL Server 实测 · '+root
}
registerLab('sqlserver',{
  connect,synchronize,validate,submit,inspect,record,toCommand,
  envStatus,envSpaces,createSpace,selectSpace,setMode,backupHistory,fsList,fsProperties,
  initial:(sid,root,spaceId)=>Sim24.newSim(sid,root,spaceId),
  resume:s=>synchronize(s,{meta:Sim24.resume(s.meta,s.sid,s.spaceId),envStatus:Sim24.envStatus(s.meta,s.sid)}),
  receipt:(s,id)=>Proof24.receipt(s,id),
  hasSource:s=>!!C.dbAt(s.meta,s.meta.root)?.owned,
  modeLabel,
  progress:p=>request('progress',{sid:p.sid,job:p.job}),
  catalog:s=>s.meta,checklist:s=>Proof24.checklist(s)
})
})(globalThis)
