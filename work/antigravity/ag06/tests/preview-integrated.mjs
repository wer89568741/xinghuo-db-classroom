// 真实课件离线预览。录制开场、两次首次过肩镜头并插入本轮九幕回归的实拍页面。
import {chromium} from 'playwright'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import path from 'node:path'
const here=path.dirname(fileURLToPath(import.meta.url))
const out=path.resolve(here,'../evidence/v5')
const url=pathToFileURL(path.resolve(here,'../../../../public/e24/index.html')).href
const ff=execFileSync('python',['-c','import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'],{encoding:'utf8'}).trim()
const fps=24
const encode=spawn(ff,['-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','-','-an','-c:v','libx264','-preset','veryfast','-threads','3','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',path.join(out,'E24-preview.mp4')],{stdio:['pipe','inherit','inherit'],windowsHide:true})
const result=once(encode,'exit')
const browser=await chromium.launch({headless:true,channel:'msedge'})
const p=await browser.newPage({viewport:{width:1280,height:720}})
p.setDefaultTimeout(25000)
const c=await p.context().newCDPSession(p)
const click=s=>p.click(s),key=k=>p.keyboard.press(k),hold=n=>p.waitForTimeout(n)
const logs=[]
let first,last,used=0,count=0,active=false
function add(data){encode.stdin.write(data);count++}
c.on('Page.screencastFrame',({data,metadata,sessionId})=>{
  void c.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
  if(!active)return
  if(!first)first=metadata.timestamp
  const i=Math.round((metadata.timestamp-first)*fps)
  while(used<i&&last){add(last);used++}
  last=Buffer.from(data,'base64')
})
async function start(){
 first=last=null;used=0;active=true
 await c.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1280,maxHeight:720,everyNthFrame:1})
}
async function end(){
 await c.send('Page.stopScreencast');active=false
 for(let i=0;i<12;i++)add(last)
 logs.push(count/fps)
}
async function desk(){
 await click('[data-testid=computer]')
 await p.waitForSelector('#stage.desk .work-desktop')
 await p.mouse.move(1260,620);await hold(1150)
}
try{
 await p.goto(url)
 await p.waitForSelector('#film[data-opening=ready]')
 await key('r');await start()
 await p.waitForFunction(()=>Opening24.state().holding);await hold(1250)
 await key('ArrowRight');await p.waitForFunction(()=>Opening24.state().holding);await hold(1900)
 await key('ArrowRight');await p.waitForSelector('#living[data-living=ready] canvas')
 await hold(2600);await key('Escape');await hold(1100)
 await click('.lu-note-btn');await hold(1500);await key('Escape');await hold(950)
 await desk()
 await p.dblclick('.shortcuts [data-v=mail]');await hold(1700);await end()
 await key('Alt+m');await p.selectOption('#hero','tang');await click('[data-act=new-run]')
 await key('Alt+1');await p.waitForSelector('.conversation');await key('Escape')
 await start();await hold(1500);await desk()
 await p.dblclick('.shortcuts [data-v=ssms]');await hold(1500);await end()
 for(const shot of ['15-backup','19-compare-bak','21-locate-backup','23-restore-plan','08-im-incident','27-timeline','09-ssms-compare4','11-phone-lu','13-door']){
  const file=path.join(out,'offline-'+shot+'.png')
  const b=execFileSync(ff,['-loglevel','error','-i',file,'-vf','scale=1280:720','-f','image2pipe','-vcodec','mjpeg','-q:v','2','-frames:v','1','-'],{maxBuffer:4000000})
  for(let i=0;i<48;i++)if(!encode.stdin.write(b))await once(encode.stdin,'drain')
  count+=48
 }
}finally{encode.stdin.end();await browser.close()}
if((await result)[0])throw Error('预览转码失败')
writeFileSync(path.join(out,'preview.json'),JSON.stringify({fps,count,duration:count/fps,cuts:logs}))
console.log('预览秒数',count/fps,logs)
