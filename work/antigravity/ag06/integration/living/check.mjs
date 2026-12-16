import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
const browser = await chromium.launch({headless:true,channel:'msedge'})
try {
  const errors = []
  const page = await browser.newPage({ viewport:{width:1344,height:756} })
  page.on('pageerror',e => errors.push(e.message))
  page.on('requestfailed',r => errors.push(r.url().split('/').at(-1)))
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype
    const draw = proto.drawImage
    window.framesDrawn = 0
    proto.drawImage = function(image, ...args) {
      if (image?.src?.includes('bg-clean-')) window.framesDrawn++
      return draw.apply(this, [image,...args])
    }
    window.office = {phase:'cover',hero:'chen',quiet:false,paused:false,talk:null,phone:false}
    window.sync = args => Living24.sync(document.getElementById('living'), Object.assign(office,args))
  })
  await page.goto(new URL('check.html', import.meta.url).href)
  const sync = args => page.evaluate(o => sync(o), args)
  await sync({})
  await page.waitForFunction(() => ['ready','error'].includes(living.dataset.living),null,{timeout:8000})
  assert.deepEqual(errors,[])
  assert.equal(await page.getAttribute('#living','data-living'),'ready')
  async function assertRunning(expected) {
    const before = await page.evaluate(() => framesDrawn)
    await page.waitForTimeout(350)
    const after = await page.evaluate(() => framesDrawn)
    assert.equal(after > before, expected)
  }
  await assertRunning(false)
  await sync({phase:'office'})
  await assertRunning(true)
  await page.locator('canvas').screenshot({path:fileURLToPath(new URL('office.jpg',import.meta.url))})
  assert.equal(await page.locator('[data-bounds]').count(),3)
  await page.locator('.monitor-target').click({timeout:1200})
  await sync({talk:'xu'})
  await sync({quiet:true})
  await assertRunning(true)
  await sync({paused:true})
  await assertRunning(false)
  await sync({paused:false,quiet:false,talk:null})
  await assertRunning(true)
  await sync({phase:'desk'})
  await assertRunning(false)
  await page.evaluate(() => {
    const btn = document.querySelector('[data-v=tang]')
    btn.dataset.v='chen'
    const m = document.querySelector('.monitor-target')
    m.style.left='54.911%'
    m.style.width='8.56%'
  })
  await sync({hero:'tang',phase:'office'})
  await assertRunning(true)
  await page.locator('.monitor-target').click({timeout:1200})
  await page.evaluate(() => {for(let i=0;i<20;i++)sync({})})
  assert.equal(await page.locator('canvas').count(),1)
  await sync({phone:true})
  await assertRunning(false)
  // 只在离线测试页固定随机数与时钟，触发唐悦起身去咖啡机，确认动态点击区跟随，
  // 交谈停止脚步、再按 F7 后即使交谈中断也会正常回座。
  const track = await page.evaluate(() => {
    const button = document.querySelector('[data-v=chen]')
    button.dataset.v = 'tang'
    const rect = () => button.getBoundingClientRect().x
    let tick, time = performance.now()
    const request = window.requestAnimationFrame, random = Math.random
    try {
      Math.random = () => 0.08
      window.requestAnimationFrame = cb => { tick = cb; return 7 }
      const advance = n => { for(let i=0;i<n;i++) tick(time += 52) }
      sync({phone:false,hero:'chen'})
      const seat = rect()
      advance(162)
      const walking = rect()
      sync({talk:'tang'})
      const greet = rect()
      advance(17)
      const held = rect()
      sync({quiet:true})
      sync({talk:null})
      advance(180)
      const home = rect()
      sync({phase:'desk'})
      return {seat,walking,greet,held,home}
    } finally {
      window.requestAnimationFrame = request
      Math.random = random
    }
  })
  console.log(track)
  assert.ok(Math.abs(track.walking - track.seat)>60)
  assert.ok(Math.abs(track.greet - track.held)<3)
  assert.ok(Math.abs(track.seat - track.home)<3)
  assert.equal(await page.getAttribute('#living','data-living'),'ready')
  assert.deepEqual(errors,[])
  console.log('PASS · Edge file:// · actors · both monitors · quiet · pause · offstage · phone · stable mount')
} finally { await browser.close() }
