// Run with node work/codex/ag16-save-system/tests/menu.mjs. No SQL Server instance.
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
const packed=process.env.AG16_PACKAGE==='1';
const server=packed?null:createAg11Server({dataDir:mkdtempSync(join(tmpdir(),'ag16-menu-')),fixture:{},sql});
if(!packed) await new Promise((ok,fail)=>server.once('error',fail).listen(4371,'127.0.0.1',ok));
const origin=packed?'http://127.0.0.1:4376':'http://127.0.0.1:4371';
let browser,page;
const shot=(id)=>packed?Promise.resolve():page.screenshot({path:join(evidence,'menu-'+id+'.png')});
const menu=(name)=>page.locator('[data-menu-id="'+name+'"]');
const action=(cmd,key)=>page.locator('[data-sv="'+cmd+'"]'+(key!==undefined?'[data-key="'+key+'"]':''));
const entry=(name)=>page.locator('[data-entry]').filter({hasText:name});
const classMenu='#overlay-console.is-open';
async function visibleAndClickable(selector){
  const issues=await page.locator(selector).evaluateAll(nodes=>nodes.filter(node=>{
    const r=node.getBoundingClientRect();
    return r.width<1 || r.height<1 || r.left<0 || r.right>innerWidth || r.top<0 || r.bottom>innerHeight ||
      !node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)) ||
      node.scrollWidth>node.clientWidth+1;
  }).map(n=>n.innerText));
  assert.deepEqual(issues,[]);
}
async function openConsole(frame){
  await frame.locator('body').press('Alt+m');
  await page.waitForSelector(classMenu);
  await menu('progress').waitFor();
}
async function waitClosed(){
  await page.waitForSelector(classMenu,{state:'detached'});
}
async function verifySix(frame){
  await waitClosed();
  await frame.waitForFunction(()=>UI24.S.step===6 && UI24.S.meta.databases.length===3 && !!UI24.S.meta.safe && !UI24.R.busy);
  const result=await frame.evaluate(()=>{
    const {path,meta:m}=UI24.S;
    const d=m.databases.find(d=>d.name===m.root);
    return [path,m.disk.length,m.history.length,d.data.Product.map(p=>p[2]),d.data.Orders.length,document.querySelector('#queryDb')?.value];
  });
  assert.deepEqual(result,['C',3,3,[59,39,88,68],5,'XiangNong_Lab']);
}
try {
  browser=await chromium.launch({headless:true,channel:'msedge'});
  for(const [width,height] of [[1024,768],[1366,768],[1920,1080]]){
    page=await browser.newPage({viewport:{width,height},acceptDownloads:true});
    page.setDefaultTimeout(8000);
    await page.route('**/*',route=>route.request().url().startsWith(origin+'/') ? route.continue():route.abort());
    if(packed)page.on('request',r=>{if(/\/api\/(connect|files|sql|backup|env\/|job)/.test(r.url()))sqlCalls.push(new URL(r.url()).pathname)});
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(origin);
    await page.locator('[data-episode-card="E24"]').first().click();
    await page.getByRole('button',{name:/开始授课|继续授课/}).first().click();
    await page.waitForSelector('iframe.ag11-e24-frame');
    await page.waitForSelector('.ag11-e24-veil',{state:'detached',timeout:20000});
    const frame=page.frames().find(f=>f.url().includes('/runtime/e24/'));
    await frame.waitForFunction(()=>globalThis.UI24?.S?.path==='C');
    await openConsole(frame);
    await menu('save').waitFor();
    await visibleAndClickable('[data-menu-id]');
    if(width===1366)await shot('pause-'+width);
    await menu('progress').click();
    assert.equal(await action('chapter').count(),9);
    await shot('chapters-'+width);
    await visibleAndClickable('[data-sv="chapter"]');
    const start=performance.now();
    await action('chapter',6).click();
    await verifySix(frame);
    const chapterMs=Math.round(performance.now()-start);
    await openConsole(frame);
    await menu('save').click();
    const name='课堂改价演示前 '+width;
    await page.fill('[name=save-name]',name);
    await action('save').click();
    await entry(name).waitFor();
    await entry(name).locator('[data-sv="important"]').click();
    await entry(name).getByText('取消重要').waitFor();
    await entry(name).locator('[data-sv="edit"]').click();
    await page.fill('[name=save-name]',name+' · 已核对');
    await page.locator('[name=save-name]').press('Enter');
    await entry(name+' · 已核对').waitFor();
    await entry(name).locator('[data-sv="archive"]').click();
    await entry(name).waitFor({state:'hidden'});
    await action('tab','archived').click();
    await entry(name).getByText('取消归档').click();
    await entry(name).waitFor({state:'hidden'});
    await action('tab','important').click();
    const downloading=page.waitForEvent('download');
    await entry(name).getByText('导出').click();
    const download=await downloading;
    assert.match(download.suggestedFilename(),/[\u4e00-\u9fa5]/);
    await page.locator('.sv-import').setInputFiles(await download.path());
    await page.getByText(/已导入独立副本/).waitFor();
    assert.ok(await page.locator('.sv-list article').count()>=2);
    await menu('resume').click();
    await waitClosed();
    await frame.locator('body').press('F5');
    await frame.click('.win-incident [data-act="dlg-ok"]');
    await frame.waitForFunction(()=>UI24.S.meta.databases[0].data.Product.every(p=>p[2]===1)&&!UI24.R.busy);
    await openConsole(frame);
    await menu('load').click();
    await entry(name).waitFor();
    await shot('load-'+width);
    await visibleAndClickable('.sv-tabs .ag-esc-btn,[data-sv="import"]');
    const before=performance.now();
    await entry(name).locator('[data-sv="load"]').click();
    await verifySix(frame);
    const loadMs=Math.round(performance.now()-before);
    await openConsole(frame);
    await menu('progress').click();
    await action('points').click();
    assert.ok(await action('point').count()>=12);
    await visibleAndClickable('[data-sv="point"]');
    if(width===1024)await shot('steps-'+width);
    const point=action('point').filter({hasText:/初始化/}).first();
    await point.click();
    await waitClosed();
    await frame.waitForFunction(()=>UI24.S.meta.databases.length===1 && UI24.S.meta.databases[0].data.Orders.length===3 && !UI24.S.meta.history.length);
    await openConsole(frame);
    await menu('load').click();
    await action('tab','undo').click();
    await action('load').first().click();
    await verifySix(frame);
    checks.push({width,height,chapterMs,loadMs,flow:'nine cards, chapter 6, named save, star, rename, archive, unarchive, export/import, F5 incident, load, initialization point, undo point jump'});
    console.log(checks.at(-1));
    await page.close();
  }
  assert.deepEqual(sqlCalls,[]);
  assert.deepEqual(errors,[]);
  writeFileSync(join(evidence,packed?'package-browser.json':'menu-report.json'),JSON.stringify({browser:browser.version(),checks,sqlCalls,errors},null,2));
} catch(e) {
  console.error(errors,sqlCalls,await page?.locator('.ag-esc-toast').allTextContents());
  await shot('failure').catch(()=>{});
  throw e;
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
}
