// 零依赖桥接。每次操作从指定库开始，PowerShell 不回退到 master，不把 SQL 写入临时文件。
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import './core.js'
const {assert,batches}=globalThis.X24
const script=fileURLToPath(new URL('sql-exec.ps1',import.meta.url))
export const instance=process.env.E24_INSTANCE||process.env.SQL_SERVER||'localhost'
const local=/^(?:localhost|127\.0\.0\.1|\.|\(local\))(?:\\[a-z0-9_]{1,32})?$/i
export const DB_NAME_ALLOWLIST=/^(?:master|(?:XiangNong_Lab(?:_(?:0[2-9]|[1-9]\d{1,3}))?|XN24_01|XN24_S[1-9]\d{0,3}|XH24_T[A-F0-9]{12})(?:_Full|_Diff|_Time)?)$/
export function isAllowedDatabase(db){
  return typeof db==='string'&&DB_NAME_ALLOWLIST.test(db)
}
const workerEnv=()=>Object.fromEntries(Object.entries(process.env).filter(([key])=>/^(?:SystemRoot|WINDIR|PATH|PSModulePath|APPDATA|USERPROFILE|LOCALAPPDATA|TEMP|TMP|ProgramFiles(?:\(x86\))?|ProgramData|COMSPEC|PATHEXT|SystemDrive|USERNAME|USERDOMAIN|PROCESSOR_ARCHITECTURE|OS|HOMEPATH|HOMEDRIVE)$/i.test(key)))
export function bridge({instanceName}={}) {
  const targetInstance=instanceName||instance
  let child=null,pending=null,queue=Promise.resolve()
  const unavailable='未取得本机执行结果。请先刷新状态并核对已提交操作，勿重复提交。'
  function stop(){
    if(child){const c=child;child=null;c.stdin.end();c.kill()}
    if(pending){pending.reject(Error(unavailable));pending=null}
  }
  function start(){
    if(child)return
    const c=child=spawn('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script],
      {windowsHide:true,env:workerEnv(),stdio:['pipe','pipe','ignore']})
    const fail=()=>{if(child===c)stop()}
    c.on('error',fail);c.stdin.on('error',fail);c.on('exit',fail)
    createInterface({input:c.stdout,crlfDelay:Infinity}).on('line',line=>{
      if(child!==c||!pending)return
      try {pending.resolve(JSON.parse(line));pending=null}catch{fail()}
    })
  }
  function query(db,sql) {
    assert(local.test(targetInstance),'E24_INSTANCE 仅支持本机默认或命名实例。')
    assert(isAllowedDatabase(db),'无效的本机实验库：'+db)
    const parts=typeof sql==='string'?batches(sql):sql
    assert(Array.isArray(parts)&&parts.length>0,'缺少执行批次。')
    const input=Buffer.from(JSON.stringify({server:targetInstance,db,batches:parts.map(({sql,start=1})=>({sql,start}))}),'utf8').toString('base64')
    const item=queue.then(()=>new Promise((resolve,reject)=>{
      start()
      const timer=setTimeout(stop,150000+parts.length*5000)
      pending={resolve:data=>{clearTimeout(timer);resolve(data)},reject:e=>{clearTimeout(timer);reject(e)}}
      child.stdin.write(input+'\n')
    }))
    queue=item.catch(()=>{})
    return item
  }
  return {query,stop}
}
