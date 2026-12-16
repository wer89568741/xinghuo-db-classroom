// Decode only the two approved in-project shots into silent, frame-accurate 24 fps takes.
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises'
const raw=new URL('../../antigravity/sucai/',import.meta.url)
const files=await readdir(raw)
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({offline:true})
 const shots=[['run','82ec40c1',78,64],['meet','a11d741c',3,60]]
 for (const [name,stamp,offset,count] of shots) {
  const dir=new URL('../assets/'+name+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  const data=await readFile(new URL(files.find(f=>f.includes(stamp)),raw))
  await page.route('http://localhost/'+name,r=>r.fulfill({contentType:'text/html',body:'<canvas width="1600" height="900"></canvas><video muted></video>'}))
  await page.goto('http://localhost/'+name)
  await page.evaluate(async data=>{
   const v=document.querySelector('video')
   v.src=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'video/mp4'}))
   await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=j})
  },data.toString('base64'))
  for(let i=0;i<count;i++){
   const img=await page.evaluate(async at=>{
    const v=document.querySelector('video'), c=document.querySelector('canvas'),ctx=c.getContext('2d')
    await new Promise(r=>{v.onseeked=r; v.currentTime=(at+.25)/24})
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(v,0,0,c.width,c.height)
    return c.toDataURL('image/jpeg',.932).split(',')[1]
   },offset+i)
   await writeFile(new URL(i+'.jpg',dir),Buffer.from(img,'base64'))
  }
  console.log(name,count)
 }
}finally{await browser.close()}
