// Paint only the finished title and note, never ship system font files.
import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage({offline:true})
 const data=await page.evaluate(()=>{
  const c=document.createElement('canvas')
  c.width=2048;c.height=1616
  const g=c.getContext('2d')
  g.lineJoin='round'
  g.lineWidth=4
  g.fillStyle=g.strokeStyle='#fff8e7'
  g.font='400 400px "STXingkai","华文行楷",KaiTi'
  ;[...'陆工休假的一天'].forEach((ch,i)=>{
    const x=56+(i%4)*512,y=427+Math.floor(i/4)*512
    g.strokeText(ch,x,y);g.fillText(ch,x,y)
  })
  g.fillStyle='#243e5b';g.font='400 256px "STXingkai","华文行楷",KaiTi'
  g.fillText('陆工',8,1280)
  g.fillStyle='#233a52';g.font='400 280px "STXingkai","华文行楷",KaiTi'
  g.fillText('今日休假',8,1560)
  return c.toDataURL().split(',')[1]
 })
 await writeFile(new URL('../assets/ink.png',import.meta.url),Buffer.from(data,'base64'))
}finally{await browser.close()}
