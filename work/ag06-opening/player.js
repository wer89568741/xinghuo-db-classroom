// One clock for the whole scene, including the idle loops. No delayed callbacks on page changes.
;(()=>{
'use strict'
const $=id=>document.getElementById(id)
const film=$('film'),stage=$('stage'),nav=$('controls'),badge=$('state')
const capture=new URLSearchParams(location.search).get('render')==='1'
const ctx=film.getContext('2d',{alpha:false})
const ends=[0,12.25,7.55]
let page=1,time=0,width=1920,paused=false,quiet=false,loaded=false,previous=14
let last=0,drawn=0,hideAt=0,actors,soft,id=0
const m={}
const button=cmd=>nav.querySelector('[data-cmd="'+cmd+'"]')
const state=()=>({page,time,paused,quiet,holding:time>=ends[page]})
function asset(path){
 const img=new Image()
 img.src='./assets/'+path
 return new Promise((resolve,reject)=>{
  img.onload=()=>resolve(img)
  img.onerror=()=>reject(new Error('无法打开 '+path))
 })
}
async function prepare(){
 const list={office:'morning.png',ink:'ink.png',river:'xiangjiang.png',tang:'portrait-tang.png',xu:'portrait-xu.png',spark:'spark.svg',
  reach:'reach.jpg',press:'press.jpg',eye:'eye.jpg',desk:'desk.jpg'}
 const track=async(key,n)=>{m[key]=await Promise.all(Array.from({length:n},(_,i)=>asset(key+'/'+i+'.jpg')))}
 await Promise.all([...Object.entries(list).map(async([k,v])=>{m[k]=await asset(v)}),track('run',64),track('meet',60)])
 await Promise.all(['office','river','xu','tang','eye'].map(k=>m[k].decode()))
 actors=makeActors(m);soft=FilmArt.blurStill(m.office,6.2)
 // Cropped cels now own their pixels. Release both 4K decoders before running the takes.
 delete m.xu; delete m.tang
 loaded=true
 if(!capture&&matchMedia('(prefers-reduced-motion: reduce)').matches){quiet=true;time=ends[1]}
 resize();update();$('loading').hidden=true
 if(!capture){last=performance.now();id=requestAnimationFrame(tick)}
}
function resize(){
 width=capture?1920:Math.max(1440,Math.min(1920,Math.round(innerWidth/innerHeight*1080)))
 const scale=Math.min(innerWidth/width,innerHeight/1080)
 const res=capture?1:Math.min(1,scale*devicePixelRatio)
 const exact=Math.abs(innerWidth-width*scale)<1 && !capture && devicePixelRatio===1 && innerHeight<=1080;film.width=exact?innerWidth:Math.round(width*res);film.height=Math.round(1080*res)
 film.style.width=(exact?innerWidth:width*scale)+'px';film.style.height=1080*scale+'px'
 draw()
}
function draw(){
 if(!loaded)return
 ctx.setTransform(film.width/width,0,0,film.height/1080,0,0)
 ctx.imageSmoothingQuality='medium';ctx.save()
 const fn=page===1?FilmArt.cover:FilmArt.goals
 fn(ctx,m,time,width,soft,actors,previous)
 ctx.restore()
}
function seek(p,t){
 if(p!==1&&p!==2)return
 page=p;time=Math.max(0,t);draw()
}
function tick(now){
 const dt=Math.min(.16,Math.max(0,(now-last)/1000))
 last=now
 if(!paused&&!document.hidden&&(!quiet||time<ends[page])){
  const prev=time
  time+=dt
  if(prev<ends[page]&&time>=ends[page]){update();draw();drawn=now}
  else if(now-drawn>=(time>=ends[page]?80:15)){draw();drawn=now}
 }
 if(hideAt&&now>hideAt&&!nav.matches(':hover'))reveal(false)
 id=requestAnimationFrame(tick)
}
function reveal(on){
 stage.classList.toggle('show',on);hideAt=on?performance.now()+2700:0
}
function update(){
 stage.classList.toggle('rolling',time<ends[page])
 $('counter').textContent=page+' / 2'
 button('prev').disabled=paused||page===1
 button('next').disabled=paused||page===2
 button('next').querySelector('span').textContent=page===1?'查看今日任务':'本页为样片终点'
 button('skip').disabled=paused||time>=ends[page]
 button('replay').disabled=paused
 button('quiet').disabled=paused
 button('quiet').setAttribute('aria-pressed',quiet)
 button('pause').setAttribute('aria-pressed',paused)
 button('pause').querySelector('span').textContent=paused?'继续':'暂停'
 badge.hidden=!(paused||quiet)
 badge.textContent=paused?'Ⅱ　继续 F8':'安静 F7'
 $('transcript').textContent=page===1?'星火数科　数据库原理与应用　第 24 课，工单 10。陆工休假的一天。备份恢复与安全管理。研发一组值班人　陈一航、唐悦':FilmArt.transcript
 stage.dispatchEvent(new CustomEvent('openingchange',{detail:state(),bubbles:true}))
}
function go(p,skip=false){
 if(!loaded||paused||![1,2].includes(p))return
 if(page===1)previous=time
 seek(p,skip?ends[p]:0)
 last=performance.now();update();reveal(false)
}
function command(cmd){
 if(!loaded)return
 if(cmd==='full'){
  const action=document.fullscreenElement?document.exitFullscreen():stage.requestFullscreen()
  action.catch(()=>reveal(true));reveal(false);return
 }
 if(cmd==='pause'){paused=!paused;last=performance.now();update();reveal(false);return}
 if(paused)return
 switch(cmd){
  case 'quiet':quiet=!quiet;update();break
  case 'prev':go(page-1,true);break
  case 'next':if(page===1)go(2);else stage.dispatchEvent(new CustomEvent('openingend',{bubbles:true}));break
  case 'skip':if(time<ends[page])go(page,true);break
  case 'replay':go(page);break
 }
}
if(capture)stage.classList.add('capture')
else{
 window.addEventListener('resize',resize)
 document.addEventListener('visibilitychange',()=>{last=performance.now()})
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey)return
  if((e.key===' '||e.key==='Enter')&&e.target.matches('button:focus-visible'))return
  const cmd=({F8:'pause',F7:'quiet',F9:'next',' ':'next',ArrowRight:'next',ArrowDown:'next',PageDown:'next',
   ArrowLeft:'prev',ArrowUp:'prev',PageUp:'prev',End:'skip',s:'skip',S:'skip',Enter:'skip',Home:'replay',r:'replay',R:'replay',f:'full',F:'full'})[e.key]
  if(!cmd)return
  e.preventDefault();if(!e.repeat)command(cmd)
 })
 nav.addEventListener('click',e=>{const b=e.target.closest('button');if(b){b.blur();command(b.dataset.cmd)}})
 stage.addEventListener('pointermove',e=>{
  if(e.clientY<36||e.clientY>innerHeight-90)reveal(true)
 })
 stage.addEventListener('click',e=>{if(e.target===film||e.target===stage)reveal(!stage.classList.contains('show'))})
 $('toggle').onclick=()=>{reveal(true);$('toggle').blur()}
 badge.onclick=()=>{badge.blur();command(paused?'pause':'quiet')}
}
const ready=prepare().catch(err=>{$('loading').textContent=err.message;throw err})
window.opening={ready,seek,command,go,state,stop:()=>cancelAnimationFrame(id)}
})()

