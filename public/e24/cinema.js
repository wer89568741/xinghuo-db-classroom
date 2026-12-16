// 课堂状态由宿主独占。三组镜头只负责画面，不启动实验或接管输入。
;(function(g){
'use strict'
const U=g.UI24,{S,R,$}=U
const opening=$('#film'),living=$('#living'),camera=$('#crossing'),slot=$('#shoulder')
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const sound=()=>({quiet:R.quiet||S.voice==='sub'||!S.volume,paused:R.paused})
let cachedHero
function sync(){
  const state={phase:S.phase,hero:S.hero,paused:R.paused,quiet:R.quiet,talk:R.talk,phone:S.phone>=0}
  opening.hidden=!['cover','goals'].includes(S.phase)
  living.hidden=S.phase!=='office'
  // 首屏不等待办公室素材。任一组件不可用时保留可点击的原静态课堂。
  if(!opening.hidden||opening.querySelector('canvas')){
    try{g.Opening24.sync(opening,state)}catch{opening.dataset.opening='error'}
  }
  if(!living.hidden||living.dataset.living){
    try{g.Living24?.sync(living,state)}catch{living.dataset.living='error'}
  }
  if(!living.hidden&&cachedHero!==S.hero&&g.Shoulder24&&!reduce.matches){
    cachedHero=S.hero
    Promise.resolve(g.Shoulder24.preload(S.hero)).catch(()=>{cachedHero=null})
  }
  if(R.transition){
    $('#stage').inert=true
    g.Shoulder24.sync(sound())
  }
}
function cancel(){
  if(!R.transition)return
  R.transition=null
  try{g.Shoulder24?.cancel()}finally{
    camera.hidden=true;slot.replaceChildren()
    $('#stage').inert=false
  }
}
function cross(target,after){
  if(R.transition||R.paused||R.dialog)return
  const entering=target==='desk',hero=S.hero
  const route=entering?(S.seen.camera?'quick':'first'):'exit'
  g.Studio24.remember()
  U.interrupt();U.setBar(false)
  const ticket={route,hero}
  R.transition=ticket
  function finish(){
    if(R.transition!==ticket)return
    if(R.paused){ticket.pending=finish;return}
    cancel()
    if(entering)S.seen.camera=true
    U.setPhase(target)
    if(entering)g.Story24.arrivalMail()
    after?.()
  }
  ticket.finish=finish
  if(!g.Shoulder24||reduce.matches){finish();return}
  try{
    const desktop=document.createElement('div')
    desktop.style.cssText='width:100%;height:100%;pointer-events:none'
    desktop.inert=true
    if(entering)desktop.innerHTML=g.Desktop24.view()
    else{
      const copy=$('#stage .work-desktop').cloneNode(true)
      copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'))
      desktop.append(copy)
    }
    $('#stage').inert=true
    camera.hidden=false
    g.Shoulder24.play(slot,{hero,route,desktop,...sound(),onDone:finish})
  }catch(error){
    console.warn('镜头不可用，直接切换工位。',error.message)
    finish()
  }
}
function skip(){
  if(R.paused||!R.transition)return
  const active=R.transition
  try{g.Shoulder24.skip()}finally{active.finish()}
}
g.Cinema24={sync,cancel,cross,skip}
})(globalThis)
