// Read-only review of the project's earlier animation takes. No playback service needed.
import {chromium} from 'playwright'
import {readdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const dir=new URL('../../antigravity/sucai/',import.meta.url)
const files=(await readdir(dir)).filter(s=>/82ec40c1|a11d741c/.test(s))
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({offline:true,viewport:{width:1250,height:files.length*142}})
 await page.goto(new URL('../studio/audit-motion.mjs',import.meta.url).href)
 await page.setContent('<body style="margin:0"><canvas width=1250 height='+files.length*142+'></canvas>')
 const result=await page.evaluate(async files=>{
   const ctx=document.querySelector('canvas').getContext('2d')
   const info=[]
   for(let i=0;i<files.length;i++){
    const v=document.createElement('video')
    v.muted=true
    v.src=files[i]
    await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=j})
    info.push(v.duration)
    for(let k=0;k<5;k++){
     v.currentTime=v.duration*(k+.35)/5
     await new Promise(r=>v.onseeked=r)
     ctx.drawImage(v,250*k,142*i,250,141)
    }
   }
   return info
  },files.map(s=>new URL(s,dir).href))
 console.log(result,files)
 await page.screenshot({path:fileURLToPath(new URL('../evidence/source-review.jpg',import.meta.url))})
}finally{await browser.close()}

