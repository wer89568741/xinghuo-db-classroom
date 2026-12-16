// 教学模拟引擎集成测试。无网络、无浏览器服务、无数据库驱动。
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
for(const mod of ['course','lab-bundle','core','simulation','evidence','story-ag13','chapters']){
  await import('../../../../public/e24/'+mod+'.js')
}
const {Chapters24:A,Sim24:E,Proof24:P,X24:C,LAB24:files}=globalThis
const root='XiangNong_Lab',prices=[59,39,88,68]
function fresh(hero='chen',base=root){
  const sid=crypto.randomUUID()
  return {sid,experimentId:sid,hero,path:'C',meta:E.newSim(sid,base),sql:{expand:{}},book:{},trace:[]}
}
const build=(step,id)=>A.build(fresh(),step,id)
const db=(s,suffix='')=>C.dbAt(s.meta,root+suffix)
function stat(d){
  return [d.data.Orders.length,d.data.OrderItem.length,d.data.Product.reduce((sum,p)=>sum+p[3],0)]
}
function amount(d,order){
  return d.data.OrderItem.filter(it=>it[0]===order).reduce((sum,it)=>sum+it[2]*it[3],0)
}
function check(s,n){
  const m=s.meta
  assert(A.validateMeta(m))
  assert.equal(s.step,n)
  assert.equal(m.databases.length,[0,0,0,1,1,3,3,3,4,4][n])
  assert.equal(m.history.map(h=>h.type).join(''),['','','','D','DI','DI','DIL','DIL','DILL','DILL'][n])
  assert.equal(s.incident,n>=7)
  assert.equal(s.messages.group?.length||0,n>=7?4:0)
  assert(!Object.values(s.messages).flat().some(msg=>msg.id==='lu'))
  assert(!s.signed)
  assert.equal(m.disk.length,m.history.length)
  assert.deepEqual(E.fsList(m).files.map(e=>e.file),E.backupHistory(m,root).history.map(h=>h.file))
  if(n<=2){
    assert(!m.checked)
    assert(!m.safe)
    return
  }
  assert(E.inspect(m,m.disk.map(e=>e.file)).chainValid)
  assert.equal(db(s).model,'FULL')
  assert.equal(db(s).round,'StudentLab_v1')
  assert.equal(s.sql.db,root)
  assert.deepEqual(db(s).tables,['Product','Customer','Orders','OrderItem'])
  assert.deepEqual(db(s).constraints.OrderItem.primary,['OrderID','ProductID'])
  assert.deepEqual(stat(db(s)),n<4?[3,4,155]:n<6?[4,6,152]:[5,8,148])
  assert.deepEqual(db(s).data.Product.map(p=>p[2]),n>=7?[1,1,1,1]:prices)
  if(n>=4){
    assert(C.sameBase(...m.history))
    assert.equal(amount(db(s),'O24051'),206)
  }
  if(n>=5){
    assert.deepEqual(stat(db(s,'_Full')),[3,4,155])
    assert.deepEqual(stat(db(s,'_Diff')),[4,6,152])
    assert.equal(amount(db(s,'_Diff'),'O24051'),206)
    assert(P.receipt(s,'04'))
  }
  if(n>=6){
    assert.equal(amount(db(s),'O24052'),185)
    const wang=db(s).data.Orders.at(-1)[2]
    assert(m.history.at(2).finish<wang&&wang<m.safe)
    assert(P.receipt(s,'05'))
    if(n===6){
      assert.equal(s.nextScript,'06')
      assert(!m.before)
      assert(!P.receipt(s,'06'))
    }else assert(m.safe<m.before)
  }else assert(!m.safe)
  if(n>=8){
    assert.equal(m.history[2].last,m.history[3].first)
    assert(m.history[3].start>m.before)
    assert.deepEqual(stat(db(s,'_Time')),[5,8,148])
    assert.deepEqual(db(s,'_Time').data.Product.map(p=>p[2]),prices)
    assert(P.receipt(s,'07'))
    assert.equal(!!P.receipt(s,'08'),n===9)
    if(n===9){
      assert.equal(P.checklist(s).filter(x=>x.proof).length,5)
      assert.equal(db(s).grants.length,0)
    }else assert.equal(db(s).views.length,0)
  }
}
function submit(s,req){
  const prev=s.meta
  const res=E.simulate(prev,req)
  s.meta=res.meta
  P.capture(s,req,res)
  assert(!res.error&&!res.mismatch,res.mismatch)
  if(res.id==='06')s.incident=true
  assert(A.label(prev,res.meta))
}
const exec=id=>({op:'exec',db:id==='00'?'master':root,text:files[id].body,confirmIncident:id==='06'})
const backup=(kind,name)=>s=>({op:'backup',kind,db:root,file:s.meta.paths.backup[0]+root+name,
  label:'课程实验备份',compression:'default',checksum:true})
