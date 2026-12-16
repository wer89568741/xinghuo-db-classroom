// Run with node work/codex/ag16-save-system/tests/integration.mjs. No SQL Server instance.
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAg11Server } from '../../../../public/platform/server/serve.mjs';
const req=createRequire(import.meta.url);
const {chromium}=req('playwright');
const evidence=fileURLToPath(new URL('../evidence/',import.meta.url));
const sqlCalls=[], errors=[], checks=[];
const sql=new Proxy({}, {get:(_,method)=>async()=>{sqlCalls.push(String(method));throw Error('此测试禁用真实连接');}});
const dataDir=mkdtempSync(join(tmpdir(),'ag16-browser-'))
let server=createAg11Server({dataDir,fixture:{},sql})
async function stop(){ server.closeAllConnections();await new Promise(ok=>server.close(ok)) }
await new Promise((ok,fail)=>server.once('error',fail).listen(4366,'127.0.0.1',ok));
const origin='http://127.0.0.1:4366';
let browser,page;

const log=s=>{checks.push(s);console.log(s)}, times=[]
async function make(){
  page=await browser.newPage({viewport:{width:1366,height:768}})
  page.setDefaultTimeout(9000)
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort())
  page.on('pageerror',err=>{errors.push(err.message);console.log('ERR',err.message)})
}
async function enter(preview=0,cont=false){
  await page.goto(origin)
  await page.locator('[data-episode-card=E24]').first().click()
  if(preview){
    await page.click('[data-action=open-prep]')
    await page.click('[data-tab=rehearsal]')
    const buttons=page.locator('[data-action=start-rehearsal][data-stage-id]')
    await buttons.first().waitFor()
    assert.equal(await buttons.count(),9)
    await buttons.nth(preview-1).click()
  }else await page.click(cont?'[data-action=continue-teaching]':'[data-action=start-teaching]')
  await page.waitForSelector('iframe.ag11-e24-frame')
  await page.waitForSelector('.ag11-e24-veil',{state:'detached',timeout:20000})
  const frame=page.frames().find(f=>f.url().includes('/runtime/e24/'))
  await frame.waitForFunction(n=>window.ClassSaves && UI24.S.path==='C' && (!n||(UI24.S.step===n && UI24.S.phase!=='cover')),preview)
  return frame
}
async function verify(f,n){
  const d=await f.evaluate(()=>{
    const s=UI24.S,m=s.meta,r=m.databases[0]
    return [s.step,m.databases.length,m.history.map(h=>h.type).join(''),m.disk.length,
      r?.data.Orders.length||0,r?.data.OrderItem.length||0,r?.data.Product.reduce((a,p)=>a+p[3],0)||0,
      r?.data.Product.map(p=>p[2]).join(',')||'',!!m.safe,!!m.before,s.messages.group?.length||0,
      Chapters24.validateMeta(m),Sim24.fsList(m).files.map(x=>x.file).join()===m.history.map(x=>x.file).join(),
      !Object.values(s.messages).flat().some(m=>m.id==='lu'),s.mail]
  })
  const h=['','','','D','DI','DI','DIL','DIL','DILL','DILL'][n]
  assert.deepEqual(d,[n,[0,0,0,1,1,3,3,3,4,4][n],h,h.length,...(n<3?[0,0,0]:n<4?[3,4,155]:n<6?[4,6,152]:[5,8,148]),
    n<3?'':n<7?'59,39,88,68':'1,1,1,1',n>=6,n>=7,n>=7?4:0,true,true,true,n>=9?'handoff':n>=7?'time':n>=4?'proof':'task'])
}
async function jump(f,n){
  const ms=await f.evaluate(async step=>{const t=performance.now();await ClassSaves.chapter(step);return performance.now()-t},n)
  times.push(Math.round(ms))
  await verify(f,n)
}
try{
  browser=await chromium.launch({channel:'msedge',headless:true})
  await make()
  let f=await enter()
  if(process.argv.includes('--controls')){
  for(const n of [1,8,3,4,9,7,2,5,6]){
    await f.locator('body').press('Alt+m')
    await page.click('[data-menu-id=progress]')
    await page.click('[data-sv=chapter][data-key="'+n+'"]')
    await page.waitForSelector('#overlay-console.is-open',{state:'detached'})
    await verify(f,n)
  }
  log('教师控制台逐一点击九幕，第一幕直达第八幕再回第三幕')
  for(let i=0;i<3;i++){
    await f.locator('body').press('Alt+m')
    await page.click('[data-menu-id=replay]')
    await page.waitForSelector('#overlay-console.is-open',{state:'detached'})
    await verify(f,6)
  }
  log('教师控制台连续重演第六幕三次')
  await f.evaluate(()=>UI24.openApp('pc'))
  await f.locator('.frame-pc .fs-items [data-entry="practice"]').dblclick()
  await f.locator('.frame-pc .fs-items [data-entry="note-1"]').click()
  await f.click('.frame-pc [data-act=fs-delete]')
  await f.click('[data-act=fs-accept]')
  const recycled=await f.evaluate(()=>ClassSaves.save('模拟回收站'))
  const removed=await f.evaluate(()=>UI24.S.desk.bin['note-1'])
  assert(removed)
  await jump(f,3)
  assert.equal(await f.evaluate(()=>Object.keys(UI24.S.desk.bin).length),0)
  await f.evaluate(id=>ClassSaves.load(id),recycled.id)
  assert.equal(await f.evaluate(()=>UI24.S.desk.bin['note-1']),removed)
  await f.evaluate(()=>UI24.openApp('bin'))
  await f.locator('.frame-bin [data-entry="note-1"]').waitFor()
  log('虚拟练习便签移入回收站，跳幕清空，读档后恢复文件和时间')
  }else{
  const sid=await f.evaluate(()=>UI24.S.sid)
  await jump(f,6)
  await f.locator('#sqlEditor').fill('-- 演示草稿\nSELECT DB_NAME()')
  const manual=await f.evaluate(()=>ClassSaves.save('未保存的编辑内容'))
  await f.evaluate(()=>ClassSaves.replay())
  await f.locator('body').press('F5')
  await f.click('.win-incident [data-act="dlg-ok"]')
  await f.waitForFunction(()=>UI24.S.meta.before)
  const post=await f.evaluate(()=>ClassSaves.save('事故后'))
  await f.evaluate(()=>ClassSaves.previous())
  await verify(f,6)
  await f.evaluate(id=>ClassSaves.load(id),manual.id)
  assert.equal(await f.inputValue('#sqlEditor'),'-- 演示草稿\nSELECT DB_NAME()')
  log('06、改价、快速回退、未保存草稿恢复')
  await page.reload()
  f=await enter(0,true)
  assert.equal(await f.inputValue('#sqlEditor'),'-- 演示草稿\nSELECT DB_NAME()')
  await verify(f,6)
  log('刷新续讲')
  await page.close()
  await stop()
  server=createAg11Server({dataDir,fixture:{},sql})
  await new Promise((ok,fail)=>server.once('error',fail).listen(4366,'127.0.0.1',ok))
  await make()
  f=await enter(0,true)
  await verify(f,6)
  assert.equal(await f.evaluate(()=>UI24.S.sid),sid)
  log('全新浏览器配置从启动页继续授课')
  await page.goto(origin+'/runtime/e24/index.html?ag11=1&mode=official&practice=simulation&exp='+sid)
  await page.waitForFunction(()=>globalThis.UI24?.S.step===6)
  await verify(page,6)
  assert.equal(await page.inputValue('#sqlEditor'),'-- 演示草稿\nSELECT DB_NAME()')
  log('重启服务、独立浏览器上下文、按原实验号读取 SQLite 续讲')
  f=page
  const pending=page.waitForEvent('download')
  await f.evaluate(id=>ClassSaves.exportFile(id),post.id)
  const text=readFileSync(await (await pending).path(),'utf8')
  assert(!text.includes(sid)&&!text.includes('SELECT')&&!text.includes('演示草稿'))
  await page.close()
  await make()
  await page.goto(origin+'/runtime/e24/index.html?ag11=1&mode=official&practice=simulation')
  await page.waitForFunction(()=>globalThis.UI24?.S.sid && !UI24.R.starting)
  assert(!(await page.evaluate(()=>ClassSaves.list())).some(r=>r.kind==='manual'))
  const imported=await page.evaluate(t=>ClassSaves.importFile(t),text)
  await page.evaluate(id=>ClassSaves.load(id),imported.id)
  assert(await page.evaluate(()=>UI24.S.incident && UI24.S.meta.databases[0].data.Product.every(p=>p[2]===1)))
  const before=await page.evaluate(()=>JSON.stringify(UI24.S.meta))
  for(const bad of [text.slice(3),text.replace('"version":1','"version":0'),text.replace('"step":6','"step":8')]){
    await assert.rejects(()=>page.evaluate(t=>ClassSaves.importFile(t),bad))
    assert.equal(before,await page.evaluate(()=>JSON.stringify(UI24.S.meta)))
  }
  log('独立空白实验导入、原课堂隔离、损坏/旧版/篡改不污染现场')
  for(let n=1;n<=9;n++){
    f=await enter(n)
    await verify(f,n)
    assert.notEqual(await f.evaluate(()=>UI24.S.sid),sid)
  }
  log('教学准备逐幕点击 9 幕，隔离验证')
  f=await enter()
  for(let from=1;from<=9;from++){
    for(let to=1;to<=9;to++){
      await jump(f,from)
      await jump(f,to)
    }
    log('实机浏览器从第 '+from+' 幕到九幕')
  }
  let seed=241216
  for(let i=0;i<50;i++){
    seed=(seed*16807)%2147483647
    await jump(f,1+seed%9)
  }
  log('随机 50 次含业务、消息、模拟介质核对')
  }
  assert.deepEqual(errors,[])
  assert.deepEqual(sqlCalls,[])
  const stats={count:times.length,avg:Math.round(times.reduce((a,b)=>a+b)/times.length),max:Math.max(...times),over1s:times.filter(t=>t>1000).length}
  console.log(stats)
  writeFileSync(join(evidence,process.argv.includes('--controls')?'controls.json':'integration.json'),JSON.stringify({checks,sqlCalls,errors,stats,times},null,2))
}finally{await browser?.close();await stop()}
