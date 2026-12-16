// 两份 20261215 课包先在 AG06 临时目录组装、双解压、逐件校验并启动。全部通过后才换交付文件。
import assert from 'node:assert/strict'
import {copyFileSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,realpathSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {execFileSync,spawn} from 'node:child_process'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {inventory,sha,unpacked,command} from './tests/package-check.mjs'

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..')
const pub=path.join(repo,'public','e24')
const dist=path.join(repo,'交付')
const runtimeSrc=path.join(dist,'01-本机试讲','runtime')
const oldZip=path.join(dist,'第24课-备份恢复与安全管理-离线课包-20261214.zip')
const oldHashExpected='4469292BBEB677E4DC5F38353B1FB3C088EACC3C3F704E7712C6FD5BF85C54EC'

const teacherZip=path.join(dist,'第24课-陆工休假的一天-教师离线课包-20261215.zip')
const studentZip=path.join(dist,'第24课-备份恢复与安全管理-学生SQL实验包-20261215.zip')

const here=path.dirname(fileURLToPath(import.meta.url))
assert(process.argv.length===2||process.argv.length===3&&process.argv[2]==='--verify-only','未知打包参数')
const verifyOnly=process.argv[2]==='--verify-only'
const retained=path.join(here,'rollback','20261215-1318')
const backupDigests=['9C108C445D21C317DA0D718A89CA18803173A9F146B6D139E6033129279649C6','FA90AF514B8EF50B8F44C45461CB4FE5C34A98E09EAC7758AA24731787FE9060']
const published=[studentZip,teacherZip]
function verifyBaseline(){
  assert.equal(sha(oldZip),oldHashExpected,'20261214 旧包摘要不一致')
  for(const [i,z] of published.entries()){
    const previous=path.join(retained,path.basename(z))
    assert.equal(sha(previous),backupDigests[i],'未核实 13:18 回退副本')
    assert.equal(readFileSync(previous+'.sha256.txt','utf8').trim(),backupDigests[i]+'  '+path.basename(z))
  }
}
verifyBaseline()
command(path.join(pub,'启动第24课.cmd'))
const stageParent=path.join(here,'tmp')
mkdirSync(stageParent,{recursive:true})
assert.equal(realpathSync(stageParent),path.join(realpathSync(here),'tmp'))
const stage=mkdtempSync(path.join(stageParent,'pack-'))
const teacher=path.join(stage,'teacher'),student=path.join(stage,'student')
const manual='第24课_SQLServer备份与还原_学生操作手册.pdf'
const pages=file=>{
  const result=execFileSync('pdfinfo',[file],{encoding:'utf8',windowsHide:true})
  assert.equal(Number(/Pages:\s*(\d+)/.exec(result)?.[1]),14,'学生 PDF 页数异常')
}
const copy=(src,dest)=>{
  const stat=lstatSync(src)
  assert(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1,'仅接收普通源文件')
  mkdirSync(path.dirname(dest),{recursive:true})
  copyFileSync(src,dest)
  assert.equal(sha(src),sha(dest))
}
function assemble(){
  const lab=path.join(pub,'lab')
  for(let i=0;i<=8;i++){
    const names=readdirSync(lab).filter(name=>name.startsWith('0'+i+'-')&&name.endsWith('.sql'))
    assert.equal(names.length,1,'请检查 SQL 序号 0'+i)
    const [file]=names
    if(i!==8)copy(path.join(lab,file),path.join(student,'SQL',file))
    copy(path.join(lab,file),path.join(teacher,'lab',file))
  }
  copy(path.join(here,'学生操作手册',manual),path.join(student,manual))
  copy(path.join(pub,'实验记录.html'),path.join(student,'学生实验记录.html'))
  const roots=`机房检查与应急方案.html 课前试音.html 启动第24课.cmd 实验记录.html 先读我.txt 走课单.html
  agents.mjs app.js applications.js apps.css art.js audition.js bridge.mjs cinema.css cinema.js core.js course.js desktop-icons.js
  desktop.css desktop.js dialogs.js engine.mjs evidence.js explorer.css explorer.js file-service.mjs handbook.js
  index.html lab-bundle.js office.css office.js platform.js server.mjs simulation.js sql-exec.ps1 sql-lab.js
  ssms.css story.js studio.css studio.js style.css ui.js voice-index.js voices.js
  events.js office-mood.js perm-stepper.js sfx-ag13.js ssms-layout.js ssms-polish.css story-ag13.js`.split(/\s+/)
  for(const [,asset] of readFileSync(path.join(pub,'index.html'),'utf8').matchAll(/(?:src|href)="([\w.-]+\.(?:js|css))"/g)){
    assert(roots.includes(asset),'教师包缺少入口依赖 '+asset)
  }
  for(const name of roots)copy(path.join(pub,name),path.join(teacher,name))
  const patterns={
    assets:/^(?:(?:avatar|portrait)-(?:chen|lu|su|tang|xu|zhou)\.jpg|seat-(?:chen|su|tang|xu)(?:-slack)?\.png|glass-door\.jpg|handoff\.jpg|office\.jpg|spark\.svg|xiangjiang\.png)$/,
    voice:/^(?:chen|kefu|lu|su|tang|xu|zhou)(?:Start|Proof|Incident|Diff|Access|End|Pass|Pending|Cup|Call)\.wav$/
  }
  for(const [sub,allowed] of Object.entries(patterns)){
    const files=readdirSync(path.join(pub,sub)).filter(n=>allowed.test(n))
    assert.equal(files.length,sub==='voice'?23:25,sub+' 数量异常')
    for(const file of files)copy(path.join(pub,sub,file),path.join(teacher,sub,file))
  }
  const scenes=['assets/epilogue.png']
  for(const [folder,pattern,count] of [
    ['opening',/^(?:host\.js|assets\/(?:(?:run|meet)\/)?[\w-]+\.(?:png|jpg|svg))$/,135],
    ['living',/^(?:host\.js|assets\/[\w-]+\.(?:jpg|png))$/,109],
    ['shoulder',/^(?:host\.js|(?:chen|tang)-(?:ots-plate|pov-plate|pov-hand|shoulder-fg)\.png)$/,9]
  ]){
    const files=Object.keys(inventory(path.join(pub,folder)))
    assert(files.length===count&&files.every(f=>pattern.test(f)),folder+' 资源清单变化，请核对')
    scenes.push(...files.map(f=>folder+'/'+f))
  }
  for(const name of scenes)copy(path.join(pub,name),path.join(teacher,name))
  for(const name of ['node.exe','LICENSE'])copy(path.join(runtimeSrc,name),path.join(teacher,'runtime',name))
  const files=[inventory(student),inventory(teacher)]
  assert.equal(Object.keys(files[0]).length,10)
  assert.equal(Object.keys(files[1]).length,roots.length+9+25+23+2+scenes.length)
  assert(Object.keys(files[0]).every(n=>n===manual||n==='学生实验记录.html'||/^SQL\/0[0-7]-.+\.sql$/.test(n)))
  assert(!Object.keys(files[1]).some(n=>n.startsWith('lab/99')))
  return files
}
const powershell=(command,src,dest)=>execFileSync('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; "+command],
  {env:{...process.env,XH_SOURCE:src,XH_OUTPUT:dest},stdio:'inherit',windowsHide:true})
const archive=(src,z)=>powershell('Compress-Archive -Path (Join-Path $env:XH_SOURCE "*") -DestinationPath $env:XH_OUTPUT -CompressionLevel Optimal',src,z)
const expand=(z,dst)=>powershell('Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:XH_SOURCE,$env:XH_OUTPUT)',z,dst)

async function smoke(tDir,sDir){
  const node=path.join(tDir,'runtime','node.exe')
  const runtime=execFileSync(node,['-v'],{encoding:'utf8',windowsHide:true}).trim()
  const server=spawn(node,[path.join(tDir,'server.mjs'),'0','--qa'],{cwd:tDir,stdio:['ignore','pipe','ignore'],windowsHide:true})
  const stopped=new Promise(resolve=>server.once('exit',resolve))
  try{
    const url=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('解压包服务启动超时')),18000)
      let text=''
      server.stdout.on('data',chunk=>{
        text+=chunk.toString('utf8')
        const address=text.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
        if(address){clearTimeout(timer);resolve(address)}
      })
      server.once('error',e=>{clearTimeout(timer);reject(e)})
      server.once('exit',()=>{clearTimeout(timer);reject(Error('解压包服务已退出'))})
    })
    const version=await fetch(url+'api/version').then(r=>r.json())
    assert.match(version.edition,/^e24-4-[\da-f]+QA$/)
    for(const resource of ['','走课单.html','机房检查与应急方案.html','实验记录.html','课前试音.html','voice/luCall.wav','assets/xiangjiang.png']){
      const resp=await fetch(url+encodeURI(resource))
      assert.equal(resp.status,200,resource)
      assert((await resp.arrayBuffer()).byteLength>0)
    }
    const data=await fetch(url+'api/connect',{method:'POST',headers:{'Content-Type':'application/json','X-E24':'3',Origin:url.slice(0,-1)},body:JSON.stringify({sid:crypto.randomUUID()})}).then(r=>r.json())
    assert(data.meta?.version&&data.meta.root.startsWith('XH24_T')&&data.meta.context.mode==='local','课包实连只读失败')
    await unpacked(tDir,sDir,url)
    return {runtime,sql:data.meta.version,edition:version.edition}
  }finally{
    server.kill()
    await stopped
  }
}

