// Run with node work/codex/ag16-save-system/tests/guard.mjs. No SQL Server instance.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAg11Server } from '../../../../public/platform/server/serve.mjs';
const req=createRequire(import.meta.url);
const {chromium}=req('playwright');
const evidence=fileURLToPath(new URL('../evidence/',import.meta.url));
const sqlCalls=[], errors=[], checks=[];
const sql=new Proxy({}, {get:(_,method)=>async()=>{sqlCalls.push(String(method));throw Error('此测试禁用真实连接');}});
const server=createAg11Server({dataDir:mkdtempSync(join(tmpdir(),'ag16-guard-')),fixture:{},sql});
await new Promise((ok,fail)=>server.once('error',fail).listen(4371,'127.0.0.1',ok));
const origin='http://127.0.0.1:4371';
let browser,page;
const shot=(id)=>page.screenshot({path:join(evidence,'guard-'+id+'.png')});
const menu=(name)=>page.locator('[data-menu-id="'+name+'"]');
const action=(cmd,key)=>page.locator('[data-sv="'+cmd+'"]'+(key!==undefined?'[data-key="'+key+'"]':''));
const entry=(name)=>page.locator('[data-entry]').filter({hasText:name});
const classMenu='#overlay-console.is-open';
const profile={spaceId:'guard-01',root:'XN24_01',profile:'isolation-lab-only'};
const id='guard-'+Date.now();
const foreign=[],runtimeCalls=[];
const closed=()=>page.waitForSelector(classMenu,{state:'detached'});
async function experiment(expId) {
  const response=await fetch(origin+'/api/env-center/experiments/'+expId);
  assert.equal(response.status,200);
  return (await response.json()).experiment;
}
try {
  browser=await chromium.launch({headless:true,channel:'msedge'});
  page=await browser.newPage({viewport:{width:1366,height:768}});
  page.setDefaultTimeout(8500);
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){foreign.push(url.protocol);return route.abort();}
    if(url.pathname.startsWith('/runtime/e24/api/')) runtimeCalls.push(url.pathname);
    return route.continue();
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin);
  await page.locator('[data-episode-card="E24"]').first().click();
  await page.getByRole('button',{name:/开始授课|继续授课/}).first().click();
  await page.waitForSelector('iframe.ag11-e24-frame');
  await page.waitForSelector('.ag11-e24-veil',{state:'detached',timeout:20000});
  const f=page.frames().find(f=>f.url().includes('/runtime/e24/'));
  await f.waitForFunction(()=>globalThis.UI24?.S?.path==='C'&&!!globalThis.ClassSaves);
  // A synthetic, already-connected lab record. The test never asks to connect a real machine.
  const created=await fetch(origin+'/api/env-center/experiments',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({mode:'real',courseId:'db-principles',episodeId:'E24',id,name:'隔离实验',
      workspace:{spaceId:profile.spaceId,displayLabel:profile.root,protected:true,technicalDetails:{rootDb:profile.root}}})});
  assert.equal(created.status,201);
  await f.evaluate(({profile,id})=>{
    const {S,R}=UI24;
    Object.assign(S,{path:'B',envMode:'real',viewMode:'active_space',sid:id,experimentId:id,experimentName:'隔离实验',spaceId:profile.spaceId});
    Object.assign(S.meta,{root:profile.root,spaceId:profile.spaceId,experimentId:id,connection:profile});
    Object.assign(S.meta.context,{round:id,mode:'local'});
    R.sqlReady=true;
    UI24.save({immediateServerSync:true});
    window.dispatchEvent(new Event('lesson-restored'));
  },{profile,id});
  await f.locator('body').press('Escape');
  await page.waitForSelector(classMenu);
  await page.locator('.ag-esc-statusbar').filter({hasText:'真实数据库'}).waitFor();
  for(const hidden of ['save','load','replay','previous'])assert.equal(await menu(hidden).count(),0);
  await menu('progress').click();
  assert.equal(await action('chapter').count(),9);
  assert.ok((await action('chapter').allTextContents()).every(s=>s.includes('使用模拟环境演示本幕')));
  assert.equal(await action('points').count(),0);
  assert.equal(await f.evaluate(()=>UI24.S.path),'B');
  assert.deepEqual(sqlCalls,[]);
  await shot('real-confirm');
  await action('chapter',6).click();
  await closed();
  await f.waitForFunction(()=>UI24.S.path==='C'&&UI24.S.step===6&&UI24.S.meta.safe);
  const simId=await f.evaluate(()=>UI24.S.sid);
  assert.notEqual(simId,id);
  assert.equal((await experiment(simId)).mode,'simulation');
  assert.deepEqual(await f.evaluate(()=>[UI24.S.meta.databases.length,UI24.S.meta.disk.length,UI24.S.meta.root,UI24.S.meta.connection??null]),[3,3,'XiangNong_Lab',null]);
  async function verifyOriginal(){
    const real=await experiment(id);
    assert.equal(real.mode,'real');
    assert.equal(real.workspace.spaceId,profile.spaceId);
    assert.equal(real.workspace.protected,true);
    assert.equal(real.workspace.technicalDetails.rootDb,profile.root);
    assert.equal(real.simSnapshot,null);
    const original=await f.evaluate(id=>{
      const s=Platform24.localArchive(Course24).read(':run:'+id);
      return [s?.path,s?.envMode,s?.meta?.connection,s?.meta?.disk.length];
    },id);
    assert.deepEqual(original,['B','real',profile,0]);
    assert.deepEqual(sqlCalls,[]);
  }
  await verifyOriginal();
  checks.push('27/28 simulated connected session: explicit choice, separate experiment, original workspace, synthetic connection and disk preserved');
  await f.locator('body').press('Alt+m');
  await page.waitForSelector(classMenu);
  await page.locator('.ag-esc-statusbar').filter({hasText:'教学模拟'}).waitFor();
  await menu('save').click();
  await page.fill('[name=save-name]','事故前');
  await action('save').click();
  await entry('事故前').waitFor();
  await menu('resume').click();
  await closed();
  // Record calls without replacing the media player or producing any synthetic voice.
  await f.evaluate(()=>{
    const play=HTMLMediaElement.prototype.play;
    window.guard={played:0,ended:0,staleEvent:false,oldAudio:null};
    HTMLMediaElement.prototype.play=function(){
      if(this.src.endsWith('voice/tangStart.wav')) {
        guard.played++;
        this.addEventListener('ended',()=>guard.ended++,{once:true});
      }
      return play.call(this);
    };
  });
  await f.locator('body').press('F7');
  await f.waitForFunction(()=>UI24.R.quiet&&UI24.S.quiet&&!UI24.R.paused);
  const before=await f.evaluate(()=>{
    Story24.action('repeat-cue','tangStart');
    return [UI24.S.seconds,guard.played];
  });
  assert.equal(before[1],0);
  await f.waitForFunction(t=>UI24.S.seconds>t,before[0]);
  await f.locator('body').press('F8');
  await f.waitForFunction(()=>UI24.R.paused&&UI24.R.quiet&&Events24.getStatus().paused);
  const frozen=await f.evaluate(()=>UI24.S.seconds);
  // Observe across a whole one-second clock tick while frozen.
  await f.evaluate(()=>new Promise(resolve=>setTimeout(resolve,1150)));
  assert.equal(await f.evaluate(()=>UI24.S.seconds),frozen);
  await page.keyboard.press('F8');
  await f.waitForFunction(()=>!UI24.R.paused&&UI24.R.quiet&&!Events24.getStatus().paused);
  await page.keyboard.press('F7');
  await f.waitForFunction(()=>!UI24.R.quiet&&!UI24.S.quiet);
  checks.push('26 F7 muted voice while timer advanced, F8 froze clock and event queue, F8 release kept F7');
  await f.evaluate(()=>Story24.action('repeat-cue','tangStart'));
  await f.waitForFunction(()=>guard.played===1&&guard.ended===1&&UI24.R.audio===null,null,{timeout:20000});
  await f.evaluate(()=>ClassSaves.save('已结束语音'));
  await f.locator('body').press('Alt+m');
  await page.waitForSelector(classMenu);
  await menu('load').click();
  await entry('已结束语音').waitFor();
  const count=await f.evaluate(()=>{
    Story24.action('repeat-cue','tangStart');
    guard.oldAudio=UI24.R.audio;
    guard.oldSlot=UI24.R.audioRequest;
    Events24.register({id:'guard-late',event:'guard-late',steps:[{delayMs:2500,action(){guard.staleEvent=true}}]});
    Events24.emit('guard-late',{verified:true,mode:'simulation'});
    guard.deadline=performance.now()+2700;
    return Events24.getStatus().pendingQueueCount;
  });
  assert.ok(count>0);
  await f.waitForFunction(()=>guard.played===2&&guard.oldAudio.currentTime>0&&!guard.oldAudio.paused&&!guard.oldSlot.signal.aborted);
  await entry('已结束语音').locator('[data-sv="load"]').click();
  await closed();
  const interrupted=await f.evaluate(()=>[guard.oldSlot.signal.aborted,guard.oldAudio.paused,guard.oldAudio.getAttribute('src'),!!UI24.R.audio,Events24.getStatus().pendingQueueCount]);
  assert.deepEqual(interrupted,[true,true,null,false,0]);
  await f.waitForFunction(()=>performance.now()>guard.deadline);
  assert.deepEqual(await f.evaluate(()=>[guard.played,guard.ended,guard.staleEvent]),[2,1,false]);
  checks.push('25 actual cached audio ended once, interrupted second playback on restore, no replay or stale delayed event');
  await verifyOriginal();
  assert.deepEqual(errors,[]);
  assert.deepEqual(foreign,[]);
  assert.deepEqual(sqlCalls,[]);
  const report={time:new Date().toISOString(),browser:browser.version(),fixture:'SQL reject-all proxy, injected real-mode metadata, isolated temporary store',checks,sqlCalls,errors,foreign,runtimeCalls};
  console.log(report);
  writeFileSync(join(evidence,'guard-report.json'),JSON.stringify(report,null,2));
} catch(e) {
  console.error(checks,errors,sqlCalls,foreign,runtimeCalls,await page?.locator('.ag-esc-toast').allTextContents());
  await shot('failure').catch(()=>{});
  throw e;
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
