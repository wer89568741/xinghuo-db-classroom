// 单独执行的 SQL 诊断。必须显式 node work/antigravity/ag06/tests/exercise.mjs --live
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {fixture} from './fixture.mjs'
import {engine,scripts} from '../../../../public/e24/engine.mjs'
if(!process.argv.includes('--live'))throw Error('本脚本仅用于显式 --live 的隔离实验。')
const root=fileURLToPath(new URL('../../../../public/e24/',import.meta.url))
const f=await fixture(root),e=engine({qa:true}),C=globalThis.X24
const {sid,base}=f
let m=await e.meta(sid)
console.log('本次专用测试库',base,m.version)
const act=async(r,expect='')=>{
  const res=await e.perform(sid,{db:base,...r,engineKey:m.engineKey})
  if(res.meta)m=res.meta
  const errors=res.messages.filter(x=>x.kind==='error')
  console.log(r.op,res.id||r.kind||r.target||'',res.results.map(s=>s.rows.length),errors)
  if(expect)assert(errors.some(x=>x.number===expect))
  else assert(!res.error)
  return res
}
const exec=(id,n)=>act({op:'exec',text:scripts[id].body},n)
const backup=async(kind)=>{
  await act({op:'backup',kind,file:C.device(m,kind),label:base+'_'+kind,checksum:true,verify:true,compression:'default'})
  const b=m.history.at(-1);console.log([b.id,b.size,b.checkpoint,b.base,b.diffBase,b.first,b.last,b.finish])
}
const restore=async(suffix,count,recover=true,point='')=>{
  const target=base+suffix
  const ids=C.recommend(m,target,point).slice(0,count)
  console.log(target,'选中',ids)
  await act({op:'restore',target,point,source:'history',files:C.targets(m,target),ids,recover,relocate:true})
}
try {
  await act({op:'create',target:base,model:'FULL'})
  await exec('01')
  await backup('D')
  await exec('02')
  await exec('02',51006)
  await backup('I')
  await restore('_Full',1)
  await restore('_Diff',1,false)
  await restore('_Diff',1)
  const three=await exec('03')
  console.log(three.results[0].rows)
  await backup('L')
  const time=await exec('04')
  console.log(time.results[0].rows)
  await exec('05')
  await backup('L')
  await restore('_Time',4,true,m.safe)
  const four=await exec('06')
  console.log(four.results[0].rows,m.restores)
  const perm=await exec('07')
  console.log(perm.results[2]?.rows.map(row=>row.slice(0,4)),perm.results[3]?.rows)
  await exec('08')
}finally{
  e.stop()
  try{console.log('核查并收回此次隔离库',await f.cleanup())}finally{f.stop()}
}
