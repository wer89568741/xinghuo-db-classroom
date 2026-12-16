// Play the delivery itself from disk. Record both decoded presentation and cut points.
import {chromium} from 'playwright'
import {fileURLToPath} from 'node:url'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge'})
const evidence=name=>fileURLToPath(new URL('../evidence/'+name,import.meta.url))
try{
 const p=await browser.newPage({offline:true,viewport:{width:1440,height:1624}})
 await p.goto(import.meta.url)
 await p.setContent('<body style="margin:0;background:#061e35"><video muted playsinline style="position:absolute;width:710px;top:0;left:0"></video><canvas style="position:absolute;top:0;left:0" width=1440 height=1624></canvas></body>')
 const result=await p.evaluate(async src=>{
  const v=document.querySelector('video'), c=document.querySelector('canvas').getContext('2d')
  v.src=src
  const times=[.45,1.35,1.85,2.88,3.77,4.55,5.4,6.2,6.79,7.03,7.71,8.13,8.48,8.93,9.54,10.38,11.22,13.77,14.17,14.5,15.15,16.03,16.62,16.95,17.33,17.57,18.25,19.87,20.69,21.78,24.3,27.5]
  c.fillStyle='#061e35';c.fillRect(0,0,1440,1624)
  let i=0,actual=[]
  function sample(now,meta){
   const t=meta.mediaTime
   if(i<times.length&&t>=times[i]){
    const x=360*(i%4), y=Math.floor(i/4)*203
    c.drawImage(v,x+1,y+1,358,201)
    c.fillStyle='#0b1a2e';c.fillRect(x+1,y+1,58,20);c.fillStyle='#fff'
    c.font='14px Arial';c.fillText(t.toFixed(2)+' s',x+6,y+16)
    actual.push(t);i++
   }
   if(!v.ended)v.requestVideoFrameCallback(sample)
  }
  v.requestVideoFrameCallback(sample)
  const end=new Promise((resolve,reject)=>{v.onended=resolve;v.onerror=()=>reject(v.error.message)})
  await v.play();await end
  const q=v.getVideoPlaybackQuality()
  return {seconds:v.duration,width:v.videoWidth,height:v.videoHeight,dropped:q.droppedVideoFrames,total:q.totalVideoFrames,actual,ended:v.ended}
 },new URL('../preview.mp4',import.meta.url).href)
 assert(result.ended&&result.seconds===28&&result.width===1920&&result.height===1080&&result.actual.length===32)
 await p.screenshot({path:evidence('movie.jpg'),quality:94})
 await writeFile(evidence('movie.json'),JSON.stringify(result,null,2))
 console.log(result)
}finally{await browser.close()}
