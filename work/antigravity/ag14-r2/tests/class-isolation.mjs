import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {createStorageManager} from '../../../../public/platform/core/storage.js'
import {createAg11Server} from '../../../../public/platform/server/serve.mjs'

const course='db-principles', ep='E17'
const mem=new Map()
const backing={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k),keys:()=>[...mem.keys()]}
let s=createStorageManager(backing)
s.saveOfficial(course,ep,{step:3})
for(const [classId,step] of [['A',5],['B',1]]) {
  s.saveOfficial(course,ep,{step,evidence:{orders:step},labState:{key:classId}},{classId})
}
s.saveRehearsal(course,ep,{step:8})
s=createStorageManager(backing)
assert.equal(s.getOfficialSave(course,ep,'A').snapshot.step,5)
assert.equal(s.getOfficialSave(course,ep,'B').snapshot.step,1)
assert.equal(s.getOfficialSave(course,ep,'A').snapshot.evidence.orders,5)
assert.equal(s.getOfficialSave(course,ep,'B').snapshot.labState.key,'B')
assert.equal(s.getOfficialSave(course,ep,'C'),null)
assert.equal(s.getOfficialSave(course,ep,null).snapshot.step,3)
assert.equal(s.getRehearsalSave(course,ep).snapshot.step,8)
s.clearOfficialSave(course,ep,'B')
assert.equal(s.getOfficialSave(course,ep,'B'),null)
assert.equal(s.getOfficialSave(course,ep,'A').snapshot.step,5)
console.log('PASS original slot, A/B, rehearsal, fresh and clear')
const server=createAg11Server({qa:true,fixture:{},dataDir:mkdtempSync(join(tmpdir(),'class-switch-')),sql:new Proxy({},{get(){throw Error('No real SQL')}})})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+server.address().port
let browser,page
try{
  browser=await chromium.launch({channel:'msedge',headless:true})
  const errors=[]
  const ctx=await browser.newContext({viewport:{width:1366,height:768}})
  const ids=new Map()
  async function openLab(name,create,lesson='E17'){
    await page?.close()
    page=await ctx.newPage()
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url())})
    await page.goto(url)
    const click=selector=>page.locator(selector).first().click()
    await click(`[data-episode-id="${lesson}"]`)
    await click('[data-action="open-prep"]')
    await click('[data-tab="env"]')
    if(create){
      await click('[data-testid="env-center-new-btn"]')
      await click('[data-testid="wizard-mode-simulation"]')
      await page.locator('[data-testid="wizard-name-input"]').fill(name)
      await click('[data-testid="wizard-submit-btn"]')
    }else{
      const slot=page.locator('[data-testid="tp-env-center"] [data-exp-id]').filter({hasText:name}).first()
      await slot.locator('[data-testid="env-slot-continue"]').click()
    }
    await page.locator('[data-testid="env-center-active-name"]').filter({hasText:name}).first().waitFor()
    await click('[data-action="back"]')
    if (lesson==='E24') {
      await click(create?'[data-action="start-teaching"]':'[data-action="continue-teaching"]')
      const frame=await (await page.waitForSelector('iframe.ag11-e24-frame')).contentFrame()
      const hero=name==='B班'?'tang':'chen'
      if (create) {
        await frame.waitForSelector('.slide-cover')
        await frame.locator('[data-act="skip-film"]').click({timeout:2000}).catch(()=>{})
        await frame.locator('[data-testid="advance"]').click()
        await frame.waitForSelector('.slide-goals')
        if(hero==='tang'){
          await frame.locator('[data-testid="advance"]').click()
          await frame.waitForSelector('#living[data-living="ready"] canvas')
          for(let i=0;i<3 && !await page.locator('#overlay-console.is-open').count();i++) {
            await page.keyboard.press('Escape')
            await page.waitForTimeout(350)
          }
          await click('[data-testid="esc-menu-interaction"]')
          await click('[data-action="switch-hero"][data-hero-id="tang"]')
          await click('[data-testid="esc-menu-resume"]')
        }
      }
      await frame.waitForSelector(hero==='chen'?'.slide-goals':'.room')
      await frame.waitForFunction(h=>globalThis.UI24?.S?.hero===h,hero)
      const id=await frame.evaluate(()=>globalThis.UI24.S.sid)
      assert(id)
      if(create) ids.set(name,id)
      else assert.equal(id,ids.get(name))
      await page.waitForTimeout(900)
      console.log('PASS E24',name,hero,create?'created':'resumed')
      return
    }
    if(create) {
      assert(await page.locator('[data-action="continue-teaching"]').isDisabled())
      await click('[data-action="start-teaching"]')
      await click('[data-testid="opening-next"], [data-op-act="page2"]')
      await click('[data-testid="opening-next"], [data-op-act="enter-office"], [data-op-act="skip"]')
      await page.locator('[data-testid="office-stage"], [data-office-stage]').first().waitFor()
      if(name==='B班')await click('[data-target-hero="tang"], [data-switch-hero="tang"]')
    }else await click('[data-action="continue-teaching"]')
    const hero=name==='B班'?'唐悦':'陈一航'
    await page.waitForFunction(hero=>document.querySelector('[data-hero-badge]')?.innerText.replace(/\s/g,'').startsWith('主角：'+hero),hero)
    console.log('PASS',name,hero,create?'created':'resumed')
  }
  for(const name of ['A班','B班']) await openLab(name,true)
  for(const name of ['A班','B班','A班']) await openLab(name,false)
  for(const name of ['A班','B班'])await openLab(name,true,'E24')
  assert.notEqual(ids.get('A班'),ids.get('B班'))
  for(const name of ['A班','B班','A班'])await openLab(name,false,'E24')
  assert.deepEqual(errors,[])
} catch(e) {
  if(page)console.log((await page.locator('body').innerText()).slice(-400))
  throw e
} finally {await browser?.close();server.closeAllConnections();server.close()}
