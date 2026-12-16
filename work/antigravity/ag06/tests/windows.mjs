// 七个窗口用真实指针拖动，验证四边四角、还原和标准三键。延迟片头解码观察冷启动。
import {chromium} from 'playwright'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const here=path.dirname(fileURLToPath(import.meta.url)),out=path.resolve(here,'../evidence/v5')
const base=pathToFileURL(path.resolve(here,'../../../../public/e24/index.html')).href
const b=await chromium.launch({channel:'msedge',headless:true})
const errors=[],checks=[]
const p=await b.newPage({viewport:{width:1536,height:924}})
p.setDefaultTimeout(8500)
p.on('pageerror',e=>errors.push(e.message))
const shot=name=>p.screenshot({path:path.join(out,name+'.jpg'),quality:92})
try{
 await p.addInitScript(()=>{
   const load=HTMLImageElement.prototype.decode
   HTMLImageElement.prototype.decode=async function(){
     if(this.src.includes('/opening/assets/xiangjiang.png'))await new Promise(r=>{window.playOpening=r})
     return load.call(this)
   }
 })
 await p.goto(base)
 await p.waitForSelector('.dawn-mark')
 await p.waitForFunction(()=>!!window.playOpening)
 assert(!await p.isVisible('#film canvas'))
 await shot('loading')
 await p.evaluate(()=>window.playOpening())
 await p.waitForSelector('#film[data-opening=ready] canvas')
 await p.waitForTimeout(600)
 await shot('dawn')
 await p.keyboard.press('Alt+2')
 const key=k=>p.keyboard.press(k)
 const click=s=>p.click(s)
 const same=(x,y)=>Math.abs(x-y)<1.5
 const match=(x,y)=>['x','y','width','height'].every(k=>same(x[k],y[k]))
 for(const id of ['ssms','pc','bin','mail','im','files','shop']){
  const s='#stage .frame-'+id
  if(id!=='ssms')await p.dblclick('.shortcuts [data-v='+id+']')
  await p.waitForSelector(s)
  if(await p.isVisible(s+'.max'))await click(s+' [data-act=maximize]')
  const rect=()=>p.locator(s).boundingBox()
  const before=await rect()
  for(const dir of ['n','e','s','w','ne','sw','nw','se']){
   const isW=dir.includes('w'),isN=dir.includes('n')
   const dx=isW?27:dir.includes('e')?-27:0,dy=isN?21:dir.includes('s')?-21:0
   const r=await rect()
   const x=isW?r.x:dx?r.x+r.width:r.x+r.width/2,y=isN?r.y:dy?r.y+r.height:r.y+r.height/2
   await p.mouse.move(x,y)
   const actual=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.dataset.edge,{x,y})
   assert.equal(actual,dir,id+' '+dir+' hit')
   await p.mouse.down()
   await p.mouse.move(x+dx,y+dy,{steps:2})
   const mid=await rect()
   assert(match(mid,{x:r.x+Math.max(0,dx),y:r.y+Math.max(0,dy),width:r.width-Math.abs(dx),height:r.height-Math.abs(dy)}),JSON.stringify({id,dir,r,mid}))
   await p.mouse.move(x,y)
   await p.mouse.up()
   assert(match(r,await rect()))
  }
  assert(match(before,await rect()))
  const a=await rect()
  await p.mouse.move(a.x+a.width,a.y+a.height);await p.mouse.down()
  await p.mouse.move(a.x+a.width-104,a.y+a.height-75,{steps:3});await p.mouse.up()
  const saved=await rect()
  if(id==='ssms')await shot('window-resized')
  const controls=()=>p.locator(s+' .frame-title button').evaluateAll(els=>els.map(el=>el.getAttribute('aria-label')))
  assert.deepEqual(await controls(),['最小化','最大化','关闭窗口'])
  await click(s+' [data-act=maximize]')
  assert.deepEqual(await controls(),['最小化','向下还原','关闭窗口'])
  assert(match(await rect(),await p.locator('.desktop-area').boundingBox()))
  assert(await p.isVisible('.taskbar'))
  if(id==='ssms')await shot('window-maximized')
  await p.dblclick(s+' .frame-title strong')
  assert(match(saved,await rect()),id+' max restore')
  await click(s+' [data-act=minimize]')
  checks.push(id)
  console.log('PASS',id)
 }
 await p.reload()
 await click('.pinned [data-v=ssms]')
 assert(await p.evaluate(()=>UI24.S.desk.bounds.ssms.w>0&&UI24.S.desk.bounds.ssms.w<85))
 await p.setViewportSize({width:1024,height:768})
 await p.waitForTimeout(220)
 await shot('window-small')
 assert.deepEqual(errors,[])
 assert.equal(await p.locator('#controls [data-act=full]').count(),1)
 writeFileSync(path.join(out,'windows.json'),JSON.stringify({at:new Date(),checks,edges:checks.length*8,titleButtons:3,toolbarFull:true,restore:true,loading:true,errors},null,2))
} catch(e){await shot('window-error');throw e}finally{await b.close()}
