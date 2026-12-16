// 课前试音页脚本（外置以符合本机服务 CSP: script-src 'self'）
;(function(g){
'use strict'
const V=g.Voice24,A=g.Audio24||{}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const {service,agents}=g.Platform24
let hasVoice=false,audio=null,blobUrl=null
const log=msg=>{document.getElementById('log').textContent=msg}

function stop(){
  if(audio){audio.pause();audio=null}
  if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null}
}

function cached(cue){
  const f=A[cue],def=V.fixed[cue]
  if(!f||!def)return null
  const r=V.roles[def[0]]
  return f.line===def[1]&&f.voice===r.voice&&f.model===V.model&&f.rate===r.rate?f.src:null
}

function render(){
  const castBody=document.querySelector('#castTable tbody')
  castBody.innerHTML=Object.entries(V.roles).map(([id,r])=>{
    const cues=Object.entries(V.fixed).filter(([,[who]])=>who===id)
    const ready=cues.filter(([k])=>cached(k)).length
    return `<tr><td><b>${esc(r.name)}</b>（${esc(r.short)}）</td><td>${esc(r.job)}</td>
      <td>${esc(r.speaker)} <code>${esc(r.voice)}</code></td>
      <td>${esc(r.alt)} <code>${esc(r.backup)}</code></td>
      <td>${r.rate}</td><td>${ready} / ${cues.length}</td></tr>`
  }).join('')
  const cueBody=document.querySelector('#cueTable tbody')
  cueBody.innerHTML=Object.entries(V.fixed).map(([cue,[id,line]])=>{
    const src=cached(cue)
    return `<tr><td><code>${esc(cue)}</code></td><td>${esc(V.roles[id].name)}</td><td>${esc(line)}</td>
      <td>${src?'<span class="badge ok">已有音频</span>':'<span class="badge warn">仅字幕</span>'}</td>
      <td><button type="button" data-cue="${esc(cue)}" ${src||hasVoice?'':'disabled'}>${src?'播放本地':'在线试听'}</button></td></tr>`
  }).join('')
}

async function playCue(cue){
  stop()
  const src=cached(cue)
  if(src){
    audio=new Audio(src)
    log('播放本地预生成音频：'+cue)
    await audio.play().catch(e=>log('播放失败：'+e.message))
    return
  }
  if(!hasVoice||!service){log('当前未配置百炼服务，课堂将显示字幕。');return}
  log('正在请求本机服务调用百炼试听：'+cue+' …')
  try{
    const res=await agents.voice({cue})
    if(res instanceof Blob){
      blobUrl=URL.createObjectURL(res)
      audio=new Audio(blobUrl)
      await audio.play()
      log('试听成功：'+cue)
    }else{
      log('百炼未返回音频，已回退字幕模式。')
    }
  }catch(e){log('请求失败，已回退字幕：'+e.message)}
}

document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-cue]')
  if(b)playCue(b.dataset.cue)
})

async function init(){
  const el=document.getElementById('status')
  if(!service){
    el.innerHTML='当前通过本地文件打开（离线）。未连接本机服务。<span class="badge warn">纯字幕 / 已有本地音频</span>'
    render();return
  }
  try{
    const info=await agents.status()
    hasVoice=!!info.voice
    el.innerHTML=`已连接本机课堂服务（<code>${esc(info.edition)}</code>）`+
      (info.ai?'<span class="badge ok">DeepSeek 已配置</span>':'<span class="badge warn">DeepSeek 未配置（本地对白）</span>')+
      (info.voice?'<span class="badge ok">百炼 TTS 已配置</span>':'<span class="badge warn">百炼未配置（字幕 / 预生成音频）</span>')+
      '<br>配置环境变量 <code>DASHSCOPE_API_KEY</code>（可选 <code>DASHSCOPE_WORKSPACE_ID</code>）后，可运行 <code>node work/antigravity/ag06/pregen-voice.mjs</code> 批量预生成 23 句固定音轨。'
  }catch{
    el.innerHTML='无法读取本机服务状态。<span class="badge warn">仅字幕</span>'
  }
  render()
}
init()
})(globalThis)
