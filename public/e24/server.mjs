// 第 24 课本机服务（AG12）。仅监听回环地址。
// SQL 操作有独立任务编号；页面停播、关闭时不重复提交；支持 --port、PORT、--fixture 离线夹具模式与 AG11 /api/env/* 接口。
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {engine,identity} from './engine.mjs'
import {classroomMessage,READ_ONLY_ERROR} from './file-service.mjs'
import {REAL_DELETE_ENABLED,REAL_DELETE_LOCKED_CODE,REAL_DELETE_LOCKED_REASON,assertRealDeleteBlocked} from './env-ownership.mjs'
import {ask,speak,setKeys,keyStatus} from './agents.mjs'

const root=path.dirname(fileURLToPath(import.meta.url))
const platformSharedRoot=path.resolve(root,'..','platform','shared')
const platformCoreRoot=path.resolve(root,'..','platform','core')
const PROBE_SID='00000000-0000-4000-8000-000000000000'
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wav':'audio/wav','.mp3':'audio/mpeg','.txt':'text/plain; charset=utf-8'}

function parseCli(argv){
  const qa=argv.includes('--qa')
  const open=argv.includes('--open')
  let portArg=null
  let fixturePath=process.env.E24_FIXTURE||''
  for(let i=0;i<argv.length;i++){
    const a=argv[i]
    if(a==='--port'&&argv[i+1]){portArg=Number(argv[++i])}
    else if(a.startsWith('--port=')){portArg=Number(a.slice(7))}
    else if(a==='--fixture'&&argv[i+1]){fixturePath=argv[++i]}
    else if(a.startsWith('--fixture=')){fixturePath=a.slice(10)}
  }
  const envPort=process.env.PORT&&/^\d+$/.test(process.env.PORT)?Number(process.env.PORT):null
  const positional=argv.find((a,i)=>/^\d+$/.test(a)&&argv[i-1]!=='--port')
  const port=portArg??envPort??(positional!==undefined?Number(positional):4274)
  return {qa,open,port,fixturePath}
}

function loadFixture(fixtureInput){
  if(!fixtureInput)return null
  if(typeof fixtureInput==='object')return fixtureInput
  const resolved=path.resolve(String(fixtureInput))
  return JSON.parse(fs.readFileSync(resolved,'utf8'))
}

function computeEdition(qa,mockFixture){
  const hash=createHash('sha256')
  for(const file of fs.readdirSync(root).sort().filter(n=>/\.(?:js|mjs|ps1|css|html)$/.test(n))){
    hash.update(fs.readFileSync(path.join(root,file)))
  }
  for(const dir of ['opening','living','shoulder']){
    const hostJs=path.join(root,dir,'host.js')
    if(fs.existsSync(hostJs))hash.update(fs.readFileSync(hostJs))
  }
  return 'e24-4-'+hash.digest('hex').slice(0,12)+(qa?'QA':'')+(mockFixture?'FX':'')
}

const send=(res,code,data)=>{
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
  res.end(JSON.stringify(data))
}
const fail=text=>({error:true,results:[],messages:[{kind:'error',text}]})

async function parse(req){
  const list=[]
  let n=0
  for await (const buf of req){
    n+=buf.length
    if(n>160000)throw Error('请求过长。')
    list.push(buf)
  }
  try{
    const value=JSON.parse(Buffer.concat(list).toString('utf8'))
    if(!value||Array.isArray(value)||typeof value!=='object')throw Error()
    return value
  }catch{throw Error('格式错误。')}
}

function fallbackOfflineEnvStatus(errMsg,mockFixture){
  const msg=classroomMessage(errMsg||'本机 SQL Server 不可用或连接中断。')
  return {
    adapterId:'db-env-adapter',
    courseId:'database',
    episodeId:'E24',
    checkedAt:new Date().toISOString(),
    nonDestructive:true,
    mockFixture:Boolean(mockFixture),
    mode:'real',
    sqlConnected:false,
    overallStatus:'offline',
    issueCount:1,
    blockingCount:1,
    statusBannerText:'本机 SQL Server 未连接（可切模拟环境）',
    honestNotice:mockFixture
      ?'离线夹具验证环境（未连接真实 SQL Server）：'+msg
      :'未能连接本机 SQL Server 实例：'+msg+' 可切换至“使用模拟环境”继续演示。',
    protectedLegacyDetected:false,
    protectedDbsPresent:[],
    canCreateSpace:false,
    activeSpace:{
      spaceId:'default',label:'标准实验库 (XiangNong_Lab)',rootDb:'XiangNong_Lab',
      databases:['XiangNong_Lab','XiangNong_Lab_Full','XiangNong_Lab_Diff','XiangNong_Lab_Time'],
      backupPrefix:'XiangNong_Lab',backupSubdir:'',mode:'real',ownership:'protected_five',
      readOnly:true,isDefault:true,isProtectedLegacy:false,createdAt:'',sid:null
    },
    recommendedActions:['use_simulation'],
    checks:[{
      id:'sql-connection',title:'SQL Server 实例连接',status:'offline',affectsTeaching:true,
      summary:'无法连接本机 SQL Server 实例',detail:msg,
      actionHint:'请确认 SQL Server 服务已启动，或切换至“使用模拟环境”。',
      canContinueRehearsal:true,category:'service'
    }]
  }
}