try{
  const inventories=assemble(),staged=published.map(z=>path.join(stage,path.basename(z)))
  const extracted=['student','teacher'].map(d=>path.join(stage,'verify-'+d))
  for(const [i,z] of staged.entries()){
    archive([student,teacher][i],z)
    expand(z,extracted[i])
    assert.deepEqual(inventory(extracted[i]),inventories[i],'解压件与装包清单不一致')
    writeFileSync(z+'.sha256.txt',sha(z)+'  '+path.basename(z)+'\r\n','utf8')
  }
  pages(path.join(extracted[0],manual))
  command(path.join(extracted[1],'启动第24课.cmd'))
  const verified=await smoke(extracted[1],extracted[0])
  verifyBaseline()
  const report=path.join(here,'evidence','v5','package-report.json')
  const former=path.join(here,'rollback','20261215-1825')
  const baseline=JSON.parse(readFileSync(path.join(former,'package-report.json'),'utf8'))
  const previous=existsSync(report)?JSON.parse(readFileSync(report,'utf8')):baseline
  for(const [i,z] of published.entries()){
    assert.equal(realpathSync(path.dirname(z)),realpathSync(dist))
    const old=sha(z)
    assert.equal(sha(path.join(former,path.basename(z))),baseline.packages[i].sha256,'18:25 回退件摘要不一致')
    assert([backupDigests[i],previous?.packages[i]?.sha256].includes(old),'交付区有未知更新，保留原件')
    assert.equal(readFileSync(z+'.sha256.txt','utf8').trim(),old+'  '+path.basename(z))
    for(const file of [z,z+'.sha256.txt'])assert(lstatSync(file).isFile()&&lstatSync(file).nlink===1)
  }
  if(!verifyOnly)for(const [i,z] of published.entries()){
    copy(staged[i],z)
    copy(staged[i]+'.sha256.txt',z+'.sha256.txt')
    assert.equal(readFileSync(z+'.sha256.txt','utf8'),sha(z)+'  '+path.basename(z)+'\r\n')
  }
  verifyBaseline()
  const result={at:new Date().toISOString(),...verified,oldHash:oldHashExpected,pdfPages:14,cmd:'ASCII / CRLF',audio:23,
    checks:['解压清单逐文件 SHA256 对齐','离线与本机服务启动，桌面双击 SQL 仅打开','无真实提交及外部请求','学生记录与 00–07，教师另有 08，均无 99','旧包及回退副本完整'],
    packages:(verifyOnly?staged:published).map((z,i)=>({name:path.basename(z),size:statSync(z).size,sha256:sha(z),files:Object.keys(inventories[i]).sort()}))}
  mkdirSync(path.dirname(report),{recursive:true})
  if(!verifyOnly)writeFileSync(report,JSON.stringify(result,null,2)+'\n')
  else console.log('仅预检，未替换交付文件')
  console.log('双包解压、逐文件及启动验证通过',verified)
  for(const z of result.packages)console.log(z.name,z.files.length,'项',z.size,'字节',z.sha256)
  console.log('20261214 未改动',oldHashExpected)
}finally{
  const target=realpathSync(stage)
  assert(path.dirname(target)===realpathSync(stageParent)&&/^pack-[a-zA-Z0-9]{6}$/.test(path.basename(target)))
  rmSync(target,{recursive:true,force:true,maxRetries:3})
}
