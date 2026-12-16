// AG16 teacher acceptance. All classroom interactions use visible UI only.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PW_PATH || 'playwright')
const out = fileURLToPath(new URL('../evidence/', import.meta.url))
const artifact = suffix => join(out, 'teacher-' + suffix)
const temp = mkdtempSync(join(tmpdir(), 'ag16-teacher-'))
const fixture = join(temp, 'fixture.json')
writeFileSync(fixture, '{}')
const port = 4374, home = 'http://127.0.0.1:' + port + '/'
const srv = spawn(process.execPath, ['public/platform/server/serve.mjs','--port', String(port), '--qa', '--fixture', fixture, '--data-dir',join(temp,'data')], {windowsHide:true, stdio:['ignore','pipe','inherit']})
let browser,page,studio,recording=true,frames=0
const evidence=[]
async function record() {
 while(recording) {
   const start=Date.now()
   if(page && !page.isClosed()) {
     const data=await page.screenshot({type:'jpeg',quality:88,timeout:1300}).catch(()=>null)
     if(data)writeFileSync(join(temp,frames++ + '.jpg'),data)
   }
   await delay(Math.max(1,200-Date.now()+start))
 }
}
async function capture(name,note) {
  await delay(400)
  await page.screenshot({path:artifact(name+'.png')})
  evidence.push({name,note,videoSeconds:frames/5})
  console.log(name,note)
  await delay(400)
}
async function step(name) {
  await esc()
  await click('章节选择')
  await click('按实验步骤进入')
  await click(name)
  await visible('章节选择').waitFor({state:'hidden'})
  await delay(500)
}
async function prices() {
  await see(/查询已完成（模拟）/,studio)
  const rows=(await studio.locator('body').innerText()).split('\n').filter(line=>/^\d\s+P[1-4]\s/.test(line))
  assert.deepEqual(rows.map(line=>line.trim().split(/\s+/).slice(-2)),[['1','38'],['1','57'],['1','19'],['1','34']])
  return rows
}
const delay = ms => new Promise(r=>setTimeout(r,ms))
const visible = (s, f=page) => f.getByText(s,{exact:true}).filter({visible:true}).first()
const click = async (s,f=page) => { await visible(s,f).click(); await delay(300) }
const esc = async () => {await page.keyboard.press('Escape');await visible('章节选择').waitFor()}
const see = async (pattern,f=page) => f.getByText(pattern).filter({visible:true}).first().waitFor()
const tail = async(f=page,n=650)=>console.log((await f.locator('body').innerText()).slice(-n))
const press = async () => click('执行(X)',studio)
async function open(verb) {
  browser = await chromium.launchPersistentContext(join(temp,'profile'),{channel:'msedge',headless:true,viewport:{width:1440,height:900}})
  page = browser.pages()[0]
  page.setDefaultTimeout(5000)
  await page.route('**/*', route=>route.request().url().startsWith(home)?route.continue():route.abort())
  await page.goto(home)
  await click('陆工休假的一天')
  if(verb==='继续授课')await capture('05-launch','原配置重开 Edge，核验续讲入口')
  await click(verb)
  await page.locator('iframe:visible').first().waitFor()
  studio = page.frameLocator('iframe:visible').first()
  await see(/教学模拟/,studio)
  await delay(600)
}
async function chapter(n) {
  await esc()
  await click('章节选择')
  await page.getByText('进入本幕 →',{exact:true}).nth(n-1).click()
  await visible('章节选择').waitFor({state:'hidden'})
  await delay(500)
}
const video=record()
try {
  await new Promise((resolve,reject)=>{
    srv.stdout.on('data', data=>{if(String(data).includes(home))resolve()})
    srv.once('exit',()=>reject(Error('Server exited')))
    setTimeout(()=>reject(Error('startup timeout')),8000).unref()
  })
  await open('开始授课')
  console.log('Edge', browser.browser().version())
  await chapter(6)
  await see(/06-仅限练习库/,studio)
  await see(/05 记录.*11:08:02/,studio)
  await capture('01-sixth','从开场直入第六幕，05 记录及 06 脚本在场')
  await studio.locator('select:visible').selectOption({label:'master'})
  await press()
  await see(/执行失败/,studio)
  await see(/切换到原练习库 XiangNong_Lab/,studio)
  await capture('02-error','故意选错 master 后执行失败')
  await esc()
  await click('重新演示本幕')
  await visible('章节选择').waitFor({state:'hidden'})
  await see(/数据库: XiangNong_Lab/,studio)
  await press()
  await click('确认执行 06',studio)
  const before=await prices()
  await capture('03-incident','重演后确认执行，四行商品均为 1 元')
  await esc()
  await click('保存进度')
  await page.locator('input:visible').fill('一元事故四行对照')
  await page.getByText('保存进度',{exact:true}).last().click()
  await see(/进度已保存/)
  await see(/5 单 · 3 库 · 3 份备份 · 原库一元/)
  await capture('04-save','新建一元事故四行对照')
  await click('继续授课')
  await chapter(5)
  await see(/打开 05-王五下单/,studio)
  await delay(1700)
  await browser.close()
  await open('继续授课')
  await see(/打开 05-王五下单/,studio)
  await esc()
  await see(/阶段：第 5 幕/)
  await click('读取存档')
  await see(/自动续讲 · 第五幕/)
  await see(/4 单 · 3 库 · 2 份备份 · 原价正常/)
  await capture('06-continue','关闭浏览器重开，继续授课进入第五幕')
  await click('手动')
  await visible('一元事故四行对照').waitFor()
  await click('继续使用')
  await visible('章节选择').waitFor({state:'hidden'})
  assert.deepEqual(await prices(),before)
  await capture('07-restored','恢复第六幕，四行逐项与存档前相同')
  await step('第七幕　四库对比之前')
  await see(/07-四库对比/,studio)
  await press()
  await see(/查询已完成（模拟）/,studio)
  await tail(studio,800)
  await capture('08-skip','跳过日志二和时间点还原操作')
  await step('第六幕　王五已下单 · 误改价之前')
  await see(/06-仅限练习库/,studio)
  await press()
  await click('确认执行 06',studio)
  assert.deepEqual(await prices(),before)
  await capture('09-replay','跳回王五下单后，重新演示 06，四行一致')
  writeFileSync(artifact('checks.json'), JSON.stringify({edge:browser.browser().version(),before,evidence},null,2))
} catch(e) {
 console.error(e.message)
 if(page&&!page.isClosed()){await tail(); if(studio)await tail(studio,350).catch(()=>{})}
 process.exitCode=1
} finally {
 recording=false
 await video
 srv.kill()
 await browser?.close()
}
if(!process.exitCode) {
 const ffmpeg=process.env.FFMPEG || execFileSync('python',['-c','import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'],{encoding:'utf8'}).trim()
 execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-framerate','5','-i',join(temp,'%d.jpg'),'-vf','scale=1280:800','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',artifact('rescue.mp4')],{windowsHide:true})
 execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-i',artifact('rescue.mp4'),'-f','null','-'],{windowsHide:true})
 console.log('video',frames/5,'s')
}
