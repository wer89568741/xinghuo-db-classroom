import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
export async function model(root,pass){
  for(const n of ['course','platform','core','lab-bundle','simulation','evidence'])await import(pathToFileURL(join(root,n+'.js')))
  const {X24:C,LAB24:L,Sim24:E,Proof24:P}=globalThis
  let m=E.newSim(),base=m.root
  assert.equal(base,'XiangNong_Lab')
  const act=(op,r)=>{const res=E.simulate(m,{op,db:base,...r});m=res.meta;return res}
  const exec=(id,db=base)=>{const r=act('exec',{db,text:L[id].body});P.one(id,r.results,m);return r}
  const bad=(fn,rx)=>assert.throws(fn,rx)
  const backup=kind=>act('backup',{kind,file:C.device(m,kind),label:'湘农鲜达备份',checksum:true,verify:true,compression:'default'})
  const restore=(s,ids,recover=true,point='',source=s==='_Time'?'history':'device')=>act('restore',{source,devices:ids.map(id=>C.backupAt(m,id)?.file),target:base+s,ids,files:C.targets(m,base+s),relocate:true,recover,point})
  const point=()=>m.safe
  for(const [id,l] of Object.entries(L)){
    assert.equal(l.body,readFileSync(join(root,'lab',l.name),'utf8').replace(/^\ufeff/,'').replace(/\r\n/g,'\n'))
    assert.equal(C.sqlId(l.body+'\n/* BACKUP LOG\nGO\n*/ -- GO',L).id,id)
  }
  assert(!L['99'])
  assert.equal(C.batches("SELECT N'abc\nGO\nend';\nGO -- 结束\n/* a /* b */ c */ SELECT 1;").length,2)
  bad(()=>C.sqlId('SELECT 1;\nGO 2',L),/重复计数/)
  pass('九份四表脚本（00–08）与离线包同版，嵌套注释和字符串中的 GO 不分批')
  bad(()=>act('create',{target:base,model:'FULL'}),/00-检查环境/)
  exec('00','master')
  assert.equal(m.checked,true)
  bad(()=>exec('01','master'),/找不到|原库/)
  bad(()=>act('exec',{text:'-- 01\nSELECT 0;'}),/整页执行/)
  act('create',{target:base,model:'SIMPLE'})
  bad(()=>exec('01'),/完整/)
  act('model',{model:'FULL'})
  exec('01')
  bad(()=>exec('01'),/空库|已有表/)
  bad(()=>exec('06'),/王五/)
  bad(()=>exec('08'),/李四/)
  bad(()=>backup('I'),/完整备份/)
  pass('错库与非原稿停止，模式切换、重复初始化、缺基线和乱序操作受控')
  backup('D')
  assert(m.history[0].file.endsWith('XiangNong_Lab.bak'))
  exec('02')
  bad(()=>exec('02'),/重复|已存在/)
  backup('I')
  assert(m.history[1].file.endsWith('XiangNong_Lab_diff.bak'))
  const [d,i]=m.history
  assert(C.sameBase(d,i))
  assert(!C.sameBase(d,{...i,base:'990000'+i.base.slice(-6)}))
  bad(()=>restore('_Diff',['2']),/3118/)
  bad(()=>restore('_Full',['1'],true,'','history'),/设备/)
  bad(()=>restore('_Full',['1'],false),/RECOVERY/)
  bad(()=>restore('_Diff',['1','2']),/分两次/)
  restore('_Full',['1'])
  bad(()=>restore('_Full',['2']),/3117/)
  exec('03','master')
  restore('_Diff',['1'],false)
  bad(()=>exec('04','master'),/RESTORING/)
  bad(()=>act('exec',{db:base+'_Diff',text:'SELECT * FROM dbo.Orders;'}),/RESTORING/)
  pass('完整 LSN 与 GUID 校验通过，拒绝单独差异、提前联机续接与未联机回查')
  restore('_Diff',['2'])
  exec('04','master')
  const subset=act('exec',{db:base+'_Full',text:"SELECT COUNT(*) FROM dbo.Orders WHERE OrderID='O24051';"})
  assert.equal(subset.results[0].rows[0][0],0)
  pass('两库（03）与三库（04）独立快照核对通过，_Full 3/4/155、_Diff 4/6/152（李四 206 元）')
  backup('L')
  assert(m.history[2].file.endsWith('XiangNong_Lab_Log1.trn'))
  exec('05')
  exec('06')
  bad(()=>exec('06'),/改价|不符/)
  backup('L')
  assert(m.history[3].file.endsWith('XiangNong_Lab_Log2.trn'))
  const ids=C.recommend(m,base+'_Time',point())
  assert.deepEqual(ids,['1','2','3','4'])
  bad(()=>restore('_Time',['1','2','4'],true,point()),/4305/)
  const gap=structuredClone(m)
  gap.history[2].last=gap.history[1].last
  bad(()=>C.plan(gap,ids,point()),/4326/)
  const bulk=structuredClone(m)
  bulk.history[3].bulk=true
  bad(()=>C.plan(bulk,ids,point()),/4327/)
  pass('STOPAT 校验通过，拒绝日志缺口 4305、过早 4326 与大容量最小日志段内时点 4327')
  bad(()=>restore('_Time',ids,true,point(),'device'),/源/)
  restore('_Time',ids,true,point())
  const four=exec('07','master')
  assert.deepEqual(four.results[0].rows.map(x=>x.slice(1)),[[5,8,148],[3,4,155],[4,6,152],[5,8,148]])
  pass('四库对比（07）5/3/4/5 笔、原价恢复与王五 O24052（185 元）核对通过')
  for(const index of [0,2]){
    const other=structuredClone(four)
    other.meta.databases[index].owned=false
    const s={path:'C',sid:m.context.round,meta:other.meta,book:{},trace:[]}
    assert.equal(P.capture(s,{op:'exec',script:'07'},other),undefined)
    assert(!s.book['07']&&s.reviewDue&&/只读/.test(other.mismatch))
  }
  pass('跳过 00 不得建库，已有原库或副本仅能对照，不形成当前轮次的回执')
  const auth=exec('08')
  const badProof=structuredClone(auth.results)
  badProof[2].rows.pop()
  bad(()=>P.rights(badProof),/六项/)
  const s={path:'C',sid:m.context.round,meta:m,book:{},trace:[]}
  P.capture(s,{op:'exec',script:'08'},auth)
  assert(P.checklist(s)[4].proof)
  P.capture(s,{op:'exec',script:'08'},{error:true,messages:[{kind:'error',text:'模拟失败'}]})
  assert(!P.checklist(s)[4].proof&&s.reviewDue&&!P.checklist(s).at(-1).proof)
  pass('权限演示（08）同一身份回收前后、229 与 REVERT 通过，失败撤销记录')
}
