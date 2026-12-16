// Run from the repository. Only the two-page folder is opened in the browsers.
import {chromium} from 'playwright'
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const file=name=>fileURLToPath(new URL('../evidence/'+name,import.meta.url))
const url=new URL('../双击预览.html',import.meta.url).href
const source=await readFile(new URL('../../../public/e24/office.js',import.meta.url),'utf8')
const copy=[...source.matchAll(/<li><strong>(.*?)<\/strong><p>(.*?)<\/p><\/li>/g)].slice(0,3).flatMap(m=>m.slice(1))
assert.equal(copy.length,6)
const summary=[]
const devices=[['msedge',1920,1080],['chrome',1366,768],['msedge',1024,768]]
for(const [channel,width,height] of devices){
 const browser=await chromium.launch({channel,headless:true})
 try{
  const page=await browser.newPage({viewport:{width,height},offline:true,serviceWorkers:'block',deviceScaleFactor:1})
  const bad=[]
  page.on('pageerror',e=>bad.push(e.message))
  page.on('request',r=>{if(!r.url().startsWith('file:'))bad.push(r.url())})
  page.on('requestfailed',r=>bad.push(r.url()))
  await page.addInitScript(()=>{
   window.log={render:[],samples:[],texts:[]}
   const proto=CanvasRenderingContext2D.prototype
   const original=proto.fillText
   proto.fillText=function(...args){
    if(this.canvas.id==='film'&&log.texts.length<200&&!log.texts.includes(args[0]))log.texts.push(args[0])
    return original.apply(this,args)
   }
   const transform=proto.setTransform
   proto.setTransform=function(...args){
    if(this.canvas.id==='film'&&window.opening)log.render.push([performance.now(),opening.state().page,opening.state().time])
    return transform.apply(this,args)
   }
  })
  const key=k=>page.keyboard.press(k)
  const state=()=>page.evaluate(()=>opening.state())
  const until=(p,t)=>page.waitForFunction(([p,t])=>opening.state().page===p&&opening.state().time>=t,[p,t],{timeout:32000})
  const wait=ms=>page.waitForTimeout(ms)
  await page.goto(url);await page.waitForURL('**/index.html');await page.evaluate(()=>opening.ready)
  await until(1,.35)
  assert.equal(await page.evaluate(()=>navigator.onLine),false)
  await key('F8')
  const frozen=await state()
  assert(frozen.paused)
  const a=await page.screenshot()
  await wait(370);await key('ArrowRight')
  assert.deepEqual(await state(),frozen)
  assert(a.equals(await page.screenshot()),'F8 pixel mismatch')
  await key('F8');await until(1,frozen.time+.16)
  await key('s');assert((await state()).holding)
  await key('F7');assert((await state()).quiet)
  const quiet=await state()
  await wait(300)
  assert.deepEqual(await state(),quiet)
  await key('Space');await until(2,.22)
  assert((await state()).quiet)
  await key('End');assert((await state()).holding)
  await key('PageUp');assert.equal((await state()).page,1)
  await key('F7');await key('f')
  await page.waitForFunction(()=>!!document.fullscreenElement)
  await key('r')
  assert((await state()).time<.6)
  await page.evaluate(()=>log.render=[])
  await until(1,2.65)
  await page.screenshot({path:file('run-'+width+'.jpg'),quality:85})
  await until(1,5.32)
  await page.screenshot({path:file('chair-'+width+'.jpg'),quality:90})
  await until(1,8.2)
  await page.screenshot({path:file('gaze-'+width+'.jpg'),quality:90})
  await until(1,13.0)
  const cover=await state()
  assert(cover.holding&&cover.page===1)
  await page.screenshot({path:file('cover-'+width+'.png')})
  await key('ArrowRight')
  await until(2,1.23)
  await page.screenshot({path:file('meet-'+width+'.jpg'),quality:88})
  await until(2,3.08)
  await key('F8')
  const fold=await state()
  await wait(330)
  assert.deepEqual(await state(),fold)
  await key('F8');await until(2,5.97)
  await page.screenshot({path:file('goals-progress-'+width+'.jpg'),quality:90})
  await until(2,8.22)
  await page.screenshot({path:file('goals-'+width+'.png')})
  await key('Space')
  const goals=await state()
  assert(goals.holding&&goals.page===2)
  const {render,texts}=await page.evaluate(()=>log)
  const content=texts.join('').replace(/\s/g,'')
  for(const item of [...copy,'本课学习目标','下班前，给主管的提交','今天要学会三件事，拿证据交班。','备份恢复与安全管理']){
   assert(content.includes(item.replace(/\s/g,'')),item)
  }
  const counts=[render.filter(r=>r[1]===1&&r[2]<12.25).length,render.filter(r=>r[1]===2&&r[2]<7.55).length]
  const fps=[Math.round(counts[0]/12.25),Math.round(counts[1]/7.55)]
  const view=await page.evaluate(()=>[innerWidth,innerHeight,document.querySelector('#film').width,document.querySelector('#film').height])
  assert.deepEqual(view,[width,height,width,height])
  await key('Home');assert((await state()).time<.7)
  await key('ArrowLeft');assert.equal((await state()).page,1)
  await key('PageDown');assert.equal((await state()).page,2)
  await key('f');await page.waitForFunction(()=>!document.fullscreenElement)
  await page.mouse.move(200,8)
  await page.locator('[data-cmd=skip]').click()
  assert((await state()).holding)
  assert.deepEqual(bad,[])
  const report={browser:channel+' '+browser.version(),view,cover,goals,pause1:frozen.time,pause2:fold.time,counts,meanDrawsPerTimelineSecond:fps,offline:true,projectionTextMatches:true,errors:bad}
  console.log(JSON.stringify(report));summary.push(report)
  await writeFile(file('checks.json'),JSON.stringify(summary,null,2))
 } finally { await browser.close() }
}
