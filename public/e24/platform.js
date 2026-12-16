// 公共能力：同源传输、本地存档、应用及文件关联、按课程选择执行服务、AG11 环境接口代理。普通脚本支持 file://。
;(function(g){
'use strict'
const service=typeof location!=='undefined'&&['http:','https:'].includes(location.protocol)
async function request(action,body,signal){
  if(!service)throw Error('文件模式未连接服务。')
  const base=new URL(document.querySelector('meta[name="practice-api"]')?.content||'./api/',location.href)
  const url=new URL(action,base)
  if(url.origin!==location.origin||!base.pathname.endsWith('/'))throw Error('请使用同源的服务目录。')
  const opts={signal:signal||AbortSignal.timeout(18000),redirect:'error',cache:'no-store',mode:'same-origin'}
  if(body!==undefined)Object.assign(opts,{method:'POST',headers:{'Content-Type':'application/json','X-E24':'3'},body:JSON.stringify(body)})
  const resp=await fetch(url,opts)
  if(resp.ok&&resp.headers.get('content-type')==='audio/wav')return resp.blob()
  let out
  try{out=await resp.json()}catch{throw Error('未识别课堂服务，请检查启动窗口。')}
  if(!resp.ok)throw Error(out.error||'课堂服务不可用。')
  return out
}
const agents={
  status:()=>request('version'),configure:data=>request('keys',data),
  ask:(data,signal)=>request('ask',data,signal),voice:(data,signal)=>request('voice',data,signal)
}
// AG11 公共环境管理接口客户端（委托 /api/env/*，不在本课复制平台启动器）
const env={
  status:(sid,spaceId)=>request('env/status',{sid,...(spaceId?{spaceId}:{})}),
  spaces:(sid)=>request('env/spaces?sid='+encodeURIComponent(sid||'')),
  createSpace:(sid,prefix)=>request('env/create-space',{sid,...(prefix?{prefix}:{})}),
  selectSpace:(sid,spaceId)=>request('env/select-space',{sid,spaceId}),
  setMode:(sid,mode)=>request('env/mode',{sid,mode})
}
const fs={
  list:(data)=>request('fs/list',data),
  properties:(data)=>request('fs/properties',data)
}
const backup={
  history:(data)=>request('backup/history',data),
  inspect:(data)=>request('backup/inspect',data)
}
async function platformRequest(path,opts={}){
  if(!service)return null
  try{
    const url=new URL(path,location.origin)
    if(url.origin!==location.origin)return null
    const fetchOpts={
      method:opts.method||'GET',
      signal:opts.signal||AbortSignal.timeout(10000),
      redirect:'error',
      cache:'no-store',
      mode:'same-origin'
    }
    if(opts.body!==undefined){
      fetchOpts.headers={'Content-Type':'application/json'}
      fetchOpts.body=JSON.stringify(opts.body)
    }
    const resp=await fetch(url,fetchOpts)
    if(!resp.ok)return null
    return await resp.json()
  }catch{
    return null
  }
}
const envCenterApi={
  listExperiments:(params={})=>{
    const q=new URLSearchParams()
    for(const [k,v] of Object.entries(params||{}))if(v!==undefined&&v!==null&&v!=='')q.set(k,String(v))
    const qs=q.toString()
    return platformRequest('/api/env-center/experiments'+(qs?'?'+qs:''))
  },
  getExperiment:(id)=>id?platformRequest('/api/env-center/experiments/'+encodeURIComponent(id)):Promise.resolve(null),
  createExperiment:(payload)=>platformRequest('/api/env-center/experiments',{method:'POST',body:payload}),
  patchExperiment:(id,payload)=>id?platformRequest('/api/env-center/experiments/'+encodeURIComponent(id),{method:'PATCH',body:payload}):Promise.resolve(null),
  continueExperiment:(id,payload={})=>id?platformRequest('/api/env-center/experiments/'+encodeURIComponent(id)+'/continue',{method:'POST',body:payload}):Promise.resolve(null),
  restartExperiment:(id,payload={})=>id?platformRequest('/api/env-center/experiments/'+encodeURIComponent(id)+'/restart',{method:'POST',body:payload}):Promise.resolve(null),
  getPreferences:()=>platformRequest('/api/env-center/preferences')
}
function emitFilesChanged(detail={}){
  if(typeof window!=='undefined'&&typeof CustomEvent==='function'){
    window.dispatchEvent(new CustomEvent('e24:files-changed',{detail}))
  }
}
function registry(){
  const apps=new Map(),types=new Map()
  function add(app){
    if(!/^[a-z][\w-]*$/.test(app.id)||apps.has(app.id)||typeof app.view!=='function')throw Error('应用注册无效')
    apps.set(app.id,app)
    for(const type of app.accepts||[])types.set(type.toLowerCase(),app)
  }
  function openFile(file){
    const app=types.get(file.name.split('.').at(-1).toLowerCase())
    if(!app?.openFile)return false
    app.openFile(file)
    return true
  }
  return {add,openFile,has:id=>apps.has(id),get:id=>apps.get(id),list:()=>[...apps.values()]}
}
const apps=registry()
const engines=new Map()
function registerLab(name,adapter){engines.set(name,adapter)}
function lab(){
  const provider=engines.get(g.Course24.engine)
  if(!provider)throw Error('本课未加载实验服务。')
  return provider
}
// 按作用域区分课堂剧情、个人实训和工位视图。当前同一次本地写入可一并恢复（含 AG12/AG14-B 实验空间、模式与实验标识）。
const practiceKeys=new Set(['meta','pending','book','trace','signed','reviewDue','deferred','hand','notes','prediction','spaceId','envMode','viewMode','envChosen','experimentId','experimentName','incident',...(g.Course24?.practiceKeys||[])])
const viewKeys=new Set(['desk','font','volume','voice','ai','quiet','phase','seconds','timing','doc'])
function snapshot(state){
  const context=state.meta.context||g.Course24.scope(state.path==='C'?'simulation':'local',state.sid,null)
  const data={schema:4,context,story:{},practice:{},view:{}}
  for(const [key,value] of Object.entries(state)){
    const section=practiceKeys.has(key)?'practice':viewKeys.has(key)?'view':'story'
    data[section][key]=value
  }
  return data
}
function restore(data){
  if(data?.schema==null)return data
  if(data.schema!==4)return null
  const c=data.context
  const cfg=g.Course24
  if(!c||c.course!==cfg.id||c.episode!==cfg.episode||c.round!==data.story.sid||
    c.project!==cfg.project||c.position!==cfg.position||c.environment!==cfg.engine||c.ticket!==cfg.ticket)return null
  const active=data.practice?.meta?.context
  if(active&&['user','role','term','classId','section','workspace','round','course','mode'].some(key=>c[key]!==active[key]))return null
  return {...data.story,...data.practice,...data.view}
}
function localArchive(course,onError,legacy=''){
  const prefix=['xinghuo','v4',course.id,course.episode,course.position,course.project].join(':')
  const read=k=>{
    try{
      const raw=localStorage.getItem(prefix+k)??(legacy?localStorage.getItem(legacy+k):null)
      if(raw==null)return null
      return restore(JSON.parse(raw))
    }catch{onError?.();return null}
  }
  const write=(k,v)=>{
    try{localStorage.setItem(prefix+k,JSON.stringify(k.startsWith(':run:')?snapshot(v):v))}
    catch{onError?.()}
  }
  const remove=k=>{
    try{localStorage.removeItem(prefix+k)}catch{onError?.()}
  }
  const listRunIds=()=>{
    const out=[]
    try{
      const runPrefix=prefix+':run:'
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i)
        if(key&&key.startsWith(runPrefix))out.push(key.slice(runPrefix.length))
      }
    }catch{}
    return out
  }
  return {read,write,remove,listRunIds,prefix}
}
let simFileIndexProvider=null
function setSimFileIndexProvider(fn){simFileIndexProvider=typeof fn==='function'?fn:null}
function getHistoricalSimFiles(excludeExperimentId=''){
  if(!simFileIndexProvider)return []
  try{return simFileIndexProvider(excludeExperimentId)||[]}catch{return []}
}
const timestamp=(d=new Date())=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,19).replace('T',' ')
g.Platform24={timestamp,service,request,platformRequest,envCenterApi,agents,env,fs,backup,emitFilesChanged,registry,apps,registerLab,lab,snapshot,restore,localArchive,setSimFileIndexProvider,getHistoricalSimFiles}
})(globalThis)
