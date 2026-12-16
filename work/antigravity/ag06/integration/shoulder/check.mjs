import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const root = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(root,'../../../../..')
const fixture = path.join(root,'check.html')
const web = createServer((req,res)=>{
  const url = req.url
  if (!/^\/public\/e24\/(shoulder|assets)\/[a-z.-]+\.(png|jpg|js)$/.test(url) &&
      url !== '/work/antigravity/ag06/integration/shoulder/check.html') return res.writeHead(404).end()
  const type = {'.js':'text/javascript','.html':'text/html; charset=utf-8','.png':'image/png','.jpg':'image/jpeg'}[path.extname(url)]
  res.writeHead(200,{'Content-Type':type, 'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"})
  res.end(readFileSync(path.join(repo,url)))
})
const browser = await chromium.launch({channel:'msedge',headless:true})
try {
  await new Promise(r=>web.listen(0,'127.0.0.1',r))
  const base = 'http://127.0.0.1:'+web.address().port
  const errors = []
  const page = await browser.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/*',route=>{
    const url=route.request().url()
    return url.startsWith(base+'/')||url.startsWith('file:') ? route.continue() : route.abort()
  })
  for (const [url,width,height] of [[pathToFileURL(fixture).href,1366,768],[base+'/work/antigravity/ag06/integration/shoulder/check.html',1024,768]]) {
    await page.setViewportSize({width,height})
    await page.goto(url)
    const output = await page.evaluate(async()=>{
      const wait=ms=>new Promise(r=>setTimeout(r,ms))
      const api=window.Shoulder24
      const host=document.getElementById('host')
      const desktop=()=>document.querySelector('template').content.firstElementChild.cloneNode(true)
      const ok=(c,desc)=>{if(!c)throw new Error(desc)}
      let ended=0, active=0, starts=0
      const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop
      AudioBufferSourceNode.prototype.start=function(...a){starts++;active++;start.apply(this,a)}
      AudioBufferSourceNode.prototype.stop=function(...a){active--;stop.apply(this,a)}
      const options=(hero,route)=>({hero,route,desktop:desktop(),onDone(){ended++}})
      const snap=()=>host.querySelector('[data-testid=layer-live-desktop]')?.style.transform
      const results=[]
      for(const hero of ['chen','tang']) {
        ok(await api.preload(hero),'decode '+hero)
        const count=ended
        api.play(host,{...options(hero,'quick'),paused:true})
        await wait(80)
        ok(!host.childElementCount && ended===count,'pause before ready')
        api.sync({paused:false})
        await wait(90)
        const frozen=snap()
        api.sync({paused:true})
        await wait(180)
        ok(frozen&&frozen===snap()&&active===0,'freeze')
        api.sync({paused:false,quiet:true})
        await wait(100)
        ok(snap()!==frozen&&active===0,'quiet keeps motion')
        api.sync({quiet:false})
        ok(active===1,'unmute')
        api.skip()
        api.skip()
        ok(ended===count+1&&!host.childElementCount&&active===0,'skip once')
        api.play(host,options(hero,'exit'))
        api.cancel()
        await wait(40)
        ok(ended===count+1&&!host.childElementCount,'cancel during decode')
        for (const route of ['first','exit','quick']) {
          const before=ended, shots=new Set()
          api.play(host,options(hero,route))
          const startTime=performance.now()
          while (before===ended && performance.now()-startTime < 6000) {
            await wait(25)
            if(!host.firstChild)continue
            shots.add(host.firstChild.dataset.shot)
            ok(!/NaN|Infinity/.test(snap()),'matrix')
            ok(host.querySelector('.example'),'portal')
          }
          ok(ended===before+1 && !host.childElementCount && active===0,'finished '+hero+' '+route)
          ok(shots.size===(route==='first'?4:3),hero+' '+route+' '+[...shots])
          results.push(hero+' '+route+' '+[...shots].join('/'))
        }
      }
      ok(starts>=10,'foley sources')
      return {results,starts,ended}
    })
    console.log(url.split(':')[0],width,height,output)
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  web.closeAllConnections()
  web.close()
}
