// 沿用原 1344 × 756 办公室和四人坐姿。休假工位只有纸质便签。
;(function(g){
'use strict'
const U=g.UI24,T=g.Studio24,C=g.X24
const {S,R,$,$$,esc,btn,tag,peer,role,face,current,toast}=U
const {SEATS,SCREENS,pct}=Office24
const A=()=>g.Story24
function opening(){
  const cover=S.phase==='cover'
  return `<section class="opener ${cover?'slide-cover':'slide-goals'}">
    <header class="brand"><img src="assets/spark.svg" alt="">${esc(Course24.company)} <span>${esc(Course24.title)}</span></header>
    ${cover?`<div class="cover-art">${officeWorld(true)}</div>
      <div class="cover-copy"><div class="cover-id">第 ${Course24.lesson} 课　 /　 工单 ${Course24.ticket.slice(1)}</div>
      <h1>陆工休假的<br>一天<span>。</span></h1>
      <h2>备份恢复与安全管理</h2>
      <p>研发一组值班人　${role(S.hero).name}、${role(peer()).name}</p>
      </div>`:
      `<div class="goals-copy"><div class="cover-id">本课学习目标　 /　 下班前，给主管的提交</div><h1>今天要学会三件事，拿证据交班。</h1>
      <ol><li><strong>掌握备份策略与另库还原</strong><p>分清完整、差异与事务日志备份的依赖关系；在 SSMS 完成备份与两次另库还原，区分 NORECOVERY 与 RECOVERY，用三库对比验证备份可用。</p></li>
      <li><strong>完成日志链与时间点恢复</strong><p>理解恢复模式对日志链的影响；面对已提交的商品改价事故，保留原库现场，按本机服务器正常时间完成 STOPAT 时间点还原，找回原价并保住最新订单。</p></li>
      <li><strong>落实安全层级与最小权限原则</strong><p>区分登录名、数据库用户与角色；核对视图脱敏、越权拒绝（229）与权限回收效果，并在交接中写清可证实范围与待仓库核实的物流边界。</p></li></ol>
      </div>
      <div class="goal-photo"><img src="assets/portrait-xu.jpg" alt="研发主管许岚"><span>许岚　/　研发主管</span></div>`}
    <footer>${btn('menu','授课设置','', 'open-settings','title="Alt+M"')}
      <span class="opening-source">${R.busy?'正在连接本机…':tag()}</span>
      <i></i>
      ${btn('replay-film','重播','','film-option','title="重播本页 R"')+btn('skip-film','跳过动画','','film-option','title="直接显示本页内容 S"')}
      ${cover?'':btn('prev','‹ 上一页')}
      ${btn('next',cover?'查看今日任务　›':'去工位　›','','green start-class','data-testid="advance"')}</footer>
  </section>`
}
function officeWorld(still=false){
  const seats=['su','xu','chen','tang'].map(id=>{
    const pos=SEATS[id],idle=!still&&R.slack===id,url=idle?pos.slack:pos.work
    return `<div class="seated ${id} ${pos.front?'front':''} ${idle||still?'':'working'} ${R.talk===id?'listening':''}" style="${pct(pos)}" aria-hidden="true">
    <img src="${url}" alt="">${idle||still?'':'<img class="gesture" src="'+url+'" alt="">'}</div>`
  }).join('')
  const screens=['chen','tang'].map(id=>`<div class="screen-box ${S.hero===id?'mine':''}" style="${pct(SCREENS[id])}">
    ${id===S.hero?`<div class="mini-desktop"><div class="mini-bar"></div>${!still&&!R.quiet&&A().unread('mail')?'<span class="mini-dot"></span>':''}</div>`:''}</div>`).join('')
  const targets=['xu','su',peer()].map(id=>{
    const seat=SEATS[id],h=seat.head,left=id==='tang'?SCREENS.tang.x+SCREENS.tang.w:h[0]-62,right=id==='chen'?SCREENS.chen.x:h[0]+62
    return btn('talk',`<span><small>${role(id).job}</small> ${role(id).short}</span>`,id,'chat-target '+(R.talk===id?'selected':''),`style="${pct({x:left,y:h[1]-64,w:right-left,h:1+131})}" aria-label="和${role(id).name}交谈"`)
  }).join('')
  const mon=SCREENS[S.hero]
  return `<div class="office-world"><img class="back" src="assets/office.jpg" alt="研发一组，陆工的椅子今天空着">${seats}${screens}
  ${still?'':`<div class="flask" title="有磕痕的保温杯"><i></i></div>
    ${btn('note','陆工休假　·　看便签','','lu-note-btn')}
    ${btn('talk',face('zhou')+' 联系老周','zhou','visitor-btn')}
    ${targets}
    ${btn('enter-pc','<span class="monitor-cta"><i></i>'+(S.desk.opened.length?'回到电脑':'点亮显示器')+'</span>','','monitor-target',
    `style="${pct(mon)}" aria-label="点击工位显示器" data-testid="computer"`)}`}</div>`
}
function office(){
  const onPhone=S.phone>=0
  return `<div class="room" aria-label="研发一组办公室">
    ${officeWorld()}${onPhone?A().phone():R.note?`<article class="paper-note">${btn('back','×')}<strong>今天请假一天</strong><p>杯子别替我洗了，里面还有咖啡。</p><p>值班手册在电脑上。备份做完，找人照着还原一遍。</p><small>陆沉　留</small></article>`:
    R.talk?A().officeTalk():`<div class="office-hud"><b>${role(S.hero).name}　/　${role(S.hero).job}</b>
    <span>点同事交谈，点显示器办公</span>${btn('menu','换视角')+tag()}</div>`}
    </div>`
}
function idle(){
  R.slack=R.slack?null:[peer(),'su','xu'][Math.floor(Math.random()*3)]
  const img=$('.office-world .seated.'+(R.slack||'none'))
  for(const id of ['xu','su',peer()]){
    const seat=$('.office-world .seated.'+id)
    if(!seat)continue
    $('img',seat).src=seat===img?SEATS[id].slack:SEATS[id].work
    seat.classList.toggle('working',seat!==img)
    if($('.gesture',seat))$('.gesture',seat).hidden=seat===img
  }
}
// 原商家后台仅更正订单口径，沿用原库存与 O24051 卡片。
function shop(){
  const db=C.dbAt(S.meta,S.sql.db),items=db?.storefront||[],orders=db?.orders||[],o51=orders.find(x=>x.id==='O24051'),o52=orders.find(x=>x.id==='O24052')
  return `<div class="merchant"><div class="merchant-hd"><h3>湘农鲜达 · 后台</h3>${btn('sql-refresh','刷新')}</div>
    <div class="merchant-sub"><span>库　<b>${esc(S.sql.db)}</b></span>${tag()}</div>
    ${items.length?items.map(x=>`<div class="merchant-item"><i></i><div><b>${esc(x.name)}</b><small>${esc(x.id)} · 售价 ¥${esc(x.price)}</small></div><strong>${esc(x.stock)} <small>份</small></strong></div>`).join(''):
      `<div class="merchant-order">当前选择的库还没有可查看的商品。${btn('open','打开 '+esc(Course24.softwareLabel),Course24.software)}</div>`}
    ${o52?`<div class="merchant-order"><b>最新订单 ${esc(o52.id)}</b> · ${esc(o52.status)}<br>顾客　${esc(o52.customer)}（185 元）　当前共 ${orders.length} 笔订单</div>`:
      o51?`<div class="merchant-order"><b>订单 ${esc(o51.id)}</b> · ${esc(o51.status)}<br>顾客　${esc(o51.customer)}（206 元）　当前共 ${orders.length} 笔订单<br>发货批次须找仓库核实。</div>`:
      items.length?`<div class="merchant-order">当前共 ${orders.length} 笔订单，未查到 O24051。</div>`:''}</div>`
}
function view(){
  if(S.phase==='office')return office()
  if(S.phase==='desk')return g.Desktop24.view()
  if(S.phase==='end')return A().end()
  return opening()
}
function action(a,v){
  if(a==='talk'){
    R.note=false;R.talk=v;A().greet(v);R.toBottom=true
  }else if(a==='note'){A().cancelAnswer();R.talk=null;R.note=!R.note}
  else if(a==='enter-pc'){
    if(S.phone>=0||R.transition)return true
    g.Cinema24.cross('desk')
    return true
  }else return false
  U.render();return true
}
g.Room24={action,view,idle,shop}
})(globalThis)
