// Verify current AG14-B behavior with AG12's original in-memory fixtures.
import assert from 'node:assert/strict'
import {createAppServer} from '../../../public/e24/server.mjs'
import {engine} from '../../../public/e24/engine.mjs'
import {isAllowedDatabase} from '../../../public/e24/bridge.mjs'
import {PROTECTED_FIVE,TEST_SID,createMockFsAdapter,createMockSqlAdapter,makeLegacyFourTableDb,makeStandardFourBackups}
  from '../../antigravity/ag12-sql-integration/tests/mock-scenarios.mjs'

const databases=PROTECTED_FIVE.map(name=>makeLegacyFourTableDb(name,{hasExtendedProperty:false}))
const backups=makeStandardFourBackups('XiangNong_Lab')
const io=createMockFsAdapter({files:Object.fromEntries(backups.map(b=>[b.file,{size:b.size}]))})
const mock=createMockSqlAdapter({databases,backups,fsAdapter:io})
const sql=engine({query:mock.query,io})
const {server}=createAppServer({sql})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+server.address().port+'/api/'
async function api(path,data={}){
  const r=await fetch(url+path,path==='version'?{}:{method:'POST',headers:{'Content-Type':'application/json','X-E24':'3',Origin:new URL(url).origin},body:JSON.stringify({sid:TEST_SID,...data})})
  assert.equal(r.status,200,path)
  return r.json()
}
try {
  assert.equal((await api('version')).apiVersion,'ag14b-1')
  const {meta}=await api('connect')
  const path=meta.mounts[0].path
  const current=await api('fs/list',{path})
  const all=await api('fs/list',{path,scope:'all'})
  assert.equal(current.files.length,0)
  assert(all.readOnly&&current.readOnly)
  assert.equal(all.files.length,4)
  const paths=rows=>rows.map(x=>x.file).sort()
  assert.deepEqual(paths(all.files),paths(meta.disk))
  await api('fs/properties',{file:all.files[0].file})
  assert.equal((await api('backup/history',{scope:'all'})).history.length,4)
  console.log('PASS I-01/I-02 current-only vs all, file properties, version and history')
  const {space}=await api('env/create-space')
  assert.equal(space.spaceId,'XiangNong_Lab_02')
  for(const suffix of ['','_Full','_Diff','_Time']){
    assert(isAllowedDatabase(space.spaceId+suffix))
    assert(isAllowedDatabase('XN24_S2'+suffix))
  }
  assert.equal((await api('env/select-space',{spaceId:'default'})).activeSpace.spaceId,'default')
  assert.equal((await api('env/mode',{mode:'simulation'})).mode,'simulation')
  assert.deepEqual(databases.map(d=>d.name),PROTECTED_FIVE)
  console.log('PASS G-01/G-02 readable new space, legacy naming and protected five')
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));sql.stop()}
