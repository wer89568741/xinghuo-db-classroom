import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {writeFile} from 'node:fs/promises'
const base=new URL('./',import.meta.url)
const output=name=>fileURLToPath(new URL(name,base))
const results=[]
for(const [channel,width,height,protocol] of [['msedge',1920,1080,'file'],['chrome',1366,768,'http'],['msedge',1024,768,'file']]){
  const browser=await chromium.launch({channel,headless:true})
  try{
    const page=await browser.newPage({viewport:{width,height},offline:protocol==='file',serviceWorkers:'block'})
    const bad=[]
    page.on('pageerror',error=>bad.push(error.message))
    page.on('requestfailed',req=>bad.push(req.url().split('/').pop()))
    page.setDefaultTimeout(12000)
    let fixture=new URL('fixture.html',base).href
    if(protocol==='http'){
      // Intercept every HTTP request in memory. The test never loads the SQL bridge.
      fixture='http://127.0.0.1/test.html'
      await page.route('**/*',async route=>{
        const url=new URL(route.request().url())
        if(url.origin!=='http://127.0.0.1')return route.abort()
        if(url.pathname==='/test.html')return route.fulfill({path:output('fixture.html'),headers:{'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"}})
        if(!/^\/public\/e24\/opening\/(host\.js|assets\/(?:run\/|meet\/)?[-a-z0-9]+\.(?:svg|png|jpg))$/.test(url.pathname))return route.abort()
        return route.fulfill({path:output('../../../../..'+url.pathname)})
      })
    }
    await page.goto(fixture)
    const set=options=>page.evaluate(options=>{
      window.testSettings={...window.testSettings,...options}
      Opening24.sync(document.getElementById('film'),testSettings)
    },options)
    const state=()=>page.evaluate(()=>Opening24.state())
    const command=cmd=>page.evaluate(cmd=>Opening24.command(cmd),cmd)
    await set({phase:'cover',hero:'chen',quiet:false,paused:false})
    await page.waitForFunction(()=>Opening24.state().time>=.22)
    await set({paused:true})
    const frozen=await state(), image=await page.screenshot()
    await command('skip')
    await page.waitForTimeout(290)
    assert.deepEqual(await state(),frozen)
    assert.deepEqual(image,await page.screenshot())
    await set({paused:false,quiet:true})
    await page.waitForFunction(t=>Opening24.state().time>t+.15,frozen.time)
    await command('skip')
    assert.equal((await state()).holding,true)
    const label=()=>page.locator('#film canvas').getAttribute('aria-label')
    assert.match(await label(),/陈一航、唐悦/)
    const path=name=>output(name+'-'+width+'.jpg')
    await page.screenshot({path:path('cover'),quality:88})
    await set({hero:'tang'})
    assert.match(await label(),/唐悦、陈一航/)
    await set({phase:'goals'})
    await command('skip')
    await page.screenshot({path:path('goals'),quality:88})
    assert.match(await label(),/NORECOVERY/)
    assert.match(await label(),/STOPAT/)
    assert.match(await label(),/229/)
    await command('replay')
    await page.waitForFunction(()=>Opening24.state().time>.45)
    assert.equal((await state()).holding,false)
    await set({phase:'office'})
    assert.equal(await page.locator('#film canvas').isVisible(),false)
    const leave=await state()
    await page.waitForTimeout(270)
    assert.deepEqual(await state(),leave)
    await set({phase:'goals'})
    await set({phase:'cover'})
    assert.equal((await state()).holding,true)
    const fullPlay=width===1366
    if(fullPlay){
      await command('replay')
      await page.waitForFunction(()=>Opening24.state().holding,null,{timeout:30000})
      assert.equal((await state()).page,1)
      await set({phase:'goals'})
      await page.waitForFunction(()=>Opening24.state().holding,null,{timeout:20000})
      assert.equal((await state()).page,2)
    }
    assert.equal(await page.locator('canvas').count(),1)
    assert.deepEqual(bad,[])
    const report={channel,width,height,fixture:protocol==='file'?'file://':'Playwright 拦截模拟 HTTP 与 CSP',fullPlay,pausedFreeze:true,quietPlayback:true,heroSwap:true,skipReplay:true,detach:true,errors:bad}
    results.push(report)
    console.log(report)
  }finally{await browser.close()}
}
await writeFile(output('checks.json'),JSON.stringify(results,null,2)+'\n')
