// 内存文件系统用于复现拒绝访问等情况，不改真实目录、访问控制或备份。
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

export async function services(root,pass){
  const {localFiles,attributes,classroomMessage}=await import(pathToFileURL(join(root,'file-service.mjs')))
  await import(pathToFileURL(join(root,'sql-lab.js')))
  const {X24:C,LAB24:L,Platform24:P,Course24:course,Sim24:E}=globalThis
  const info={backupDir:'M:\\模拟物理介质\\',dataDir:'M:\\模拟物理数据\\',logDir:'M:\\模拟物理日志\\'}
  const display={'backup-0':'V:\\课堂\\Backup\\',data:'V:\\课堂\\Data\\',log:'V:\\课堂\\Log\\'}
  const err=code=>{throw Object.assign(Error('测试'),{code})}
  const file={isFile:()=>true,isSymbolicLink:()=>false,nlink:1,size:1500,mtime:new Date(),mtimeMs:Date.now()}
  const dir={isDirectory:()=>true}
  const io={lstatSync:p=>p.endsWith('.bak')?file:dir,realpathSync:p=>p}
  const store=localFiles(info,{display,io,extra:''})
  const m=E.newSim(),name=m.root+'.bak',path=display['backup-0']+name
  m.paths=store.paths;m.mounts=store.mounts
  const h={type:'D',file:path,id:'1'}
  const db=m.root
  const req={op:'backup',kind:'D',file:path,db}
  const cmd=P.lab().toCommand(m,req)
  assert(!JSON.stringify(cmd).includes('\\'))
  assert.deepEqual(cmd.location,{id:'backup-0',name})
  assert.equal(store.resolve(m,cmd).file,path)
  assert.equal(store.locate(m,path,'D'),info.backupDir+name)
  assert.equal(store.project(m,info.backupDir+name,'D'),path)
  assert.equal(store.project(m,info.dataDir+name,'D'),undefined)
  assert.equal(store.project(m,info.backupDir+'无关.bak','D'),undefined)
  assert(!JSON.stringify(store.paths).includes('模拟物理'))
  assert.throws(()=>store.resolve(m,{...cmd,location:{id:'other',name}}),/获准/)
  for(const other of ['..\\'+name,info.backupDir+name,'杂项.bak',name+'.txt',name+':extra',db+'_1\\'+name,db+'.trn']){
    assert.throws(()=>store.resolve(m,{...cmd,location:{...cmd.location,name:other}}))
  }
  assert.throws(()=>store.assertNew(info.backupDir+name),/同名/)
  m.history=[h];m.disk=store.inventory(m)
  assert.equal(m.disk[0].bytes,1500)
  assert.throws(()=>store.resolve(m,cmd),/同名/)
  const target=db+'_Full'
  const restore=P.lab().toCommand(m,{op:'restore',target,ids:['1'],devices:[path],files:C.targets(m,target)})
  assert(!JSON.stringify(restore).includes('\\'))
  assert.equal(store.resolve(m,restore).devices[0],path)
  assert.deepEqual(store.targetFiles(m,target),[info.dataDir+target+'.mdf',info.logDir+target+'_log.ldf'])
  assert.throws(()=>store.resolve(m,{...restore,outputs:[{id:'data',name:db+'.mdf'},restore.outputs[1]]}),/文件名/)
  assert.throws(()=>store.resolve(m,{...restore,target:db}),/新库/)
  pass('模拟路径映射与文件标识往返，拦截非课堂目录、同名文件、错误介质、原库目标及错配输出')
  for(const [code,rx] of [['EPERM',/权限/],['EACCES',/权限/],['ENOENT',/找不到/]]){
    const io={lstatSync:()=>err(code)}
    const s=localFiles(info,{display,io,extra:''})
    assert.match(attributes(path,io).error,rx)
    m.disk=s.inventory(m)
    assert.match(s.mounts[0].error,rx)
    assert.throws(()=>C.available(m,h),rx)
    assert.throws(()=>s.assertNew(info.backupDir+name),/不可用/)
  }
  for(const props of [{nlink:2},{isFile:()=>false},{isSymbolicLink:()=>true},{size:0}]){
    assert(attributes(path,{...io,lstatSync:()=>({...file,...props})}).error)
  }
  assert.equal(attributes(path,{...io,realpathSync:p=>p+'.other'}).code,'LINK')
  m.disk=[]
  assert.throws(()=>C.available(m,h),/找不到/)
  const sid=m.context.round
  m.databases=[{name:db,model:'FULL',state:'ONLINE',round:'StudentLab_v1',owned:false}]
  for(const op of ['backup','restore','model'])assert.throws(()=>C.validate(m,{op,db},L),/禁止更改/)
  for(const id of ['01','02','05','06','08'])assert.throws(()=>C.validate(m,{op:'exec',db,text:L[id].body},L),/只读/)
  assert.throws(()=>C.validate(m,{op:'create',target:db,model:'FULL'},L),/已有/)
  pass('内存故障复现 ENOENT / EACCES / EPERM，空文件、非普通文件、链接及无归属库均停止')
  const privateInfo={...info,backupDir:'M:\\Users\\教学样例\\Backup\\'}
  const privateStore=localFiles(privateInfo,{io,extra:''})
  assert(!JSON.stringify(privateStore.mounts).includes('教学样例'))
  assert.match(classroomMessage('操作系统错误 5，拒绝访问 '+privateInfo.backupDir),/权限/)
  assert.match(classroomMessage('The system cannot find '+privateInfo.backupDir),/找不到/)
  assert(!classroomMessage("Login failed for user '教学样例'",18456).includes('教学样例'))
  assert(!classroomMessage('无法打开 '+privateInfo.backupDir).includes('教学样例'))
  assert.equal(classroomMessage('只允许另库还原'), '只允许另库还原')
  pass('模拟个人目录隐藏和系统消息去标识，保留登录、找不到、同名及权限提示')
  const apps=P.registry()
  let called=null
  apps.add({id:'work',view:()=>'',accepts:['sql'],openFile:f=>{called=f.name}})
  assert(!apps.openFile({name:'none.txt'}))
  assert(apps.openFile({name:'exercise.SQL'}))
  assert.equal(called,'exercise.SQL')
  assert.throws(()=>apps.add({id:'work',view:()=>''}),/无效/)
  const original={sid,meta:m,path:'C',messages:{},book:{},desk:{},step:8}
  const snap=P.snapshot(original)
  assert.deepEqual(P.restore(snap),original)
  assert.equal(snap.story.step,8);assert(snap.practice.book&&snap.view.desk)
  for(const key of ['course','episode','round','project','position','environment']){
    assert.equal(P.restore({...snap,context:{...snap.context,[key]:'other'}}),null)
  }
  assert.equal(course.scope('local',sid,null).course,course.scope('simulation',sid,null).course)
  pass('公共应用注册、大小写文件关联、剧情/个人实训/工位存档分区及跨课程和跨轮次拒绝恢复')
}
