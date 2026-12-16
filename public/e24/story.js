// 字幕与本地对白随课堂走。实测状态仅凭数据库回查改变。
// AG13：完整接入 Events24 业务事件总线与 StoryAG13 沉浸式剧情编排，联动 SFX24 / OfficeMood24。
;(function(g){
'use strict'
const U=g.UI24,T=g.Studio24,C=g.X24,V=g.Voice24,P=g.Platform24.lab()
const {S,R,$,$$,esc,btn,role,peer,face,tag,toast,current}=U
const who=id=>id==='group'?'研发一组':(role(id)?.name||id)

// 剧情工作时间映射（解决夜间/非上课时间暴露本机深夜时钟的问题；SQL 实测与导出仍用真实 C.clock()）
const STEP_CLOCKS={1:[8,48],2:[9,15],3:[9,42],4:[10,25],5:[11,5],6:[14,8],7:[14,32],8:[16,10],9:[17,35]}
function storyTime(channel){
  const [hh,mm]=STEP_CLOCKS[S.step]||[9,0]
  const offset=Math.min(28,thread(channel||'group').length)
  const total=hh*60+mm+offset
  return String(Math.floor(total/60)%24).padStart(2,'0')+':'+String(total%60).padStart(2,'0')
}
const shortTime=()=>storyTime(S.contact||'group')

const sensitive=value=>/[\p{Cc}\p{Cf}]|(?:\d[ -]?){7}|[a-z0-9_-]{25}|真实订单|身份证|学号|手机号|我叫|住址|姓名|家庭地址|成绩|批改|评分|密码|私钥|密钥|令牌|api[_-]?key|bearer|token|server=|password/iu.test(String(value||'').replace(/[\r\n]/g,''))

function stopSound(){
  R.audioRequest?.abort();R.audioRequest=null
  if(R.audio){R.audio.pause();R.audio.removeAttribute('src');R.audio=null}
  if(R.url){URL.revokeObjectURL(R.url);R.url=null}
  g.SFX24?.stopPhoneRing?.()
  g.SFX24?.setDucking?.(false)
}
function cancelAnswer(){
  R.agent?.abort();R.agent=null;R.answer=null;stopSound()
}
async function voice(cue,ticket){
  stopSound()
  if(R.paused||R.quiet||S.voice==='sub'||!S.volume)return
  const slot=new AbortController()
  R.audioRequest=slot
  try{
    const file=cue&&g.Audio24[cue]
    let url
    if(file&&file.line===V.fixed[cue]?.[1]&&file.voice===role(V.fixed[cue][0]).voice&&file.model===V.model&&file.rate===role(V.fixed[cue][0]).rate){
      url=file.src
    }else if((cue||ticket)&&R.hasVoice&&S.voice==='live'&&U.service){
      const blob=await Platform24.agents.voice(ticket?{ticket}:{cue},AbortSignal.any([slot.signal,AbortSignal.timeout(4000)]))
      if(slot.signal.aborted||R.paused)return
      url=R.url=URL.createObjectURL(blob)
    }else return
    if(slot.signal.aborted||R.paused)return
    g.SFX24?.setDucking?.(true)
    const audio=R.audio=new Audio(url);audio.volume=S.volume
    audio.onended=()=>{if(R.audio===audio)stopSound()}
    await audio.play()
  }catch{if(R.audioRequest===slot)stopSound()}
}

function thread(k){return S.messages[k]||[]}
function readChat(k){S.reads[k]=thread(k).length}
function unseen(k){return Math.max(0,thread(k).length-(S.reads[k]||0))}
const contacts=()=>['group',peer(),'kefu','xu','su','zhou']
function unread(app){
  if(R.quiet)return 0
  if(app==='im')return contacts().reduce((sum,k)=>sum+unseen(k),0)
  if(app==='mail')return mailItems().filter(m=>!S.mailRead[m.id]&&m.id!=='paper').length
  return 0
}
function push(k,id,body,origin='',cue=''){
  const log=S.messages[k]??=[]
  log.push({id,body,origin,cue,at:storyTime(k),step:S.step})
  if(log.length>120){log.shift();S.reads[k]=Math.max(0,(S.reads[k]||0)-1)}
  if(k.startsWith('office-')||current()==='im'&&k===S.contact||id===S.hero){readChat(k);R.toBottom=true}
}

function clearImPulse(){
  R.imPulse=null
  for(const el of $$('[data-act="task"][data-v="im"],[data-app="im"],.task-btn[data-v="im"]')){
    el.classList.remove('im-pulse','im-pulse-urgent')
  }
}
function applyImPulse(urgent=false){
  if(R.quiet||R.paused||current()==='im')return
  R.imPulse={urgent:!!urgent,at:Date.now()}
  for(const el of $$('[data-act="task"][data-v="im"],[data-app="im"],.task-btn[data-v="im"]')){
    el.classList.remove('im-pulse','im-pulse-urgent')
    void el.offsetWidth
    el.classList.add(urgent?'im-pulse-urgent':'im-pulse')
  }
}

function notice(kind,id,title,text){
  // 已在星火 IM 内时不弹右下/右上 IM 浮窗，避免遮挡发送区或干扰阅读
  if(R.quiet||R.paused||R.menu||R.dialog)return
  if(kind==='im'&&current()==='im')return
  clearTimeout(R.tipTimer)
  R.tip={kind,id,title,text}
  R.tipTimer=setTimeout(()=>{R.tip=null;if(!R.paused)$('.mail-toast')?.remove()},6500)
}
function proactive(id,line,key){
  if(R.quiet||R.paused||S.seen[key])return
  S.seen[key]=true
  push(id,id,line)
  notice('im',id,who(id)+' · 星火 IM',line)
  applyImPulse(false)
  g.SFX24?.playMsgPing?.()
  U.render()
}

// ============================================================================
// Events24 与 StoryAG13 统一钩子与事件桥接
// ============================================================================
function createEventHooks(){
  return {
    onMessage:(msg)=>{
      if(!msg||!msg.body)return
      push(msg.channel||'group',msg.roleId||'group',msg.body,msg.origin||'',msg.cue||'')
      if(msg.channel==='group'&&S.incident)S.groupCursor=Math.min(4,(S.groupCursor||0)+1)
    },
    onBadgePulse:(target,opts)=>{
      if(target==='im')applyImPulse(!!opts?.urgent)
    },
    onToast:(t)=>{
      if(!t)return
      notice(t.kind||'im',t.id||'group',t.title||'',t.text||'')
    },
    onSound:(soundKey,opts)=>{
      if(R.quiet||R.paused)return
      const sfx=g.SFX24
      if(!sfx)return
      if(soundKey==='msg-ping')sfx.playMsgPing?.(opts)
      else if(soundKey==='incident-ping')sfx.playIncidentPing?.(opts)
      else if(soundKey==='phone-ring')sfx.playPhoneRing?.(opts)
      else if(soundKey==='glass-door')sfx.playGlassDoor?.(opts)
    },
    onVoice:(cue)=>{
      if(cue&&!R.quiet&&!R.paused)voice(cue)
    },
    onMood:(stage,opts)=>{
      g.OfficeMood24?.applyMood?.(stage,null,null,opts)
    },
    onTyping:(typingInfo)=>{
      R.typing=typingInfo||null
      if(!R.paused&&current()==='im')U.render()
    },
    onNextSuggestion:()=>{},
    onTeacherTriggerPending:(trigger)=>{
      if(!trigger||R.quiet||R.paused)return
      if(trigger.ruleId==='ag13-r13-handoff-lu-phone'){
        notice('mail','handoff','交接已完成','可以随时拨通陆工的电话收课。')
      }
    },
    onRender:()=>{if(!R.paused)U.render()},
    onSave:()=>{U.save()}
  }
}

let eventsWired=false
function initEvents(){
  if(!g.Events24||!g.StoryAG13)return false
  g.Events24.bind(S,R)
  if(!eventsWired){
    g.StoryAG13.install(g.Events24,createEventHooks())
    eventsWired=true
  }else{
    g.Events24.setHooks(createEventHooks())
  }
  return true
}

function triggerIncidentDemo(){
  if(S.path!=='C'){
    toast('当前为真实数据库模式，请在 SSMS 中执行 06 脚本以保留真实事故现场。',5200)
    return false
  }
  initEvents()
  S.incident=true
  if(g.Events24&&g.StoryAG13){
    g.Events24.emit(g.StoryAG13.EVENTS.INCIDENT_PRICE_TAMPERED,{
      verified:true,mode:'simulation',path:'C',script:'06',eventKey:'demo-incident-'+Date.now()
    },{teacherTriggered:true})
    return true
  }
  startGroup()
  return true
}

function onExperiment(event,notify){
  if(event.round!==S.sid)return
  const id=event.script
  if(event.type==='verified'&&id==='06')S.incident=true
  // 若已装配 Events24 + StoryAG13，由 studio.js / dialogs.js 统一通过 Events24.emit 驱动剧情，避免重复刷屏
  if(g.Events24&&g.StoryAG13){
    initEvents()
    return
  }
  if(event.type!=='verified')return
  if(id==='06'&&S.step===6&&notify)startGroup()
  if(id==='02'&&S.step===3&&notify)afterLi()
  if(notify&&['03','04','07','08'].includes(id))proactive('su',event.receipt.note,'verified-'+id)
}
function afterLi(){proactive(peer(),V.fixed[peer()+'Diff'][1],'li')}
function groupLines(){
  return [
    ['kefu','等一下！！！商城里的东西怎么全变成一块钱了？我先把新报价停下来，谁能给我一个准信？'],
    ['zhou','小林，先别承诺退款。我找合作社核价。刚才王五那单，一百八十五，账也不能少。'],
    [peer(),peer()==='tang'?'刚才调价脚本是不是忘加条件了……千万别急着覆盖原库，王五那笔新单还在里面呢！':'四样商品全变一元了……先别覆盖原库，刚才王五那笔新单也得保住！'],
    ['xu','先暂停接单，客户那边我来沟通。老周去核价，'+role(S.hero).name+'你马上查一下数据库，原库现场先留着。']
  ]
}
function stopGroup(){R.groupRunning=false;clearTimeout(R.groupTimer)}
function nextGroup(manual=false){
  if(manual)stopGroup()
  if(!S.incident||S.step!==6||S.groupCursor>=4||R.paused||R.quiet&&!manual)return
  const [id,line]=groupLines()[S.groupCursor++]
  push('group',id,line)
  if(!manual){
    notice('im','group','研发一组 · '+who(id),line)
    applyImPulse(true)
    g.SFX24?.playMsgPing?.()
  }
  if(S.groupCursor>=4)stopGroup()
  U.render();U.save()
}
function startGroup(){
  stopGroup()
  if(R.quiet||R.paused||!S.incident||S.step!==6||S.groupCursor>=4)return
  const generation=R.channel
  R.groupRunning=true
  const tick=()=>{
    if(!R.groupRunning||R.paused||R.quiet||R.channel!==generation||S.step!==6)return
    if(!R.dialog&&!R.menu&&!R.popup&&!R.answer)nextGroup()
    if(R.groupRunning)R.groupTimer=setTimeout(tick,5300)
  }
  R.groupTimer=setTimeout(tick,1200)
}
function greet(id){
  cancelAnswer()
  const k='office-'+id,cue=V.cue(id,S.step)
  if(thread(k).at(-1)?.step!==S.step){
    push(k,id,V.fixed[cue][1],'',cue)
    voice(cue)
  }
  R.focus='#officeInput';R.toBottom=true
}
function suggest(id){
  if(id==='zhou')return ['合作社想核对哪一笔？','分车发货要找谁？']
  if(id==='kefu')return S.step>=8?['你需要哪些列？','只给订单状态，够吗？']:['客户最担心什么？','能按单号查吗？']
  if(S.step===9)return ['交接单还缺什么？','哪些不能承诺？']
  if(S.step===8)return ['只读整表有风险吗？','回收后还要测什么？']
  if(S.step>=6)return ['只用差异会丢什么？','怎么证明订单还在？']
  if(S.step===5)return ['要看哪台机器的时间？','为什么先保留日志？']
  if(S.step>=3)return ['差异以哪一份为准？','文件小就可靠吗？']
  return ['今天谁来验收？','为什么要另存一份？']
}
function localLine(id,q,history){
  if(/你是谁|你叫什[么麼]|介绍一下自己|自我介绍/.test(q))return {
    tang:'我是唐悦，坐你旁边的实习生。今天咱俩一起替陆工值班。',
    chen:'我是陈一航，坐 A 桌的实习生。今天咱俩一起值班。',
    xu:'我是许岚，研发一组的主管。今天我来接班，你们的交接记录得让我看得懂。',
    su:'我是苏瑾，负责测试和数据安全。今天我来核对你们的值班记录。',
    zhou:'我是周明，产品经理，大家都叫我老周。我负责对接合作社。',
    kefu:'我是客服小林，负责帮客户查订单和配送进度。'
  }[id]
  const last=history.at(-1)||[]
  const topic=q+last.join('')
  const i=history.length?1:0
  const pair=(x,y)=>last[1]===y?x:[x,y][i]
  if(id==='zhou')return /物流|车|仓库|发货/.test(topic)?pair('纸上只写了本车发完。另一车的出库单呢？','先请仓库拿出车次和签收单，再谈补发。'):
    pair('合作社得知道哪笔款是自己的。你会拿哪个单号对账？','同一单可能有两家供货，不能把全单钱给一家。')
  if(id==='kefu')return P.receipt(S,'08')?pair('权限刚演示过回收，我先等授权。只给我这一单的配送进度行吗？','订单状态和城市够用，电话留尾号就好。'):
    pair('我得按单号答复客户。能单看状态和城市吗？','不用给我全表。碰到同名，我再跟客户核对尾号。')
  if(id==='xu')return S.step===9?pair('演练能证实的先签。物流那一栏，谁负责去仓库核？','把接手人卡住的那一步补进手册，给我一个复测安排。'):
    pair('客户问的是能找回哪一笔。你打算用什么证据答复？','先说你能保证的范围，剩下的由我去沟通。')
  if(id==='su')return /回收|表|客服|权限/.test(topic)?pair('我只信同一身份的前后两次结果。你准备让谁来试？','还要看切回来以后自己是谁，连接里有没有没结束的事务。'):
    pair('你说能还原。让我照着做一遍，在哪儿能看到库名和结果？','总笔数一样就行？找一笔有两条明细的订单，再看看逐项库存。')
  if(/日志|时间|事故|差异/.test(topic)&&S.step>=5)return pair('我在想，最晚那份差异里有王五的订单吗？','手里的时间来自服务器吗？把它夹在订单提交和改价之间试试看。')
  if(/只读|权限|回收/.test(topic))return pair('看全表就算不让写，也能看到别人的电话吧？','同一个账号被收回权限以后还能查吗？')
  if(/验收/.test(topic))return pair('苏师姐说要换手。她照我们的记录做，我们只能旁观。','要是她找不到文件，光写“备份完成”能帮上忙吗？')
  if(S.step>=3)return pair('两次备份之间，多了哪笔生意？拿它当记号怎么样？','差异要认自己的完整基线。咱们去看文件里的记录？')
  return id==='tang'?pair('要是这块盘坏了，留在同一块盘上的文件也会丢吧？','我们换个地方还原，再看昨天的订单能不能查到。'):
    pair('我差点想直接复制正在用的库文件。有人还在下单怎么办？','先约好要保住哪笔生意，做完备份还得实际还原看看。')
}

async function send(channel,text){
  if(R.paused||R.dialog||R.menu||R.answer)return
  const office=channel==='office'
  const k=office?'office-'+R.talk:S.contact
  const id=office?R.talk:k==='group'?S.to||peer():k
  if(!contacts().includes(id)||id==='group')return
  const question=(text??S.drafts[k]??'').trim()
  if(!question)return
  if(sensitive(question)||question.length>200){toast('请只用合成业务提问，限 200 字，不填身份、长号码或账号。');return}
  cancelAnswer()
  const history=S.rounds[id]||[],gen=R.channel,ctrl=new AbortController()
  R.agent=ctrl;R.answer=k;S.drafts[k]=''
  push(k,S.hero,(k==='group'?'@'+who(id)+'　':'')+question)
  R.focus=office?'#officeInput':'#chatInput';U.render()
  let response
  if(S.ai&&R.hasAI&&U.service){
    try{
      const context={
        step:S.step,hero:S.hero,path:S.path,incident:!!S.incident,
        prediction:S.prediction||'',
        backups:(S.meta?.history||[]).map(h=>h.type),
        verified:Object.keys(S.book||{}).filter(key=>P.receipt(S,key))
      }
      response=await Platform24.agents.ask({role:id,step:S.step,channel,question,history:history.slice(-3),context},AbortSignal.any([ctrl.signal,AbortSignal.timeout(7500)]))
    }catch{}
  }
  if(gen!==R.channel||ctrl.signal.aborted||ctrl!==R.agent||R.paused)return
  R.answer=null;R.agent=null
  const cloud=response?.mode==='deepseek',line=cloud?response.answer:localLine(id,question,history)
  // 不向学生暴露“本地对白/回退”等开发调试标签
  push(k,id,line,'')
  S.rounds[id]=[...history,[question,line]].slice(-3)
  R.focus=office?'#officeInput':'#chatInput'
  U.render()
  if(office&&cloud&&response.ticket)voice('',response.ticket)
}

function typingIndicator(k){
  if(R.answer===k){
    return '<div class="typing ag13-typing"><span class="typing-dots"><i></i><i></i><i></i></span> 正在输入…</div>'
  }
  if(R.typing&&R.typing.channel===k){
    const label=R.typing.label||(who(R.typing.roleId)+' 正在输入…')
    return `<div class="typing ag13-typing"><span class="typing-dots"><i></i><i></i><i></i></span> ${esc(label)}</div>`
  }
  return ''
}

function speech(k,office=false){
  return thread(k).map(m=>{
    const mine=m.id===S.hero
    const showOrigin=m.origin==='私信'||m.origin==='课前预测互动'
    return `<div class="speech ${mine?'mine':''}">${office?'':face(m.id)}<div>
      <small>${who(m.id)}　${esc(m.at)}${showOrigin?'　· '+esc(m.origin):''}</small>
      <div class="bubble">${esc(m.body)}${m.cue?btn('repeat-cue','重听',m.cue):''}</div>
    </div></div>`
  }).join('')+typingIndicator(k)
}
function inputBar(k,office=false){
  const id=office?R.talk:k==='group'?S.to||peer():k
  return `<div class="post ${office?'floor':''}">
    <div class="suggestions">${k==='group'?`<select id="mention" aria-label="提问同事">${U.opts(Object.fromEntries(contacts().slice(1).map(x=>[x,'@'+who(x)])),id)}</select>`:''}
      ${suggest(id).map(x=>btn(office?'suggest-office':'suggest-im',x,x,'',R.answer?'disabled':'')).join('')}</div>
    <div class="message-entry"><textarea rows="${office?1:2}" maxlength="200" data-draft="${k}" id="${office?'officeInput':'chatInput'}" placeholder="${office?'问问'+role(id).short:'输入消息，Enter 发送'}">${esc(S.drafts[k])}</textarea>
    ${R.answer?btn('cancel-answer','停止'):btn('send','发送',office?'office':'im','green')}</div></div>`
}
function officeTalk(){
  const id=R.talk,k='office-'+id
  return `<div class="conversation">
    <article><img src="assets/portrait-${id}.jpg" alt=""><div><strong>${who(id)}</strong><br>${role(id).job}</div></article>
    <section><div class="talk-log" data-scroll="${k}">${speech(k,true)}</div>${inputBar(k,true)}</section>
    ${btn('back','×','','close-speak','aria-label="结束交谈"')}</div>`
}
function imAction(){
  if(S.step===3&&S.contact==='kefu')return attachment(['02','O24051.sql'])
  if(S.step===8&&['xu','kefu'].includes(S.contact))return attachment(['security','客服权限'])
  if(S.step===9&&S.contact==='su')return btn('compose','写交接回信','','green')
  if(S.contact==='group'&&S.step===6&&S.incident&&S.groupCursor<4&&!(g.Events24&&g.Events24.getStatus().pendingQueueCount>0)){
    return `<span>${S.groupCursor} / 4</span>${btn('group-next','下一句')}${R.quiet?'':btn('group-play',R.groupRunning?'停一下':'继续自动')}`
  }
  return ''
}
function im(){
  clearImPulse()
  const id=S.contact
  return `<div class="im"><aside><div class="find"><input type="search" id="chatFind" placeholder="搜索联系人、历史消息"></div>
    ${contacts().map(k=>{
      const m=thread(k).at(-1),n=unseen(k)
      const isTyping=R.typing&&R.typing.channel===k
      return btn('contact',face(k)+`<span><b>${who(k)}</b><small>${isTyping?'正在输入…':m?esc((k==='group'?who(m.id)+'　':'')+m.body):k==='group'?'业务沟通群':role(k).job}</small></span>${n&&!R.quiet?'<i>'+n+'</i>':''}`,k,'contact '+(k===id?'active':''))
    }).join('')}</aside>
    <section><header><b>${who(id)}</b><small>${id==='group'?'6 人':role(id).job}</small><span class="spacer"></span>${imAction()}</header>
    <div data-scroll="im-${id}" class="chat-log">${thread(id).length||R.typing?.channel===id?speech(id):`<div class="blank">${id==='group'?'研发一组工作群，选一位同事提问。':'从一笔订单或一个问题说起。'}</div>`}</div>
    ${inputBar(id)}</section></div>`
}
function search(value){
  const q=value.trim()
  for(const el of $$('.contact')){
    const k=el.dataset.v
    el.hidden=!(el.textContent.includes(q)||thread(k).some(m=>m.body.includes(q)))
  }
}

function mailItems(){
  const items=[
    {id:'paper',from:'xu',subject:'存档　第一天的两张纸单',time:'入职日',body:'合作社写了五箱橙子。仓库写了三箱，旁边还加了一句“本车已发完”。两张纸上都只有一个陈老师。你还记得我们当时没敢直接补发的原因吗？',attachments:[['paper','原始纸单']]},
    {id:'task',from:'xu',subject:'陆工今天休假，你们接班',time:'08:45',body:'早上好。陆工请假批准了，今天请你们独立值班。\n\n合作社刚问我，如果现在这块硬盘坏了，昨天的订单还找得回来吗？先别急着答应。请在独立练习库里准备一份备份，记清它装下了哪些生意。第一天那两张纸，我也夹回蓝文件夹了。\n\n下午交班时，请把能演示的、能承诺的分开写。',attachments:[['procedure','值班手册'],['00','环境检查.sql'],['paper','首日纸单']]}
  ]
  if(S.step>=4)items.push({id:'proof',from:'xu',subject:'请证明两份备份真的能用',time:'10:20',body:'先在此电脑里核对两份备份文件的名称、大小和修改时间。请分别还原到两个新库，原库留着。\n\n一份只用完整备份（_Full），另一份先完整再接差异（_Diff）。对照李四的订单和库存，告诉我哪一份能接班。',attachments:[['restore','另库还原操作页'],['03','两库对比.sql'],['04','三库对比.sql']]})
  if(S.step>=7)items.push({id:'time',from:'xu',subject:'请保留改价现场，另库核对',time:'14:20',body:'如果已经出现批量改价，先把原库留给苏瑾复查。恢复方案有两个条件，既要找回原价，也要保住王五的订单。\n\n请用本机服务器记下的 05 正常时间，绝不能从别人的截图抄。把四份库的差异列给我。',attachments:[['point','时间线操作页'],['07','四库对比.sql']]})
  if(S.step===9)items.push({id:'handoff',from:'xu',subject:'下班前请回复值班交接',time:'17:30',body:'苏瑾在等你的复测记录。拿第一天的纸单对照一笔有单号的订单，说清哪笔订单在哪个副本里、金额是多少。分社结算另核。\n\n哪些可以演示？哪些还不能承诺？物流凭据请明确找谁核实。请直接回复这封邮件。',attachments:[['record','换手记录'],['paper','首日纸单']]})
  for(const [at,id,subject] of [[4,'04','三库回查记录'],[7,'07','时间点恢复回查记录'],[8,'08','权限回收记录']]){
    const result=P.receipt(S,id)
    if(S.step>=at&&result)items.push({id:'result-'+id,from:'su',subject,time:storyTime('mail'),
      body:'这份记录我先夹进交接单。'+U.mode()+'，本轮单独核对。\n\n'+result.note+'\n\n'+result.summary.join('\n'),
      attachments:[['record','本轮换手记录']]})
  }
  return items.reverse()
}
function arrivalMail(){
  if(R.quiet||R.paused||S.step!==1||S.mailRead.task||S.seen.arrivalMail)return
  S.seen.arrivalMail=true
  notice('mail','task','许岚 · 新邮件','陆工今天休假，你们接班')
  g.SFX24?.playMsgPing?.()
  U.render()
}
function attachment([key,name]){
  return btn('attachment',U.icon(/^\d/.test(key)?'file':'folder')+esc(name),key,'attachment')
}
function messageBody(m){
  if(!m)return '<div class="blank">暂无已发送邮件。</div>'
  const predictHtml=m.id==='task'
    ?(g.StoryAG13?g.StoryAG13.renderPredictionWidget(S):`<div class="predict"><b>先听听全班的判断。如果只有昨晚的备份，今天的新单呢？</b>
      <div class="suggestions">${['都能找回','只能回到昨晚','还得看其他记录'].map(x=>btn('predict',x,x,S.prediction===x?'selected':'')).join('')}</div></div>`)
    :''
  const reviewHtml=['proof','time','handoff'].includes(m.id)&&g.StoryAG13
    ?g.StoryAG13.renderPredictionReviewCard(S,R)
    :''
  return `<div class="letter"><h2>${esc(m.subject)}</h2>
  <header>${face(m.from)}<div><b>${role(m.from).name}</b>　${role(m.from).job}<small>收件人　${esc(m.to||role(S.hero).name)}　　${esc(m.time)}</small></div>
  <span class="spacer"></span>${m.to?'':btn(m.id==='handoff'?'compose':'reply','回复')}</header>
  <p>${esc(m.body)}</p>
  ${predictHtml}
  ${reviewHtml}
  ${m.attachments?`<p class="attach-list">${m.attachments.map(attachment).join('')}</p>`:''}
  ${m.id==='handoff'?btn('compose','回复交接邮件','','green'):''}
  ${S.reply===m.id?`<div class="mail-reply"><b>回复给 ${role(m.from).name}</b><textarea data-draft="mail-${m.id}" id="mailReply" rows="3" maxlength="540" placeholder="只记录合成业务，草稿保存在本机">${esc(S.drafts['mail-'+m.id])}</textarea>${btn('send-mail','发送','', 'green')}${btn('discard-mail','收起')}</div>`:''}</div>`
}
function indentField(key,label,placeholder){
  const val=S.hand[key]||''
  const preview=val.length>28?`<div class="hand-preview" data-hand-preview="${key}">${esc(val)}</div>`:''
  return `<label><span>${label}</span><input data-hand="${key}" value="${esc(val)}" maxlength="160" title="${esc(val)}" placeholder="${esc(placeholder)}">${preview}</label>`
}
function gate(){
  const list=P.checklist(S)
  const filled=k=>S.hand[k]?.trim().length>=2&&!sensitive(S.hand[k])
  const partial=list.some(x=>x.id!=='ship'&&!x.proof)
  const required=['warehouse','dispatch','paper','peer','limit',...(partial?['owner','next']:[])]
  const missing=required.filter(k=>!filled(k))
  return {ready:S.step===9&&!missing.length&&!T.busy()&&(S.path==='C'||R.sqlReady)&&!Object.values(S.hand).some(sensitive),
    partial:partial||S.path!=='C'&&!R.sqlReady,list,missing}
}
function updateGate(){
  for(const el of $$('input[data-hand]')){
    const key=el.dataset.hand,val=S.hand[key]||''
    el.title=val
    let pv=el.parentElement?.querySelector('[data-hand-preview]')
    if(val.length>28){
      if(!pv){pv=document.createElement('div');pv.className='hand-preview';pv.dataset.handPreview=key;el.parentElement?.appendChild(pv)}
      pv.textContent=val
    }else if(pv)pv.remove()
  }
  const b=$('#sendHand')
  if(!b)return
  const status=gate()
  b.disabled=!status.ready
  const tip=$('#gateTip')
  if(tip)tip.textContent=status.ready?'确认后写入本机已发送。':status.missing.length?'还需补写 '+status.missing.length+' 项，至少两个字。':'请核对本机连接及内容，只写合成业务。'
}
function composeView(){
  const {ready,partial,list}=gate()
  const reviewHtml=g.StoryAG13?g.StoryAG13.renderPredictionReviewCard(S,R):''
  return `<div class="handoff-letter">
  <header><b>回复　/　值班交接</b><span class="handoff-env">${esc(U.mode())}</span><span class="spacer"></span>${btn('mail-in','收起草稿')}</header>
  <p>致许岚、苏瑾　　以下为教师课堂示范记录，个人实验另记。物流须向仓库核实。</p>
  ${reviewHtml}
  <table class="receipt"><thead><tr><th>核对项</th><th>状态</th><th>查到的证据</th></tr></thead><tbody>${list.map(o=>{
    const shortStatus=o.proof?'已核实':o.id==='ship'?'待仓库核实':'未验'
    return `<tr><td>${o.title}</td><td class="${o.proof?'status-ok':'status-wait'}">${esc(shortStatus)}</td><td>${esc(o.proof||(o.id==='ship'?'本次四表实验无法证明分车与签收。':'尚缺完整回查。可回到 SSMS 补做。'))}</td></tr>`
  }).join('')}</tbody></table>
  <div class="hand-fields">
    ${indentField('paper','首日纸单缺什么','对照一笔今天能追溯的订单')}
    ${indentField('peer','接手人及卡点','岗位、卡在哪一步、如何补写')}
    ${indentField('warehouse','物流责任方','谁去核实发货事实')}
    ${indentField('dispatch','下一步','拿什么凭据核对')}
    ${indentField('limit','可演示与上线边界','这次演练能说明什么，不能承诺什么')}
    ${partial?indentField('owner','未验项责任方','由哪个岗位补查')+indentField('next','补查安排','何时、在哪个环境复测什么'):''}
  </div><footer><span id="gateTip">${ready?'核对无误后发送':'请补全交接内容，每项至少两个字。'}</span>
  <span class="spacer"></span>${btn('send-hand',partial?'发送部分交接':'发送并合上蓝文件夹','','green','id="sendHand" '+(ready?'':'disabled'))}</footer></div>`
}
function acknowledgment(){
  const partial=!S.signed
  return `<div class="ack"><div class="folder-art ${partial?'pending':''}">研发一组<br>工单 10</div><h2>${partial?'已登记待办，尚未签收。':'岚姐笑着合上了蓝文件夹。'}</h2>
  <p>苏瑾　“${V.fixed[partial?'suPending':'suPass'][1]}”</p>
  <p>${S.path==='C'?'这是教学模拟交接。SQL Server 实机核验仍待安排。':'只确认本轮教师机取得的证据。'} 物流核实交给${esc(S.hand.warehouse)}。</p>
  <div class="shortline">${btn('compose','返回补做')}${btn('export','导出记录')}${btn('finish',partial?'汇报待办':'拨给陆工','','green')}</div></div>`
}
function mail(){
  const sent=S.inbox==='sent',list=sent?S.sent:mailItems()
  const active=list.find(x=>x.id===S.mail)||list[0]
  const special=['compose','ack'].includes(S.inbox)
  const unreadCount=unread('mail'),totalIn=mailItems().length
  const inboxBadge=unreadCount?`<i class="mail-unread">${unreadCount}</i>`:`<small class="mail-total">${totalIn}</small>`
  return `<div class="mail-app ${special?'wide':''}"><aside><h3>星火邮箱</h3>
    ${btn('mail-in',`<span>收件箱</span>${inboxBadge}`,'','mail-btn '+(!sent&&!special?'active':''))}
    ${btn('mail-sent',`<span>已发送</span><small class="mail-total">${S.sent.length}</small>`,'','mail-btn '+(sent?'active':''))}
    ${S.step===9?btn('compose','交接回信','','mail-btn '+(special?'active':'')):''}
    <div class="spacer"></div><small>${role(S.hero).name}<br>研发一组</small></aside>
    ${special?'':`<nav><div class="find"><input id="mailFind" type="search" placeholder="搜索邮件"></div>${list.map(x=>btn('mail-read',`<b>${sent?esc(x.to):who(x.from)}<small>${esc(x.time)}</small></b>
      <strong>${esc(x.subject)}</strong><span>${esc(x.body.slice(0,36))}</span>`,x.id,'envelope '+(active===x?'on ':'')+(!sent&&!S.mailRead[x.id]?'new':''))).join('')}</nav>`}
    <section data-scroll="letter-${S.inbox}-${esc(S.mail)}">${S.inbox==='compose'?composeView():S.inbox==='ack'&&(S.signed||S.deferred)?acknowledgment():messageBody(active)}</section></div>`
}
function mailSearch(v){$$('.envelope').forEach(e=>{e.hidden=!e.textContent.includes(v.trim())})}
function openMail(id){
  S.mail=id;S.inbox='in';S.mailRead[id]=true;S.reply='';U.openApp('mail')
}
function compose(){
  if(S.step!==9){toast('请在交班环节回复值班邮件。');return}
  S.inbox='compose';S.mailRead.handoff=true;S.mail='handoff'
  U.openApp('mail');updateGate()
}
function mailText(){
  const rows=gate().list
  return [role(S.hero).name+'、'+role(peer()).name+'　值班交接',S.meta.root+'　'+U.mode(),
    ...rows.map(r=>r.title+'　'+r.status+'　'+(r.proof||'待核')),
    '纸单　'+S.hand.paper,'换手　'+S.hand.peer,'物流　'+S.hand.warehouse+'　'+S.hand.dispatch,
    '范围　'+S.hand.limit,...(gate().partial?['未验项　'+S.hand.owner+'　'+S.hand.next]:[]),
    S.path==='C'?'所有练习均为教学模拟，实机由教师另行复核。':'本记录来源为教师机。个人实验另记。'].join('\n')
}
function deliver(){
  const a=gate()
  if(!a.ready){toast('仍有缺项，请核对后再发送。');return}
  const letter={partial:a.partial,at:C.clock(),body:mailText()}
  S.signed=a.partial?null:letter
  S.deferred=a.partial?letter:null
  S.sent.unshift({id:C.token(),from:S.hero,to:'许岚、苏瑾',subject:a.partial?'值班交接　待复查':'回复　值班交接',body:letter.body,time:storyTime('mail')})
  S.inbox='ack';U.render();U.save()
  if(!R.quiet)voice(a.partial?'suPending':'suPass')
  g.OfficeMood24?.applyMood?.('dusk')
  if(g.Events24&&g.StoryAG13){
    initEvents()
    g.Events24.emit(g.StoryAG13.EVENTS.HANDOFF_ACCEPTED,{
      verified:true,partial:a.partial,mode:S.path==='C'?'simulation':'real-sql',eventKey:'handoff-'+S.sid
    })
  }
}
function stage(n,retry){
  const contact=(id,body,key)=>{
    if(!R.quiet&&!S.seen[key]){S.seen[key]=true;push(id,id,body)}
    S.contact=id;U.openApp('im')
  }
  if(n===2){T.open(P.hasSource(S)?'01':'00');return}
  if(n===3){contact('kefu','李四刚下了一单，单号 O24051。冰糖橙两份，安化黑茶一份，一共 206 元。麻烦记一下，合作社等着核账。','order51');return}
  if(n===4){openMail('proof');return}
  if(n===5){S.doc='point';U.openApp('files');return}
  if(n===6){
    if(S.incident){S.contact='group';U.openApp('im')}
    else T.open('06')
    return
  }
  if(n===7){openMail('time');return}
  if(n===8){
    contact('kefu','我帮李四核对一下配送，你把顾客表整个导出来发给我吧，我以后查订单方便一点。','access')
    if(!R.quiet)proactive('xu','你们先别发。查配送需要改商品价格吗？实习生为什么能改？请试给我看。','access-xu')
    return
  }
  if(n===9){
    contact('su','轮到我照着手册接班。请把订单金额、库存和回查结果附在回信里，分社结算与发货另列责任人和下一步。','handoff-su')
  }
}

function archive(){
  return ['需求、E-R 图与规范化说明','七表结构和约束','增删改查和业务报表','视图、索引、过程与触发器','事务与并发方案','权限、备份与恢复说明'].map((name,i)=>({
    name,start:i===5?'本轮独立四表练习库':'引用课程原件，未导入',
    method:i===5?'按本轮记录另库复测，核对订单、逐商品库存、成交金额及权限':'见对应工单的验收记录',
    conclusion:i===5?S.signed?'本次示范已验，物流另核':S.deferred?'有待查项，见交接回信':'待交接':'本课未复核',
    env:i===5?U.mode()+' '+S.meta.version:'原实验环境待核'
  }))
}
function exportText(){
  if(Object.values(S.hand).some(sensitive)||Object.values(S.notes).some(sensitive)){toast('请移除草稿里的个人信息或长号码，再导出记录。');return}
  const m=S.meta
  const lines=['星火数科　研发一组　工单 10　教师课堂示范',C.clock()+'　'+S.path+'　'+U.mode()+'　'+m.version+'　'+m.edition,
    [S.seat||'未编组',m.root,'第 '+S.step+' 幕',role(S.hero).name].join('　'),
    '个人实验单独提交，本记录不授予个人实测结论。仅使用合成练习数据。',
    S.path==='C'?'模拟文件、时间、LSN、身份和执行信息仅供推演。':'本机教师演示结果不代表机房其他实例。',
    '本轮记录时间为浏览器本地时钟。05 恢复时刻与备份时间取自本轮实验环境。',
    '课前判断　'+(S.prediction||'未记录'),'正常时间　'+(m.safe||'未取到')+'　06 事故后记录　'+(m.before||'未取到'),
    '','【交接】',S.signed?S.signed.at+'　'+S.signed.body:'未签收　'+mailText(),'','【手册手记】',
    ...Object.entries(S.notes).map(([k,v])=>k+'　'+v),'','【当前状态】',
    ...m.databases.map(d=>[d.name,d.state,d.model,d.round,'已接备份集 '+(d.applied||[]).join(',')].join('　')),
    '','【备份集】','ID / 类型 / 开始 / 完成 / 备份集字节 / 课堂文件 / 位置 / CheckpointLSN / DatabaseBackupLSN / DifferentialBaseLSN / FirstLSN / LastLSN / BackupSetGUID / DifferentialBaseGUID / 数据库家族 / 恢复分支',
    ...m.history.map(h=>[h.id,C.kinds[h.type],h.start,h.finish,h.size,h.file,h.position,h.checkpoint,h.base,h.diffBase,h.first,h.last,h.guid,h.baseGuid,h.family,h.fork].join(' / ')),
    '','【课堂介质】','文件名 / 文件字节 / 修改时间 / 状态',
    ...(m.disk||[]).map(x=>[x.file.split('\\').at(-1),x.bytes??'—',x.modified||'—',x.error||(S.path==='C'?'教学模拟':'已读取')].join(' / ')),
    '','【还原】','目标 / 备份集 / 类型 / RECOVERY / STOPAT',
    ...m.restores.map(t=>[t.dest,t.backupId,t.restoreType,t.recovered,t.point].join(' / ')),
    '','【回查与权限】','对比行依次为库名、订单数、明细数和库存合计。成交金额按订单明细核算。',
    ...Object.entries(S.book).flatMap(([k,r])=>[k+'　'+r.at+'　'+r.note,...r.summary||[]]),
    '','【操作与异常 · 最近 100 项】',...S.trace.map(t=>[t.at,t.db,t.action,t.outcome,t.note].join('　')),
    '','【六项归档索引】',...archive().map((a,i)=>[(i+1)+' '+a.name,'起始 '+a.start,'验证 '+a.method,'结论 '+a.conclusion,'环境 '+a.env].join('　'))]
  U.download('值班交接-'+m.root+'-'+S.path+'.txt',lines.join('\n'))
}

function getPhoneScript(){
  if(g.StoryAG13&&typeof g.StoryAG13.buildLuPhoneScript==='function'){
    return g.StoryAG13.buildLuPhoneScript(S,R)
  }
  const cues=['luCall',S.hero+'Call','luCup']
  return {
    honestyTag:U.mode(),
    lines:cues.map(cue=>({speaker:V.fixed[cue][0],name:role(V.fixed[cue][0]).short,text:V.fixed[cue][1],cue,subtitleOnly:false}))
  }
}

function phone(){
  const script=getPhoneScript()
  const idx=Math.max(0,Math.min(script.lines.length-1,S.phone||0))
  const line=script.lines[idx]
  const isLast=idx>=script.lines.length-1
  const phoneIco='<svg class="phone-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>'
  return `<div class="phone-shade"><div class="phone-bar">
    <div class="phone-badge">${phoneIco}</div>
    <div class="phone-copy"><div class="phone-meta"><b>拨给陆工　·　通话中</b><span class="phone-tag">${esc(script.honestyTag)}</span></div>
    <p>${esc(line.name)}　“${esc(line.text)}”</p></div>
    <span class="spacer"></span>${!line.subtitleOnly&&line.cue?btn('repeat-cue','重听',line.cue):''}${btn('phone-next',isLast?'挂断':'下一句','','green')}${!isLast?btn('phone-skip','跳过'):''}</div></div>`
}
function goEnd(wrap='delivery'){
  U.setPhase('end');S.wrap=wrap||'delivery';U.render()
}
function end(){
  const full=S.signed&&!S.signed.partial
  const secret=S.hero==='chen'?'第一天，他把我往停车场带。今天换人接手，照着他写的说明，一步也没走错。':'第一天，她没跟着我走。后来我每次说“肯定没问题”，都会等她看完再点确认。'
  const closing=full?'今天，别人已经能接手我们的项目了。':'交班单上，还留着几处铅笔记号。'
  const docs=[
    ['delivery','湘农鲜达项目交付文档',P.checklist(S).map(x=>x.title+'　'+(x.proof||x.status)).join('\n')],
    ['manual','研发一组独立值班手册','换手记录　'+S.hand.peer+'\n范围　'+S.hand.limit+'\n物流核实　'+S.hand.warehouse+'　'+S.hand.dispatch+'\n\n'+archive().map((x,i)=>(i+1)+'　'+x.name+'　/　'+x.conclusion).join('\n')],
    ['summary','实习生个人总结',closing+'\n\n第一天到今天　'+S.hand.paper+'\n'+(S.notes.reflection||'个人实验请填写自己的实验记录。')],
    ...(full?[['secret','这事儿，别写进周报',role(peer()).name+' 写给 '+role(S.hero).name+'\n\n'+secret+'\n\n玻璃门、一元购截图，还有那杯一直没结清的咖啡。']]:[])
  ]
  const activeKey=S.wrap||'delivery'
  const selected=docs.find(d=>d[0]===activeKey)||docs[0]
  if(S.wrap==='door')return `<div class="door"><div><h2>${full?'两个人各拉一边，一次就开了。':'待查项已经写进交接。'}</h2>
    <p>第 24 课　/　陆工休假的一天</p><div class="shortline">${btn('wrap','回到文件','delivery')+btn('export','导出交接记录','','green')+btn('menu','授课')}</div></div></div>`
  return `<section class="last-desk"><header><small>研发一组　/　实习最后一天</small></header>
    <h1>${closing}</h1>
    <div class="last-files">${docs.map(([k,title])=>btn('wrap',U.icon(k==='secret'?'file':'folder')+title,k,k===selected[0]?'selected':'')).join('')}</div>
    <article data-scroll="wrap-${selected[0]}"><h3>${selected[1]}</h3><p>${esc(selected[2])}</p>
    ${selected[0]==='secret'?`<p class="private-line">${esc(thread(peer()).find(m=>m.origin==='私信')?.body)}</p><small>角色私信不进入交接记录。</small>`:''}</article>
    <footer>${btn('compose','回到交接')+btn('export','导出交接记录')+btn('wrap',full&&selected[0]!=='secret'?'跳过私信，收课':'下班','door','green')}</footer></section>`
}
function action(a,v){
  if(a==='send'){send(v);return true}
  if(a==='suggest-im'||a==='suggest-office'){send(a.slice(8),v);return true}
  if(a==='cancel-answer'){cancelAnswer()}
  else if(a==='repeat-cue'){voice(v);return true}
  else if(a==='contact'||a==='ask-sql'){
    cancelAnswer();clearImPulse();S.contact=v||peer();readChat(S.contact);R.toBottom=true;U.openApp('im');return true
  }
  else if(a==='group-next'){nextGroup(true);return true}
  else if(a==='group-play'){if(R.groupRunning)stopGroup();else startGroup()}
  else if(a==='tip'&&R.tip){
    const t=R.tip;R.tip=null
    if(t.kind==='mail')openMail(t.id)
    else if(t.kind==='phone'&&(S.signed||S.deferred))return action('finish')
    else action('contact',t.id)
    return true
  }
  else if(a==='attachment'){
    if(/^\d{2}$/.test(v))T.open(v)
    else{S.doc=v;U.openApp('files')}
    return true
  }
  else if(a==='predict'){
    if(g.StoryAG13&&typeof g.StoryAG13.selectPrediction==='function'){
      const fb=g.StoryAG13.selectPrediction(S,v,{
        onPeerReply:msg=>{
          push(msg.channel,msg.roleId,msg.body,msg.origin||'')
          if(!R.quiet)g.SFX24?.playMsgPing?.()
        }
      })
      if(fb)toast('已记录课前判断：「'+fb.selected+'」',3200)
    }else{
      S.prediction=v
    }
  }
  else if(a==='mail-in'){openMail(mailItems()[0].id);return true}
  else if(a==='mail-sent'){S.inbox='sent';S.mail=S.sent[0]?.id||'';S.reply=''}
  else if(a==='mail-read'){if(S.inbox==='sent')S.mail=v;else{openMail(v);return true}}
  else if(a==='reply'){S.reply=S.mail;R.focus='#mailReply'}
  else if(a==='discard-mail'){S.reply=''}
  else if(a==='send-mail'){
    const parent=mailItems().find(x=>x.id===S.reply),key='mail-'+S.reply,body=S.drafts[key]?.trim()
    if(!parent||!body||sensitive(body)){toast('请填写回复，只谈合成业务。');return true}
    const msg={id:C.token(),from:S.hero,to:who(parent.from),subject:'回复　'+parent.subject,body,time:storyTime('mail')}
    S.sent.unshift(msg);S.drafts[key]='';S.inbox='sent';S.reply='';S.mail=msg.id
    toast('已写入本机已发送。')
  }
  else if(a==='compose'){compose();return true}
  else if(a==='send-hand'){deliver();return true}
  else if(a==='finish'&&(S.signed||S.deferred)){
    if(S.deferred){goEnd('delivery');return true}
    g.Cinema24.cross('office',()=>{
      S.phone=0
      g.OfficeMood24?.applyMood?.('dusk')
      U.render()
      if(!R.quiet){
        g.SFX24?.playPhoneRing?.()
        const first=getPhoneScript().lines[0]
        const generation=R.generation
        setTimeout(()=>{
          if(generation===R.generation&&S.phone===0&&!R.paused){
            g.SFX24?.stopPhoneRing?.()
            if(first&&!first.subtitleOnly&&first.cue)voice(first.cue)
          }
        },950)
      }
    })
    return true
  }
  else if(a==='phone-next'||a==='phone-skip'){
    stopSound()
    const script=getPhoneScript()
    if(S.phone>=script.lines.length-1||a==='phone-skip'){goEnd('delivery');return true}
    S.phone++
    const curLine=script.lines[S.phone]
    if(curLine&&!curLine.subtitleOnly&&curLine.cue)voice(curLine.cue)
  }
  else if(a==='wrap'){
    S.wrap=v||'delivery'
    if(S.wrap==='door'&&!R.quiet)g.SFX24?.playGlassDoor?.()
    if(v==='secret'&&!S.seen.secret&&S.signed&&!S.signed.partial){
      S.seen.secret=true
      push(peer(),peer(),S.hero==='chen'?'快点，下楼了。明早不用打卡，还一起吃早餐吗？':'快点，下楼了。明早那家米粉店，我这次认得路。','私信')
    }
  }else return false
  U.render();return true
}
g.Story24={
  onExperiment,stopSound,cancelAnswer,greet,send,officeTalk,readChat,unread,im,search,
  mail,mailSearch,updateGate,arrivalMail,compose,stage,startGroup,afterLi,exportText,end,phone,action,
  createEventHooks,initEvents,triggerIncidentDemo,clearImPulse
}
})(globalThis)
