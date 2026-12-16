// 独立测试时的资源边界。只登记当前进程创建前确认不存在的测试库。没有网页删除接口。
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
export async function fixture(dir,qa=true){
  const {bridge,instance}=await import(pathToFileURL(join(dir,'bridge.mjs')))
  const {identity}=await import(pathToFileURL(join(dir,'engine.mjs')))
  assert.equal(instance,'localhost','实测只在本机默认实例运行')
  const sql=bridge()
  const sid=crypto.randomUUID()
  const base=identity(sid,qa)
  const prefix=qa?/^XH24_T[A-F0-9]{12}$/:/^XH24_W[A-F0-9]{8}$/
  assert.match(base,prefix)
  const names=['','_Full','_Diff','_Time'].map(s=>base+s)
  const protectedNames=['XiangNong_Lab','XiangNong_Lab_Full','XiangNong_Lab_Diff','XiangNong_Lab_Time','XN24_01']
  const q=async (db,body)=>{
    const r=await sql.query(db,body)
    assert(!r.error,JSON.stringify(r.messages))
    return r.results
  }
  const inventory=async()=> (await q('master',`SELECT d.name,d.database_id,d.create_date,d.state_desc,f.file_id,f.file_guid,f.physical_name
    FROM sys.databases d JOIN sys.master_files f ON d.database_id=f.database_id
    WHERE d.name IN ('${protectedNames.join("','")}') ORDER BY d.name,f.file_id;`))[0].rows
  const old=await inventory()
  const check=await q('master',`SELECT COUNT(*) FROM sys.databases WHERE name IN ('${names.join("','")}');
    SELECT COUNT(*) FROM msdb.dbo.backupset WHERE database_name=N'${base}';
    SELECT COUNT(*) FROM sys.master_files WHERE CHARINDEX(N'${base}',physical_name)>0;`)
  assert(check.every(s=>s.rows[0][0]==='0'),'已存在同名库、备份记录或物理文件。停止。')
  async function cleanup() {
    // 清理前再次核查数据库编号、精确路径、扩展属性和本轮 GUID。未完整创建的资源保留，不兜底强删。
    const found=(await q('master',`SELECT name,state_desc FROM sys.databases WHERE name IN ('${names.join("','")}');`))[0].rows
    let round
    const verified=[]
    for(const n of names){
      if(!found.some(([d])=>d===n))continue
      assert.equal(found.find(([d])=>d===n)[1],'ONLINE','未联机，请核实本轮测试资源，保留不动')
      const set=await q(n,`SELECT CONVERT(nvarchar(36),value) FROM sys.extended_properties WHERE class=0 AND name='E24.Web';
        SELECT CONVERT(nvarchar(50),value) FROM sys.extended_properties WHERE class=0 AND name='E24FourTables';
        SELECT physical_name FROM sys.database_files ORDER BY file_id;`)
      assert.equal(set[0].rows[0]?.[0],sid)
      assert.equal(set[1].rows[0]?.[0],'StudentLab_v1')
      assert.equal(set[2].rows.length,2)
      assert(set[2].rows[0][0].endsWith('\\'+n+'.mdf')&&set[2].rows[1][0].endsWith('\\'+n+'_log.ldf'))
      verified.push(n)
    }
    const template=readFileSync(join(dir,'lab','99-教师专用清理.sql'),'utf8')
    for(const n of verified.reverse()){
      const explicit=template.replace("@base sysname=N''","@base sysname=N'"+base+"'")
        .replace("@target sysname=N''","@target sysname=N'"+n+"'")
        .replace("@sid nvarchar(36)=N''","@sid nvarchar(36)=N'"+sid+"'")
        .replace("@confirm nvarchar(150)=N''","@confirm nvarchar(150)=N'删除 "+n+"'")
      const result=await q('master',explicit)
      assert.equal(result.at(-1).rows[0][0],null)
    }
    assert.deepEqual(await inventory(),old,'受保护库元数据有变化')
    return {removed:verified,protectedOnline:new Set(old.filter(row=>row[3]==='ONLINE').map(row=>row[0])).size}
  }
  return {base,sid,sql,cleanup,stop:sql.stop}
}
