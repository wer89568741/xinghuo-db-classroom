// 通用工位壳。窗口栈只存应用 ID、几何位置和显示状态。各应用自行保存内容。
;(function(g){
'use strict'
const U=g.UI24,{S,R,$,$$,btn,esc,current,tag}=U,{apps}=g.Platform24
const {icon,sprite}=g.DesktopIcons
function install(){
  const d=S.desk
  d.opened=d.opened.filter(apps.has)
  d.stack=d.stack.filter(apps.has)
  d.hidden=(d.hidden||[]).filter(apps.has)
  d.views??={}
  d.bin??={}
  d.exercises??=[]
  R.startMenu=false;R.shortcut='';R.fsMenu=null;R.filePopup=null;R.fileState=null
}
const getIcon=(app,small=false)=>typeof app.icon==='function'?app.icon(small):icon(app.icon)
const title=app=>typeof app.title==='function'?app.title():app.title
function badge(app){
  const count=app.badge?.()||0
  return count?`<span class="badge-dot">${count}</span>`:''
}
function open(id,toggle=false,keep=false){
  if(R.paused||R.dialog||!apps.has(id))return
  const d=S.desk,app=apps.get(id),hide=toggle&&current()===id
  U.beforeWindow?.(id,keep)
  R.startMenu=false;R.shortcut='';R.fsMenu=null;R.talk=null;R.note=false;R.tip=null
  S.phase='desk';d.hidden=[]
  if(!d.opened.includes(id))d.opened.push(id)
  d.stack=d.stack.filter(x=>x!==id)
  if(!hide){d.stack.push(id);app.onShow?.()}
  U.render()
}
function caption(act,id,label,glyph,cls=''){
  return btn(act,icon(glyph),id,cls,`title="${label}" aria-label="${label}"`)
}
function frame(id,i){
  const app=apps.get(id),b=S.desk.bounds[id]||{},max=b.max??app.max??true
  const dim=(key,n)=>Number.isFinite(n)?key+':'+n+'%;':''
  const style=`z-index:${i+3};`+(max?'':dim('left',b.x??app.x??8)+dim('top',b.y??app.y??6)+dim('width',b.w)+dim('height',b.h))
  const grips=max?'':['n','e','s','w','ne','nw','se','sw'].map(dir=>`<i data-edge="${dir}" aria-hidden="true"></i>`).join('')
  const label=esc(title(app))
  return `<section class="frame frame-${id} ${max?'max':''} ${current()===id?'front':''}" style="${style}" data-window="${id}" aria-label="${label}">
    <div class="frame-title">${getIcon(app,true)}<strong>${label}</strong><span class="spacer"></span>
    ${caption('minimize',id,'最小化','min')}${caption('maximize',id,max?'向下还原':'最大化',max?'unmax':'max')}${caption('close',id,'关闭窗口','close','close')}</div>
    <div class="frame-body" data-scroll="frame-${id}">${app.view()}</div>${grips}</section>`
}
function clock(){
  const d=new Date(),p=n=>String(n).padStart(2,'0')
  return `${p(d.getHours())}:${p(d.getMinutes())}<br>${d.getFullYear()}/${p(d.getMonth()+1)}/${p(d.getDate())}`
}
function launcher(){
  return `<section class="launch-panel"><header>已固定</header><div>${apps.list().map(a=>btn('open',getIcon(a)+esc(a.label),a.id)).join('')}</div>
    <footer>${U.face(S.hero)} ${esc(U.role(S.hero).name)}<span class="spacer"></span>${btn('menu','授课设置')}${btn('phase','回到办公室','office')}</footer></section>`
}
function view(){
  const d=S.desk,visible=apps.list().filter(a=>a.desktop!==false)
  const pins=apps.list().filter(a=>a.pin!==false||d.opened.includes(a.id)).sort((a,b)=>(a.order??50)-(b.order??50))
  return `<div class="work-desktop">${sprite()}<div class="desktop-area">
    <div class="wall-brand"><img src="assets/spark.svg" alt=""><span>${esc(Course24.company)}</span></div>
    <div class="shortcuts">${visible.map(a=>btn('shortcut',getIcon(a)+`<span>${esc(a.label)}</span>`+badge(a),a.id,R.shortcut===a.id?'selected':'',`title="双击打开${esc(a.label)}" aria-label="${esc(a.label)}"`)).join('')}</div>
    ${d.stack.map(frame).join('')}
    ${R.startMenu?launcher():''}
    ${R.tip&&!R.quiet?btn('tip',`<b>${esc(R.tip.title)}</b><span>${esc(R.tip.text)}</span>`,'','mail-toast'):''}
    </div><div class="taskbar"><div class="desk-home">${btn('phase','<img src="assets/spark.svg" alt="">办公室','office','home') + tag()}</div>
      <div class="pinned">${btn('start-menu',icon('start'),'','start','title="开始" aria-label="开始"')}${pins.map(a=>btn('pin',getIcon(a,true)+badge(a),a.id,(d.opened.includes(a.id)?'running ':'')+(current()===a.id?'front':''),`title="${esc(a.label)}" aria-label="${esc(a.label)}"`)).join('')}</div>
      <div class="desk-tray">${S.signed?btn('finish','下班','','green'):''}
      ${btn('tray-sound',icon(S.voice==='sub'||!S.volume?'mute':'sound'),'','','title="切换角色静音" aria-label="切换角色静音"')}
      <time class="desk-clock">${clock()}</time>${btn('show-desk','<i></i>','','show-desk','title="显示桌面" aria-label="显示桌面"')}</div></div></div>`
}
function bring(id,frame){
  S.desk.stack=S.desk.stack.filter(k=>k!==id).concat(id)
  for(const el of $$('.frame')){
    el.style.zIndex=S.desk.stack.indexOf(el.dataset.window)+3
    el.classList.toggle('front',el===frame)
  }
  $$('.pinned [data-act="pin"]').forEach(b=>b.classList.toggle('front',b.dataset.v===id))
  if(id==='pc')g.Explorer24?.onFocus?.()
  U.defer()
}
function position(el,x,y){
  const a=el.parentElement,b=S.desk.bounds[el.dataset.window]??={max:false}
  const pos=(x,len,size)=>Math.max(0,Math.min(x,len-size))*100/(len||1)
  b.x=pos(x,a.clientWidth,el.offsetWidth);b.y=pos(y,a.clientHeight,el.offsetHeight)
  el.style.left=b.x+'%';el.style.top=b.y+'%'
}
function fit(){
  for(const el of $$('#stage .frame:not(.max)')){
    const a=el.parentElement, b=S.desk.bounds[el.dataset.window]
    // Keep the fractional coordinates of a saved window when it still fits.
    if(b && b.x>=0 && b.y>=0 && el.offsetLeft+el.offsetWidth<=a.clientWidth &&
       el.offsetTop+el.offsetHeight<=a.clientHeight)continue
    position(el,el.offsetLeft,el.offsetTop)
  }
}
function drag(d,e){
  if(!d.frame.isConnected)return
  position(d.frame,e.clientX-d.dx,e.clientY-d.dy)
}
function resizeStart(frame,handle,e){
  const r=frame.getBoundingClientRect(),a=frame.parentElement.getBoundingClientRect()
  const edge=handle.dataset.edge,css=getComputedStyle(frame)
  e.preventDefault()
  handle.setPointerCapture(e.pointerId)
  R.drag={kind:'bounds',frame,edge,pointerId:e.pointerId,x:e.clientX,y:e.clientY,
    l:r.left-a.left,t:r.top-a.top,r:r.right-a.left,b:r.bottom-a.top,w:a.width,h:a.height,
    minW:Math.min(r.width,parseFloat(css.minWidth)||360),minH:Math.min(r.height,parseFloat(css.minHeight)||260)}
}
function resize(d,e){
  if(d.pointerId!==e.pointerId||!d.frame.isConnected)return
  let {l,t,r,b,edge,frame}=d
  const dx=e.clientX-d.x,dy=e.clientY-d.y
  if(edge.includes('w'))l=Math.max(0,Math.min(l+dx,r-d.minW))
  if(edge.includes('e'))r=Math.min(d.w,Math.max(r+dx,l+d.minW))
  if(edge.includes('n'))t=Math.max(0,Math.min(t+dy,b-d.minH))
  if(edge.includes('s'))b=Math.min(d.h,Math.max(b+dy,t+d.minH))
  const rect={x:100*l/d.w,y:100*t/d.h,w:100*(r-l)/d.w,h:100*(b-t)/d.h,max:false}
  S.desk.bounds[frame.dataset.window]=rect
  Object.assign(frame.style,{left:rect.x+'%',top:rect.y+'%',width:rect.w+'%',height:rect.h+'%'})
}
function action(a,v,el,e){
  const d=S.desk
  if(a==='shortcut'){
    if(e.detail===0||e.detail>1){open(v);return true}
    R.shortcut=v
    $$('.shortcuts button').forEach(b=>b.classList.toggle('selected',b===el))
    return true
  }
  if(a==='pin'||a==='open'){open(v,a==='pin');return true}
  if(a==='start-menu')R.startMenu=!R.startMenu
  else if(a==='tray-sound'){
    if(S.voice==='sub'){S.voice=R.lastVoice||'cached';S.volume||=.7}
    else{R.lastVoice=S.voice;S.voice='sub';U.silence?.()}
  }else if(a==='show-desk'){
    U.beforeWindow?.()
    if(d.stack.length){d.hidden=d.stack;d.stack=[]}
    else{d.stack=d.hidden.filter(k=>d.opened.includes(k));d.hidden=[]}
    R.startMenu=false
  }else if(a==='minimize'||a==='close'){
    U.beforeWindow?.()
    d.stack=d.stack.filter(k=>k!==v)
    if(a==='close'){d.opened=d.opened.filter(k=>k!==v);apps.get(v)?.onClose?.()}
  }else if(a==='maximize'&&apps.has(v)){
    const b=d.bounds[v]??={}
    b.max=!(b.max??apps.get(v).max??true)
  }else return false
  U.render()
  return true
}
function dismiss(e){
  if(R.startMenu&&!e.target.closest('.launch-panel,.start')){
    R.startMenu=false;$('.launch-panel')?.remove()
  }
  if(R.shortcut&&!e.target.closest('.shortcuts')){
    R.shortcut='';$('.shortcuts .selected')?.classList.remove('selected')
  }
}
setInterval(()=>{const t=$('.desk-clock');if(t&&!R.paused)t.innerHTML=clock()},10000)
g.Desktop24={install,open,view,bring,drag,fit,resizeStart,resize,action,dismiss}
})(globalThis)
