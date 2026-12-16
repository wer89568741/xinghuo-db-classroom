// 设计复核入口，固定 file://，仅用模拟引擎。
import {chromium} from 'playwright'
import {resolve,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
const dir=resolve(fileURLToPath(new URL('..',import.meta.url)),'tmp','preview')
mkdirSync(dir,{recursive:true})
const width=Number(process.argv[2])||1366,height=width===1920?1080:768
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width,height}})
  page.setDefaultTimeout(4500)
  page.on('pageerror',e=>console.error(e.message,e.stack))
  page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
  const click=s=>page.click(s),shot=n=>page.screenshot({path:join(dir,width+'-'+n+'.png')})
  const pin=id=>click('.pinned button[data-v="'+id+'"]')
  const open=id=>page.dblclick('.shortcuts button[data-v="'+id+'"]')
  await page.goto(pathToFileURL(resolve('public/e24/index.html')).href)
  await click('[data-testid=advance]');await click('[data-testid=advance]');await page.keyboard.press('Escape')
  await click('[data-testid=computer]');await page.waitForSelector('.work-desktop')
  await shot('desk')
  await open('pc');await page.waitForSelector('.fs');await shot('pc')
  await page.dblclick('[data-entry=practice]')
  await click('[data-entry=note-1]');await click('[data-act=fs-delete]');await click('[data-act=fs-accept]')
  await click('[data-act=show-desk]');await open('bin');await page.waitForSelector('[data-fs=bin]');await shot('bin')
  await click('[data-entry=note-1]');await click('[data-act=fs-recover]');await click('[data-act=show-desk]')
  await open('ssms');await page.waitForSelector('#sqlEditor');await shot('studio')
  await page.keyboard.press('F5');await page.waitForSelector('.result-set')
  await pin('pc');await click('[data-act=fs-go][data-v=scripts]');await shot('scripts')
  await page.dblclick('[data-entry=sql-01]');await page.waitForSelector('.sql-tab.current:has-text("01-")')
  console.log('OK',width)
}finally{await browser.close()}