const FORBIDDEN_FS_PATHS=new Set(['/api/fs/delete','/api/fs/rename','/api/fs/move','/api/fs/rm','/api/fs/unlink'])
const FORBIDDEN_FS_OPS=new Set(['delete','rename','move','rm','unlink'])

export function createAppServer({qa=false,fixture=null,sql:customSql=null}={}){
  const loadedFixture=loadFixture(fixture)
  const mockFixture=Boolean(loadedFixture)
  const sql=customSql||engine({qa,fixture:loadedFixture})
  const edition=computeEdition(qa,mockFixture)
  const jobs=new Map(),locks=new Set()

  function submit(data){
    const {sid,job,request,spaceId}=data
    identity(sid,qa,spaceId||request?.spaceId||'')
    if(!/^[0-9a-f-]{36}$/.test(job)||!request||typeof request!=='object')throw Error('缺少提交编号或内容。')
    if(FORBIDDEN_FS_OPS.has(request.op))throw Error(READ_ONLY_ERROR)
    if(jobs.has(job)){
      if(jobs.get(job).sid!==sid)throw Error('编号冲突。')
      return
    }
    if(locks.has(sid))throw Error('此实验还有一项操作未结束，请先刷新状态。')
    for(const [key,x] of jobs)if(x.done&&jobs.size>=120)jobs.delete(key)
    locks.add(sid)
    const item={sid,done:false}
    jobs.set(job,item)
    const payload=spaceId&&!request.spaceId?{...request,spaceId}:request
    sql.perform(sid,payload).then(result=>{
      for(const msg of result.messages)msg.text=classroomMessage(msg.text,msg.number)
      item.result=result
    }).catch(err=>{item.result=fail(classroomMessage(err.message))})
     .finally(()=>{item.done=true;locks.delete(sid)})
  }

  async function route(req,res){
    const host=req.headers.host
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    if(!['127.0.0.1:'+req.socket.localPort,'localhost:'+req.socket.localPort].includes(host))return send(res,403,{})
    const origin='http://'+host
    if(req.headers.origin&&req.headers.origin!==origin)return send(res,403,{})
    const u=new URL(req.url,origin)
    if(u.origin!==origin)return send(res,403,{})
    const name=decodeURIComponent(u.pathname)

    // 拦截任何企图删除/重命名/移动真实文件的 /api/fs/* 请求
    if(name.startsWith('/api/fs/')){
      if(FORBIDDEN_FS_PATHS.has(name)||['DELETE','PUT','PATCH'].includes(req.method)){
        return send(res,403,{error:READ_ONLY_ERROR})
      }
    }
    // 拦截任何企图通过 HTTP DELETE 删除真实实验资源的请求（真实删除总开关硬锁定关闭）
    if(name.startsWith('/api/env/')&&req.method==='DELETE'){
      return send(res,403,{ok:false,error:REAL_DELETE_LOCKED_REASON,code:REAL_DELETE_LOCKED_CODE,realDeleteEnabled:false})
    }

    // 只读 GET 探针（含 AG11 / AG14-B 公共控制台只读接口）
    if(name==='/api/version'&&req.method==='GET'){
      return send(res,200,{edition,...keyStatus(),port:req.socket.localPort,mockFixture,realDeleteEnabled:REAL_DELETE_ENABLED,apiVersion:'ag14b-1'})
    }
    if(name==='/api/env/status'&&req.method==='GET'){
      const sid=u.searchParams.get('sid')||PROBE_SID
      const spaceId=u.searchParams.get('spaceId')||undefined
      try{
        return send(res,200,await sql.envStatus(sid,{spaceId}))
      }catch(err){
        return send(res,200,fallbackOfflineEnvStatus(err.message,mockFixture))
      }
    }
    if(name==='/api/env/spaces'&&req.method==='GET'){
      const sid=u.searchParams.get('sid')||PROBE_SID
      return send(res,200,await sql.listSpaces(sid))
    }

    if(name.startsWith('/api/')){
      const ctype=String(req.headers['content-type']||'').split(';')[0].trim().toLowerCase()
      if(req.method!=='POST'||req.headers.origin!==origin||ctype!=='application/json'||req.headers['x-e24']!=='3'){
        return send(res,403,{})
      }
      const data=await parse(req)
      if(name.startsWith('/api/fs/')&&FORBIDDEN_FS_OPS.has(data.op)){
        return send(res,403,{error:READ_ONLY_ERROR})
      }
      if(name==='/api/keys'){
        return send(res,200,setKeys(data,{persist:!qa}))
      }
      if(name==='/api/connect'){
        const m=await sql.meta(data.sid,{spaceId:data.spaceId,experimentId:data.experimentId})
        let envStatus=null,spaces=null
        try{envStatus=await sql.envStatus(data.sid,{spaceId:data.spaceId})}catch(err){envStatus=fallbackOfflineEnvStatus(err.message,mockFixture)}
        try{
          const sp=await sql.listSpaces(data.sid)
          spaces=Array.isArray(sp)?sp:(sp?.spaces||[])
        }catch{}
        return send(res,200,{meta:m,envStatus,spaces,...keyStatus(),busy:locks.has(data.sid),realDeleteEnabled:REAL_DELETE_ENABLED})
      }
      if(name==='/api/files'){
        if(locks.has(data.sid))throw Error('本轮操作尚未结束，请稍后刷新文件。')
        return send(res,200,await sql.media(data))
      }
      if(name==='/api/fs/list'){
        if(locks.has(data.sid))throw Error('本轮操作尚未结束，请稍后刷新文件。')
        return send(res,200,await sql.fsList(data))
      }
      if(name==='/api/fs/properties'){
        return send(res,200,await sql.fsProperties(data))
      }
      if(name==='/api/backup/history'){
        return send(res,200,await sql.backupHistory(data))
      }
      if(name==='/api/backup/inspect'){
        if(locks.has(data.sid))throw Error('本轮操作尚未结束，请稍后执行备份头校验。')
        return send(res,200,await sql.inspectBackup(data))
      }
      if(name==='/api/env/status'){
        const sid=data.sid||PROBE_SID
        try{
          return send(res,200,await sql.envStatus(sid,{spaceId:data.spaceId}))
        }catch(err){
          return send(res,200,fallbackOfflineEnvStatus(err.message,mockFixture))
        }
      }
      if(name==='/api/env/spaces'){
        return send(res,200,await sql.listSpaces(data.sid||PROBE_SID))
      }
      if(name==='/api/env/create-space'){
        if(locks.has(data.sid))throw Error('此实验还有一项操作未结束，请先等待完成后再创建新空间。')
        return send(res,200,await sql.createSpace(data.sid,{prefix:data.prefix,experimentId:data.experimentId}))
      }
      if(name==='/api/env/select-space'){
        if(locks.has(data.sid))throw Error('此实验还有一项操作未结束，请先等待完成后再切换空间。')
        return send(res,200,await sql.selectSpace(data.sid,data.spaceId,{experimentId:data.experimentId}))
      }
      if(name==='/api/env/mode'){
        return send(res,200,await sql.setMode(data.sid,data.mode))
      }
      if(name==='/api/env/cleanup-plan'){
        return send(res,200,await sql.cleanupPlan({
          sid:data.sid||PROBE_SID,
          spaceId:data.spaceId,
          experiments:Array.isArray(data.experiments)?data.experiments:[],
          selectedExperimentIds:data.selectedExperimentIds,
          activeExperimentId:data.activeExperimentId
        }))
      }
      if(name==='/api/env/cleanup-execute'){
        // 绝不允许通过 query 参数或 body 参数绕过真实删除锁定开关
        const queryBypass=u.searchParams.get('allowRealDelete')==='1'||u.searchParams.get('realDelete')==='1'||u.searchParams.get('enableRealDelete')==='1'
        const guard=assertRealDeleteBlocked(queryBypass?{...data,allowRealDelete:true}:data)
        if(!guard.allowed){
          return send(res,403,guard)
        }
        const out=await sql.cleanupExecute(data)
        return send(res,out.ok?200:403,out)
      }
      if(name==='/api/submit'){
        submit(data)
        return send(res,202,{accepted:true,job:data.job})
      }
      if(name==='/api/progress'){
        const item=jobs.get(data.job)
        if(!item||item.sid!==data.sid)return send(res,404,{error:'本机服务没有这项记录。请刷新对象树及备份历史，核实后再继续。'})
        return send(res,200,{done:item.done,result:item.result})
      }
      const ac=new AbortController()
      res.once('close',()=>{if(!res.writableEnded)ac.abort()})
      if(name==='/api/ask')return send(res,200,await ask(data,ac.signal))
      if(name==='/api/voice'){
        const sound=await speak(data,ac.signal)
        if(!sound)return send(res,200,{mode:'subtitle'})
        res.writeHead(200,{'Content-Type':'audio/wav','Cache-Control':'no-store'});return res.end(sound)
      }
      return send(res,404,{})
    }

    if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,{})
    // AG14 阶段二：独立启动（启动第24课.cmd）同样只读映射 ../platform/shared/* 与 ../platform/core/*
    const sharedPrefix=name.startsWith('/platform/shared/')?'/platform/shared/':name.startsWith('/shared/')?'/shared/':''
    const corePrefix=name.startsWith('/platform/core/')?'/platform/core/':name.startsWith('/core/')?'/core/':''
    if(sharedPrefix||corePrefix){
      const baseDir=sharedPrefix?platformSharedRoot:platformCoreRoot
      const sub=name.slice((sharedPrefix||corePrefix).length)
      const ext=path.extname(sub).toLowerCase()
      const type=mime[ext]
      if(!type||!/^[\w./-]+\.(?:js|mjs|css|json|svg|png|jpg|webp)$/.test(sub)||sub.includes('..'))return send(res,404,{})
      const target=path.resolve(baseDir,sub)
      if(!fs.existsSync(target)||!fs.statSync(target).isFile())return send(res,404,{})
      const realBase=fs.realpathSync(baseDir),realTarget=fs.realpathSync(target)
      if(!realTarget.startsWith(realBase+path.sep))return send(res,404,{})
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'})
      if(req.method==='HEAD')return res.end()
      fs.createReadStream(realTarget).on('error',()=>res.destroy()).pipe(res)
      return
    }
    const rel=name==='/'?'index.html':name.slice(1)
    const type=mime[path.extname(rel)]
    const scene=/^(?:(?:opening|living|shoulder)\/host\.js|(?:opening\/assets\/(?:(?:run|meet)\/)?|living\/assets\/|shoulder\/)[\w-]+\.(?:jpg|png|svg))$/.test(rel)
    if(!type||(!scene&&!/^(?:(?:assets|voice)\/)?[a-zA-Z0-9_\u3400-\u9fff.-]+$/.test(rel)))return send(res,404,{})
    const file=path.join(root,rel)
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()||!fs.realpathSync(file).startsWith(fs.realpathSync(root)+path.sep))return send(res,404,{})
    const samples=rel==='课前试音.html'?' https://g-adoc.alcasset.com':''
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache','Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:"+samples+"; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'"})
    if(req.method==='HEAD')return res.end()
    fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res)
  }

  const server=http.createServer((req,res)=>route(req,res).catch(err=>{
    if(!res.headersSent&&!res.destroyed)send(res,400,{error:classroomMessage(err.message)})
  }))

  return {server,sql,edition,locks,mockFixture}
}

