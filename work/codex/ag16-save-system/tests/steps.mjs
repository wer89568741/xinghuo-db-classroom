// Genuine browser simulation. No engine calls from this test except read-only checks.
// Launch: node work/codex/ag16-save-system/tests/steps.mjs --qa
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
if (!process.argv.includes('--qa')) process.argv.push('--qa')
const {createAg11Server}=await import('../../../../public/platform/server/serve.mjs')
const req=createRequire(import.meta.url)
const {chromium}=req('playwright');
const report={started:new Date().toISOString(),port:4373,mode:'教学模拟 · 本地服务与浏览器，真实数据库接口替身',
  checkpoints:[],readBack:[],continueFrom:[],expectedErrors:[],checks:[],sqlCalls:[],errors:[],external:[]}
const sql=new Proxy({}, {get:(_,method)=>{report.sqlCalls.push(String(method));throw Error('禁止使用真实接口')}})
const server=createAg11Server({dataDir:mkdtempSync(join(tmpdir(),'ag16-steps-')),fixture:{},sql})
const origin='http://127.0.0.1:'+report.port
const file=extension=>fileURLToPath(new URL('../evidence/steps'+extension,import.meta.url))
const pass=name=>{console.log('PASS',name);report.checks.push(name)}
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
let browser, f
// Teacher sequence, independent of the chapter generator. The incorrect choices
// are inserted before the valid operation, without patching the live state.
const lesson=[
 [2,'00'],[2,'create'],[2,'model'],[2,'01'],[2,'D','.bak'],
 [3,'02'],[3,'I','_diff.bak'],
 [4,'_Full',['1']],[4,'03'],[4,'_Diff',['1'],false],[4,'_Diff',['2']],[4,'04'],
 [5,'L','_Log1.trn'],[5,'05'],[6,'06'],
 [7,'L','_Log2.trn'],[7,'_Time',['1','2','3','4']],[7,'07'],[8,'08']
]
const autos=()=>f.evaluate(async()=>(await ClassSaves.list()).filter(r=>r.kind==='auto'))
async function submit(task,invalid=false) {
  const response=await f.evaluate(async ([step,op,arg,recover=true])=>{
    const {S,R,goStep,openApp}=UI24
    if(S.path!=='C'||S.meta.engineKey!=='offline') throw Error('预计教学模拟')
    if(S.step!==step) goStep(step)
    if(/^0\d$/.test(op)) Studio24.open(op)
    else openApp('ssms')
    const m=S.meta,db=m.root,target=db+op
    let command
    if(op==='create') command={op,target:db,model:'SIMPLE'}
    else if(op==='model') command={op,db,model:'FULL'}
    else if(/^0\d$/.test(op)) command={op:'exec',db:S.sql.db,text:Studio24.tabBody(Studio24.tab()),confirmIncident:op==='06'}
    else if(op.startsWith('_')) command={op:'restore',target,recover,ids:arg,relocate:true,files:X24.targets(m,target),
      source:op==='_Time'?'history':'device',devices:arg.map(id=>X24.backupAt(m,id).file),point:op==='_Time'?m.safe:''}
    else command={op:'backup',kind:op,db,file:m.paths.backup[0]+db+arg,label:'课堂模拟备份',compression:'default',checksum:true}
    const before=Studio24.tab().result
    await Studio24.submit(command)
    const r=Studio24.tab().result
    if(!r||before===r) throw Error('提交未处理：'+JSON.stringify([op,R.dialog?.type,S.step,UI24.current(),R.menu,R.sqlReady]))
    return {error:r.error||r.mismatch||false,message:r.messages[0].text,dialog:R.dialog?.type,step:S.step}
  },task)
  assert.equal(response.step,task[0])
  assert.equal(Boolean(response.error),invalid,JSON.stringify({task,response}))
  if(!invalid&&response.dialog==='feedback') await f.evaluate(()=>document.querySelector('.win-feedback [data-act="dlg-ok"]').click())
  return response
}
async function snapshot(){
  return f.evaluate(()=>{
    const {S,R}=UI24,m=S.meta
    if(!Chapters24.validateMeta(m)||m.engineKey!=='offline'||S.path!=='C'||R.busy) throw Error('实验状态校验失败')
    return JSON.parse(JSON.stringify({
      step:S.step,actions:m.actions,checked:m.checked,databases:m.databases,safe:m.safe,before:m.before,
      ticks:m.ticks,now:m.now,events:m.events,restores:m.restores,
      disk:m.disk.map(({name,file,bytes,modified,guid,experimentId})=>({name,file,bytes,modified,guid,experimentId})),
      history:m.history.map(({id,type,file,start,finish,first,last,base,checkpoint,diffBase,guid,events,snapshot})=>({id,type,file,start,finish,first,last,base,checkpoint,diffBase,guid,events,snapshot})),
      book:Object.keys(S.book),incident:S.incident,selected:S.sql.db,tab:Studio24.tab().script,
      result:Studio24.tab().result
    }))
  })
}
async function failAndRecover(task,pattern,expected){
  const before=await autos()
  const failure=await submit(task,true)
  assert.match(failure.message,pattern)
  assert.deepEqual(await autos(),before)
  await f.evaluate(()=>ClassSaves.previous())
  const actual=await snapshot()
  assert.equal(hash(actual),expected)
  assert(!actual.result.error)
  report.expectedErrors.push({message:failure.message,checkpoint:before[0].name})
  pass('失败未覆盖检查点且已回到 '+before[0].name)
}
async function waitFiles(){
  await f.waitForFunction(()=>!UI24.R.fileState&&!UI24.R.dialog?.loading&&!UI24.R.dialog?.sub?.loading&&!UI24.R.dialog?.sub?.child?.loading)
}
async function walk(picker){
  const dirs=await f.evaluate(()=>UI24.S.meta.paths.backup[0].split('\\').filter(Boolean))
  for (const name of dirs) {
    if(picker) await f.locator('.loc-folders [data-act=loc-dir]').filter({hasText:name}).last().click()
    else await f.locator('.frame-pc .fs-items [data-entry]').filter({hasText:name}).first().dblclick()
    await waitFiles()
  }
}
async function desktop(){
  return f.evaluate(()=>{
    const {S}=UI24
    const {stack,opened,bounds,views,bin}=S.desk
    return JSON.parse(JSON.stringify({stack,opened,bounds,views,bin,
      geometry:[...document.querySelectorAll('.frame')].map(el=>[el.dataset.window,el.offsetLeft,el.offsetTop,el.offsetWidth,el.offsetHeight]),
      front:document.querySelector('.frame.front')?.dataset.window,
      files:[...document.querySelectorAll('.frame-pc .fs-table tr[data-entry]')].map(el=>el.title).sort(),
      sql:{active:S.sql.active,tabs:S.sql.tabs.map(t=>[t.key,t.name,t.text,t.script,t.result?.id]),db:S.sql.db,expand:S.sql.expand,selected:S.sql.selected}
    }))
  })
}
async function compareDesktop(final){
  await f.evaluate(()=>{UI24.openApp('bin');UI24.openApp('pc')})
  await waitFiles()
  await walk(false)
  const expected=final.disk.map(d=>d.file).sort()
  const draft='-- 当前演示不执行\nSELECT DB_NAME()'
  await f.evaluate(()=>Studio24.open(''))
  await f.locator('#sqlEditor').fill(draft)
  await f.evaluate(()=>UI24.openApp('pc'))
  await waitFiles()
  if(await f.locator('.frame-pc.max').count()) await f.click('.frame-pc [data-desk-act=maximize], .frame-pc [data-act=maximize]')
  const grip=f.locator('.frame-pc [data-edge=se]')
  const rect=await grip.boundingBox()
  assert(rect)
  await f.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2)
  await f.mouse.down()
  await f.mouse.move(rect.x-80,rect.y-40,{steps:4})
  await f.mouse.up()
  const before=await desktop()
  assert.equal(before.front,'pc')
  assert(before.bounds.pc.w&&before.bounds.pc.h)
  assert.deepEqual(before.files,expected)
  const saved=await f.evaluate(()=>ClassSaves.save('已还原 · 备份目录与编辑草稿'))
  await f.evaluate(()=>ClassSaves.chapter(3))
  assert.equal((await snapshot()).disk.length,1)
  const seconds=await f.evaluate(()=>UI24.S.seconds)
  await f.evaluate(id=>ClassSaves.load(id),saved.id)
  await waitFiles()
  assert((await f.evaluate(()=>UI24.S.seconds))>=seconds)
  const after=await desktop()
  assert.deepEqual(after,before)
  await f.screenshot({path:file('-final-desktop.png')})
  await f.evaluate(()=>UI24.openApp('ssms'))
  assert.equal(await f.inputValue('#sqlEditor'),draft)
  await f.locator('[data-node=databases] .node-title').click({button:'right'})
  await f.click('.pop-menu [data-act="restore"]')
  await f.check('[data-w=source][value=device]')
  await f.click('.win-restore [data-act=devices]')
  await f.click('.sub-devices [data-act=device-add]')
  await walk(true)
  const picker=await f.locator('.sub-picker [data-medium]').evaluateAll(els=>els.map(el=>el.dataset.medium).sort())
  assert.deepEqual(picker,expected)
  await f.screenshot({path:file('-final-picker.png')})
  for(const sel of ['.sub-picker [data-act=dlg-back]','.sub-devices [data-act=dlg-back]','.win-restore [data-act=dlg-x]']) await f.locator(sel).first().click()
  report.desktop={stack:after.stack,bounds:after.bounds,active:after.front,views:after.views.pc.path,
    tabs:after.sql.tabs.length,explorer:after.files,picker}
  pass('手动读档还原窗口栈、尺寸、活动窗口、目录、回收站、编辑器、对象树，课堂计时未回拨；SSMS 与此电脑四文件一致')
}

