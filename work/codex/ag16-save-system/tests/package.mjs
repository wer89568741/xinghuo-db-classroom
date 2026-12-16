import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.argv[2], tmp=mkdtempSync(join(tmpdir(),'ag16-smoke-'))
const fixture=join(tmp,'fixture.json')
writeFileSync(fixture,'{}')
const app='双击启动课程大厅.cmd',origin='http://127.0.0.1:4376'
assert.match(readFileSync(join(cwd,app),'ascii'),/--port 4326 --open/)
const runner=spawn('cmd.exe',['/d','/c',app,'--verify',tmp,fixture],{windowsHide:true,cwd,stdio:['ignore','pipe','inherit']})
try{
  const started=await Promise.race([once(runner.stdout,'data').then(([out])=>out.toString()),once(runner,'exit').then(()=>'' )])
  assert(started.includes(origin),started)
  assert.equal((await (await fetch(origin+'/api/health')).json()).classroomSaveVersion,1)
  const assets = join(cwd,'public/e24/living/assets')
  const files = readdirSync(assets)
  assert(files.length > 0)
  for (const name of files) {
    const response = await fetch(origin+'/runtime/e24/living/assets/'+encodeURIComponent(name))
    assert.equal(response.status,200,name)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),readFileSync(join(assets,name)),name)
  }
  console.log('Office assets served byte-for-byte:',files.length)
  const bundle = origin+'/api/courses/db-principles/episodes/E24/bundle?view='
  const student = (await (await fetch(bundle+'student')).json()).files
  const teacher = (await (await fetch(bundle+'teacher')).json()).files
  assert.equal(student.filter(f=>f.ext==='.sql').length,8)
  assert(!student.some(f=>f.path.startsWith('teacher-ag13/')||/\/(08|99)-/.test(f.path)))
  assert.equal(teacher.filter(f=>f.path.startsWith('teacher-ag13/')).length,4)
  process.env.AG16_PACKAGE='1'
  await import('./menu.mjs')
}finally{
  if(runner.exitCode===null)execFileSync('taskkill.exe',['/pid',String(runner.pid),'/t','/f'],{windowsHide:true})
}
