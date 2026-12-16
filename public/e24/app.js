// 教师一台电脑、全班一条时间线。切段只改剧情，真实实验绝不自动复位。
;(function(g){
'use strict'
const U=g.UI24,T=g.Studio24,D=g.Dialogs24,O=g.Room24,A=g.Story24,H=g.Book24,C=g.X24
const {S,R,$,$$,btn,opts,esc,toast,role,service,tag,current}=U
const P=g.Platform24,lab=P.lab(),course=g.Course24,W=g.Desktop24,F=g.Explorer24
const activeApp=()=>P.apps.get(current())
const movie=g.Cinema24
const paths={A:'学生独立实操',B:'真实数据库演示',C:'独立教学模拟'}
const {read,write}=P.localArchive(course,()=>{R.storageError=true},'xinghuo-e24-v3.1')
function save(){
  if(!S.sid||R.starting)return
  T.remember()
  write(':run:'+S.sid,S)
  const history=(read(':recent')||[]).filter(x=>x.sid!==S.sid)
  history.unshift({sid:S.sid,step:S.step,hero:S.hero,path:S.path,root:S.meta.root,spaceId:S.spaceId,viewMode:S.viewMode,stamp:C.clock(),seat:S.seat})
  write(':recent',history.slice(0,16));write(':current',S.sid)
}
let saveTimer
function defer(){clearTimeout(saveTimer);saveTimer=setTimeout(save,220)}
const newState=(path,hero='chen',seat='',extra={})=>{
  const sid=crypto.randomUUID()
  const isSim=path==='C'
  const spaceId=extra.spaceId||(isSim?'simulation':'default')
  return {sid,path,hero,seat,phase:'cover',step:1,seen:{},seconds:0,timing:false,
    spaceId,envMode:isSim?'simulation':'real',viewMode:isSim?'simulation':(extra.viewMode||'active_space'),envChosen:!!extra.envChosen,
    meta:lab.initial(sid),sql:T.fresh(),desk:{stack:[],opened:[],bounds:{}},book:{},trace:[],signed:null,deferred:null,
    messages:{},reads:{},rounds:{},drafts:{},contact:'group',sent:[],mail:'task',mailRead:{},inbox:'in',
    hand:{request:'',next:'',owner:'',warehouse:'',dispatch:'',sender:'',paper:'',peer:'',brief:'',limit:''},
    prediction:'',doc:'procedure',drill:H.fresh(),notes:{},font:S.font||1,volume:S.volume??.7,voice:S.voice||'cached',
    ai:true,autoStory:true,quiet:false,channel:'',pending:null,phone:-1,wrap:'',incident:false,groupCursor:0}
}
function install(next){
  for(const key of Object.keys(S))delete S[key]
  Object.assign(S,next)
  if(S.signed?.partial){S.deferred=S.signed;S.signed=null}
  if(typeof S.ai!=='boolean')S.ai=true
  if(typeof S.autoStory!=='boolean')S.autoStory=true
  if(!S.spaceId)S.spaceId=S.path==='C'?'simulation':'default'
  if(!S.envMode)S.envMode=S.path==='C'?'simulation':'real'
  if(!S.viewMode)S.viewMode=S.path==='C'?'simulation':'active_space'
  Object.assign(R,{starting:false,menu:null,keyPanel:false,advMenu:false,envChoice:false,envStatus:null,spaces:[],
    popup:null,dialog:null,talk:null,tip:null,quiet:S.quiet,slack:null,
    paused:false,sqlReady:S.path==='C',busy:false,bar:false,notice:'',answer:null,pendingText:'',hasAI:false,hasVoice:false})
  if(S.path==='C'){S.pending=null;lab.resume(S);R.envStatus=Sim24.envStatus(S.meta,S.sid);R.spaces=Sim24.spaces(S.meta,S.sid)}
  g.Events24?.cancelPending?.('install')
  g.Events24?.restoreState?.(S,R)
  g.SFX24?.syncState?.({quiet:R.quiet,paused:R.paused,volume:S.volume})
  g.Desktop24.install()
  setBar(false);render()
  g.OfficeMood24?.syncFromHost?.(S,R)
}
async function syncService(){
  if(!service)return
  try{
    const info=await P.agents.status()
    R.hasAI=!!info.ai;R.hasVoice=!!info.voice
  }catch{}
}
async function refreshSpaces(){
  if(!service||S.path==='C'){R.spaces=Sim24.spaces(S.meta,S.sid);return}
  try{
    const data=await lab.envSpaces(S)
    if(Array.isArray(data?.spaces))R.spaces=data.spaces
  }catch{}
}
async function connect(fallback){
  if(S.path==='C'){
    R.sqlReady=true
    R.envStatus=Sim24.envStatus(S.meta,S.sid)
    R.spaces=Sim24.spaces(S.meta,S.sid)
    await syncService()
    if(!R.paused)render()
    return
  }
  const id=S.sid
  R.busy=true
  try{
    const data=await lab.connect(S)
    if(id!==S.sid)return
    lab.synchronize(S,data)
    R.envStatus=data.envStatus||null
    R.spaces=Array.isArray(data.spaces)?data.spaces:[]
    R.hasAI=data.ai;R.hasVoice=data.voice;R.sqlReady=true
    if(!R.envStatus){
      try{R.envStatus=await lab.envStatus(S)}catch{}
    }
    if(!R.spaces.length)await refreshSpaces()
  }catch(e){
    if(id!==S.sid)return
    R.sqlReady=false
    R.envStatus={
      adapterId:'db-env-adapter',mode:'real',sqlConnected:false,overallStatus:'offline',mockFixture:false,
      statusBannerText:'SQL Server 暂未连接',
      honestNotice:'未能连接本机 SQL Server（'+e.message+'）。可先检查实例服务，或切换到模拟环境继续备课。',
      protectedLegacyDetected:false,protectedDbsPresent:[],canCreateSpace:false,
      recommendedActions:['use_simulation'],checks:[]
    }
    if(fallback){
      S.path='C';S.envMode='simulation';S.viewMode='simulation';S.spaceId='simulation'
      lab.synchronize(S,{meta:lab.initial(S.sid)})
      R.envStatus=Sim24.envStatus(S.meta,S.sid)
      R.spaces=Sim24.spaces(S.meta,S.sid)
      R.sqlReady=true
      await syncService()
    }
    toast(fallback?'本机实例不可用，已进入独立教学模拟。':'实连不可用。'+e.message+' 可在环境面板切到模拟环境。',6500)
  }finally{
    if(id===S.sid){R.busy=false;save();if(!R.paused)render()}
  }
}
async function switchEnvAction(kind,spaceId){
  if(T.busy()||R.paused||R.busy)return
  const prev={path:S.path,envMode:S.envMode,viewMode:S.viewMode,spaceId:S.spaceId,envChosen:S.envChosen}
  R.busy=true
  render()
  try{
    if(kind==='create_space'){
      if(!service){
        const res=Sim24.createSpace(S.sid)
        S.path='C';S.envMode='simulation';S.viewMode='simulation';S.spaceId=res.space.spaceId;S.envChosen=true
        lab.synchronize(S,res)
        R.envStatus=res.envStatus;R.spaces=Sim24.spaces(S.meta,S.sid);R.sqlReady=true
      }else{
        const res=await P.env.createSpace(S.sid)
        S.path='B';S.envMode='real';S.viewMode='active_space';S.envChosen=true
        S.spaceId=res.space?.spaceId||res.meta?.spaceId||S.spaceId
        lab.synchronize(S,res)
        R.envStatus=res.envStatus||R.envStatus
        R.sqlReady=true
        await refreshSpaces()
      }
      R.envChoice=false;R.menu=null
      P.emitFilesChanged({reason:'space-switch',spaceId:S.spaceId})
      toast('已进入新的独立实验空间 '+S.meta.root+'（已有数据库保持只读保护）。',5200)
    }else if(kind==='view_existing'){
      if(!service){toast('当前为离线文件模式，无法查看本机 SQL Server 已有实验。');return}
      const target=spaceId||'default'
      const res=await P.env.selectSpace(S.sid,target)
      S.path='B';S.envMode='real';S.spaceId=target;S.envChosen=true
      lab.synchronize(S,res)
      R.envStatus=res.envStatus||R.envStatus
      R.sqlReady=true
      await refreshSpaces()
      R.envChoice=false;R.menu=null
      P.emitFilesChanged({reason:'space-switch',spaceId:S.spaceId})
      toast(S.viewMode==='view_existing'?'已进入已有实验只读查看模式（'+S.meta.root+' 受保护）。':'已切换到实验空间 '+S.meta.root+'。',4800)
    }else if(kind==='use_simulation'){
      if(service){try{await lab.setMode(S,'simulation')}catch{}}
      const fromReal=S.path!=='C'||S.meta?.engineKey!=='offline'
      S.path='C';S.envMode='simulation';S.viewMode='simulation';S.spaceId='simulation';S.envChosen=true;S.pending=null
      const nextMeta=fromReal?lab.initial(S.sid):Sim24.resume(S.meta,S.sid,'simulation')
      lab.synchronize(S,{meta:nextMeta,envStatus:Sim24.envStatus(nextMeta,S.sid)})
      R.envStatus=Sim24.envStatus(S.meta,S.sid)
      R.spaces=Sim24.spaces(S.meta,S.sid)
      R.sqlReady=true;R.envChoice=false;R.menu=null
      P.emitFilesChanged({reason:'mode-switch',spaceId:'simulation'})
      toast('已切换到模拟数据库（教学模拟环境，未连接真实 SQL Server）。',4800)
    }
  }catch(e){
    Object.assign(S,prev)
    toast('环境切换失败：'+e.message,5500)
  }finally{
    R.busy=false;save();if(!R.paused)render()
  }
}
function openEnvPanel(){
  if(R.paused||R.dialog||R.transition)return
  T.remember();interrupt();T.closePop();setBar(false)
  R.menu=null;R.envChoice=true
  render()
}
function maybePromptLegacyEnv(){
  if(S.phase==='desk'&&S.path!=='C'&&!S.envChosen&&S.spaceId==='default'&&R.envStatus?.protectedLegacyDetected&&!R.dialog&&!R.menu){
    R.envChoice=true
  }
}
async function start(next,isNew=false){
  if(T.busy()||R.paused)return
  if(S.sid){interrupt();save()}
  clearTimeout(saveTimer)
  R.starting=true
  install(next)
  if(S.pending){await T.resumeTracking();await syncService()}
  else{await connect(isNew)}
  save()
}
function newRun(path,hero,seat,keepStep=false){
  if(!service)path='C'
  const next=newState(path,hero,seat)
  if(keepStep){next.step=S.step;next.phase=S.phase==='desk'?'desk':S.phase==='end'?'office':S.phase;next.quiet=S.quiet}
  start(next,true)
}
function interrupt(keepCamera=false){
  R.channel++;R.fsMenu=null;R.startMenu=false
  clearTimeout(R.groupTimer);R.groupRunning=false
  clearTimeout(R.tipTimer);R.tip=null
  g.SFX24?.stopPhoneRing?.()
  if(!keepCamera)movie.cancel()
  R.drag=null
  R.agent?.abort();R.agent=null;R.answer=null
  A.stopSound()
  clearTimeout(R.toastTimer)
  $('#notice').classList.remove('visible')
}
function setBar(on){
  clearTimeout(R.barTimer)
  R.bar=on&&!R.paused
  $('#controls').classList.toggle('shown',R.bar)
  $('#controls').inert=!R.bar
}
function hideSoon(){
  clearTimeout(R.barTimer)
  R.barTimer=setTimeout(()=>{if(!$('#controls').matches(':hover'))setBar(false)},550)
}
function timing(){
  return String(Math.floor(S.seconds/60)).padStart(2,'0')+':'+String(S.seconds%60).padStart(2,'0')
}
function envBadge(){
  if(S.path==='C')return '模拟数据库'
  if(!R.sqlReady)return '未连实库'
  if(S.meta?.mockFixture)return '离线夹具'
  if(S.viewMode==='view_existing'||R.envStatus?.activeSpace?.isProtectedLegacy)return '已有实验(只读)'
  if(S.meta?.root&&S.meta.root!==course.database)return '独立空间 '+S.meta.root
  return S.meta?.root||course.database
}
function controls(){
  return `${btn('menu','☰　授课','', 'tool-menu','title="Esc 或 Alt+M"')}
    ${btn('prev','‹','','','title="上一幕 Alt+←"')}<b>${S.step} / ${course.acts}</b>${btn('next','下一幕 ›','','','title="F9 或 Alt+→"')}
    ${btn('retry','重试','','','title="Alt+R 重进本幕，保留数据库"')}<span class="divider"></span>
    ${btn('env-panel','环境：'+esc(envBadge()),'','env-pill','title="查看真实连接状态或切换独立实验空间"')}<span class="divider"></span>
    ${btn('quiet',R.quiet?'解除安静 F7':'安静 F7','',R.quiet?'active':'')}
    ${btn('pause','Ⅱ 暂停 F8')}<span class="divider"></span>
    ${btn('font','A−','-1','','aria-label="缩小投影字号"')}<b>${Math.round(S.font*100)}%</b>${btn('font','A＋','1','','aria-label="放大投影字号"')}
    <select aria-label="语音模式" id="voice">${opts({sub:'仅字幕',cached:'已有音频',live:'已有和临场配音'},S.voice)}</select>
    <input id="volume" type="range" aria-label="角色音量" min="0" max="1" step=".05" value="${S.volume}">
    ${btn('timer',`<span id="timer">${timing()}</span> ${S.timing?'Ⅱ':'▶'}`,'','','title="控制走课计时"')}
    ${btn('full','全屏')}`
}
function envStripHtml(){
  const st=R.envStatus
  const banner=st?.statusBannerText||(S.path==='C'?'模拟数据库（教学模拟模式）':R.sqlReady?'SQL Server 已连接（当前库 '+S.meta.root+'）':'SQL Server 暂未连接')
  const notice=st?.honestNotice||(S.path==='C'?'当前处于离线教学模拟沙盒，不触碰本机数据库。':'连接本机 SQL Server 仅表示可读取实例状态，不代表已通过全部读写或目录权限。')
  const busy=T.busy()||R.busy
  const otherSpaces=(R.spaces||[]).filter(sp=>sp.spaceId&&sp.spaceId!==S.spaceId)
  return `<div class="env-strip" data-testid="env-strip">
    <div class="env-strip-head"><b>实验环境</b><span>${esc(banner)}</span><span>当前库名：<b>${esc(S.meta.root)}</b></span></div>
    <p class="env-strip-note">${esc(notice)}</p>
    <div class="shortline">
      ${btn('env-create-space','开始新的独立实验','','green',busy?'disabled':'')}
      ${btn('env-view-existing','查看已有实验','',S.viewMode==='view_existing'?'active':'',(!service||busy)?'disabled':'')}
      ${btn('env-use-simulation','使用模拟环境','',S.path==='C'?'active':'',busy?'disabled':'')}
    </div>
    ${otherSpaces.length?`<div class="shortline"><select id="envSpaceSelect" aria-label="切换实验空间">${opts(Object.fromEntries(otherSpaces.map(sp=>[sp.spaceId,sp.label||sp.rootDb])),otherSpaces[0].spaceId)}</select>${btn('env-select-space','切换到该空间','','',busy?'disabled':'')}</div>`:''}
  </div>`
}
function envDialog(){
  const st=R.envStatus
  const protectedList=st?.protectedDbsPresent?.length?`<p class="env-protected">检测到已有受保护实验库：<b>${esc(st.protectedDbsPresent.join('、'))}</b>（已自动进入只读保护，绝不覆盖或修改）。</p>`:''
  const checks=(st?.checks||[]).filter(c=>c.status==='warning'||c.status==='blocked'||c.status==='offline')
  const checksHtml=checks.length?`<ul class="env-checks">${checks.map(c=>`<li><b>${esc(c.title)}</b>：${esc(c.summary)}</li>`).join('')}</ul>`:''
  return `<div class="modal-shade"><section class="control-menu env-dialog" role="dialog" aria-label="实验环境选择" aria-modal="true" data-testid="env-dialog">
    <header><b>实验环境与独立空间</b>${tag()}<span class="spacer"></span>${btn('env-close','×','','','aria-label="关闭环境选择"')}</header>
    <div class="control-inner">
      ${protectedList}
      ${envStripHtml()}
      ${checksHtml}
      <small>提示：开始新的独立实验会自动分配不冲突的新数据库名（如 XN24_S2），并在全界面如实显示真实库名；已有数据库保持只读保护。</small>
    </div>
  </section></div>`
}
function progressSummaryHtml(){
  const items=(g.Proof24?.checklist?.(S)||[]).filter(x=>x.id!=='ship')
  const done=items.filter(x=>x.proof)
  const pending=items.filter(x=>!x.proof)
  const triggers=g.Events24?.getPendingTriggers?.(S)||[]
  const nextSug=g.Events24?.getNextSuggestion?.(S)
  return `<div class="esc-progress" data-testid="esc-progress">
    <div class="esc-progress-head"><b>本轮实验进度</b><span>已验证 ${done.length} / ${items.length} 项</span>${nextSug?`<span class="esc-next-hint">建议：${esc(nextSug.label||nextSug.text||'继续下一幕')}</span>`:''}</div>
    ${pending.length?`<div class="esc-missing">待完成条件：${pending.map(x=>`<span>${esc(x.title)}</span>`).join('')}</div>`:'<div class="esc-missing ok">本轮核心业务校验已全部通过，可继续交接与结课。</div>'}
    ${triggers.length?`<div class="shortline esc-triggers">${triggers.map(t=>btn('fire-trigger','触发：'+esc(t.label||t.ruleId),t.id,'green')).join('')}</div>`:''}
  </div>`
}
function menu(){
  const recent=(read(':recent')||[]).filter(x=>x.sid!==S.sid&&(!service?x.path==='C':true))
  const isSim=S.path==='C'
  return `<div class="modal-shade"><section class="control-menu" role="dialog" aria-label="授课" aria-modal="true">
    <header><b>授课控场　/　第 24 课</b>${tag()}<span class="spacer"></span>${btn('menu-close','×','','','aria-label="关闭授课"')}</header>
    <div class="control-inner">
    <div class="esc-quickbar">
      ${btn('toggle-auto-story',S.autoStory?'自动剧情：开':'自动剧情：关（手动 F9）','',S.autoStory?'active':'')}
      ${btn('menu-next','下一幕 (F9)','','',S.step>=course.acts?'disabled':'')}
      ${btn('menu-retry','重进本幕','','','title="保留数据库，重进当前幕"')}
      ${btn('trigger-incident',isSim?'触发一元误改价演练':'误改价演练指引','','',T.busy()?'disabled':'')}
      ${btn('export','导出交接记录')}
      ${btn('quiet',R.quiet?'恢复自动消息':'安静 F7','',R.quiet?'active':'')}
      ${btn('pause','完全暂停 F8')}
    </div>
    ${progressSummaryHtml()}
    <p>第 1 节</p><div class="segment-line">${Array.from({length:course.sectionBreak},(_,i)=>i+1).map(n=>btn('step','第 '+n+' 幕',n,S.step===n?'active':'')).join('')}</div>
    <p>第 2 节</p><div class="segment-line">${Array.from({length:course.acts-course.sectionBreak},(_,i)=>course.sectionBreak+i+1).map(n=>btn('step','第 '+n+' 幕',n,S.step===n?'active':'')).join('')}</div>
    <div class="shortline">${btn('phase','课题','cover')}${btn('phase','目标','goals')}${btn('phase','办公室','office')}${btn('phase','主角电脑','desk')}${btn('reset-time','计时归零')}</div>
    <hr>${envStripHtml()}
    <hr><div class="shortline">${service?btn('ai',S.ai?'角色问答 · DeepSeek 优先（断网自动本地）':'角色问答 · 仅本地对白'):'<small>当前为离线文件。要使用 DeepSeek，请双击“启动第24课.cmd”并在打开的网页里授课。</small>'}
    ${service?btn('key-panel',R.keyPanel?'收起本机 API 配置':'配置本机 API Key'):''}</div>
    ${service&&R.keyPanel?`<div class="key-panel">
      <div class="key-status">大模型 DeepSeek：<b>${R.hasAI?'已配置':'未配置（将退回本地对白）'}</b>　｜　百炼语音：<b>${R.hasVoice?'已配置':'未配置（用预生成音频/字幕）'}</b></div>
      <div class="key-grid">
        <label><span>大模型 API Key（DeepSeek）</span><input id="keyDeepseek" type="password" autocomplete="off" placeholder="留空不改动；仅存于本机个人配置"></label>
        <label><span>语音模型 API Key（阿里云百炼）</span><input id="keyBailian" type="password" autocomplete="off" placeholder="留空不改动；sk-... 或 sk-ws-..."></label>
        <label><span>百炼业务空间 ID（选填）</span><input id="keyWorkspace" type="text" autocomplete="off" placeholder="一般留空即可，自动走北京地域"></label>
      </div>
      <div class="shortline">${btn('save-keys','保存到本机服务','','green')}${btn('clear-keys','清除本机已存密钥')}
        <small>密钥只保存在教师本机用户目录，不进网页、不随课包导出、不共享。建议课前未投屏时填写。</small></div>
    </div>`:''}
    <p>本轮　${esc(S.meta.root)}　${role(S.hero).name}　${paths[S.path]||''}　${esc(S.seat)}</p>
    <div class="run-fields">
      <select id="path" aria-label="机房路径">${opts(service?paths:{C:paths.C},S.path)}</select>
      <select id="hero" aria-label="主角">${opts({chen:'陈一航 · A 桌',tang:'唐悦 · B 桌'},S.hero)}</select>
      <input id="seat" aria-label="实验编号" maxlength="16" value="${esc(S.seat)}" placeholder="实验编号（选填）">
      ${btn('new-run','开新一轮','','green',T.busy()?'disabled':'')}</div>
    <small>开新一轮保留旧记录和数据库。已有同名实库受只读保护，可点上方“开始新的独立实验”或切模拟环境。</small>
    ${recent.length?`<div class="shortline"><select id="recent" aria-label="最近课堂">${opts(Object.fromEntries(recent.map(x=>[x.sid,[paths[x.path]||x.path,x.seat,x.root,x.stamp,role(x.hero).name].filter(Boolean).join(' · ')])))}</select>${btn('recent','继续该轮','','',T.busy()?'disabled':'')}</div>`:''}
    <div class="key-map">Esc 控场菜单/返回　·　Alt + 1–9 跳幕　·　F9 下一幕　·　Alt + R 重进本幕　·　Alt + M 控制栏<br>
    F7 关闭主动消息，仍可操作和提问。F8 只定格教师页，已提交的数据库操作继续运行。</div>
    ${R.storageError?'<p class="danger">浏览器存档空间不足，请先导出本轮记录。</p>':''}</div>
    </section></div>`
}
function render(){
  if(R.paused)return
  const focus=document.activeElement
  const fid=focus?.id,selection=focus&&typeof focus.selectionStart==='number'?[focus.selectionStart,focus.selectionEnd]:null
  const scroll={}
  for(const el of $$('[data-scroll]'))scroll[el.dataset.scroll]=[el.scrollLeft,el.scrollTop]
  document.documentElement.style.setProperty('--zoom',S.font)
  $('#controls').innerHTML=controls()
  $('#controls').inert=!R.bar
  const stage=$('#stage')
  stage.className=S.phase
  stage.innerHTML=O.view()+`<div class="mode-hint ${R.quiet?'quiet-on':''}">${R.quiet?'安静 · F7':''}</div>`
  stage.inert=!!(R.menu||R.dialog||R.filePopup||R.envChoice)
  movie.sync()
  const kpVals=R.menu&&R.keyPanel?['keyDeepseek','keyBailian','keyWorkspace'].map(id=>[id,$('#'+id)?.value||'']):null
  $('#layer').innerHTML=R.menu?menu():R.envChoice?envDialog():R.filePopup?F.popup():D.render()
  if(kpVals&&R.menu&&R.keyPanel)for(const [id,val] of kpVals){const el=$('#'+id);if(el&&val)el.value=val}
  for(const el of $$('[data-scroll]')){
    const pos=scroll[el.dataset.scroll]
    if(pos){el.scrollLeft=pos[0];el.scrollTop=pos[1]}
  }
  if(R.popup)T.popRender();else if(R.fsMenu)F.contextView();else $('#popover').replaceChildren()
  if(S.phase==='desk'){
    W.fit();F.attach()
    for(const id of S.desk.stack)P.apps.get(id)?.attach?.()
  }
  if(R.dialog)D.attach()
  if(R.toBottom){for(const el of $$('.chat-log,.talk-log'))el.scrollTop=el.scrollHeight;R.toBottom=false}
  const e=R.focus?$(R.focus):fid?document.getElementById(fid):null
  if(e&&!e.closest('[inert]')){
    e.focus({preventScroll:true})
    if(selection&&e.id===fid&&typeof e.setSelectionRange==='function')e.setSelectionRange(...selection)
  }
  R.focus=''
  if(!R.starting)defer()
}
function setPhase(phase){
  if(R.paused||R.dialog)return
  if(S.phase!==phase)g.Events24?.cancelPending?.('phase')
  T.remember();interrupt();T.closePop();R.menu=null;R.envChoice=false;R.talk=null;R.note=false;R.bar=false;setBar(false)
  S.phase=phase;S.phone=-1
  if(phase==='office'&&!S.timing&&!S.seconds)S.timing=true
  if(phase==='desk')maybePromptLegacyEnv()
  render()
  g.OfficeMood24?.syncFromHost?.(S,R)
}
function beforeWindow(id,keep){
  T.remember();T.closePop();R.menu=null;R.envChoice=false
  if(current()!==id&&!keep)A.cancelAnswer()
}
const openApp=W.open
function goStep(step,manual=false){
  if(R.paused||step<1||step>course.acts)return
  if(R.dialog){toast('请先确认或关闭当前对话框。');return}
  g.Events24?.cancelPending?.('step')
  T.remember();interrupt();T.closePop();setBar(false)
  S.step=step;S.reply='';S.inbox='in';S.mail=step>=9?'handoff':step>=7?'time':step>=4?'proof':'task';R.talk=null;R.note=false;S.phone=-1;R.menu=null;R.envChoice=false
  if(!S.timing&&!S.seconds)S.timing=true
  if(step===1){
    S.phase='office'
    if(!R.quiet&&(manual||!S.seen.arrival)){R.talk=U.peer();A.greet(R.talk);S.seen.arrival=true}
    render()
  }else{
    S.phase='desk'
    maybePromptLegacyEnv()
    A.stage(step,manual)
  }
  save()
}
function advance(dir){
  if(R.menu||R.dialog||R.paused||R.envChoice)return
  if(S.phase==='cover'){if(dir>0)setPhase('goals');return}
  if(S.phase==='goals'){if(dir>0)goStep(1);else setPhase('cover');return}
  if(S.step===9&&dir>0){if(S.phase==='end'||S.phone>=0)return;A.compose();return}
  if(S.step===1&&dir<0){setPhase('goals');return}
  goStep(S.step+dir)
}
function quiet(){
  R.quiet=S.quiet=!R.quiet
  if(R.quiet)g.Events24?.cancelPending?.('quiet')
  g.SFX24?.syncState?.({quiet:R.quiet,paused:R.paused,volume:S.volume})
  interrupt(true);setBar(false);render()
  toast(R.quiet?'安静模式 · 仍可主动找同事、操作软件和数据库。':'自动消息已恢复。过期消息不会补发。')
}
function pause(){
  if(!R.paused){
    T.remember();R.paused=true;g.Events24?.pause?.();g.SFX24?.syncState?.({quiet:R.quiet,paused:true,volume:S.volume})
    interrupt(true);setBar(false);movie.sync()
    $('#app').inert=true;document.body.classList.add('paused')
    $('#freeze').hidden=false;$('#pendingState').textContent=T.busy()?'已提交的操作仍在跟踪。':''
    $('#resume').focus()
  }else{
    R.paused=false;$('#app').inert=false;document.body.classList.remove('paused')
    $('#freeze').hidden=true;R.pendingText=''
    g.SFX24?.syncState?.({quiet:R.quiet,paused:false,volume:S.volume})
    g.Events24?.resume?.()
    if(R.transition?.pending)R.transition.pending()
    else render()
  }
}

function menuOpen(){
  if(R.paused||R.dialog)return
  T.remember();interrupt();T.closePop();setBar(false);R.envChoice=false;R.menu=!R.menu;R.keyPanel=false;render()
}
function back(fromEsc=false){
  if(R.paused)return
  if(F.back())return
  if(R.popup){T.closePop();return}
  if(R.dialog){D.action(R.dialog.sub?'dlg-back':'dlg-x');return}
  if(R.envChoice){R.envChoice=false;render();return}
  if(R.menu){menuOpen();return}
  if(R.talk||R.note){A.cancelAnswer();R.talk=null;R.note=false;render();return}
  if(S.phone>=0){A.stopSound();g.SFX24?.stopPhoneRing?.();S.phone=-1;render();return}
  if(fromEsc){menuOpen();return}
  if(S.phase==='desk')movie.cross('office')
  else if(S.phase==='end')setPhase('office')
  else if(S.phase==='goals')setPhase('cover')
}
function zoom(v){
  S.font=Math.round(Math.min(1.5,Math.max(.95,S.font+Number(v)*.1))*100)/100
  render()
}
function click(e){
  const el=e.target.closest('button[data-act]')
  if(!el||el.disabled)return
  const a=el.dataset.act,v=el.dataset.v||''
  if(a==='pause'){pause();return}
  if(R.paused)return
  if(a==='skip-camera'){movie.skip();return}
  if(R.transition&&a!=='quiet')return
  if(a==='skip-film'||a==='replay-film'){g.Opening24?.command(a==='skip-film'?'skip':'replay');return}
  if(R.dialog&&a!=='font'&&a!=='quiet'&&a!=='full'){D.action(a,v);return}
  if(a!=='font'&&a!=='quiet'&&a!=='full'&&F.action(a,v,el,e))return
  const ctx=R.popup?.[0]
  if(a!=='submenu'&&R.popup)T.closePop()
  if(a==='menu'||a==='menu-close'){menuOpen();return}
  if(a==='toggle-auto-story'){S.autoStory=!S.autoStory;render();toast(S.autoStory?'已开启自动剧情响应（依据已验证操作触发）。':'已关闭自动剧情，可按 F9 或菜单手动推进。');return}
  if(a==='menu-next'){R.menu=null;advance(1);return}
  if(a==='menu-retry'){R.menu=null;goStep(S.step,true);return}
  if(a==='fire-trigger'){
    R.menu=null;render()
    g.Events24?.firePendingTrigger?.(v,{state:S,runtime:R})
    return
  }
  if(a==='trigger-incident'){
    if(S.path!=='C'){
      toast('真实数据库模式不自动改价，请在 SSMS 中打开并执行 06-仅限练习库模拟误改价.sql（需先完成 05 记录安全时间）。',6200)
      return
    }
    const incEvent=g.StoryAG13?.EVENTS?.INCIDENT_PRICE_TAMPERED||'incident.price_tampered'
    if(S.incident||S.book['06']){
      R.menu=null;S.phase='desk';render()
      if(typeof g.Story24?.triggerIncidentDemo==='function')g.Story24.triggerIncidentDemo()
      else g.Events24?.emit?.(incEvent,{verified:true,source:'teacher-menu',mode:'simulation',rootDb:S.meta.root,teacherTriggered:true,eventKey:incEvent+':replay:'+Date.now()},{state:S,runtime:R,force:true})
      toast('已触发一元误改价沉浸式剧情演练。',3800)
      return
    }
    if(!S.meta?.safe){
      toast('请先完成 05 正常下单（记录安全时间）后再演练一元误改价事故。',5200)
      return
    }
    try{
      const res=Sim24.simulate(S.meta,{op:'exec',db:S.meta.root,text:LAB24['06'].body,confirmIncident:true},LAB24)
      S.meta=res.meta;S.incident=true
      Proof24.capture(S,{op:'exec',db:S.meta.root,script:'06'},res)
      R.menu=null;S.phase='desk';render()
      if(typeof g.Story24?.triggerIncidentDemo==='function')g.Story24.triggerIncidentDemo()
      else g.Events24?.emit?.(incEvent,{verified:true,source:'teacher-menu',mode:'simulation',rootDb:S.meta.root,teacherTriggered:true},{state:S,runtime:R})
      toast('已在教学模拟环境执行 06 一元误改价演练。',4200)
    }catch(err){
      toast('当前条件尚未满足：'+err.message,5200)
    }
    return
  }
  if(a==='env-panel'){openEnvPanel();return}
  if(a==='env-close'){R.envChoice=false;render();return}
  if(a==='env-create-space'){switchEnvAction('create_space');return}
  if(a==='env-view-existing'){switchEnvAction('view_existing','default');return}
  if(a==='env-use-simulation'){switchEnvAction('use_simulation');return}
  if(a==='env-select-space'){const sp=$('#envSpaceSelect')?.value;if(sp)switchEnvAction('view_existing',sp);return}
  if(a==='quiet'){quiet();return}
  if(a==='font'){zoom(v);return}
  if(a==='full'){
    const req=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
    req.catch(()=>toast('请用浏览器 F11 全屏。'));return
  }
  if(a==='timer'){S.timing=!S.timing;render();return}
  if(a==='reset-time'){S.seconds=0;S.timing=false;render();return}
  if(a==='ai'){S.ai=!S.ai;A.cancelAnswer();render();return}
  if(a==='key-panel'){R.keyPanel=!R.keyPanel;render();return}
  if(a==='save-keys'||a==='clear-keys'){
    if(!service){toast('离线文件模式无法保存服务密钥，请用启动脚本运行。');return}
    const payload=a==='clear-keys'?{clear:true}:{
      ...(($('#keyDeepseek')?.value.trim())?{deepseek:$('#keyDeepseek').value.trim()}:{}),
      ...(($('#keyBailian')?.value.trim())?{bailian:$('#keyBailian').value.trim()}:{}),
      ...(($('#keyWorkspace')?.value.trim())?{workspace:$('#keyWorkspace').value.trim()}:{})
    }
    for(const f of $$('.key-panel input'))f.value=''
    P.agents.configure(payload).then(st=>{
      R.hasAI=!!st.ai;R.hasVoice=!!st.voice
      if(st.ai)S.ai=true
      R.keyPanel=false
      render()
      toast(a==='clear-keys'?'已清除本机保存的 API 密钥。':'已保存到本机服务（不写入课包或浏览器存档）。')
    }).catch(err=>toast('保存失败：'+err.message))
    return
  }
  if(a==='new-run'){
    const code=$('#seat').value.trim()
    if(!/^[a-z0-9_-]{0,16}$/i.test(code)){toast('实验编号请用 16 位以内字母或数字，不填姓名。');return}
    newRun($('#path').value,$('#hero').value,code);return
  }
  if(a==='recent'){const next=read(':run:'+$('#recent').value);if(next)start(next);return}
  if(a==='export'){A.exportText();return}
  if(a==='step'){goStep(Number(v));return}
  if(a==='phase'){
    if(!R.menu&&v==='office'&&S.phase==='desk')movie.cross('office')
    else setPhase(v)
    return
  }
  if(R.menu||R.envChoice)return
  if(a==='retry'){goStep(S.step,true);return}
  if(a==='next'||a==='prev'){advance(a==='next'?1:-1);return}
  if(W.action(a,v,el,e))return
  if(a==='open-script'){T.open(v);return}
  if(a==='back'){back();return}
  if(T.action(a,v,el,e,ctx))return
  if(O.action(a,v,el))return
  if(A.action(a,v,el))return
  H.action(a,v,el)
}
function keys(e){
  const k=e.key,typing=e.target.matches('input,textarea,select,[contenteditable=true]'),execute=k==='F5'||(k==='Enter'&&(e.ctrlKey||e.metaKey))
  if(k==='F8'){e.preventDefault();if(!e.repeat)pause();return}
  if(R.paused){e.preventDefault();e.stopImmediatePropagation();return}
  if(k==='F7'){e.preventDefault();if(!e.repeat)quiet();return}
  if(R.transition){
    if(e.altKey&&k.toLowerCase()==='m'){e.preventDefault();menuOpen();return}
    if(e.altKey&&/^[1-9]$/.test(k)){e.preventDefault();goStep(+k);return}
    if(['Escape',' ','Enter','F9'].includes(k)&&!e.repeat)movie.skip()
    e.preventDefault();return
  }
  if(e.altKey&&['=','+','-'].includes(k)){e.preventDefault();zoom(k==='-'?-1:1);return}
  if(F.keys(e))return
  if(execute&&(R.dialog||R.menu||R.popup||R.envChoice)){e.preventDefault();return}
  if(k==='F5')e.preventDefault()
  if(k==='Escape'){e.preventDefault();back(true);return}
  if(e.altKey&&k.toLowerCase()==='m'&&R.menu){e.preventDefault();menuOpen();return}
  if(e.isComposing)return
  if(R.dialog&&k==='Enter'&&!e.repeat&&e.target.matches('[data-w=pick-name],[data-w=sub-output]')){e.preventDefault();D.action('sub-ok');return}
  if(R.dialog||R.menu||R.envChoice)return
  if(R.popup){if(k==='Enter'&&e.target.dataset.act==='submenu'){e.preventDefault();T.submenu(e.target)}return}
  if(e.altKey&&k.toLowerCase()==='m'){e.preventDefault();menuOpen();return}
  if(k==='F9'||e.altKey&&['ArrowRight','ArrowLeft'].includes(k)){e.preventDefault();if(!e.repeat)advance(k==='ArrowLeft'?-1:1);return}
  if(e.altKey&&/^[1-9]$/.test(k)){e.preventDefault();goStep(+k);return}
  if(e.altKey&&k.toLowerCase()==='r'){e.preventDefault();goStep(S.step,true);return}
  if(activeApp()?.keys?.(e))return
  if(k==='Enter'&&!e.shiftKey&&!e.ctrlKey&&e.target.matches('#chatInput,#officeInput')){
    e.preventDefault();A.send(e.target.id==='officeInput'?'office':'im');return
  }
  if(!typing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&['cover','goals'].includes(S.phase)){
    if(['ArrowRight','ArrowLeft',' '].includes(k)){
      if(k===' '&&e.target.matches('button'))return
      e.preventDefault();if(!e.repeat)advance(k==='ArrowLeft'?-1:1)
    }else if(!e.repeat&&['r','s'].includes(k.toLowerCase())){
      e.preventDefault();g.Opening24?.command(k.toLowerCase()==='s'?'skip':'replay')
    }
  }
}
function change(e){
  if(R.paused)return
  const el=e.target
  if(R.dialog&&el.dataset.w){D.change(el);return}
  if(el.id==='mention'){S.to=el.value;render();return}
  if(activeApp()?.change?.(el))return
  if(el.id==='voice'){S.voice=el.value;A.stopSound();if(!R.hasVoice&&S.voice==='live')toast('当前没有可用的百炼服务，使用已有音频或字幕。')}
  if(el.id==='volume'){S.volume=+el.value;if(R.audio)R.audio.volume=S.volume;g.SFX24?.syncState?.({quiet:R.quiet,paused:R.paused,volume:S.volume})}
  if(el.dataset.drill)H.change(el)
  defer()
}
function input(e){
  if(R.paused)return
  const el=e.target
  if(el.dataset.w&&R.dialog)D.input(el)
  else if(F.input(el))return
  else if(activeApp()?.input?.(el))return
  else if(el.id==='volume')change(e)
  else if(el.dataset.hand){S.hand[el.dataset.hand]=el.value;S.signed=null;S.deferred=null;A.updateGate()}
  else if(el.dataset.draft)S.drafts[el.dataset.draft]=el.value
  else if(el.dataset.notes)S.notes[el.dataset.notes]=el.value
  else if(el.id==='searchBook')H.search(el.value)
  else if(el.id==='chatFind')A.search(el.value)
  else if(el.id==='mailFind')A.mailSearch(el.value)
  defer()
}
function pointer(e){
  if(R.paused||R.menu||R.dialog||R.transition||R.envChoice)return
  W.dismiss(e);F.dismiss(e)
  if(R.popup&&!e.target.closest('.pop-menu'))T.closePop()
  const sash=e.target.closest('[data-sash]')
  if(sash){
    e.preventDefault()
    R.drag={kind:sash.dataset.sash,resize:P.apps.get(sash.closest('[data-window]')?.dataset.window)?.resize,rect:sash.parentNode.getBoundingClientRect()}
    return
  }
  const frame=e.target.closest('[data-window]')
  if(!frame)return
  const id=frame.dataset.window,head=e.target.closest('.frame-title')
  if(current()!==id)W.bring(id,frame)
  const grip=e.target.closest('[data-edge]')
  if(grip&&e.button===0){W.resizeStart(frame,grip,e);return}
  if(head&&!e.target.closest('button')&&!frame.classList.contains('max')){
    const r=frame.getBoundingClientRect()
    R.drag={kind:'win',id,dx:e.clientX-r.x,dy:e.clientY-r.y,frame};e.preventDefault()
  }
}
function move(e){
  if(R.paused||R.transition)return
  const d=R.drag
  if(d){
    if(d.kind==='win')W.drag(d,e)
    else if(d.kind==='bounds')W.resize(d,e)
    else d.resize?.(d,e)
    return
  }
  if(e.clientY<5&&!R.popup&&!R.menu&&!R.envChoice)setBar(true)
  else if(R.bar&&e.clientY>$('#controls').offsetHeight+10&&!R.barTimerActive){setBar(false)}
}
function init(){
  Object.assign(U,{beforeWindow,silence:A.stopSound,save,defer,render,interrupt,setPhase,openApp,goStep,advance,quiet,newRun,zoom,startGroup:A.startGroup,afterLi:A.afterLi,setBar,openEnvPanel,switchEnvAction})
  if(g.Events24){
    g.Events24.bind?.(S,R)
    g.StoryAG13?.install?.(g.Events24,{onRender:()=>{if(!R.paused&&!R.dialog&&!R.menu&&!R.envChoice)render()}})
  }
  document.addEventListener('click',click)
  document.addEventListener('dblclick',e=>{
    if(R.paused)return
    if(F.double(e))return
    if(R.dialog?.sub?.child?.type==='picker'&&e.target.closest('[data-act=loc-file]')){D.action('sub-ok');return}
    const pick=e.target.closest('[data-act=pick-script]')
    if(R.dialog?.type==='load'&&pick){T.open(pick.dataset.v);return}
    const frame=e.target.closest('.frame-title')
    if(frame&&!e.target.closest('button'))W.action('maximize',frame.closest('[data-window]').dataset.window)
  })
  document.addEventListener('input',input)
  document.addEventListener('change',change)
  document.addEventListener('keydown',keys,true)
  document.addEventListener('contextmenu',e=>{if(!F.context(e))T.context(e)})
  document.addEventListener('pointerdown',pointer)
  document.addEventListener('pointermove',move)
  document.addEventListener('pointerup',()=>{if(R.drag){R.drag=null;defer()}})
  document.addEventListener('pointercancel',()=>{R.drag=null})
  document.addEventListener('pointerover',e=>{
    const b=e.target.closest('.has-sub')
    if(b&&R.popup&&!R.paused)T.submenu(b)
  })
  $('#controls').addEventListener('pointerleave',hideSoon)
  $('#controls').addEventListener('pointerenter',()=>clearTimeout(R.barTimer))
  window.addEventListener('pagehide',()=>{save();interrupt()})
  window.addEventListener('resize',()=>{if(!R.paused)render()})
  const existing=read(':run:'+read(':current'))
  // 本机联机排练入口保留在线角色，直接进入 C，不自动连接实库或续入实连轮次。
  if(service&&new URLSearchParams(location.search).get('practice')==='simulation'&&existing?.path!=='C')
    start(newState('C'),true)
  else if(existing&&(service||existing.path==='C'))start(existing)
  else start(newState(service?'B':'C'),true)
  setInterval(()=>{
    if(!R.paused&&S.timing){S.seconds++;if($('#timer'))$('#timer').textContent=timing();if(S.seconds%15===0)save()}
  },1000)
  setInterval(()=>{if(!R.paused&&!R.quiet&&S.phase==='office'&&!R.talk&&!R.menu&&!R.dialog&&!R.envChoice&&!R.note&&S.phone<0&&$('#living').dataset.living!=='ready')O.idle()},10500)
}
init()
})(globalThis)