try{
  await new Promise((resolve,reject)=>server.once('error',reject).listen(report.port,'127.0.0.1',resolve))
  browser=await chromium.launch({channel:'msedge',headless:true})
  report.browser=browser.version()
  f=await browser.newPage({viewport:{width:1366,height:768}})
  f.setDefaultTimeout(9500)
  f.on('pageerror',e=>report.errors.push(e.message))
  await f.route('**/*',route=>{
    const url=route.request().url()
    if(url.startsWith(origin+'/'))return route.continue()
    report.external.push(new URL(url).protocol)
    return route.abort()
  })
  await f.goto(origin+'/runtime/e24/index.html?ag11=1&mode=official&practice=simulation')
  await f.waitForFunction(()=>globalThis.ClassSaves&&UI24.S.sid&&UI24.S.path==='C'&&!UI24.R.starting)
  await f.evaluate(()=>{if(!UI24.R.quiet)UI24.quiet(); UI24.goStep(1)})
  assert.equal((await snapshot()).databases.length,0)
  assert.deepEqual(await autos(),[])
  const records=[]
  for(let i=0;i<lesson.length;i++){
    if(i===7) await failAndRecover([4,'_Full',['2']],/完整|差异|还原/,records.at(-1).hash)
    if(i===9) await failAndRecover([4,'_Diff',['1'],true],/NORECOVERY/,records.at(-1).hash)
    if(i===10) await failAndRecover([4,'_Diff',['2'],false],/RECOVERY/,records.at(-1).hash)
    await submit(lesson[i])
    const rows=await autos()
    assert.equal(rows.length,i+1,'自动存档数量与成功操作数不一致，当前步骤 '+lesson[i])
    const snap=await snapshot()
    assert.equal(snap.actions.length,i+1)
    assert.equal(rows[0].step,lesson[i][0])
    const row={name:rows[0].name,step:rows[0].step,action:lesson[i][1],hash:hash(snap),backup:snap.history.map(h=>h.type).join(''),now:snap.now}
    records.push({...row,id:rows[0].id})
    report.checkpoints.push(row)
    console.log(i+1,row.name,row.backup)
  }
  const final=await snapshot()
  const stats=final.databases.map(d=>[d.name,d.state,d.data.Orders.length,d.data.OrderItem.length,d.data.Product.reduce((sum,p)=>sum+p[3],0),d.data.Product.map(p=>p[2])])
  const prices=[59,39,88,68]
  assert.deepEqual(stats,[['XiangNong_Lab','ONLINE',5,8,148,[1,1,1,1]],['XiangNong_Lab_Full','ONLINE',3,4,155,prices],['XiangNong_Lab_Diff','ONLINE',4,6,152,prices],['XiangNong_Lab_Time','ONLINE',5,8,148,prices]])
  const wang=final.databases[0].data.Orders.at(-1)[2]
  const [full,diff,l1,l2]=final.history
  assert(full.finish<diff.start&&diff.finish<l1.start&&l1.finish<wang&&wang<final.safe&&final.safe<final.before&&final.before<l2.start)
  assert.equal(l1.last,l2.first)
  assert.equal(final.databases[0].grants.length,0)
  await f.evaluate(()=>UI24.goStep(9))
  assert.equal(await f.evaluate(()=>Proof24.checklist(UI24.S).filter(x=>x.proof).length),5)
  report.fourDatabases={stats,wang,safe:final.safe,before:final.before,sequence:final.history.map(({type,start,finish,first,last})=>({type,start,finish,first,last}))}
  pass('第一幕至第九幕顺序完成 00–08、19 个操作，四库与业务时钟及恢复链正确，权限已回收')
  let seed=241217
  const rand=n=>{seed=seed*16807%2147483647;return seed%n}
  const indices=records.map((_,i)=>i)
  for(let i=indices.length-1;i>0;i--){const j=rand(i+1);[indices[i],indices[j]]=[indices[j],indices[i]]}
  for(const i of indices){
    const ms=await f.evaluate(async id=>{const start=performance.now();await ClassSaves.load(id);return performance.now()-start},records[i].id)
    const snap=await snapshot()
    assert.equal(hash(snap),records[i].hash,'读档与成功操作后不等价 '+records[i].name)
    report.readBack.push({name:records[i].name,ms:Math.round(ms)})
  }
  pass('随机顺序回读全部 19 个自动档，逐项比对数据库、恢复链、虚拟文件、模拟时间、SQL 结果和交接证据')
  await f.evaluate(id=>ClassSaves.load(id),records.at(-1).id)
  await compareDesktop(final)
  // Randomly select the sample, then consume oldest first. Each continuation
  // itself creates a new checkpoint and rolls out the oldest unpinned one.
  const sample=[...new Set([9,13,15,...indices.filter(n=>n<18).slice(0,6)])]
  for(const i of sample.sort((a,b)=>a-b)){
    await f.evaluate(id=>ClassSaves.load(id),records[i].id)
    await submit(lesson[i+1])
    const snap=await snapshot()
    assert.equal(snap.actions.length,i+2)
    assert.equal(snap.history.map(h=>h.type).join(''),records[i+1].backup)
    assert.equal(snap.now,records[i+1].now)
    const latest=(await autos())[0]
    assert.equal(latest.name,records[i+1].name)
    assert.notEqual(latest.id,records[i+1].id)
    assert((await autos()).every(r=>r.id!==records[report.continueFrom.length].id),'未滚动过期的自动检查点')
    report.continueFrom.push({from:records[i].name,next:latest.name})
  }
  const all=await f.evaluate(()=>ClassSaves.list())
  assert.equal(all.filter(x=>x.kind==='auto').length,20)
  assert.equal(all.filter(x=>x.kind==='manual').length,1)
  await f.evaluate(id=>ClassSaves.load(id),all.find(x=>x.kind==='manual').id)
  assert.equal((await snapshot()).disk.length,4)
  pass('随机抽档与关键档继续下一操作，自动档滚动后手动档仍能恢复')
  assert.deepEqual(report.sqlCalls,[])
  assert.deepEqual(report.errors,[])
  assert.deepEqual(report.external,[])
  report.passed=true
}catch(e){
  report.passed=false;report.failure=e.stack
  await f?.screenshot({path:file('-diagnostic.png'),timeout:3000}).catch(()=>{})
  throw e
}finally{
  await browser?.close()
  server.closeAllConnections()
  await new Promise(resolve=>server.close(resolve))
  report.finished=new Date().toISOString()
  writeFileSync(file('.json'),JSON.stringify(report,null,2))
}
