import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright'
import {checked} from './isolation.mjs'
import {engine} from '../../../public/e24/engine.mjs'
import {createAg11Server} from '../../../public/platform/server/serve.mjs'
await checked(async db=>{
  let browser,page,lab,reads=0,blocked=0
  const errors=[]
  const sql=engine({qa:true,instanceName:'localhost',query:async(name,command)=>{
    if((name!=='master'&&name!==lab?.base)||typeof command!=='string'||!/^\s*(?:SELECT|SET NOCOUNT ON)/i.test(command)||
       /\b(?:CREATE\s+(?!ANY DATABASE)|ALTER|DROP|DELETE|INSERT|UPDATE|EXEC(?!\(N'SELECT ProductID AS id)|RESTORE)\b/i.test(command)){
      blocked++;throw Error('Only metadata allowed')
    }
    reads++
    return {results:await db.run(name,command),error:false,messages:[]}
  }})
  const server=createAg11Server({qa:true,sql,dataDir:mkdtempSync(join(tmpdir(),'qa-teacher-'))})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+server.address().port
  try{
    browser=await chromium.launch({channel:'msedge',headless:true})
    page=await browser.newPage({viewport:{width:1366,height:768}})
    page.setDefaultTimeout(13000)
    await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort())
    page.on('pageerror',err=>errors.push(err.message))
    page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
    const click=s=>page.locator(s).first().click()
    const menu=id=>click('[data-menu-id="'+id+'"]')
    const action=(id,k)=>click('[data-sv="'+id+'"]'+(k?'[data-key="'+k+'"]':''))
    const env='/api/env-center/experiments'
    await page.goto(origin)
    await click('[data-episode-id="E24"]')
    await click('[data-action="open-prep"]')
    await click('[data-tab="env"]')
    await click('[data-testid="env-center-new-btn"]')
    await click('[data-testid="wizard-mode-real"]')
    await page.locator('[data-testid="wizard-name-input"]').fill('QA 本机实库')
    const posted=page.waitForResponse(r=>r.url()===origin+env&&r.request().method()==='POST')
    await click('[data-testid="wizard-submit-btn"]')
    const {experiment:e}=await (await posted).json()
    assert.equal(e.mode,'real')
    console.log('E24 experiment id format',e.id.startsWith('exp_')?'legacy':'uuid')
    lab=await db.reserve(e.id)
    const name=lab.base
    await db.run('master',`IF DB_ID(N'${name}') IS NOT NULL THROW 51000,'Collision',1; CREATE DATABASE [${name}];`)
    await lab.record(name)
    await db.run(name,`EXEC sys.sp_addextendedproperty @name=N'E24.Web',@value=N'${lab.sid}';
      CREATE TABLE Sentinel(id int PRIMARY KEY, qty int);INSERT Sentinel VALUES(1,185);`)
    await click('[data-action="back"]')
    await click('[data-action="start-teaching"]')
    const f=await (await page.waitForSelector('iframe.ag11-e24-frame')).contentFrame()
    await page.waitForSelector('.ag11-e24-veil',{state:'detached',timeout:18000})
    await f.waitForFunction(()=>globalThis.UI24?.R?.sqlReady)
    const snapshot=()=>f.evaluate(()=>[UI24.S.path,UI24.S.meta.context.mode,UI24.S.sid,UI24.S.meta.root,UI24.S.step])
    const current=await snapshot()
    console.log('Connected',current.slice(0,2),reads,blocked)
    assert.deepEqual(current.slice(0,4),['B','local',lab.sid,name])
    assert(reads>0)
    const open=async()=>{
      await page.waitForSelector('#overlay-console.is-open',{state:'detached'})
      await f.waitForFunction(()=>!UI24.R.busy&&!UI24.R.starting)
      await page.waitForTimeout(400)
      await f.locator('body').press('Alt+m')
      await page.waitForSelector('#overlay-console.is-open')
    }
    await open()
    for(const id of ['save','load','replay','previous'])assert.equal(await page.locator('[data-menu-id="'+id+'"]').count(),0)
    await menu('progress')
    assert.equal(await page.locator('[data-sv="chapter"]').count(),9)
    const checkpoint=reads
    await action('chapter',6)
    await f.waitForFunction(()=>UI24.S.path==='C'&&UI24.S.step===6&&UI24.S.meta.safe)
    const sim=await snapshot()
    assert.notEqual(sim[2],lab.sid)
    await open()
    await menu('save')
    await page.fill('[name=save-name]','演示前')
    await action('save')
    await page.locator('[data-entry]').filter({hasText:'演示前'}).first().waitFor()
    await menu('progress')
    await action('chapter',3)
    await f.waitForFunction(()=>UI24.S.step===3)
    await open()
    await menu('load')
    await page.locator('[data-entry]').filter({hasText:'演示前'}).first().locator('[data-sv="load"]').click()
    await f.waitForFunction(()=>UI24.S.step===6&&UI24.S.meta.safe)
    assert.deepEqual(await snapshot(),sim)
    const original=(await (await fetch(origin+env+'/'+lab.sid)).json()).experiment
    assert.equal(original.mode,'real')
    assert.equal(original.simSnapshot,null)
    assert.equal(reads,checkpoint)
    assert.equal(blocked,0)
    assert.deepEqual(errors,[])
    assert.deepEqual((await db.run(name,'SELECT * FROM Sentinel'))[0].rows,[['1','185']])
    console.log('PASS live B -> simulation C chapter 6, save -> 3 -> reload 6; zero real SQL during recovery; sentinel intact')
  }catch(err){
    console.log('browser diagnostics',reads,blocked,errors)
    throw err
  }finally{
    await browser?.close()
    server.closeAllConnections()
    await new Promise(resolve=>server.close(resolve))
    sql.stop()
    await lab?.dispose()
  }
})