const isMain=process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)

if(isMain){
  const {qa,open,port:initialPort,fixturePath}=parseCli(process.argv.slice(2))
  const {server,sql,edition,locks,mockFixture}=createAppServer({qa,fixture:fixturePath||null})

  function hello(port,reused=false){
    const url=`http://127.0.0.1:${port}/`
    console.log('星火数科 · 陆工休假的一天  '+url+(mockFixture?' [离线夹具验证环境 · 未连接真实 SQL Server]':''))
    console.log(reused?'已打开同版本服务。':'请保留此窗口。课后确认操作结束，再关闭窗口。')
    if(open){
      const child=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,detached:true,stdio:'ignore'})
      child.on('error',()=>console.log('请在浏览器打开上方本机地址。'));child.unref()
    }
  }

  async function start(port,tries=6){
    if(!Number.isSafeInteger(port)||port<0||port>65535)throw Error('端口错误。')
    try{
      await new Promise((resolve,reject)=>{
        const bad=e=>{server.removeListener('listening',ok);reject(e)}
        const ok=()=>{server.removeListener('error',bad);resolve()}
        server.once('error',bad);server.once('listening',ok);server.listen(port,'127.0.0.1')
      })
      hello(server.address().port)
    }catch(e){
      if(e.code!=='EADDRINUSE'||!tries)throw e
      let same=false
      try{
        const res=await fetch('http://127.0.0.1:'+port+'/api/version',{redirect:'error',signal:AbortSignal.timeout(850)})
        same=(await res.json()).edition===edition
      }catch{}
      if(same){hello(port,true);return}
      await start(port+1,tries-1)
    }
  }

  process.on('exit',sql.stop)
  process.on('SIGINT',()=>{if(locks.size)console.log('尚有真实操作未完成，先等待结果。');else{sql.stop();server.close()}})
  await start(initialPort)
}
