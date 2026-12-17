import assert from 'node:assert/strict'
import {createEnvCenter} from '../../../public/platform/core/env-center.js'
import {createStorageManager} from '../../../public/platform/core/storage.js'
import {allocateReadableDbSpaceName} from '../../../public/platform/adapters/db-env-adapter.js'
import {createDbAdapter} from '../../../public/platform/server/db-adapter.mjs'
import {isClassroomBackupName} from '../../../public/e24/file-service.mjs'
import {engine} from '../../../public/e24/engine.mjs'
import {randomUUID} from 'node:crypto'

const state=new Map()
const mem={getItem:k=>state.get(k)??null,setItem:(k,v)=>state.set(k,v),removeItem:k=>state.delete(k),keys:()=>[...state.keys()]}
const center=createEnvCenter({useServer:false})
const store=createStorageManager(mem)
const courseId='db-principles'
const all=[]
for(let i=1;i<=24;i++){
  const episodeId='E'+String(i).padStart(2,'0')
  const ids=[]
  for(const step of [5,1]){
    const {experiment:e}=await center.createExperiment({courseId,episodeId,mode:'simulation'})
    ids.push(e.id)
    const s={courseId,episodeId,step,experimentId:e.id,runMode:'simulation'}
    await center.saveExperimentProgress(e.id,{simSnapshot:s})
    store.saveOfficial(courseId,episodeId,s,{classId:e.id})
    await assert.rejects(center.saveExperimentProgress(e.id,{simSnapshot:{...s,experimentId:'other'}}))
    await assert.rejects(center.saveExperimentProgress(e.id,{simSnapshot:{...s,episodeId:'other'}}))
    await assert.rejects(center.saveExperimentProgress(e.id,{simSnapshot:{...s,path:'B'}}))
    await assert.rejects(center.createExperiment({courseId,episodeId,id:e.id}))
  }
  store.saveRehearsal(courseId,episodeId,{step:8})
  const real=await center.switchMode('real',{courseId,episodeId,createNew:false})
  assert(!ids.includes(real.experiment.id))
  await assert.rejects(center.saveExperimentProgress(real.experiment.id,{simSnapshot:{step:9}}))
  all.push({episodeId,ids})
}
const reopened=createStorageManager(mem)
for(const {episodeId,ids} of all.reverse()){
  for(const idx of [0,1,0]){
    const {experiment:e}=await center.continueExperiment(ids[idx])
    const s=reopened.getOfficialSave(courseId,episodeId,ids[idx]).snapshot
    assert.equal(e.simSnapshot.experimentId,ids[idx])
    assert.equal(s.episodeId,episodeId)
    assert.equal(s.step,idx===0?5:1)
    assert.equal(s.step,e.simSnapshot.step)
    assert.equal(reopened.getRehearsalSave(courseId,episodeId).snapshot.step,8)
  }
}
console.log('PASS 24 lessons A/B/A, local reopen, rehearsal isolation, simulation/real boundaries')
const isolated=createEnvCenter({fetchImpl:async()=>new Response('{}',{status:409})})
await assert.rejects(isolated.createExperiment({courseId,episodeId:'E17'}))
assert(!isolated.getActiveExperiment(courseId,'E17'))
const scope={qa:true,root:'XH24_TABCDEF123456'}
for(const name of ['XiangNong_Lab_Log2.trn','XN24_S9.bak','XH24_TABCDEF123455.bak'])assert(!isClassroomBackupName(name,scope))
assert(isClassroomBackupName(scope.root+'_Log1.trn',scope))
assert(!isClassroomBackupName(scope.root+'.bak',{qa:false}))
const fixture=engine({fixture:{}})
try {
  assert.equal((await fixture.meta(randomUUID(),{spaceId:'XiangNong_Lab'})).spaceId,'default')
  assert.equal(allocateReadableDbSpaceName(['default','XiangNong_Lab_02']).rootDb,'XiangNong_Lab_03')
} finally{fixture.stop()}
let calls=0
const d=createDbAdapter({allowLiveSql:true,liveExecutor:async()=>{calls++}})
const req={episodeId:'E10',experimentId:'a',sessionId:'s',targetDb:'XH24_T_E10_1',sql:'SELECT 1',runMode:'real'}
assert.equal((await d.checkConnection(req)).code,'LIVE_SCOPE_MISMATCH')
assert.equal((await d.executeControlled(req)).code,'LIVE_SCOPE_MISMATCH')
assert.equal(calls,0)
d.destroy()
console.log('PASS server refusal, QA media, real space aliases and adapter default deny')
