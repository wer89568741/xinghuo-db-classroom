import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {checked} from './isolation.mjs'
import {probes} from './cases.mjs'
import {bridge} from '../../../public/e24/bridge.mjs'
import {createAg11Server} from '../../../public/platform/server/serve.mjs'

async function locks(db,name) {
  const other=bridge({instanceName:'localhost'})
  try{
    const pending=other.query(name,`BEGIN TRAN; UPDATE Stock SET n=n-30 WHERE id=1; WAITFOR DELAY '00:00:04'; ROLLBACK;`)
    try{
      let ready=false
      for(let i=0;i<35&&!ready;i++){
        const lock=await db.run(name,`SELECT COUNT(*) FROM sys.dm_tran_locks WHERE resource_database_id=DB_ID() AND request_mode='X' AND request_status='GRANT' AND request_session_id<>@@SPID`)
        ready=+lock[0].rows[0][0]>0
        if(!ready) await new Promise(resolve=>setTimeout(resolve,100))
      }
      assert(ready)
      const r=await db.run(name,`SET LOCK_TIMEOUT 350; BEGIN TRY UPDATE Stock SET n=n-10 WHERE id=1; SELECT 0; END TRY BEGIN CATCH SELECT ERROR_NUMBER(); END CATCH;`)
      assert.equal(r[0].rows[0][0],'1222')
    }finally{assert.equal((await pending).error,false)}
    assert.equal((await db.run(name,'UPDATE Stock SET n=n-10 WHERE id=1; SELECT n FROM Stock;'))[0].rows[0][0],'90')
  }finally{other.stop()}
}

await checked(async db=>{
  const dataDir=mkdtempSync(join(tmpdir(),'semester-qa-'))
  const bindings=new Map()
  let calls=0,server,origin
  function authorized({experimentId,sessionId,episodeId,targetDb,kind,sql}){
    const a=bindings.get(experimentId)
    return !!a&&sessionId===a.sessionId&&episodeId===a.episodeId&&targetDb===a.targetDb&&
      (kind==='preflight'||kind==='execute'&&sql===a.sql)
  }
  async function start(){
    server=createAg11Server({qa:true,fixture:{},dataDir,dbAdapterOptions:{
      allowLiveSql:true,authorizeLiveTarget:authorized,
      liveExecutor:async req=>{
        assert(authorized(req))
        calls++
        const name=req.targetDb
        const check=(await db.run(name,`SELECT DB_NAME(),CONVERT(nvarchar(36),value) FROM sys.extended_properties WHERE class=0 AND name='E24.Web'`))[0]
        assert.deepEqual(check.rows[0],[name,req.experimentId])
        if(req.kind==='preflight')return {ok:true,targetDb:name}
        const results=await db.run(name,bindings.get(req.experimentId).sql)
        return {ok:true,results}
      }
    }})
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
    origin='http://127.0.0.1:'+server.address().port
  }
  async function stop(){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
  const post=async(path,body,expected=200,method='POST')=>{
    const resp=await fetch(origin+'/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const r=await resp.json()
    assert.equal(resp.status,expected,path+' '+r.message)
    return r
  }
  const exp='env-center/experiments',exec='platform/db/execute'
  let passed=0
  await start()
  try{
    for(const [episodeId,[script,expected]] of Object.entries(probes)){
      const spaces=[]
      try{
        for(const [i,letter] of ['A','B'].entries()){
          const lab=await db.reserve(), name=lab.base
          spaces.push(lab)
          await db.run('master',`IF DB_ID(N'${name}') IS NOT NULL THROW 51000,'Collision',1;
 CREATE DATABASE [${name}];`)
          await lab.record(name)
          await db.run(name,`EXEC sys.sp_addextendedproperty @name=N'E24.Web',@value=N'${lab.sid}';`)
          const payload={episodeId,courseId:'db-principles',id:lab.sid,mode:'real',name:letter,workspace:{spaceId:name}}
          await post(exp,payload,201)
          await post(exp,{...payload,episodeId:'E01'},409)
          await post(exp+'/'+lab.sid,{simSnapshot:{step:9}},409,'PATCH')
          await post(exp+'/'+lab.sid,{mode:'simulation'},409,'PATCH')
          await post(exp+'/'+lab.sid,{progress:{actIndex:i?1:5}},200,'PATCH')
          const request={experimentId:lab.sid,episodeId,sessionId:randomUUID(),targetDb:name,runMode:'real',sql:script.replaceAll('{DB}',name)}
          bindings.set(lab.sid,request)
          const ready=await post('platform/db/check',request)
          assert(ready.connected&&ready.targetDb===name&&ready.executionCategory==='sqlserver-live',JSON.stringify(ready))
          for(let n=0;n<(episodeId==='E10'?2:1);n++){
            const result=await post(exec,request)
            assert(result.ok&&result.executionCategory==='sqlserver-live'&&!result.isTestDouble,JSON.stringify(result.errors))
            assert.deepEqual(result.results.at(-1).rows[0],expected)
          }
          const before=calls
          for(const patch of [{episodeId:episodeId==='E10'?'E12':'E10'},{sessionId:'other'},{experimentId:randomUUID()},{targetDb:'master'},{sql:'SELECT 1'}]){
            assert.equal((await post(exec,{...request,...patch})).ok,false)
          }
          if(i)assert.equal((await post(exec,{...request,targetDb:spaces[0].base})).ok,false)
          assert.equal(calls,before)
        }
        const [a,b]=spaces
        if(episodeId==='E23')await locks(db,a.base)
        if(episodeId==='E12')await db.run(a.base,'UPDATE P SET price=30 WHERE id=1;')
        await stop();await start()
        for(const lab of [a,b,a]){
          const id=lab.sid
          const {experiment:e}=await post(exp+'/'+id+'/continue',{})
          assert.equal(e.mode,'real')
          assert.equal(e.workspace.spaceId,lab.base)
          assert.equal(e.progress.actIndex,lab===a?5:1)
          assert.equal(e.simSnapshot,null)
          const check=await post('platform/db/check',bindings.get(id))
          assert(check.connected)
          const {preservesLabData}=await post(exp+'/'+id+'/restart',{kind:'story-only'})
          assert(preservesLabData)
          if(episodeId==='E12'||episodeId==='E23'){
            const r=await db.run(lab.base,episodeId==='E12'?'SELECT SUM(price) FROM P':'SELECT n FROM Stock')
            assert.equal(+r[0].rows[0][0],episodeId==='E12'?(lab===a?69:68):(lab===a?90:100))
          }
          await post(exp+'/'+id,{progress:{actIndex:lab===a?5:1}},200,'PATCH')
        }
        passed++
        console.log('PASS',episodeId,'A/B/A, restart, scope, database identity, teaching probe')
      }catch(err){console.log('FAIL',episodeId,err.message.slice(0,380),err.stack.split('\n').find(s=>s.includes('lessons.mjs:')))}
      finally{for(const lab of spaces){bindings.delete(lab.sid);await lab.dispose()}}
    }
    assert.equal(passed,13)
    console.log('PASS 13 lessons / 26 isolated databases, live calls',calls)
  }finally{await stop()}
})
