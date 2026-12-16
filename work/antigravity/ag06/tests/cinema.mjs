// 第 24 课，真实鼠标和键盘，完全离线，不提交 SQL。
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {writeFileSync,mkdirSync} from 'node:fs'
import path from 'node:path'
const root=path.dirname(fileURLToPath(import.meta.url))
const url=pathToFileURL(path.resolve(root,'../../../../public/e24/index.html')).href
const out=path.resolve(root,'../evidence/v5')
mkdirSync(out,{recursive:true})
const checks=[],browser=await chromium.launch({channel:'msedge',headless:true})
try{
 for(const [hero,width,height] of [['chen',1366,768],['tang',1024,768]]){
  const p=await browser.newPage({viewport:{width,height}})
  const errors=[]
  p.setDefaultTimeout(12500)
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('外部请求')})
  const shot=label=>p.screenshot({path:path.join(out,hero+'-'+label+'.jpg'),quality:93})
  const key=k=>p.keyboard.press(k),click=s=>p.click(s),wait=ms=>p.waitForTimeout(ms)
  const visible=s=>p.waitForSelector(s)
  const monitor='[data-testid=computer]',desk='#stage.desk .work-desktop'
  await p.goto(url)
  if(hero==='tang'){
   await key('Alt+m');await p.selectOption('#hero',hero);await click('[data-act=new-run]')
  }
  await visible('#film[data-opening=ready]')
  await click('[data-act=replay-film]')
  await key('F7');await wait(440)
  await key('F8')
  const st=()=>p.evaluate(()=>Opening24.state())
  const before=await st()
  assert(before.quiet&&before.paused&&before.time>0&&before.hero===hero)
  await key('ArrowRight');await wait(350)
  assert.deepEqual(await st(),before)
  await key('F8');await key('F7');await key('s')
  assert((await st()).holding)
  await shot('cover')
  await click('[data-testid=advance]');await click('[data-act=skip-film]')
  await shot('goals')
  await click('[data-testid=advance]')
  await visible('#living[data-living=ready] canvas')
  await visible('.conversation');await key('Escape')
  await shot('office')
  await click(monitor)
  const active='[data-testid=ag08-stage][data-hero='+hero+']'
  await visible(active+'[data-route=first]')
  await wait(300)
  await key('F7');await key('F8')
  const transform=()=>p.locator('[data-testid=layer-live-desktop]').evaluate(el=>el.style.transform)
  const pose=await transform()
  await wait(360);assert.equal(await transform(),pose)
  await key('F8')
  await wait(1050);await shot('shoulder')
  await visible(desk);await key('F7')
  await p.dblclick('.shortcuts [data-v=ssms]')
  await visible('#sqlEditor')
  const draft="SELECT N'"+hero+"';"
  await p.fill('#sqlEditor',draft)
  await click('.taskbar .home')
  await visible(active+'[data-route=exit]')
  await visible('#stage.office .room')
  await click(monitor);await visible(active+'[data-route=daily]')
  await key('Escape');await visible(desk)
  assert.equal(await p.inputValue('#sqlEditor'),draft)
  await click('.taskbar .home');await visible(active)
  await key('Alt+3');await wait(1300)
  assert(await p.evaluate(()=>!UI24.R.transition&&UI24.S.step===3&&UI24.S.phase==='desk'&&!UI24.S.trace.length))
  assert.deepEqual(errors,[])
  console.log('PASS',hero,width,'开场/暂停/安静/首次/退出/快速/草稿/取消跳幕')
  checks.push({hero,width,height,opening:true,freeze:true,first:true,exit:true,quick:true,draft:true,jump:true,errors})
  await p.close()
 }
 writeFileSync(path.join(out,'cinema.json'),JSON.stringify({at:new Date(),checks},null,2))
}finally{await browser.close()}
