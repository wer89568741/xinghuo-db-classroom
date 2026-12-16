// One host clock. The classroom owns the keyboard, controls, pause mask and page changes.
const base=new URL('assets/',document.currentScript.src)
const ends=[0,12.25,7.55], reduced=matchMedia('(prefers-reduced-motion: reduce)')
const film=document.createElement('canvas'), ctx=film.getContext('2d',{alpha:false})
film.style.cssText='position:absolute;inset:0;margin:auto;display:block;pointer-events:none'
film.setAttribute('role','img')
const images={}
let root,preparing,actors,blurred,ready=false,previous=ends[1],width=1920
let page=0,phase='',time=0,hero='',paused=false,quiet=false,frame=0,last=0,drawn=0
const state=()=>({page,phase,time,hero,paused,quiet,ready,holding:!!page&&time>=ends[page]})
function load(path){
  return new Promise((resolve,reject)=>{
    const img=new Image()
    img.onload=()=>resolve(img)
    img.onerror=()=>reject(new Error('缺少开场素材 '+path))
    img.src=new URL(path,base).href
  })
}
async function prepare(){
  const list={office:'morning.png',ink:'ink.png',river:'xiangjiang.png',tang:'portrait-tang.png',xu:'portrait-xu.png',spark:'spark.svg',
    reach:'reach.jpg',press:'press.jpg',eye:'eye.jpg',desk:'desk.jpg'}
  const track=async(key,n)=>{images[key]=await Promise.all(Array.from({length:n},(_,i)=>load(key+'/'+i+'.jpg')))}
  await Promise.all([...Object.entries(list).map(async([k,v])=>{images[k]=await load(v)}),track('run',64),track('meet',60)])
  await Promise.all(['office','river','xu','tang','eye'].map(key=>images[key].decode()))
  actors=makeActors(images);blurred=FilmArt.blurStill(images.office,6.2)
  delete images.xu;delete images.tang
  ready=true
  resize()
  root.dataset.opening='ready'
  clock()
}
function draw(){
  if(!page||!ready)return
  ctx.setTransform(film.width/width,0,0,film.height/1080,0,0)
  ctx.imageSmoothingQuality='medium';ctx.save()
  const paint=page===1?FilmArt.cover:FilmArt.goals
  paint(ctx,images,time,width,blurred,actors,previous)
  ctx.restore()
}
function resize(){
  if(!page||!ready)return
  const w=root.clientWidth||innerWidth,h=root.clientHeight||innerHeight
  width=Math.max(1440,Math.min(1920,Math.round(w/h*1080)))
  const scale=Math.min(w/width,h/1080)
  const res=Math.min(1,scale*devicePixelRatio)
  film.width=Math.round(width*res);film.height=Math.round(1080*res)
  film.style.width=Math.round(width*scale)+'px';film.style.height=Math.round(1080*scale)+'px'
  draw()
}
function playing(){
  return page&&ready&&!paused&&!document.hidden&&(time<ends[page]||(!quiet&&!reduced.matches))
}
function tick(now){
  frame=0
  if(!playing())return
  const before=time
  time+=Math.min(.16,Math.max(0,(now-last)/1000))
  last=now
  if((before<ends[page]&&time>=ends[page])||now-drawn>=(time>=ends[page]?80:15)){
    draw();drawn=now
  }
  if(playing())frame=requestAnimationFrame(tick)
}
function clock(){
  if(frame)cancelAnimationFrame(frame)
  frame=0;last=performance.now()
  if(playing())frame=requestAnimationFrame(tick)
}
const observer=new ResizeObserver(resize)
document.addEventListener('visibilitychange',clock)
function sync(element,options){
  if(!element)return
  const next=options.phase==='cover'?1:options.phase==='goals'?2:0
  const nextHero=options.hero==='tang'?'tang':'chen'
  if(root===element&&phase===options.phase&&hero===nextHero&&paused===!!options.paused&&quiet===!!options.quiet)return
  if(root!==element){
    observer.disconnect();root=element;observer.observe(root)
    root.append(film)
    root.dataset.opening=ready?'ready':'loading'
  }
  const changed=page!==next, reorder=hero!==nextHero
  if(changed){
    if(page===1)previous=time
    time=(next===1&&page===2)||reduced.matches?ends[next]:0
  }
  phase=options.phase;page=next;paused=!!options.paused;quiet=!!options.quiet;hero=nextHero
  film.style.display=page?'block':'none'
  if(page){
    images.names=hero==='tang'?'唐悦、陈一航':'陈一航、唐悦'
    film.setAttribute('aria-label',page===1?'星火数科　数据库原理与应用　第 24 课，工单 10。陆工休假的一天。备份恢复与安全管理。研发一组值班人　'+images.names:FilmArt.transcript)
    if(!preparing)preparing=prepare().catch(error=>{
      ready=false;root.dataset.opening='error';film.style.display='none'
      console.warn('使用课件静态开场',error.message)
    })
    if(changed)resize()
    else if(reorder)draw()
  }
  clock()
}
function command(name){
  if(!page||paused||!['skip','replay'].includes(name))return
  time=name==='skip'?ends[page]:0
  draw();clock()
}
window.Opening24=Object.freeze({sync,command,state})
