import assert from 'node:assert/strict'
import {basename} from 'node:path'
import {checked,hash} from './isolation.mjs'
import {engine,scripts} from '../../../public/e24/engine.mjs'
const C=globalThis.X24
await checked(async db=>{
  const space=await db.reserve()
  const {sid,base,query,names}=space
  const sql=engine({qa:true,query,instanceName:'localhost'})
  let m=await sql.meta(sid,{experimentId:sid})
  assert(m.root===base&&!m.databases.length&&!m.existingFiles.length&&!m.history.length&&!m.disk.length)
  let count=0
  async function submit(key,arg,recover=true){
    let req
    if(/^0\d$/.test(key)) req={op:'exec',db:key==='00'?'master':base,text:scripts[key].body,confirmIncident:key==='06'}
    else if(key==='create')req={op:key,target:base,model:'SIMPLE'}
    else if(key==='model')req={op:key,db:base,model:'FULL'}
    else if(key.startsWith('_')){
      const target=base+key
      assert(names.includes(target))
      const ids=arg.map(i=>m.history[i-1].id)
      req={op:'restore',target,ids,recover,relocate:true,outputs:C.targets(m,target).map((p,i)=>({id:i?'log':'data',name:basename(p)})),
        devices:ids.map(id=>C.backupAt(m,id).file),point:key==='_Time'?m.safe:'',source:key==='_Time'?'history':'device'}
    }else req={op:'backup',kind:key,db:base,location:{id:m.mounts.find(x=>x.path===m.paths.backup[0]).id,name:base+arg},label:'QA '+base,compression:'default',checksum:true,verify:true}
    const r=await sql.perform(sid,{...req,engineKey:m.engineKey})
    if(r.error)throw Error(key+' '+r.messages.map(v=>v.text).join(' ').slice(-390))
    if(key==='create'||key.startsWith('_')&&recover)await space.record(req.target)
    m=r.meta
    assert(m.root===base&&m.databases.every(d=>names.includes(d.name)))
    if(key==='08'){
      const row=r.results.at(-1).rows[0]
      assert.equal(row[0],row[1])
      assert.deepEqual(row.slice(2),['0','1','1','0'])
      assert.deepEqual(r.results.at(-2).rows.map(v=>v[3]),['0','229','229','0','229','229'])
    }
    console.log('PASS',++count,key,m.history.map(h=>h.type).join(''))
  }
  try{
    for(const k of ['00','create','model','01'])await submit(k)
    await submit('D','.bak')
    await submit('02')
    await submit('I','_diff.bak')
    await submit('_Full',[1])
    await submit('03')
    await submit('_Diff',[1],false)
    await submit('_Diff',[2])
    await submit('04')
    // Explicitly exercise a non-redundant first log on request in the disposable QA database.
    if(process.env.SEMESTER_QA_ADVANCE_LOG==='1'){
      await db.run(base,"EXEC sys.sp_addextendedproperty @name=N'QA.AdvanceLog',@value=N'1';")
    }
    await submit('L','_Log1.trn')
    await submit('05')
    await submit('06')
    await submit('L','_Log2.trn')
    console.log('LSN',m.history.map(h=>[h.type,h.first,h.last]),'plan',C.recommend(m,base+'_Time',m.safe))
    const plan=C.recommend(m,base+'_Time',m.safe)
    assert(plan.length===4||plan.length===3&&m.history[1].last===m.history[2].last)
    if(process.env.SEMESTER_QA_ADVANCE_LOG==='1')assert.equal(plan.length,4)
    const gap=structuredClone(m)
    gap.history[3].first=String(BigInt(gap.history[3].first)+1n)
    assert.throws(()=>C.plan(gap,plan,gap.safe),/4305/)
    const fork=structuredClone(m)
    fork.history[3].fork='other'
    assert.throws(()=>C.plan(fork,plan,fork.safe),/恢复分支/)
    await submit('_Time',plan.map(id=>m.history.findIndex(h=>h.id===id)+1))
    await submit('07')
    await submit('08')
    const state=async()=>Promise.all(names.map(async n=>(await db.run(n,`SELECT (SELECT COUNT(*) FROM dbo.Orders), (SELECT COUNT(*) FROM dbo.Product WHERE Price<>1), (SELECT CONVERT(int,SUM(UnitPrice*Quantity)) FROM dbo.OrderItem WHERE OrderID='O24052')`))[0].rows[0]))
    const check=await state()
    assert.deepEqual(check.map(r=>r[0]),['5','3','4','5'])
    assert.deepEqual(check.map(r=>r[2]),['185',null,null,'185'])
    assert(check[0][1]==='0'&&check.slice(1).every(r=>+r[1]>0))
    assert.equal(m.history.length,4)
    const reopened=await engine({qa:true,query,instanceName:'localhost'}).meta(sid)
    assert(reopened.safe===m.safe&&reopened.safe&&reopened.history.length===4)
    await assert.rejects(sql.perform(sid,{op:'exec',db:base+'_Time',engineKey:m.engineKey,text:scripts['06'].body,confirmIncident:true}))
    assert.equal(hash(await state()),hash(check))
    console.log('PASS 4 databases, price rollback, order 185, reopened backup chain, wrong target blocked')
  }finally{sql.stop();await space.dispose()}
})
