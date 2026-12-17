// 陆工留下的值班手册。供课堂查阅操作流程、核对技术口径、做独立恢复顺序推演与记录换手卡点。
// 推演台与实际 SSMS 备份时间线完全独立，仅用于教学分析，不代表真实 SQL Server 执行记录。
;(function(g){
'use strict'
const U=g.UI24,C=g.X24,P=g.Platform24.lab()
const {S,R,$,$$,esc,btn,opts,icon,tag,role}=U

const DOCS=[
  {id:'procedure',title:'值班流程总览',badge:'第 1–5 幕',keys:'九幕 流程 建库 完整备份 差异备份 压缩 00 01 02'},
  {id:'restore',title:'另库还原与迁移',badge:'第 4 幕',keys:'还原 NORECOVERY RECOVERY 设备 添加 定位备份文件 MOVE 重定位 差异基线 LSN 分离 附加 导入导出 03 04'},
  {id:'point',title:'时间点恢复与日志链',badge:'第 5–7 幕',keys:'事务日志 恢复模式 简单 完整 大容量日志 STOPAT 时间线 尾日志 05 06 07'},
  {id:'security',title:'安全层级与最小权限',badge:'第 8 幕',keys:'登录名 用户 角色 视图 脱敏 授权 回收 REVERT 229 08'},
  {id:'drill',title:'恢复顺序推演台',badge:'独立推演',keys:'时间轴 推演 简单模式 大容量日志 4305 4326 4327 3117 3118 尾日志'},
  {id:'faq',title:'常见错误与排查',badge:'速查表',keys:'229 262 1834 3101 3117 3118 3201 4214 4305 4326 4327 15247 51001 报错'},
  {id:'paper',title:'第一天的两张纸单',badge:'首尾对照',keys:'纸单 仓库 物流 分车发货 合作社 O24051 O24052'},
  {id:'record',title:'换手记录与交接手记',badge:'第 9 幕',keys:'换手 卡点 苏瑾 交接 个人总结 六项归档 导出'}
]

const DRILL_MODELS={
  FULL:'完整恢复模式 (FULL)',
  SIMPLE:'简单恢复模式 (SIMPLE)',
  BULK_LOGGED:'大容量日志恢复模式 (BULK_LOGGED)'
}

const DRILL_SCENES={
  crash_tail:{
    title:'20:10 数据盘故障 · 尾日志备份成功',
    detail:'假设日志盘仍可读，已按 NO_TRUNCATE + NORECOVERY 抢出 20:10 尾日志。目标是尽可能减少数据丢失。',
    goal:{FULL:'20:10',BULK_LOGGED:'20:10',SIMPLE:'17:00'},
    ref:{
      FULL:'F (NORECOVERY) → D2 (NORECOVERY) → L5 (NORECOVERY) → LT (RECOVERY)，可恢复到 20:10。差异②已基于同一完整基线，不必先还原差异①。',
      BULK_LOGGED:'F (NORECOVERY) → D2 (NORECOVERY) → L5 (NORECOVERY) → LT (RECOVERY)，整段前滚至 20:10（本场景无段内 STOPAT 限制）。',
      SIMPLE:'F (NORECOVERY) → D2 (RECOVERY)，只能回到 17:00。简单恢复模式不支持事务日志与尾日志备份。'
    }
  },
  crash_lost:{
    title:'20:10 整盘故障 · 日志盘同时损坏',
    detail:'无法取得 18:00 之后的活动日志（无尾日志可用），只能依靠已安全异盘留存的常规备份。',
    goal:{FULL:'18:00',BULK_LOGGED:'18:00',SIMPLE:'17:00'},
    ref:{
      FULL:'F (NORECOVERY) → D2 (NORECOVERY) → L5 (RECOVERY)，最多恢复到最后一份常规日志末尾 18:00。',
      BULK_LOGGED:'F (NORECOVERY) → D2 (NORECOVERY) → L5 (RECOVERY)，恢复到 18:00。',
      SIMPLE:'F (NORECOVERY) → D2 (RECOVERY)，回到 17:00。'
    }
  },
  drop:{
    title:'19:55 在线误删订单 · 目标 19:54',
    detail:'源库仍在线。纠错场景应保留源库并另库 + MOVE 恢复到 19:54，避免直接覆盖原库。假设已另备 20:10 日志段（含 19:54）。',
    goal:{FULL:'19:54',BULK_LOGGED:'19:54',SIMPLE:'17:00'},
    ref:{
      FULL:'F (NORECOVERY) → D2 (NORECOVERY) → L5 (NORECOVERY，可同时写 STOPAT 19:54) → LT (RECOVERY，STOPAT 19:54)。微软文档允许连续多段日志使用同一 STOPAT。',
      BULK_LOGGED:'F (NORECOVERY) → D2 (NORECOVERY) → L5 (NORECOVERY，可写 STOPAT 19:54) → LT (RECOVERY，STOPAT 19:54)。19:54 所在日志段不含最小日志操作，可正常停在 19:54。',
      SIMPLE:'F (NORECOVERY) → D2 (RECOVERY)，只能退回 17:00，无法使用日志精确停在 19:54。'
    }
  },
  price:{
    title:'15:20 在线误改全店价格 · 目标 15:19',
    detail:'源库仍在线，应另库 + MOVE 恢复。注意：14:15–15:00 期间（L4 日志段内）执行过大容量最小日志导入。',
    goal:{FULL:'15:19',BULK_LOGGED:'14:00',SIMPLE:'12:30'},
    ref:{
      FULL:'F (NORECOVERY) → D1 (NORECOVERY) → L2 (NORECOVERY) → L3 (NORECOVERY) → L4 (RECOVERY，STOPAT 15:19)。完整模式记录全部行变更，可在 L4 段内精准停在 15:19。',
      BULK_LOGGED:'F (NORECOVERY) → D1 (NORECOVERY) → L2 (NORECOVERY) → L3 (RECOVERY)，停在 14:00。因 L4 含最小日志变更，不允许在 L4 段内做时点还原（4327），否则只能整段前滚至 16:00（包含误改价）。',
      SIMPLE:'F (NORECOVERY) → D1 (RECOVERY)，回到 12:30。17:00 的差异②已晚于 15:20 事故，不能选用。'
    }
  }
}

// 推演时间轴上的备份集（完全独立于 SSMS 本轮真实/模拟备份）
const DRILL_SETS=[
  {id:'F', type:'D', label:'08:00 完整备份 (F)',  start:'08:00', end:'08:00', seq:0},
  {id:'L1',type:'L', label:'10:00 日志 1 (L1)',   start:'08:00', end:'10:00', seq:1, after:['F']},
  {id:'D1',type:'I', label:'12:30 差异① (D1)',    start:'08:00', end:'12:30', seq:2},
  {id:'L2',type:'L', label:'13:00 日志 2 (L2)',   start:'12:30', end:'13:00', seq:3, after:['D1','L1']},
  {id:'L3',type:'L', label:'14:00 日志 3 (L3)',   start:'13:00', end:'14:00', seq:4, after:['L2']},
  {id:'L4',type:'L', label:'16:00 日志 4 (L4 · 含14:15批量导入)', start:'14:00', end:'16:00', seq:5, after:['L3'], bulk:true},
  {id:'D2',type:'I', label:'17:00 差异② (D2)',    start:'08:00', end:'17:00', seq:6},
  {id:'L5',type:'L', label:'18:00 日志 5 (L5)',   start:'17:00', end:'18:00', seq:7, after:['D2','L4']},
  {id:'LT',type:'L', label:'20:10 尾日志/新日志 (LT)', start:'18:00', end:'20:10', seq:8, after:['L5'], tail:true}
]
const setById=id=>DRILL_SETS.find(x=>x.id===id)
const STOPAT_OPTS={'':'不指定（前滚至本段末尾）','15:19':'15:19（误改价前 1 分钟）','19:54':'19:54（误删订单前 1 分钟）'}

function fresh(){
  return {model:'FULL',scene:'drop',pick:'F',rec:'NORECOVERY',stopat:'',steps:[],verdict:null,showRef:false}
}

function availableSets(model,scene){
  return DRILL_SETS.filter(s=>{
    if(s.id==='LT'&&scene==='crash_lost')return false
    return true
  })
}

function evaluateDrill(d){
  const steps=d.steps,model=d.model,scene=d.scene,info=DRILL_SCENES[scene]
  const goal=info.goal[model]
  if(!steps.length)return {ok:false,code:'',state:'未开始',msg:'请先按恢复顺序添加备份集，再点“校核推演顺序”。'}
  let online=false,cur=null,usedDiff=false,usedLog=false,reached='08:00',stoppedAt=''
  const notes=[]
  for(let i=0;i<steps.length;i++){
    const st=steps[i],b=setById(st.id),wantRec=st.rec==='RECOVERY',stop=st.stopat||''
    const stepNo=`第 ${i+1} 步（${b.id} / ${st.rec}${stop?' / STOPAT '+stop:''}）`
    if(online){
      return {ok:false,code:'3117',state:'ONLINE（前一步已联机）',
        msg:`${stepNo}失败：消息 3117。数据库已在前一步以 WITH RECOVERY 联机，无法继续前滚后续备份。中途各步必须保持 NORECOVERY，仅最后一步使用 RECOVERY。`}
    }
    if(b.type==='L'&&model==='SIMPLE'){
      return {ok:false,code:'4208',state:cur?'RESTORING':'未建库',
        msg:`${stepNo}失败：简单恢复模式（SIMPLE）不支持事务日志备份与日志还原。`}
    }
    if(b.id==='LT'&&scene==='crash_lost'){
      return {ok:false,code:'3201',state:cur?'RESTORING':'未建库',
        msg:`${stepNo}失败：本场景日志盘同时损坏，无法取得 20:10 尾日志。请改用已留存的常规日志 L5。`}
    }
    if(i===0){
      if(b.type!=='D'){
        return {ok:false,code:'3118',state:'未建库',
          msg:`${stepNo}失败：消息 3118。不能单独还原差异或日志到新库，必须先还原同一恢复链的完整备份基线（F）。`}
      }
      if(stop){
        return {ok:false,code:'4335',state:'未建库',
          msg:`${stepNo}提示：STOPAT 用于事务日志还原，完整备份本身不按分钟截断。请留空 STOPAT。`}
      }
      cur=b;reached=b.end
      if(wantRec)online=true
      continue
    }
    if(b.type==='D'){
      return {ok:false,code:'3117',state:'RESTORING',
        msg:`${stepNo}失败：完整备份仅作为恢复序列起点，不能在已开始的恢复链中途再次插入。`}
    }
    if(b.type==='I'){
      if(usedLog){
        return {ok:false,code:'顺序限定',state:'RESTORING',
          msg:`${stepNo}提示：本练习限定“先还原匹配的差异备份，再接续事务日志”。仅凭时间不能断言实际差异基线失配，但此处请先清掉差异前的日志再还原差异。`}
      }
      if(usedDiff){
        return {ok:false,code:'冗余差异',state:'RESTORING',
          msg:`${stepNo}提示：D1 与 D2 均基于 08:00 同一完整基线。按微软官方文档，差异备份无需逐份累加，直接选用目标时刻前最新的一份即可。`}
      }
      if(stop){
        return {ok:false,code:'4335',state:'RESTORING',
          msg:`${stepNo}提示：差异备份不支持按 STOPAT 截断到分钟。`}
      }
      usedDiff=true;cur=b;reached=b.end
      if(wantRec)online=true
      continue
    }
    // 事务日志 L
    // 检查时间太早 (4326)：该日志结束点 <= 当前已前滚点
    if(b.seq<=cur.seq){
      return {ok:false,code:'4326',state:'RESTORING（4326 失败不会联机）',
        msg:`${stepNo}失败：消息 4326（级别 16）。该日志的终点（${b.end}）早于当前已还原点（${cur.end}），无法应用。注意：即便勾选了 RECOVERY，4326 失败也不会使数据库联机，仍停留在 RESTORING。`}
    }
    // 检查连续性 (4305)：起点必须衔接 cur
    if(!b.after.includes(cur.id)){
      return {ok:false,code:'4305',state:'RESTORING',
        msg:`${stepNo}失败：消息 4305。此日志起点（${b.start}）晚于当前已还原终点（${cur.end}），存在日志链缺口。请先补齐中间日志或改选对应的差异备份。`}
    }
    // 检查 STOPAT
    if(stop){
      if(stop<b.start){
        return {ok:false,code:'4338',state:'RESTORING',
          msg:`${stepNo}失败：目标时刻 ${stop} 早于本段日志起点 ${b.start}，无法回退。`}
      }
      if(stop<b.end){
        // 目标时刻落在本段内部
        if(model==='BULK_LOGGED'&&b.bulk){
          return {ok:false,code:'4327',state:'RESTORING',
            msg:`${stepNo}失败：消息 4327。在大容量日志恢复模式下，${b.id}（14:00–16:00）包含 14:15 最小日志记录变更，不能在段内指定 STOPAT（${stop}）。只能选择只还原至 L3（14:00）联机，或整段前滚至 16:00。`}
        }
        reached=stop;stoppedAt=stop
      }else{
        // stop >= b.end：按微软文档，在连续多段日志上指定相同 STOPAT 是合法的，较早段会继续前滚
        reached=b.end
        notes.push(`${b.id} 使用了相同 STOPAT=${stop}，因未越过目标时刻而正常前滚至 ${b.end}。`)
      }
    }else{
      reached=b.end
    }
    usedLog=true;cur=b
    if(wantRec)online=true
  }
  if(!online){
    return {ok:false,code:'RESTORING',state:'RESTORING（尚未联机）',
      msg:`当前推演已前滚至 ${reached}，但最后一步仍为 NORECOVERY，数据库处于“正在还原（RESTORING）”状态，暂不能查询。请将最后一步设为 RECOVERY 或补充后续日志。`}
  }
  // 检查是否越过误操作事故时刻
  if(scene==='price'&&reached>'15:19'){
    return {ok:false,code:'含误操作',state:'ONLINE（已含事故）',
      msg:`已联机至 ${reached}，但 15:20 的批量误改价已被一并前滚进来！本场景（${DRILL_MODELS[model]}）应恢复到 ${goal}，且纠错时请另库 + MOVE，保留源库现场。`}
  }
  if(scene==='drop'&&reached>'19:54'){
    return {ok:false,code:'含误操作',state:'ONLINE（已含事故）',
      msg:`已联机至 ${reached}，但 19:55 的误删操作已被前滚进来！本场景（${DRILL_MODELS[model]}）应恢复到 ${goal}。`}
  }
  if(reached<goal){
    return {ok:false,code:'可更优',state:'ONLINE（可继续前滚）',
      msg:`序列本身语法合法，已恢复到 ${reached}；但当前模式（${model}）在此场景下最多可恢复到 ${goal}，损失了 ${reached} 至 ${goal} 之间的正常业务。`}
  }
  const extra=scene==='drop'||scene==='price'?'纠错场景建议使用新库名 + MOVE 物理文件，避免 REPLACE 覆盖源库。':'恢复完成后核对订单明细、库存和成交金额。分社结算另核。'
  return {ok:true,code:'通过',state:`ONLINE · 恢复至 ${reached}`,
    msg:`推演顺序正确！在 ${DRILL_MODELS[model]} 下成功恢复到目标时刻 ${reached}。${notes.join(' ')}${extra}`}
}

function scriptBtn(id,label){
  return btn('open-script',icon('file')+esc(label),id,'book-action')
}

function renderProcedure(){
  return `<div class="book-card">
    <h3>研发一组值班流程（对齐四表学生操作手册 XiangNong_Lab）</h3>
    <p class="book-lead">陆工休假，今天按《SQL Server 2019 备份与还原操作手册》（四表版：Product、Customer、Orders、OrderItem）同步实操。学生在中文版 SSMS 实操。教师网页保留本课操作，按右上角标识区分教师机实测和模拟。</p>
    <div class="book-steps">
      <div><b>第 1 幕 · 接班与预测</b><p>读岚姐任务邮件，先全班预测：如果硬盘此刻坏了，只有昨晚备份能救回今天的新订单吗？</p></div>
      <div><b>第 2 幕 · 建库、四表初始化与首次完整备份（手册第 2–3 页）</b><p>在 master 跑 00，确认是获准的空白实例，记下默认备份目录。同名库已存在时停止，改用独立模拟。空白实例 → 右键“数据库”新建 <code>${esc(S.meta.root)}</code>（恢复模式选<b>完整</b>）→ 选原库整页 F5 跑 01（3 订单 / 4 明细 / 155 库存）→ 右键原库“任务 → 备份”保存完整备份（<code>${esc(S.meta.root)}.bak</code>）。</p>
        <div class="book-links">${scriptBtn('00','打开 00-检查环境.sql')}${scriptBtn('01','打开 01-建表与初始化.sql')}</div></div>
      <div><b>第 3 幕 · 李四下单与差异备份（手册第 4 页）</b><p>客服报单 O24051（李四：P1×2 118 元 + P3×1 88 元 = 206 元）。跑 02 后变为 4 订单 / 6 明细 / 152 库存。右键原库 → 任务 → 备份… → 常规 → 差异。选中上次目标，点“删除”，再点“添加 → …”。逐层打开 00 记下的目录，输入 <code>${esc(S.meta.root)}_diff.bak</code>，依次确定文件名和目标，最后确定备份。</p>
        <p>最小化 SSMS，双击“此电脑”，按目录逐层进入。选中两份 .bak，比较名称、大小、修改时间。右键“属性”查看字节数，和备份历史中的备份集大小分别记录。刚才删除的只是目标行，磁盘文件仍在，回收站不变。用任务栏切回 SSMS。</p>
        <div class="book-links">${scriptBtn('02','打开 02-李四下单.sql')}</div></div>
      <div><b>第 4 幕 · 两次另库还原与两库/三库对比（手册第 5–7 页）</b><p>不覆盖原库！先只用完整备份还原到 <code>${esc(S.meta.root)}_Full</code>（RECOVERY）并跑 03 两库对比；再用完整（NORECOVERY）+ 差异（RECOVERY）还原到 <code>${esc(S.meta.root)}_Diff</code>，跑 04 三库对比。</p>
        <div class="book-links">${scriptBtn('03','打开 03-两库对比.sql')}${scriptBtn('04','打开 04-三库对比.sql')}${btn('book-tab','看另库还原细节','restore','book-action')}</div></div>
      <div><b>第 5–7 幕 · 日志链、事故与时间点恢复（手册第 8–12 页）</b><p>先备份日志一（<code>${esc(S.meta.root)}_Log1.trn</code>）→ 跑 05（王五 O24052：185 元，5 订单 / 8 明细 / 148 库存）并抄下本机恢复时间 → 跑 06（全店 1 元事故）→ 备份日志二（<code>${esc(S.meta.root)}_Log2.trn</code>）→ 备份时间线选本机恢复时间另库还原到 <code>${esc(S.meta.root)}_Time</code> → 跑 07 四库对比。</p>
        <div class="book-links">${scriptBtn('05','打开 05-王五下单并记录时间.sql')}${scriptBtn('06','打开 06-仅限练习库模拟误改价.sql')}${scriptBtn('07','打开 07-四库对比.sql')}</div></div>
      <div><b>第 8–9 幕 · 最小权限演示与值班交接</b><p>教师运行 08（脱敏视图、229 拒绝、权限回收与同连接 REVERT），核对业务证据，区分可证实数据与待仓库核实的物流事实，回复交接邮件。</p>
        <div class="book-links">${S.path==='A'?'':scriptBtn('08','打开 08-教师权限管理演示.sql')}${btn('book-tab','看安全层级与矩阵','security','book-action')}</div></div>
    </div>
  </div>
  <div class="book-card">
    <h3>三类备份对照</h3>
    <table class="book-table"><thead><tr><th>备份类型</th><th>包含什么</th><th>基线与依赖</th><th>本课时机与观察点</th></tr></thead><tbody>
      <tr><td><b>完整备份 (D)</b></td><td>整个数据库及足够前滚的日志片段</td><td>独立起点；常规完整建立新差异基线（仅复制不建基线）</td><td>第 2 幕：装下 3 笔初始订单、155 库存</td></tr>
      <tr><td><b>差异备份 (I)</b></td><td>自最近一次常规完整备份以来的全部改动区</td><td>依赖匹配 <code>CheckpointLSN</code> 与 <code>DifferentialBaseGUID</code>；不可单独还原</td><td>第 3 幕：装入李四 O24051（206 元）</td></tr>
      <tr><td><b>事务日志备份 (L)</b></td><td>自上次日志备份以来的连续事务记录</td><td>仅完整 / 大容量日志模式支持；依赖完整基线与连续 LSN</td><td>第 5、7 幕：串起王五 O24052（185 元）与改价前后，支撑 <code>STOPAT</code></td></tr>
    </tbody></table>
  </div>`
}

function renderRestore(){
  return `<div class="book-card">
    <h3>另库还原逐项核对（对齐桌面版中文 SSMS）</h3>
    <ol class="book-ol">
      <li>切回 SSMS，在对象资源管理器右键“数据库”文件夹 → <b>还原数据库…</b>。</li>
      <li>在常规页选“源 → 设备 → …”。打开“选择备份设备”，媒体类型保持“文件”，点“添加”。</li>
      <li>在“定位备份文件”中按刚才的目录树逐级展开，选择 <code>${esc(S.meta.root)}.bak</code>。第一次“确定”回到设备列表，第二次“确定”才显示备份集。这里只核对文件，还没有执行还原。</li>
      <li>核对备份集类型及时间，把“目标 → 数据库”改为 <code>${esc(S.meta.root)}_Full</code>。只还完整，最后选 RECOVERY，跑 03。</li>
      <li>做差异副本时，重新选择同一完整文件，改用 <code>${esc(S.meta.root)}_Diff</code> 和 NORECOVERY。等状态变成“正在还原”后，重新从设备选择 <code>${esc(S.meta.root)}_diff.bak</code>，接到刚才的 _Diff，选 RECOVERY 后跑 04。</li>
      <li><b>文件页（关键防错）：</b>勾选“将所有文件重新定位到文件夹”，拉宽“还原为”列，逐行核对的 <code>.mdf</code> 与 <code>.ldf</code> 路径，确认逻辑名不变而物理文件名已换成新库名，避免 1834 占用冲突。</li>
      <li><b>选项页：</b>
        <ul>
          <li><b>不勾选</b>“覆盖现有数据库 (WITH REPLACE)”；</li>
          <li><b>不勾选</b>“还原前进行结尾日志备份”（本课保持原库在线供对比与复查）；</li>
          <li><b>恢复状态：</b>后面还要接差异或日志时，必须选 <code>RESTORE WITH NORECOVERY</code>（库显示“正在还原…”）；确认是最后一步时才选 <code>RESTORE WITH RECOVERY</code> 使目标库联机。</li>
        </ul>
      </li>
      <li><b>差异基线核对：</b>还原差异前可打开“备份历史记录”，核对差异备份的 <code>DatabaseBackupLSN</code> 与 <code>DifferentialBaseGUID</code> 是否与完整备份的 <code>CheckpointLSN</code> 和 <code>BackupSetGUID</code> 严格一致。</li>
    </ol>
    <div class="book-links">${scriptBtn('03','打开 03-两库对比.sql')}${scriptBtn('04','打开 04-三库对比.sql')}${btn('book-tab','去恢复顺序推演台','drill','book-action')}</div>
  </div>
  <div class="book-card">
    <h3>迁移与拷贝方式对照（为什么导入导出不能替代整库恢复）</h3>
    <table class="book-table"><thead><tr><th>方式</th><th>适用场景</th><th>局限与风险</th></tr></thead><tbody>
      <tr><td><b>备份与还原</b></td><td>生产容灾、跨机迁移、另库演练、按时间点恢复（完整+差异+日志）</td><td>须核对服务账户路径、恢复模式与物理文件重定位</td></tr>
      <tr><td><b>分离与附加</b></td><td>获准停机下整库移动数据/日志文件（仅对获准独立副本操作）</td><td>分离期间库离线不可访问；无法做时间点回滚，无日志链保护</td></tr>
      <tr><td><b>导入 / 导出部分数据</b></td><td>交换单张报表或迁移个别表行</td><td><b>无法替代整库恢复</b>：通常丢失约束、触发器、视图、权限、事务一致性与时间点状态</td></tr>
    </tbody></table>
  </div>`
}

function renderPoint(){
  return `<div class="book-card">
    <h3>三种恢复模式与日志链规则</h3>
    <table class="book-table"><thead><tr><th>恢复模式</th><th>是否支持日志备份</th><th>能恢复到哪</th><th>典型注意事项</th></tr></thead><tbody>
      <tr><td><b>简单 (SIMPLE)</b></td><td>不支持</td><td>最近一次完整或差异备份时点</td><td>日志空间自动回收，无法按分钟做 <code>STOPAT</code></td></tr>
      <tr><td><b>完整 (FULL)</b></td><td>支持（本课使用）</td><td>备份链覆盖的目标时刻（本课取提交后、误操作前）</td><td>必须先有常规完整备份才能做日志备份（否则 4214）；按计划备日志防胀满</td></tr>
      <tr><td><b>大容量日志 (BULK_LOGGED)</b></td><td>支持</td><td>可恢复到日志末尾；无最小日志变更的段可段内停</td><td>若某段日志包含大容量最小日志变更，<b>不能在该段内做时点恢复（4327）</b></td></tr>
    </tbody></table>
  </div>
  <div class="book-card">
    <h3>第 5–7 幕时间点恢复一步一做</h3>
    <ol class="book-ol">
      <li><b>第 1 次事务日志备份：</b>右键原库 → 任务 → 备份 → 备份类型选“事务日志” → 删除旧目标行 → 添加 → … → 选目录并填写 <code>${esc(S.meta.root)}_Log1.trn</code> → 逐层确定。介质选项中保留“截断事务日志”，不用尾日志。</li>
      <li><b>执行 05 并记录本机时间：</b>选原库整页按 F5。王五订单 O24052（P2×3 117 元 + P4×1 68 元 = 185 元）提交后，脚本自动等 2 秒返回本机服务器时间。<b>每人必须抄自己的时间，严禁抄屏幕或他人截图。</b>
        ${S.meta.safe?`<div class="book-highlight">本轮已记录 05 正常时间：<b>${esc(S.meta.safe)}</b>${S.meta.before?'　｜　06 事故后记录：<b>'+esc(S.meta.before)+'</b>':''}</div>`:''}</li>
      <li><b>执行 06（教师发令后）：</b>仅在本练习原库把 4 种商品售价改为 1 元，保留事故原库，不回滚、不覆盖。</li>
      <li><b>第 2 次事务日志备份：</b>原库按同样步骤另存为 <code>${esc(S.meta.root)}_Log2.trn</code>。不选尾日志，保持原库在线。回到“此电脑”刷新，核对两份 .bak 与两份 .trn。</li>
      <li><b>按时间线另库还原。</b> 右键“数据库” → 还原数据库… → 源选“数据库”，选择本轮原库，核对完整、差异和两段连续日志。如果日志一与差异备份的结束 LSN 相同，按系统推荐从日志二接续，保留日志一文件。→ 目标库填 <code>${esc(S.meta.root)}_Time</code> → 点“时间线…” → 选“特定日期和时间” → 输入第 2 步本机时间 → “文件”页确认两个文件重定位 → “选项”页取消结尾日志、选 <code>RECOVERY</code> → 确定。执行 07，比对原价、两笔订单、成交额与库存。</li>
      <li><b>连续多段日志与 STOPAT：</b>按微软官方文档，同一恢复链上每份 <code>RESTORE LOG</code> 都可携带相同的 <code>STOPAT</code>；未到达目标时间的较早日志会正常前滚，由覆盖目标时刻的日志停在指定秒。</li>
    </ol>
    <div class="book-links">${scriptBtn('05','打开 05-王五下单并记录时间.sql')}${scriptBtn('06','打开 06-仅限练习库模拟误改价.sql')}${scriptBtn('07','打开 07-四库对比.sql')}</div>
  </div>`
}

function renderSecurity(){
  const db=C.dbAt(S.meta,S.meta.root)
  const hasAuth=!!S.book['08']
  return `<div class="book-card">
    <h3>安全两级主体与最小权限原则</h3>
    <div class="book-two">
      <div class="mini-panel"><b>服务器级：登录名（Login）</b><p>决定“能不能连进 SQL Server 实例”。例如 Windows 身份验证登录名。<code>sysadmin</code>、<code>dbcreator</code> 是服务器角色。本课不改动机房服务器登录名。</p></div>
      <div class="mini-panel"><b>数据库级：用户与角色（User / Role）</b><p>决定“进库后能看/改哪些对象”。本课在练习库内用 <code>WITHOUT LOGIN</code> 练习用户 + 自定义角色 <code>kefu_role</code> 与 <code>db_datareader</code> 对照。</p></div>
    </div>
    <table class="book-table"><thead><tr><th>练习身份</th><th>所属角色</th><th>配送视图 vw_DeliveryLookup</th><th>顾客底表 Customer</th><th>改订单 / 删明细</th><th>教学要点</th></tr></thead><tbody>
      <tr><td><b>xn_kefu</b>（回收前）</td><td>kefu_role</td><td class="ok-cell">允许（仅单号/状态/城市/脱敏电话）</td><td class="deny-cell">拒绝 (229)</td><td class="deny-cell">拒绝 (229)</td><td>同属 dbo 的所有权链允许只授视图 SELECT</td></tr>
      <tr><td><b>xn_audit</b>（只读对账）</td><td>db_datareader</td><td class="ok-cell">允许</td><td class="ok-cell">允许（读全部 3 行）</td><td class="deny-cell">拒绝 (229)</td><td>整库可读 ≠ 最小权限；仍不能删除或修改</td></tr>
      <tr><td><b>xn_kefu</b>（REVOKE 后）</td><td>kefu_role</td><td class="deny-cell">拒绝 (229)</td><td class="deny-cell">拒绝 (229)</td><td class="deny-cell">拒绝 (229)</td><td>必须用同一身份验证回收前后，并同连接 <code>REVERT</code> 回 dbo</td></tr>
    </tbody></table>
    <p class="book-note">${hasAuth?'本轮已核对 08 权限演示：'+esc(S.book['08'].note):db?.round?'当前练习库已就绪，第 8 幕可由教师运行 08 脚本并在对象树“安全性”查看用户与角色。':'请先完成建库、初始化和李四下单（02），再演示 08 权限管理。'}</p>
    <div class="book-links">${S.path==='A'?'':scriptBtn('08','打开 08-教师权限管理演示.sql')}</div>
  </div>`
}

function renderDrill(){
  const d=S.drill,info=DRILL_SCENES[d.scene],avail=availableSets(d.model,d.scene)
  const v=d.verdict
  const pickOpts=Object.fromEntries(avail.map(x=>[x.id,x.label]))
  if(!Object.hasOwn(pickOpts,d.pick))d.pick=avail[0].id
  const curPick=setById(d.pick)
  return `<div class="book-card">
    <div class="drill-head">
      <div><h3>独立恢复顺序推演台</h3><p class="book-note">教学推演练习（与实际 SSMS 备份时间线分开）。本练习限定先还原匹配的差异备份，再接续连续事务日志。</p></div>
      <span class="source sim">教学模拟 · 独立推演</span>
    </div>
    <div class="drill-controls">
      <label><span>恢复模式</span><select data-drill="model" aria-label="推演恢复模式">${opts(DRILL_MODELS,d.model)}</select></label>
      <label><span>故障场景</span><select data-drill="scene" aria-label="推演故障场景">${opts(Object.fromEntries(Object.entries(DRILL_SCENES).map(([k,val])=>[k,val.title])),d.scene)}</select></label>
    </div>
    <div class="drill-scenario"><b>场景说明：</b>${esc(info.detail)}</div>
    <div class="drill-timeline" aria-label="推演备份时间轴">
      ${DRILL_SETS.map(s=>{
        const off=s.type==='L'&&d.model==='SIMPLE'||s.id==='LT'&&d.scene==='crash_lost'
        const used=d.steps.some(x=>x.id===s.id)
        return `<span class="tl-chip tl-${s.type} ${off?'off':''} ${used?'used':''}" title="${esc(s.label)}"><b>${s.id}</b><small>${s.end}</small>${s.bulk?'<em>大容量</em>':''}</span>`
      }).join('')}
    </div>
    <div class="drill-builder">
      <label><span>选择备份集</span><select data-drill="pick" aria-label="选择推演备份集">${opts(pickOpts,d.pick)}</select></label>
      <label><span>恢复状态</span><select data-drill="rec" aria-label="推演恢复状态">${opts({NORECOVERY:'NORECOVERY（继续接续）',RECOVERY:'RECOVERY（联机完成）'},d.rec)}</select></label>
      <label><span>STOPAT</span><select data-drill="stopat" aria-label="推演 STOPAT" ${curPick?.type==='L'?'':'disabled'}>${opts(STOPAT_OPTS,curPick?.type==='L'?d.stopat:'')}</select></label>
      ${btn('drill-add','＋ 加入步骤','','green')}
    </div>
    <div class="drill-steps">
      ${d.steps.length?d.steps.map((st,i)=>`<div class="drill-step"><b>${i+1}.</b><span>${esc(setById(st.id)?.label||st.id)}</span>
        <code>${esc(st.rec)}</code>${st.stopat?`<code class="stopat">STOPAT ${esc(st.stopat)}</code>`:''}
        ${btn('drill-del','移除',i,'step-rm')}</div>`).join(''):'<p class="blank">尚未添加步骤。从上方选完整备份基线开始组装恢复序列。</p>'}
    </div>
    <div class="drill-actions">
      ${btn('drill-check','校核推演顺序','','green')}
      ${btn('drill-clear','清空重排')}
      <span class="spacer"></span>
      ${btn('drill-ref',d.showRef?'收起参考说明':'查看本场景参考说明')}
    </div>
    ${v?`<div class="drill-verdict ${v.ok?'ok':'fail'}" role="status"><b>${esc(v.code)}　·　${esc(v.state)}</b><p>${esc(v.msg)}</p></div>`:''}
    ${d.showRef?`<div class="drill-ref"><b>参考口径（${esc(DRILL_MODELS[d.model])} · 最优恢复点 ${esc(info.goal[d.model])}）：</b><p>${esc(info.ref[d.model])}</p></div>`:''}
  </div>`
}

function renderFaq(){
  const codes=[
    ['229','级别 14','对象权限被拒绝','正常安全拦截。核对执行身份、所属角色、显式 GRANT/REVOKE 及同连接 REVERT。'],
    ['262','级别 16','数据库级操作权限被拒绝','例如无权 CREATE DATABASE 或 CREATE VIEW。联系教师或切换真实数据库演示/独立教学模拟。'],
    ['1834','级别 16','物理文件正被其他数据库使用','另库还原未修改“文件”页的物理文件名。勾重定位或改为新库名对应的 .mdf/.ldf。'],
    ['3101','级别 16','无法获得数据库独占访问权','试图覆盖或还原到正在被使用的库。本课请始终另库还原，不覆盖原库。'],
    ['3117','级别 16','日志或差异备份无法还原，没有文件可前滚','前一步提前选了 RECOVERY 已联机。需重新从完整基线起用 NORECOVERY 接续。'],
    ['3118','级别 16','数据库不存在，无法用所选备份新建','试图单独还原差异或日志到新库。必须先还原匹配基线的完整备份。'],
    ['3201','级别 16','无法打开备份设备','须结合末尾操作系统错误码判断：可能是路径不存在、文件名拼错、被占用或 SQL Server 服务账户无读写权限，不能一概认定无权限。'],
    ['4214','级别 16','无法执行日志备份，因为当前没有数据库备份','完整模式下新建库后必须先做一次常规完整备份，才会真正激活日志链。'],
    ['4305','级别 16','此备份集中的日志始于 LSN 太晚','中间漏了一段事务日志（或跳过了必要基线），存在日志链缺口。'],
    ['4326','级别 16','此备份集中的日志终止于 LSN 太早','该日志早于已还原的差异/日志终点。注意：4326 失败不会使库联机，仍留在 RESTORING。'],
    ['4327','级别 16','日志含大容量最小日志更改，不能段内停','大容量日志模式下不能在该段内做 STOPAT，只能退回前一段末尾或整段前滚。'],
    ['15247','级别 16','用户无权执行此服务器级操作','常见于无权查看/管理服务器登录名。本课只演示数据库内用户与角色。'],
    ['51000–51106','本课保护','脚本防错与安全边界拦截','如选错 master、重复跑 02/05/06、漏跑前一步、企图覆盖已有物理文件等，按报错提示核对即可。']
  ]
  return `<div class="book-card">
    <h3>SQL Server 常见错误码与现场排查</h3>
    <p class="book-note">对照微软 SQL Server 2019 (15.x) 官方错误目录整理。机房遇错先读消息编号和行号，再对号排查。</p>
    <table class="book-table"><thead><tr><th>编号</th><th>级别</th><th>含义</th><th>课堂排查动作</th></tr></thead><tbody>
      ${codes.map(([c,lv,m,act])=>`<tr><td><code>${c}</code></td><td>${lv}</td><td><b>${m}</b></td><td>${act}</td></tr>`).join('')}
    </tbody></table>
  </div>`
}

function renderPaper(){
  return `<div class="book-card">
    <h3>从第一天的两张纸单到今天的四张表</h3>
    <div class="book-two">
      <div class="paper-sheet"><h4>纸单 A · 合作社发货条（入职日）</h4>
        <p>客户：陈老师<br>商品：黔阳冰糖橙 5 箱<br>备注：已备货，待结算（无订单号、无联系电话、无分社单价记录）</p></div>
      <div class="paper-sheet"><h4>纸单 B · 仓库出库条（入职日）</h4>
        <p>客户：陈老师<br>实发：3 箱<br>手写批注：“本车已发完”（无车次号、无第二车签收凭据）</p></div>
    </div>
    <div class="book-highlight">
      <b>今天能证明什么？</b>按订单号把顾客、商品、订单和订单明细连起来，核对 <code>O24051</code>（李四 206 元）与 <code>O24052</code>（王五 185 元）的成交单价、数量和总金额。另查商品表，比较各库的库存和当前售价。<br>
      <b>今天不能独自证明什么？</b>四表没有分社结算流水、分车发运和签收凭据。“剩下两箱是不是下一车发出”必须明确交给<b>仓库</b>用出库单与签收单核实，不能靠数据库硬猜。
    </div>
  </div>`
}

function renderRecord(){
  const list=P.checklist(S)
  return `<div class="book-card">
    <div class="drill-head">
      <div><h3>换手验收清单与交接手记</h3><p class="book-note">苏师姐规则：接手同事照手册在独立环境操作，原作者只能在旁边看，记下第一处卡点并补进手册。</p></div>
      ${tag()}
    </div>
    <table class="book-table"><thead><tr><th>核对项</th><th>状态</th><th>本轮证据</th></tr></thead><tbody>
      ${list.map(x=>`<tr><td><b>${esc(x.title)}</b></td><td>${esc(x.status)}</td><td>${esc(x.proof||(x.id==='ship'?'需另向仓库核实发货车次与签收单。':'尚未完成完整回查。'))}</td></tr>`).join('')}
    </tbody></table>
    <div class="note-fields">
      <label><span>接手人卡住的第一步（换手观察）</span><textarea rows="2" maxlength="240" data-notes="stuck" placeholder="例如：另库还原忘记勾选“重定位文件”，报 1834 冲突">${esc(S.notes.stuck||'')}</textarea></label>
      <label><span>手册补充说明（怎么改能让下一位一次走通）</span><textarea rows="2" maxlength="240" data-notes="fix" placeholder="例如：在步骤 3 加粗提示逐行核对 .mdf/.ldf 新路径">${esc(S.notes.fix||'')}</textarea></label>
      <label><span>实习生个人总结（会带入终幕文件，勿填真实姓名或成绩）</span><textarea rows="2" maxlength="240" data-notes="reflection" placeholder="例如：备份不是点完确定就稳，另库还原并核对业务账才算可用。">${esc(S.notes.reflection||'')}</textarea></label>
    </div>
    <div class="book-links">
      ${S.step===9?btn('compose','去回复交接邮件','','green'):''}
      ${btn('export','导出本轮交接记录 (.txt)','','book-action')}
    </div>
  </div>`
}

function view(){
  const cur=DOCS.some(x=>x.id===S.doc)?S.doc:'procedure'
  const q=(R.bookSearch||'').trim()
  const body=({procedure:renderProcedure,restore:renderRestore,point:renderPoint,security:renderSecurity,
    drill:renderDrill,faq:renderFaq,paper:renderPaper,record:renderRecord})[cur]()
  return `<div class="book">
    <aside>
      <div class="book-brand"><b>研发一组 · 值班手册</b><small>工单 10 · 陆工留</small></div>
      <div class="find"><input type="search" id="searchBook" value="${esc(q)}" placeholder="搜步骤、术语或错误码"></div>
      <nav aria-label="手册目录">
        ${DOCS.map(d=>{
          const hide=q&&!(d.title+d.badge+d.keys).toLowerCase().includes(q.toLowerCase())
          return btn('book-tab',`<span>${esc(d.title)}</span><small>${esc(d.badge)}</small>`,d.id,'book-tab '+(cur===d.id?'active':''),hide?'hidden':'')
        }).join('')}
      </nav>
    </aside>
    <section class="book-body" data-scroll="book-${cur}">${body}</section>
  </div>`
}

function search(value){
  R.bookSearch=value
  const q=value.trim().toLowerCase()
  for(const el of $$('.book-tab')){
    const d=DOCS.find(x=>x.id===el.dataset.v)
    el.hidden=!!(q&&d&&!(d.title+d.badge+d.keys).toLowerCase().includes(q))
  }
}

function change(el){
  const k=el.dataset.drill
  if(!k)return
  S.drill[k]=el.value
  if(k==='model'||k==='scene'){
    S.drill.steps=[]
    S.drill.verdict=null
    S.drill.showRef=false
    S.drill.stopat=''
    const avail=availableSets(S.drill.model,S.drill.scene)
    if(!avail.some(x=>x.id===S.drill.pick))S.drill.pick=avail[0].id
  }
  if(k==='pick'&&setById(el.value)?.type!=='L')S.drill.stopat=''
  U.render()
}

function action(a,v){
  if(a==='book-tab'){S.doc=v;U.render();return true}
  if(a==='drill-add'){
    if(S.drill.steps.length>=12)return true
    const b=setById(S.drill.pick)
    S.drill.steps.push({id:S.drill.pick,rec:S.drill.rec,stopat:b?.type==='L'?S.drill.stopat:''})
    S.drill.verdict=null
    U.render();return true
  }
  if(a==='drill-del'){
    S.drill.steps.splice(Number(v),1)
    S.drill.verdict=null
    U.render();return true
  }
  if(a==='drill-clear'){
    S.drill.steps=[];S.drill.verdict=null
    U.render();return true
  }
  if(a==='drill-check'){
    S.drill.verdict=evaluateDrill(S.drill)
    U.render();return true
  }
  if(a==='drill-ref'){
    S.drill.showRef=!S.drill.showRef
    U.render();return true
  }
  return false
}

g.Book24={fresh,view,action,change,search,evaluateDrill}
})(globalThis)
