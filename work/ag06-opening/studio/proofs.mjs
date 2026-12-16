import {chromium} from 'playwright'
import {fileURLToPath} from 'node:url'
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({offline:true,viewport:{width:1920,height:1080}})
 page.on('pageerror',e=>console.error(e))
 await page.goto(new URL('../index.html',import.meta.url).href)
 await page.evaluate(async()=>{await opening.ready;opening.stop()})
 await page.addStyleTag({content:'button,nav{display:none!important}'})
 for(let spec of process.argv.slice(2)){
  const [p,t,w=1920,h=1080]=spec.split('-').map(Number)
  await page.setViewportSize({width:w,height:h})
  await page.evaluate(([p,t])=>{window.dispatchEvent(new Event('resize'));opening.seek(p,t)},[p,t])
  await page.screenshot({path:fileURLToPath(new URL('../evidence/'+spec+'.jpg',import.meta.url)),quality:96})
 }
}finally{await browser.close()}
