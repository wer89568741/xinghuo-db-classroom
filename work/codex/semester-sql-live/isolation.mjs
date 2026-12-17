import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {bridge} from '../../../public/e24/bridge.mjs'
import {identity} from '../../../public/e24/engine.mjs'
import {existsSync} from 'node:fs'

export const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const inventory=`SELECT d.name,d.database_id,d.create_date,d.state_desc,d.recovery_model_desc,d.is_read_only,
 f.file_id,f.file_guid,f.physical_name FROM sys.databases d JOIN sys.master_files f ON d.database_id=f.database_id
 WHERE d.database_id>4 ORDER BY d.database_id,f.file_id`
export function connect(){
  assert.deepEqual(process.argv.slice(2),['--live-local-qa'])
  const client=bridge({instanceName:'localhost'})
  async function run(db,sql){
    const r=await client.query(db,sql)
    if(r.error)throw Error(r.messages.filter(x=>x.kind==='error').map(x=>x.text).join(' ').slice(0,350)||'SQL failed')
    return r.results
  }
  const snapshot=async()=> (await run('master',inventory))[0].rows
  async function reserve(sid=randomUUID()){
    const base=identity(sid,true)
    assert.match(base,/^XH24_T[A-F0-9]{12}$/)
    const names=['','_Full','_Diff','_Time'].map(s=>base+s)
    const checks=await run('master',`SELECT COUNT(*) FROM sys.databases WHERE name LIKE N'${base.replace('_','[_]')}%';
      SELECT COUNT(*) FROM sys.master_files WHERE CHARINDEX(N'${base}',physical_name)>0;
      SELECT COUNT(*) FROM msdb.dbo.backupset WHERE database_name=N'${base}';
      SELECT COUNT(*) FROM msdb.dbo.backupmediafamily WHERE CHARINDEX(N'${base}',physical_device_name)>0;
      SELECT CONVERT(int,SERVERPROPERTY('IsClustered')),CONVERT(int,SERVERPROPERTY('IsHadrEnabled')),
      CONVERT(nvarchar(512),SERVERPROPERTY('InstanceDefaultDataPath')),CONVERT(nvarchar(512),SERVERPROPERTY('InstanceDefaultLogPath')),
      CONVERT(nvarchar(512),SERVERPROPERTY('InstanceDefaultBackupPath'));`)
    assert(checks.slice(0,4).every(v=>v.rows[0][0]==='0'))
    const [cluster,ha,data,log,bak]=checks[4].rows[0]
    assert(cluster==='0'&&ha==='0')
    for(const p of [data,log,bak]) assert(p&&/^[A-Z]:\\/i.test(p))
    for(const name of names){
      assert(!existsSync(data+'\\'+name+'.mdf')&&!existsSync(log+'\\'+name+'_log.ldf'))
    }
    for(const suffix of ['.bak','_diff.bak','_Log1.trn','_Log2.trn'])assert(!existsSync(bak+'\\'+base+suffix))
    const created=new Map()
    async function record(name){
      assert(names.includes(name))
      const row=(await run('master',`SELECT database_id,CONVERT(varchar(33),create_date,126) FROM sys.databases WHERE name=N'${name}'`))[0].rows[0]
      assert(row&&+row[0]>4)
      if(created.has(name))assert.deepEqual(row,created.get(name))
      else created.set(name,row)
    }
    async function dispose(){
      for(const [name,[id,date]] of [...created].reverse()){
        assert(names.includes(name)&&/^\d+$/.test(id)&&/^[0-9T:.-]+$/.test(date))
        // Match the current run, creation time, database ID, physical files and ownership in the same batch.
        await run('master',`IF NOT EXISTS(SELECT 1 FROM sys.databases WHERE database_id=${id} AND name=N'${name}'
            AND CONVERT(varchar(33),create_date,126)='${date}' AND state=0) THROW 51000,'Identity changed',1;
          IF NOT EXISTS(SELECT 1 FROM [${name}].sys.extended_properties WHERE class=0 AND name='E24.Web'
            AND CONVERT(nvarchar(36),value)=N'${sid}') THROW 51000,'Unknown owner',1;
          IF (SELECT COUNT(*) FROM sys.master_files WHERE database_id=${id} AND
            (RIGHT(physical_name,LEN(N'\\${name}.mdf'))=N'\\${name}.mdf' OR RIGHT(physical_name,LEN(N'\\${name}_log.ldf'))=N'\\${name}_log.ldf'))<>2
            THROW 51000,'File identity changed',1;
          IF EXISTS(SELECT 1 FROM sys.dm_exec_sessions WHERE database_id=${id}) THROW 51000,'In use',1;
          DROP DATABASE [${name}];`)
        created.delete(name)
      }
    }
    const query=async(db,sql)=>{
      assert(db==='master'||names.includes(db))
      return client.query(db,sql)
    }
    return {sid,base,names,record,dispose,query}
  }
  return {run,reserve,snapshot,stop:client.stop}
}
export async function checked(work){
  const db=connect()
  try{
    const start=await db.snapshot()
    console.log('BASELINE',new Set(start.map(r=>r[0])).size,hash(start))
    try{await work(db)}
    finally{
      const after=await db.snapshot()
      assert.equal(hash(after),hash(start),'Database inventory changed. Inspect before continuing.')
      console.log('UNCHANGED',hash(after))
    }
  }finally{db.stop()}
}
