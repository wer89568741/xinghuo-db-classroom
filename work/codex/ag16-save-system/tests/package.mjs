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
  if (process.argv.includes('--semester')) {
    for (let i=1; i<=24; i++) {
      const ep='E'+String(i).padStart(2,'0')
      const api=origin+'/api/courses/db-principles/episodes/'+ep
      const filename=ep+'-student-package.zip'
      const expected=readFileSync(join(cwd,'public/platform/packages',ep,filename))
      assert.equal((await fetch(api+'/manifest')).status,200,ep)
      for (const source of ['ag14-pkg','student-pkg']) {
        const reply=await fetch(api+'/file?view=student&path='+source+'/'+filename)
        assert.equal(reply.status,200,ep+' '+source)
        assert.deepEqual(Buffer.from(await reply.arrayBuffer()),expected,ep+' '+source)
      }
      assert.equal((await fetch(api+'/file?view=student&path=ag14-pkg/teacher/teacher-guide-90min.md')).status,403,ep)
    }
    console.log('PASS 24 manifests, 48 student downloads and 24 teacher-access boundaries')
    execFileSync(process.execPath,['work/antigravity/ag14-r2/tests/e2e-ag14-r2-full144.mjs',
      '--packaged','--port','4376','--lessons','all','--heroes','chen','--viewports','1366x768',
      '--concurrency','4','--tag','packed'],{stdio:'inherit',windowsHide:true})
  }
  process.env.AG16_PACKAGE='1'
  await import('./menu.mjs')
}finally{
  if(runner.exitCode===null)execFileSync('taskkill.exe',['/pid',String(runner.pid),'/t','/f'],{windowsHide:true})
}