const restore=(suffix,ids,recover=true)=>s=>({
  op:'restore',target:root+suffix,recover,ids,relocate:true,files:C.targets(s.meta,root+suffix),
  source:suffix==='_Time'?'history':'device',devices:ids.map(id=>C.backupAt(s.meta,id).file),
  point:suffix==='_Time'?s.meta.safe:''
})
// 独立按学生手册编排，既不引用标准章节点操作表，也不依据模板补齐期望值。
const lesson=[null,[],[
  exec('00'),{op:'create',model:'SIMPLE',target:root},{op:'model',db:root,model:'FULL'},
  exec('01'),backup('D','.bak')
],[exec('02'),backup('I','_diff.bak')],[
  restore('_Full',['1']),exec('03'),restore('_Diff',['1'],false),restore('_Diff',['2']),exec('04')
],[backup('L','_Log1.trn'),exec('05')],[exec('06')],[
  backup('L','_Log2.trn'),restore('_Time',['1','2','3','4']),exec('07')
],[exec('08')],[]]
function projection(s){
  const {databases,history,safe,before,events,restores,checked}=s.meta
  return JSON.parse(JSON.stringify({databases,safe,before,events,restores,checked,book:Object.keys(s.book),
    history:history.map(({type,file,first,last,base,diffBase,checkpoint,start,finish,size,snapshot,events})=>
      ({type,file,first,last,base,diffBase,checkpoint,start,finish,size,snapshot,events}))}))
}
const apply=(s,f)=>submit(s,typeof f==='function'?f(s):f)
const manual=fresh()
const all=lesson.flat().filter(Boolean)
let k=0
for(let n=1;n<=9;n++){
  const sample=build(n)
  check(sample,n)
  assert.deepEqual(projection(manual),projection(sample))
  for(const f of lesson[n]){
    apply(manual,f)
    const {id,step}=A.points[k++]
    const point=build(step,id)
    assert.deepEqual(projection(point),projection(manual))
    const migrated=A.unpack(JSON.parse(JSON.stringify(A.pack(manual.meta))),fresh('tang'))
    assert.deepEqual(projection(migrated),projection(manual))
    assert(migrated.meta.disk.every(d=>d.experimentId===migrated.sid))
    if(all[k])apply(migrated,all[k])
  }
}
assert.equal(k,19)
assert.equal(P.checklist(manual).filter(x=>x.proof).length,5)
const durations=[]
for(let i=1;i<=9;i++)for(let j=1;j<=9;j++){
  const previous=build(i),before=projection(previous)
  const t=performance.now()
  const target=A.build({...fresh(),sid:previous.sid,experimentId:previous.sid},j)
  durations.push(performance.now()-t)
  check(target,j)
  assert.deepEqual(projection(previous),before)
}
const six=build(6),prior=projection(six)
for(let i=0;i<3;i++){
  const x=build(6)
  assert.deepEqual(projection(x),prior)
  submit(x,exec('06'))
  assert.deepEqual(db(x).data.Product.map(p=>p[2]),[1,1,1,1])
}
const fourth=build(4),diff=build(4,'waitingDiff')
const beforeError=projection(fourth)
assert.throws(()=>apply(fourth,restore('_Full',['2'])),/完整基线/)
assert.throws(()=>apply(fourth,restore('_Diff',['1'])),/NORECOVERY/)
assert.deepEqual(projection(fourth),beforeError)
assert.equal(db(diff,'_Diff').state,'RESTORING')
assert.throws(()=>apply(diff,restore('_Diff',['2'],false)),/RECOVERY/)
apply(diff,restore('_Diff',['2']))
submit(diff,exec('04'))
assert(P.receipt(diff,'04'))
const seven=build(7)
for(const f of lesson[7])apply(seven,f)
assert(P.receipt(seven,'07'))
const eight=build(8)
submit(eight,exec('08'))
assert(P.receipt(eight,'08'))
const accident=build(6)
submit(accident,exec('06'))
const imported=A.unpack(A.pack(accident.meta),fresh(),6)
assert.equal(imported.messages.group.length,4)
assert.equal(imported.step,6)
assert(imported.incident)
assert.equal(imported.groupCursor,4)
assert.throws(()=>A.unpack(A.pack(accident.meta),fresh(),10))
const packet=A.pack(six.meta)
assert(!JSON.stringify(packet).includes('V:'))
assert(!JSON.stringify(packet).includes('课程实验备份'))
for(const mutate of [
  p=>p.version++,p=>p.actions.push({op:'bad'}),p=>p.actions[0].text='SELECT 1',
  p=>p.actions[4].name='XiangNong_Lab_other.bak',p=>p.actions[4].label='其他备份',
  p=>p.actions[4].guid='',p=>p.actions[1].at=p.actions[0].at,p=>p.actions[7].ids=['2']
]){
  const p=structuredClone(packet),dest=build(4),prior=structuredClone(dest)
  mutate(p)
  assert.throws(()=>A.unpack(p,dest))
  assert.deepEqual(dest,prior)
}
const alt=A.unpack(packet,fresh('chen','XN24_S2'))
assert(alt.meta.disk.every(d=>d.name.startsWith('XN24_S2')))
assert(A.validateMeta(alt.meta))
const corrupted=structuredClone(six.meta)
corrupted.history[1].base='0'
assert.throws(()=>A.validateMeta(corrupted))
assert.throws(()=>A.build({...fresh(),path:'A'},6))
console.log(JSON.stringify({mode:'教学模拟',chapters:9,pairs:durations.length,points:k,fullWalk:true,repeat6:3,
  msBuildOnly:{mean:durations.reduce((sum,x)=>sum+x,0)/durations.length,max:Math.max(...durations)},
  tamperRejections:8,rightsAndHandoff:true},null,2))
