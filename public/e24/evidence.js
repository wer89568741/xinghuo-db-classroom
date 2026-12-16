// 四表操作手册业务证据核对：只有完整查询结果才能记为交接证据；严格区分本轮新建、只读历史库与模拟环境。
;(function(g){
'use strict'
const C=g.X24
const {assert,objects,listing,dbAt}=C
const num=x=>x!==null&&x!==''&&Number.isFinite(Number(x))?Number(x):NaN
const values=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>typeof b[i]==='number'?num(x)===b[i]:x===b[i])
const stocks=[[40,60,20,35],[38,60,19,35],[38,57,19,34]]
const totals=[[3,4,155],[4,6,152],[5,8,148]]

function verifyCompare(sets,m,n){
  const stages=n===2?[1,0]:n===3?[1,0,1]:[2,0,1,2]
  const names=C.suffixes.slice(0,n).map(s=>m.root+s)
  const s1=objects(sets[0]),s2=objects(sets[1]),s3=objects(sets[2])
  assert(s1.length===n&&s2.length===n&&s3.length===4,'对比结果表行数不完整。')
  const summary=[]
  for(let i=0;i<n;i++){
    const name=names[i],st=stages[i]
    const r1=s1.find(r=>r.数据库===name),r2=s2.find(r=>r.数据库===name)
    assert(r1&&values([r1.订单数量,r1.明细数量,r1.库存总数],totals[st]),name+' 订单/明细/库存不符。')
    assert(r2&&num(r2.李四订单)===(st>=1?1:0)&&num(r2.王五订单)===(st===2?1:0),name+' 李四/王五订单标志不符。')
    summary.push(`${name} / ${r1.订单数量}单 / ${r1.明细数量}明细 / 库存${r1.库存总数}`)
  }
  // 核对逐商品售价与库存
  for(let j=0;j<4;j++){
    const [pid,,origPrice]=C.products[j]
    const row=s3.find(r=>r.ProductID===pid)
    assert(row,'缺少商品 '+pid)
    assert(num(row.原库售价)===(n===4?1:origPrice)&&num(row.原库库存)===stocks[stages[0]][j],'原库商品 '+pid+' 价格或库存不符。')
    assert(num(row.完整售价)===origPrice&&num(row.完整库存)===stocks[0][j],'_Full 商品 '+pid+' 价格或库存不符。')
    if(n>=3)assert(num(row.完整加差异售价)===origPrice&&num(row.完整加差异库存)===stocks[1][j],'_Diff 商品 '+pid+' 价格或库存不符。')
    if(n>=4)assert(num(row.时间点售价)===origPrice&&num(row.时间点库存)===stocks[2][j],'_Time 商品 '+pid+' 价格或库存不符。')
  }
  if(n===3){
    const tot=objects(sets[4])
    const det=objects(sets[3])
    assert(det.length===2&&det.every(x=>x.订单编号==='O24051')&&det.reduce((a,x)=>a+num(x.商品金额),0)===206,'缺少李四订单的两条成交明细。')
    assert(tot.length===1&&tot[0].订单编号==='O24051'&&num(tot[0].订单总金额)===206,'_Diff 中 O24051 总金额应为 206。')
  }
  if(n===4){
    const det=objects(sets[3]),tot=objects(sets[4])
    assert(det.length===2&&det.every(x=>x.订单编号==='O24052')&&det.reduce((a,x)=>a+num(x.商品金额),0)===185&&tot.length===1&&tot[0].订单编号==='O24052'&&num(tot[0].订单总金额)===185,'_Time 中 O24052 应为 2 条明细合计 185 元。')
  }
  return {
    summary,
    amounts:n===4?'王五 O24052（185 元）':n===3?'李四 O24051（206 元）':'',
    note:n===2?'两库对比通过：原库 4/6/152（含李四），_Full 3/4/155（不含李四）。':
      n===3?'三库对比通过：_Full 3/4/155，_Diff 4/6/152 找回李四 206 元订单。':
      '四库对比通过：原库全 1 元，_Time 5/8/148 保留王五 185 元订单且 4 种商品原价恢复正常。'
  }
}

function rights(sets){
  const allowed=listing(sets,'脱敏电话'),log=listing(sets,'原始反馈'),end=listing(sets,'还原后身份'),auditor=listing(sets,'Phone')
  assert(allowed.length===1&&allowed[0].执行身份==='xn_kefu'&&allowed[0].订单号==='O24051'&&allowed[0].脱敏电话==='000****0002','客服脱敏视图证据缺失。')
  assert(auditor.length===3&&auditor.every(x=>x.执行身份==='xn_audit'),'需对照第二个练习身份 xn_audit。')
  const expected=['查配送视图','查顾客表','试改订单','查顾客表','试删明细','回收后查配送视图']
  assert(log.length===6&&log.every((x,i)=>x.执行身份===(i===3||i===4?'xn_audit':'xn_kefu')&&num(x.序号)===i+1&&
    x.操作===expected[i]&&num(x.消息编号)===[0,229,229,0,229,229][i]&&x.原始反馈),'六项权限核对不完整或与预期不符。')
  const last=end[0]
  assert(end.length===1&&last.原身份==='dbo'&&last.还原后身份===last.原身份&&num(last.未结事务)===0&&num(last.客服成员)===1&&
    num(last.对账成员)===1&&num(last.回收后授权数)===0,'未确认同连接 REVERT 或权限回收。')
  return {
    note:'xn_kefu 只读脱敏视图，查底表与改订单均 229；xn_audit 可读顾客表，删明细 229；回收后 xn_kefu 查视图 229，REVERT 回 dbo。',
    summary:log.map(r=>r.执行身份+' / '+r.操作+' / '+r.消息编号)
  }
}

function one(id,sets,m){
  if(id==='03')return verifyCompare(sets,m,2)
  if(id==='04')return verifyCompare(sets,m,3)
  if(id==='07')return verifyCompare(sets,m,4)
  if(id==='08')return rights(sets)
  if(id==='01'||id==='02'||id==='05'){
    const st=id==='01'?0:id==='02'?1:2
    const rows=listing(sets,'库存总数')
    assert(rows.length===1&&values([rows[0].订单数量,rows[0].明细数量,rows[0].库存总数],totals[st]),'原库订单/明细/库存汇总不符。')
    const pRows=listing(sets,'ProductName')
    assert(pRows.length===4&&C.products.every(([pid,,price],j)=>{
      const r=pRows.find(x=>x.ProductID===pid)
      return r&&num(r.Price)===price&&num(r.Stock)===stocks[st][j]
    }),'四种商品单价或库存不符。')
    if(id==='05'){
      const t=listing(sets,'请记住这个恢复时间')[0]?.请记住这个恢复时间
      assert(t&&/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(t),'未取到 05 服务器恢复时间。')
      return {note:`5 单 / 8 明细 / 库存 148，已记录恢复时间 ${t}`}
    }
    return {note:`${totals[st][0]} 单 / ${totals[st][1]} 明细 / 库存 ${totals[st][2]}`}
  }
  if(id==='06'){
    const pRows=listing(sets,'ProductName')
    assert(pRows.length===4&&pRows.every(r=>num(r.Price)===1),'未检测到四商品全部改为 1.00 元。')
    return {note:'原库四商品售价均已变为 1.00 元，保留事故现场。'}
  }
  return null
}

function capture(state,req,res) {
  const book=state.book
  const workspace=state.meta.context?.workspace
  const id=req.op==='exec'?(res.id||req.script):req.op
  const key=['01','02','03','04','05','06','07','08'].includes(id)?id:null
  // 已成功的 01、02、05、06 修改不能靠重复执行重建，保留第一次提交的证据。
  // 失败须先回查，不能以旧结果直接签收。可重做的核对项以最近一次为准。
  if(key&&['03','04','07','08'].includes(key))delete book[key]
  if(req.op==='restore'&&res.error) {
    delete book['07']
    if(req.target===state.meta.root+'_Full')delete book['03']
    if(req.target===state.meta.root+'_Diff')delete book['04']
  }
  let receipt
  let readOnlyVerified=false
  if(!res.error&&key){
    try{
      const proof=one(key,res.results,res.meta)
      if(proof){
        const source=dbAt(res.meta,res.meta.root)
        const count=({'03':2,'04':3,'07':4})[key]||1
        const allOwnedCurrent=workspace&&source?.owned===true&&source?.round&&
          state.meta.context.round===state.sid&&res.meta.context?.workspace===workspace&&
          res.meta.context.round===state.sid&&
          C.suffixes.slice(0,count).every(suffix=>{
            const db=dbAt(res.meta,res.meta.root+suffix)
            return db?.owned===true&&db.state==='ONLINE'&&db.round===source.round
          })
        if(allOwnedCurrent){
          receipt={
            ...proof,mode:state.path,run:state.sid,workspace,at:C.clock(),
            round:source.round,dbGuid:source.dbGuid,rootDb:res.meta.root,
            isCurrentRound:true,simulated:state.path==='C',mockFixture:!!res.meta.mockFixture
          }
          book[key]=receipt
        }else if(['03','04','07'].includes(key)&&C.suffixes.slice(0,count).every(s=>{const db=dbAt(res.meta,res.meta.root+s);return C.isReadVerified(db)&&(db.isProtectedLegacy||db.ownership==='protected_five'||db.ownership==='legacy_verified_lab')})){
          // 已有受保护/只读四表库允许核对结果并诚实标注，但不计入本轮新建实操回执，也不标为异常失败。
          readOnlyVerified=true
          res.readOnlyNotice='已有实验库只读核对通过（'+res.meta.root+'），不计入本轮新建实操回执。'
        }else{
          assert(false,'仅供只读核对。包含其他轮次的库，不能作为本轮回执。')
        }
      }
    }catch(e){res.mismatch=e.message}
  }
  if(res.error||res.mismatch)state.reviewDue=true
  else if(receipt)state.reviewDue=false
  if(res.error||res.mismatch||key||['backup','restore','create','model'].includes(req.op)){
    state.signed=null;state.deferred=null
  }
  const entry={
    at:C.clock(),
    mode:state.path==='C'?'C(模拟)':res.meta?.mockFixture?'夹具验证':state.path,
    action:id||'查询',
    db:req.target||req.db,
    outcome:res.error?'失败':res.mismatch?'待查':readOnlyVerified?'只读核对':'已执行',
    note:res.error?res.messages.filter(x=>x.kind==='error').map(x=>[x.number,x.text].filter(Boolean).join(' ')).join(' / '):
      res.mismatch||res.readOnlyNotice||receipt?.note||req.file||''
  }
  state.trace=[...state.trace.slice(-99),entry]
  return receipt
}

function receipt(s,k){
  const m=s.meta,source=dbAt(m,m.root),r=s.book[k]
  return r?.run===s.sid&&source?.owned===true&&source.round&&r.round===source.round&&r.mode===s.path&&
    (!r.rootDb||r.rootDb===m.root)&&
    r.workspace&&r.workspace===m.context?.workspace&&m.context.round===s.sid&&r.dbGuid===source.dbGuid?r:null
}
function checklist(s){
  const m=s.meta,get=k=>receipt(s,k)
  const two=get('03'),three=get('04'),four=get('07'),auth=get('08')
  const restored=suffix=>{const d=dbAt(m,m.root+suffix);return d?.owned&&d.state==='ONLINE'}
  const timeline=dbAt(m,m.root+'_Time')?.applied?.map(id=>C.backupAt(m,id)?.type).join('')
  const verifiedLabel=s.path==='C'?'教学模拟':m.mockFixture?'离线夹具验证（非真实 SQL Server）':'SQL Server 实测 · '+m.root
  return [
    ['copies','完整与差异副本',two&&three&&restored('_Full')&&restored('_Diff')?two.note+' '+three.note:null],
    ['li','李四 O24051（206 元）',three?.amounts],
    ['inventory','逐商品库存与原价',four?.note],
    ['time','王五 O24052（185 元）与时间点还原',four&&m.safe&&get('05')&&get('06')&&restored('_Time')&&/^DIL{2,}$/.test(timeline)&&('按 '+m.safe+' 还原。'+four.amounts)],
    ['access','客服最小权限与回收',auth?.note],
    ...(s.reviewDue?[['check','上次执行异常，请回查',null]]:[]),
    ['ship','是否分车发货',null]
  ].map(([id,title,proof])=>({id,title,proof,status:proof?verifiedLabel:id==='ship'?'待仓库核实':'未验'}))
}
g.Proof24={verifyCompare,rights,one,capture,checklist,receipt}
})(globalThis)
