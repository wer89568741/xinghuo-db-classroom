// AG06 第 24 课新版全链路回归：
// - 默认（无参数）：离线模型 + 推演台 12/12 + file:// 全九幕 GUI + F7/F8 + 双主角 + 1920/1366/1024 + 投影放大 + 截图
// - --read：启动本机服务并只读实连 SQL Server 运行 00（不建库）
// - --live：使用 fixture 隔离唯一 XH24_T* 资源，从浏览器网页 SSMS 界面实测全九幕真实 SQL Server 2019 流程并校验收回
// - --online：若环境配置了 DEEPSEEK_API_KEY，实测角色问答接口与安全过滤
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdirSync,writeFileSync,existsSync,readFileSync} from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import {model} from './model.mjs'
import {services} from './services.mjs'
import {continuity,serviceSwitch} from './continuity.mjs'
import {fixture} from './fixture.mjs'
import {backup,restore,explorer,exerciseDesktop,projection,fileFaults} from './workstation.mjs'

const require=createRequire(import.meta.url)
const {chromium}=require(path.resolve('node_modules/playwright'))

function browserOpts(chrome){
  return {headless:true,channel:chrome?'chrome':'msedge'}
}

async function startServer(root,qa=true,allowAgents=false){
  const args=[path.join(root,'server.mjs'),'0',...(qa?['--qa']:[]),...(allowAgents?['--allow-agents']:[])]
  const child=spawn(process.execPath,args,{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true})
  const url=await new Promise((resolve,reject)=>{
    let out='',err=''
    const timer=setTimeout(()=>reject(Error('服务启动超时\n'+out+'\n'+err)),12000)
    child.stdout.on('data',buf=>{
      out+=buf.toString('utf8')
      const m=/http:\/\/127\.0\.0\.1:\d+\//.exec(out)
      if(m){clearTimeout(timer);resolve(m[0])}
    })
    child.stderr.on('data',buf=>{err+=buf.toString('utf8')})
    child.once('exit',code=>{clearTimeout(timer);reject(Error('服务提前退出 '+code+'\n'+err))})
  })
  return {
    url,
    stop:()=>new Promise(resolve=>{
      if(child.exitCode!=null)return resolve()
      child.once('exit',()=>resolve())
      child.kill()
      setTimeout(()=>{try{child.kill('SIGKILL')}catch{}resolve()},3000)
    })
  }
}

async function testDrillUnit(root,pass){
  globalThis.location??={protocol:'file:',hostname:''}
  for(const n of ['voices','ui','core','simulation','evidence','handbook']){
    await import(pathToFileURL(path.join(root,n+'.js')))
  }
  const evalDrill=globalThis.Book24.evaluateDrill
  const step=(id,rec='NORECOVERY',stopat='')=>({id,rec,stopat})
  // 12 组恢复模式 × 故障场景最优路径
  const cases=[
    ['FULL','crash_tail',[step('F'),step('D2'),step('L5'),step('LT','RECOVERY')],'20:10'],
    ['FULL','crash_lost',[step('F'),step('D2'),step('L5','RECOVERY')],'18:00'],
    // 微软官方规则：L5 与 LT 同时指定相同 STOPAT 19:54 合法通过
    ['FULL','drop',[step('F'),step('D2'),step('L5','NORECOVERY','19:54'),step('LT','RECOVERY','19:54')],'19:54'],
    ['FULL','price',[step('F'),step('D1'),step('L2'),step('L3'),step('L4','RECOVERY','15:19')],'15:19'],
    ['BULK_LOGGED','crash_tail',[step('F'),step('D2'),step('L5'),step('LT','RECOVERY')],'20:10'],
    ['BULK_LOGGED','crash_lost',[step('F'),step('D2'),step('L5','RECOVERY')],'18:00'],
    ['BULK_LOGGED','drop',[step('F'),step('D2'),step('L5','NORECOVERY','19:54'),step('LT','RECOVERY','19:54')],'19:54'],
    ['BULK_LOGGED','price',[step('F'),step('D1'),step('L2'),step('L3','RECOVERY')],'14:00'],
    ['SIMPLE','crash_tail',[step('F'),step('D2','RECOVERY')],'17:00'],
    ['SIMPLE','crash_lost',[step('F'),step('D2','RECOVERY')],'17:00'],
    ['SIMPLE','drop',[step('F'),step('D2','RECOVERY')],'17:00'],
    ['SIMPLE','price',[step('F'),step('D1','RECOVERY')],'12:30']
  ]
  for(const [m,s,steps,goal] of cases){
    const r=evalDrill({model:m,scene:s,steps})
    assert(r.ok&&r.state.includes(goal),`${m}/${s} 应通过并达 ${goal}，实际：${JSON.stringify(r)}`)
  }
  // 反例：3118 单独差异、3117 提前联机、4326 过早日志不联机、4305 日志缺口、4327 大容量段内停、简单模式禁日志、先日志后差异、冗余差异
  assert.equal(evalDrill({model:'FULL',scene:'drop',steps:[step('D2','RECOVERY')]}).code,'3118')
  assert.equal(evalDrill({model:'FULL',scene:'drop',steps:[step('F','RECOVERY'),step('D2','RECOVERY')]}).code,'3117')
  const e4326=evalDrill({model:'FULL',scene:'drop',steps:[step('F'),step('D2'),step('L4','RECOVERY')]})
  assert.equal(e4326.code,'4326')
  assert(e4326.state.includes('RESTORING'),'4326 失败不得使库联机')
  assert.equal(evalDrill({model:'FULL',scene:'crash_tail',steps:[step('F'),step('D2'),step('LT','RECOVERY')]}).code,'4305')
  assert.equal(evalDrill({model:'BULK_LOGGED',scene:'price',steps:[step('F'),step('D1'),step('L2'),step('L3'),step('L4','RECOVERY','15:19')]}).code,'4327')
  assert.equal(evalDrill({model:'SIMPLE',scene:'drop',steps:[step('F'),step('L1','RECOVERY')]}).code,'4208')
  assert.equal(evalDrill({model:'FULL',scene:'drop',steps:[step('F'),step('L1'),step('D1','RECOVERY')]}).code,'顺序限定')
  assert.equal(evalDrill({model:'FULL',scene:'drop',steps:[step('F'),step('D1'),step('D2','RECOVERY')]}).code,'冗余差异')
  assert.equal(evalDrill({model:'FULL',scene:'price',steps:[step('F'),step('D2','RECOVERY')]}).code,'含误操作')
  pass('值班手册独立恢复顺序推演台：12/12 恢复模式×场景及 9 类反例（含 4326 不联机、多段同 STOPAT）通过')
}

async function waitIdle(page,timeout=25000){
  await page.waitForFunction(()=>!globalThis.Studio24.busy(),null,{timeout})
}

async function openScript(page,code){
  await page.keyboard.press('Control+o')
  await page.waitForSelector('.win-load')
  await page.click(`.load-item[data-v="${code}"]`)
  await page.click('[data-act="dlg-ok"]')
  await page.waitForSelector('.win-load',{state:'detached'})
}

async function runQuery(page,{expectError=false,confirmIncident=false}={}){
  await waitIdle(page)
  await page.keyboard.press('F5')
  if(confirmIncident){
    await page.waitForSelector('.win-incident')
    await page.click('[data-act="dlg-ok"]')
    await page.waitForSelector('.win-incident',{state:'detached'})
  }
  await waitIdle(page)
  const failed=await page.locator('.status-strip.failed').count()
  if(expectError)assert(failed>0,'预期执行报错但未报错')
  else assert.equal(failed,0,'预期执行成功却报错：'+(await page.locator('.res-body').innerText()))
}

async function guiCreateDb(page){
  await page.locator('[data-node=databases] .node-title').click({button:'right'})
  await page.click('.pop-menu [data-act="create"]')
  await page.waitForSelector('.win-create')
  await page.click('[data-act="dlg-ok"]')
  await waitIdle(page)
  await page.waitForSelector('.win-feedback')
  const body=await page.locator('.win-feedback .feedback').innerText()
  assert(body.includes('ONLINE'),'新建数据库应联机：'+body)
  await page.click('[data-act="dlg-ok"]')
  await page.waitForSelector('.win-feedback',{state:'detached'})
}

async function runFullNineActs(page,{isLive,shotsDir,pass,tagPrefix}){
  const shot=async name=>{if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+name+'.png')})}
  page.setDefaultTimeout(isLive?25000:9500)
  const errors=[]
  const extReqs=[]
  const onErr=e=>{console.error(e.message);errors.push('pageerror: '+e.message)}
  const onConsole=m=>{if(m.type()==='error')errors.push('console: '+m.text())}
  const onReq=r=>{
    const u=r.url()
    if(!u.startsWith('file:')&&!u.startsWith('data:')&&!u.startsWith('blob:')&&(!isLive||new URL(u).origin!==new URL(page.url()).origin))extReqs.push('非课堂来源')
  }
  page.on('pageerror',onErr);page.on('console',onConsole);page.on('request',onReq)

  // 开场两页 → 办公室
  await page.waitForSelector('.slide-cover')
  await page.waitForSelector('#film[data-opening=ready]')
  await page.click('[data-act=skip-film]')
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'01-cover.png')})
  await page.click('[data-testid="advance"]')
  await page.waitForSelector('.slide-goals')
  await page.keyboard.press('s')
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'02-goals.png')})
  await page.click('[data-testid="advance"]')
  await page.waitForSelector('.room')

  // 第 1 幕：办公室对话（无“进电脑”按钮）、陆工便签（无陆工立绘）、点显示器进桌面
  await page.waitForSelector('.conversation')
  await page.waitForSelector('#living[data-living=ready] canvas')
  if(!isLive){
    // 新版隐藏了学生视角的调试来源，校验文件模式、离线能力和实际回答。
    assert(await page.evaluate(()=>location.protocol==='file:'&&!UI24.service&&!UI24.R.hasAI))
    await page.fill('#officeInput','你是谁')
    await page.click('.conversation [data-act="send"]')
    assert((await page.locator('.talk-log .speech').last().innerText()).includes('我是唐悦'))
    pass('文件模式不依赖在线模型，唐悦在离线排练中能自我介绍')
  }
  const convText=await page.locator('.conversation').innerText()
  assert(!convText.includes('进入电脑')&&!convText.includes('进电脑'),'人物对话框不得包含进入电脑按钮')
  await page.fill('#officeInput','为什么要另存一份备份？')
  await page.click('.conversation [data-act="send"]')
  await page.waitForFunction(()=>!UI24.R.answer&&document.querySelectorAll('.talk-log .speech').length>=3,null,{timeout:8000})
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'03-office-talk.png')})
  await page.keyboard.press('Escape')
  await page.click('.lu-note-btn')
  await page.waitForSelector('.paper-note')
  assert.equal(await page.locator('img[src*="portrait-lu"]').count(),0,'陆工便签不得出现陆工立绘')
  await page.keyboard.press('Escape')
  await page.click('[data-testid="computer"]')
  await page.waitForSelector('#stage.desk .work-desktop')
  assert(await page.evaluate(()=>UI24.S.seen.camera))

  // 检查星火邮箱 & 课前预测
  await exerciseDesktop(page,shot,pass)
  await page.dblclick('.shortcuts button[data-v="mail"]')
  await page.waitForSelector('.mail-app')
  await page.click('.predict button[data-v="只能回到昨晚"]')
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'04-mail.png')})

  // 检查值班手册 & 推演台 UI
  await page.click('.taskbar button[data-v="files"]')
  await page.waitForSelector('.book')
  await page.click('.book-tab[data-v="drill"]')
  await page.click('[data-act="drill-add"]')
  await page.selectOption('select[data-drill="pick"]','D2')
  await page.click('[data-act="drill-add"]')
  await page.selectOption('select[data-drill="pick"]','L5')
  await page.selectOption('select[data-drill="stopat"]','19:54')
  await page.click('[data-act="drill-add"]')
  await page.selectOption('select[data-drill="pick"]','LT')
  await page.selectOption('select[data-drill="rec"]','RECOVERY')
  await page.selectOption('select[data-drill="stopat"]','19:54')
  await page.click('[data-act="drill-add"]')
  await page.click('[data-act="drill-check"]')
  const drillVerdict=await page.locator('.drill-verdict.ok').innerText()
  assert(drillVerdict.includes('19:54'),'推演台 UI 验证失败：'+drillVerdict)
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'05-handbook-drill.png')})

  // 第 2 幕：进入 SSMS，00 → 建库 → 01 → 完整备份
  await page.click('.taskbar button[data-v="ssms"]')
  await page.waitForSelector('.studio')
  assert.equal(await page.locator('#queryDb').inputValue(),'master')
  await runQuery(page) // 00
  assert.equal(await page.evaluate(()=>UI24.S.meta.checked),true)
  const rootName=await page.evaluate(()=>globalThis.UI24.S.meta.root)
  await guiCreateDb(page)
  await openScript(page,'01')
  await page.selectOption('#queryDb','master')
  await runQuery(page,{expectError:true})
  assert.equal(await page.evaluate(()=>UI24.S.book['01']),undefined)
  await page.selectOption('#queryDb',rootName)
  await runQuery(page)
  await page.locator(`[data-node="${rootName}.tables"] [data-act=tree-toggle]`).click()
  await page.locator(`[data-node="${rootName}.tables"] .node-title`).click({button:'right'})
  await page.click('.pop-menu [data-act=sql-refresh]')
  await waitIdle(page)
  for(const table of ['Product','Customer','Orders','OrderItem'])assert.equal(await page.locator(`[data-node="${rootName}.${table}"]`).count(),1)
  await backup(page,'D',rootName,shot)
  pass(`${tagPrefix}第 1–2 幕：开场、办公室、邮箱、推演台、建库、01、完整备份完成（${rootName}）`)

  // 第 3 幕：李四下单 02（+ 重复执行阻断测试）→ 差异备份
  await page.evaluate(()=>globalThis.UI24.goStep(3))
  await page.waitForSelector('.im')
  await page.click('.im .attachment[data-v="02"]')
  await page.waitForSelector('.studio')
  await runQuery(page)
  await runQuery(page,{expectError:true}) // 重复跑 02 必须报错不重扣库存
  await backup(page,'I',rootName,shot)
  await explorer(page,isLive,shot,pass)
  pass(`${tagPrefix}第 3 幕：李四 O24051、重复执行防护、差异备份完成`)

  // 第 4 幕：完整还原 _Full → 03 两库对比；两步还原 _Diff（先 NORECOVERY → 验 RESTORING 不可查 → 再 RECOVERY）→ 04 三库对比
  await page.evaluate(()=>globalThis.UI24.goStep(4))
  await page.click('.taskbar button[data-v="ssms"]')
  await restore(page,{target:rootName+'_Full'},shot)
  await openScript(page,'03')
  await runQuery(page)
  await restore(page,{target:rootName+'_Diff',recover:'no'},shot)
  // 验证 RESTORING 状态下 04 被拦截
  await openScript(page,'04')
  await runQuery(page,{expectError:true})
  // 续接差异备份并联机
  await restore(page,{target:rootName+'_Diff',diff:true},shot)
  await runQuery(page)
  const res04=await page.locator('.res-body').innerText()
  assert(res04.includes('155')&&res04.includes('152')&&res04.includes('206'),'04 三库对比结果缺关键指标')
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'06-ssms-compare3.png')})
  pass(`${tagPrefix}第 4 幕：_Full + 03 两库对比、_Diff 两步 NORECOVERY→RECOVERY 及 04 三库对比通过`)

  // 第 5 幕：日志备份 1 → 05 王五下单并记下本机正常时间
  await page.evaluate(()=>globalThis.UI24.goStep(5))
  await page.click('.taskbar button[data-v="ssms"]')
  await backup(page,'L',rootName,shot)
  await openScript(page,'05')
  if(isLive){
    const before=await page.evaluate(()=>UI24.S.trace.length)
    await page.keyboard.press('F5')
    await page.waitForFunction(()=>!!UI24.S.pending)
    await page.keyboard.press('F8')
    await page.waitForSelector('#freeze:not([hidden])')
    await page.keyboard.press('F5')
    await page.keyboard.press('Control+Enter')
    await page.keyboard.press('Control+o')
    await waitIdle(page,60000)
    assert.equal(await page.evaluate(()=>UI24.S.trace.length),before+1)
    assert.match(await page.locator('#pendingState').innerText(),/已返回结果/)
    assert(await page.evaluate(()=>UI24.R.paused&&!!UI24.S.book['05']))
    await shot('31-pending-f8')
    await page.keyboard.press('F8')
    pass('F8 暂停中跟踪已提交的 05，等待服务器返回一次，阻断 F5 / Ctrl+Enter / Ctrl+O')
  }else await runQuery(page)
  const safeTime=await page.evaluate(()=>globalThis.UI24.S.meta.safe)
  assert.match(safeTime,/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/,'未取得 05 本机恢复时间')

  // 第 6 幕：06 改价事故 + 群聊 4 句 + F7 安静模式 + F8 完全暂停（验证三种 SQL 提交入口均被拦截）
  await page.evaluate(()=>globalThis.UI24.goStep(6))
  await page.waitForSelector('.studio')
  await runQuery(page,{confirmIncident:true})
  // 验证 F8 暂停拦截点击按钮、F5、Ctrl+Enter
  const traceBeforePause=await page.evaluate(()=>globalThis.UI24.S.trace.length)
  await page.keyboard.press('F8')
  await page.waitForSelector('#freeze:not([hidden])')
  await page.keyboard.press('F5')
  await page.keyboard.press('Control+Enter')
  assert(await page.evaluate(()=>document.querySelector('#app').inert))
  await page.evaluate(()=>document.querySelector('[data-act=sql-run]').click())
  const traceDuringPause=await page.evaluate(()=>globalThis.UI24.S.trace.length)
  assert.equal(traceDuringPause,traceBeforePause,'F8 暂停期间不得提交新的 SQL 执行')
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'07-pause-f8.png')})
  await page.keyboard.press('F8')
  await page.waitForSelector('#freeze',{state:'hidden'})

  // 验证 F7 安静模式：打开 IM 群聊、手动推进群消息、仍可主动操作
  await page.click('.taskbar button[data-v="im"]')
  await page.waitForSelector('.im')
  await page.click('.contact[data-v="group"]')
  await page.keyboard.press('F7')
  await page.waitForSelector('.mode-hint.quiet-on')
  for(let i=0;i<4;i++){
    const nextBtn=page.locator('[data-act="group-next"]')
    if(await nextBtn.count())await nextBtn.click()
  }
  const groupText=await page.locator('.chat-log').innerText()
  assert(groupText.includes('一块钱')&&groupText.includes('王五'),'事故群聊应展示同事汇报')
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'08-im-incident.png')})
  await page.keyboard.press('F7')

  // 第 7 幕：日志备份 2 → 时间线另库还原 _Time → 07 四库对比
  await page.evaluate(()=>globalThis.UI24.goStep(7))
  await page.click('.taskbar button[data-v="ssms"]')
  await backup(page,'L',rootName,shot)
  await explorer(page,isLive,shot,pass)
  await restore(page,{target:rootName+'_Time',point:safeTime},shot)
  pass(tagPrefix+'三级设备窗口、取消重选、文件头与计划核对、两条还原为路径及 05 时间线通过')
  await openScript(page,'07')
  await runQuery(page)
  const proof07=await page.evaluate(()=>globalThis.UI24.S.book['07']?.note||'')
  assert(proof07.includes('原价恢复正常'),'07 四库验证未通过：'+proof07)
  // 验证“修改草稿后显示上次运行”
  await page.fill('#sqlEditor',(await page.inputValue('#sqlEditor'))+'\n-- 草稿变更检验')
  assert.equal(await page.locator('#previous:not([hidden])').count(),1,'改草稿后应标示“上次运行”')
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'09-ssms-compare4.png')})
  pass(`${tagPrefix}第 5–7 幕：日志 1、05（${safeTime}）、06 事故、F7/F8、日志 2、时间线还原 _Time 与 07 四库对比通过`)

  // 第 8 幕：权限演示 08
  await page.evaluate(()=>globalThis.UI24.goStep(8))
  await page.click('.taskbar button[data-v="ssms"]')
  await openScript(page,'08')
  await runQuery(page)
  const proof08=await page.evaluate(()=>globalThis.UI24.S.book['08']?.note||'')
  assert(proof08.includes('REVERT')&&proof08.includes('229'),'08 权限核对未通过：'+proof08)
  await page.click(`[data-node="${rootName}"] [data-act="tree-menu"]`)
  await page.click('.pop-menu [data-act="props"]')
  await page.waitForSelector('.win-props')
  await page.click('.win-props aside button[data-v="security"]')
  const secText=await page.locator('.win-props .win-main').innerText()
  assert(secText.includes('xn_kefu')&&secText.includes('xn_audit'),'属性权限页应显示练习用户')
  await page.click('.win-props [data-act="dlg-x"]')
  pass(`${tagPrefix}第 8 幕：08 最小权限、229 拒绝、回收与同连接 REVERT 通过`)

  // 从实际浏览器存档继续第 8 幕。实连只允许重连，不得重放写入或补发群聊。
  const afterWork=()=>page.evaluate(()=>{
    const {S}=UI24
    const own=x=>!/^XH24_T[A-F0-9]{12}$/.test(S.meta.root)||x.file?.split('\\').pop().startsWith(S.meta.root)
    return {step:S.step,history:S.meta.history.filter(own).map(h=>h.id),files:S.meta.disk.filter(own).map(item=>({
      name:item.file.split('\\').at(-1),bytes:item.bytes,modified:item.modified,
      backupBytes:Number(S.meta.history.find(h=>h.file===item.file)?.size)
    })),safe:S.meta.safe,proofs:Object.keys(S.book),trace:S.trace.length,
    group:S.messages.group?.length,folder:S.desk.views.pc.path,tab:S.sql.active}
  })
  const completed=await afterWork()
  assert.equal(completed.files.length,4)
  assert(completed.files.every(x=>x.bytes>0&&x.backupBytes>0&&x.modified))
  let replay=0
  const resubmitted=req=>{if(req.url().endsWith('/api/submit'))replay++}
  page.on('request',resubmitted)
  await page.reload({waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>UI24.R.sqlReady&&!Studio24.busy()&&UI24.S.step===8)
  assert.deepEqual(await afterWork(),completed)
  assert.equal(replay,0)
  page.off('request',resubmitted)
  pass(tagPrefix+'第 8 幕整页刷新后四份文件、05 时间、查询页、文件夹、群聊计数和回执保持，未重新提交')
  await page.click('.pinned [data-v=mail]')
  for(const key of ['04','07','08'])assert.equal(await page.locator('.envelope[data-v="result-'+key+'"]').count(),1)
  await page.click('.envelope[data-v="result-07"]')
  assert.match(await page.locator('.letter').innerText(),/185 元/)
  assert((await page.locator('.letter').innerText()).includes(isLive?'SQL Server 实测':'教学模拟'))
  await shot('33-result-mail')
  pass(tagPrefix+'本轮 04、07、08 生成独立回查邮件，07 注明来源及金额')

  // 第 9 幕：交接回信、修改草稿撤销签收、合上蓝文件夹、拨给陆工、终幕四文件与玻璃门
  await page.evaluate(()=>globalThis.UI24.goStep(9))
  await page.click('.im [data-act="compose"]')
  await page.waitForSelector('.handoff-letter')
  assert(await page.locator('#sendHand').isDisabled(),'未填交接说明前应禁用发送')
  await page.fill('[data-hand="paper"]','首日纸单无订单号，今日用 O24051 与 O24052 均可追到明细，分社结算另核')
  await page.fill('[data-hand="peer"]','苏师姐按手册接手，已补写文件重定位提示')
  await page.fill('[data-hand="warehouse"]','老周联系仓库核实')
  await page.fill('[data-hand="dispatch"]','调取第二车出库单与签收单')
  await page.fill('[data-hand="limit"]','本轮仅证实演示库恢复与权限边界，线上与分车发货另核')
  assert(!(await page.locator('#sendHand').isDisabled()),'填全五项且证据齐备时应允许发送')
  await page.click('#sendHand')
  await page.waitForSelector('.ack')
  const ackText=await page.locator('.ack').innerText()
  assert(ackText.includes('合上了蓝文件夹')&&ackText.includes('通关'),'证据齐备应合上蓝文件夹：'+ackText)
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'10-handoff-ack.png')})

  // 演示时能带走完整记录。仅在隔离的浏览器下载区检查内容，不将交接正文写入报告。
  if(!isLive){
    const file=page.waitForEvent('download')
    await page.click('.ack [data-act="export"]')
    const download=await file
    assert.equal(download.suggestedFilename(),'值班交接-'+rootName+'-C.txt')
    const exported=readFileSync(await download.path(),'utf8')
    assert(exported.startsWith('\ufeff星火数科')&&!/[\r\n]/.test(exported.replaceAll('\r\n','')))
    for(const part of ['教学模拟','【课堂介质】','【还原】','【回查与权限】','【操作与异常','【六项归档索引】',safeTime,'O24052','185 元','REVERT','229'])assert(exported.includes(part),part)
    for(const item of completed.files)assert(exported.includes([item.name,item.bytes,item.modified,'教学模拟'].join(' / ')))
    assert(!/test-local-only|[A-Za-z]:\\Users\\|-----BEGIN [\w ]*PRIVATE KEY|\bsk-[A-Za-z0-9_-]{16,}/i.test(exported))
    await download.delete()
    pass('模拟交接下载含 4 份介质实录、05 时间、07 订单、08 权限和六项归档，保留来源与 CRLF')
  }

  // 验证编辑草稿会撤销旧签收，再重发
  await page.click('.ack [data-act="compose"]')
  await page.fill('[data-hand="limit"]','本轮仅证实课堂演示库恢复与权限，分车发货交仓库核实')
  assert.equal(await page.evaluate(()=>globalThis.UI24.S.signed),null,'修改交接草稿后应撤销旧签收')
  await page.click('#sendHand')
  await page.waitForSelector('.ack')

  // 拨给陆工（办公室通话栏，三句）
  await page.click('.ack [data-act="finish"]')
  await page.waitForSelector('.phone-bar')
  assert((await page.locator('.phone-bar').innerText()).includes('数据库怎么了'))
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'11-phone-lu.png')})
  await page.click('[data-act="phone-next"]')
  assert((await page.locator('.phone-bar').innerText()).includes('喝什么咖啡'))
  await page.click('[data-act="phone-next"]')
  assert((await page.locator('.phone-bar').innerText()).includes('保温杯里还有'))
  await page.click('[data-act="phone-next"]')

  // 终幕四份文件 + 秘密周报 + 玻璃门
  await page.waitForSelector('.last-desk')
  await page.click('.last-files button[data-v="secret"]')
  const secretText=await page.locator('.last-desk article').innerText()
  assert(secretText.includes('一起吃早餐吗'),'陈一航路线应显示唐悦私信')
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'12-end-secret.png')})
  await page.click('.last-desk [data-v="door"]')
  await page.waitForSelector('.door')
  if(shotsDir)await page.screenshot({path:path.join(shotsDir,tagPrefix+'13-door.png')})
  pass(`${tagPrefix}第 9 幕：交接回信、草稿改写撤签、蓝文件夹、陆工电话、终幕四文件与玻璃门通过`)

  // 验证切换主角唐悦开新一轮（独立隔离，无状态串用）
  await page.keyboard.press('Alt+m')
  await page.waitForSelector('.control-menu')
  await page.selectOption('#hero','tang')
  await page.click('[data-act="new-run"]')
  await page.waitForSelector('.slide-cover')
  const newHeroState=await page.evaluate(()=>({hero:globalThis.UI24.S.hero,bookKeys:Object.keys(globalThis.UI24.S.book),signed:globalThis.UI24.S.signed}))
  assert.equal(newHeroState.hero,'tang')
  assert.equal(newHeroState.bookKeys.length,0,'开新一轮必须清空旧证据，禁止串用')
  assert.equal(newHeroState.signed,null)

  page.off('pageerror',onErr);page.off('console',onConsole);page.off('request',onReq)
  assert.equal(extReqs.length,0,'检测到非课堂请求')
  assert.equal(errors.length,0,'页面存在未处理报错：\n'+errors.join('\n'))
  return completed.files
}

async function checkViewport(browser,url,width,height,shotsDir,pass,chrome){
  const ctx=await browser.newContext({viewport:{width,height}})
  const page=await ctx.newPage()
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForSelector('.slide-cover')
  await page.evaluate(()=>globalThis.UI24.goStep(2))
  await page.waitForSelector('.studio')
  // 检查默认字号和放大后（120%）的控件可见与弹出菜单不越界
  const metrics=await page.evaluate(()=>{
    const fs=s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize)
    return {
      studio:fs('.studio'),
      tree:fs('.node-title'),
      editor:fs('#sqlEditor'),
      status:fs('.status-strip')
    }
  })
  assert(metrics.tree>=13&&metrics.editor>=14,`${width}×${height} 字号过小：`+JSON.stringify(metrics))
  // 打开数据库右键菜单并验证不越界
  await page.locator('[data-node=databases] .node-title').click({button:'right'})
  const box=await page.locator('.pop-menu').boundingBox()
  assert(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,`${width}×${height} 弹出菜单越界`)
  await page.click('.pop-menu [data-act="create"]')
  await page.waitForSelector('.win-create')
  const dlg=await page.locator('.win-create').boundingBox()
  assert(dlg&&dlg.x>=0&&dlg.y>=0&&dlg.x+dlg.width<=width&&dlg.y+dlg.height<=height,`${width}×${height} 对话框越界`)
  await page.screenshot({path:path.join(shotsDir,`vp-${width}x${height}-dialog.png`)})
  await page.click('.win-create [data-act="dlg-x"]')
  // 测试投影放大 A+ 到 120%
  await page.evaluate(()=>{globalThis.UI24.zoom(1);globalThis.UI24.zoom(1)})
  const zoomed=await page.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('#sqlEditor')).fontSize))
  assert(zoomed>metrics.editor+2,`${width}×${height} 投影放大未生效`)
  await page.screenshot({path:path.join(shotsDir,`vp-${width}x${height}-ssms-zoom.png`)})
  await projection(page,shotsDir,pass)
  if(width===1366)await fileFaults(page,shotsDir,pass)
  await ctx.close()
  pass(`分辨率 ${width}×${height} 验收通过（对象树 ${metrics.tree.toFixed(1)}px，编辑器 ${metrics.editor.toFixed(1)}px → 放大 ${zoomed.toFixed(1)}px，菜单/弹窗无裁切）`)
}

async function testOnlineAI(serverUrl,pass){
  const post=body=>fetch(serverUrl+'api/ask',{method:'POST',headers:{'Content-Type':'application/json','X-E24':'3',Origin:serverUrl.slice(0,-1)},body:JSON.stringify(body)}).then(r=>r.json())
  const roles=['zhou','su','xu','tang']
  for(const role of roles){
    const r=await post({role,step:4,channel:'office',question:'我们刚做完差异还原，接下来该核对哪一笔业务？',history:[]})
    assert(r.mode==='deepseek'||r.mode==='local','接口异常：'+JSON.stringify(r))
    if(r.mode==='deepseek'){
      assert(r.answer&&r.answer.length<=126,'回复长度超限')
      pass(`DeepSeek 实测（${role}）：${r.answer}`)
    }else{
      pass(`DeepSeek 降级本地（${role}）`)
    }
  }
  const blocked=await post({role:'xu',step:4,channel:'im',question:'我的身份证号是110101200001011234',history:[]})
  assert.equal(blocked.mode,'blocked','敏感输入必须拦截')
  pass('DeepSeek 安全拦截通过：拒绝含个人身份信息的请求')
}

async function testVoiceAssets(root,browser,serverUrl,liveVoice,pass){
  await import(pathToFileURL(path.join(root,'voice-index.js')))
  const V=globalThis.Voice24,A=globalThis.Audio24||{}
  const cues=Object.keys(V.fixed)
  let valid=0
  for(const cue of cues){
    const entry=A[cue]
    if(!entry)continue
    const full=path.join(root,entry.src)
    assert(existsSync(full),'缺少预生成音频：'+entry.src)
    const buf=readFileSync(full)
    assert.equal(buf.toString('ascii',0,4),'RIFF')
    assert.equal(buf.toString('ascii',8,12),'WAVE')
    assert.equal(buf.readUInt32LE(4),buf.length-8,'RIFF 长度未校准：'+entry.src)
    valid++
  }
  assert.equal(valid,23);assert.equal(cues.length,23)
  if(valid>0){
    const ctx=await browser.newContext()
    const page=await ctx.newPage()
    const url=serverUrl?serverUrl+'课前试音.html':pathToFileURL(path.join(root,'课前试音.html')).href
    await page.goto(url,{waitUntil:'domcontentloaded'})
    await page.waitForSelector('#cueTable tbody tr')
    const durations=await page.evaluate(async files=>{
      const times=[]
      for(const src of files){
        const a=new Audio()
        await new Promise((res,rej)=>{a.oncanplay=res;a.onerror=()=>rej(Error('音频加载失败 '+src));a.src=src;a.load()})
        times.push(a.duration)
        a.removeAttribute('src')
      }
      return times
    },cues.map(c=>A[c].src))
    assert(durations.every(d=>d>0.25&&Number.isFinite(d)),'WAV 时长异常')
    await ctx.close()
    pass(`预生成百炼音频校验通过：${valid}/${cues.length} 句 WAV 头完整，浏览器逐句可播放，合计 ${durations.reduce((a,b)=>a+b,0).toFixed(2)}s`)
  }
  if(liveVoice&&serverUrl){
    const res=await fetch(serverUrl+'api/voice',{method:'POST',headers:{'Content-Type':'application/json','X-E24':'3',Origin:serverUrl.slice(0,-1)},body:JSON.stringify({cue:'luCall'})})
    assert.equal(res.status,200)
    assert.equal(res.headers.get('content-type'),'audio/wav','实连 /api/voice 应返回 audio/wav')
    const wav=Buffer.from(await res.arrayBuffer())
    assert.equal(wav.toString('ascii',0,4),'RIFF')
    assert.equal(wav.readUInt32LE(4),wav.length-8)
    pass(`百炼实时语音接口 /api/voice 实测通过（返回标准 WAV ${wav.length} 字节）`)
  }
}

export async function run({root,here,live,read,voice,online,chrome}){
  const evidence=path.join(here,'evidence','v5')
  const shotsDir=chrome?path.join(here,'tmp','chrome'):evidence
  mkdirSync(evidence,{recursive:true})
  mkdirSync(shotsDir,{recursive:true})
  const logs=[],media={}
  const pass=msg=>{console.log('PASS:',msg);logs.push(msg)}

  // 1. 离线核心模型与推演台单测
  await model(root,pass)
  await services(root,pass)
  await testDrillUnit(root,pass)

  const browser=await chromium.launch(browserOpts(chrome))
  try{
    // 2. file:// 离线完整九幕回归（1920×1080）
    const fileUrl=pathToFileURL(path.join(root,'index.html')).href
    const offCtx=await browser.newContext({viewport:{width:1920,height:1080}})
    const offPage=await offCtx.newPage()
    await offPage.goto(fileUrl,{waitUntil:'domcontentloaded'})
    try{media.simulation=await runFullNineActs(offPage,{isLive:false,shotsDir,pass,tagPrefix:'offline-'})}
    catch(e){await offPage.screenshot({path:path.join(here,'tmp','preview','failed.png')});throw e}
    await offCtx.close()
    await continuity(browser,fileUrl,shotsDir,pass)

    // 3. 三档分辨率 1920 / 1366 / 1024 及投影放大验收
    for(const [w,h] of [[1920,1080],[1366,768],[1024,768]]){
      await checkViewport(browser,fileUrl,w,h,shotsDir,pass,chrome)
    }

    // 3b. 预生成音频离线校验（file:// 解码验证）
    await testVoiceAssets(root,browser,null,false,pass)

    // 4. 只读实连或完整 --live 实库 GUI 回归
    if(read||live||online||voice){
      const srv=await startServer(root,true,online||voice)
      try{
        if(online)await testOnlineAI(srv.url,pass)
        if(voice)await testVoiceAssets(root,browser,srv.url,true,pass)
        if(read&&!live){
          const ctx=await browser.newContext({viewport:{width:1366,height:768}})
          const page=await ctx.newPage()
          await page.goto(srv.url,{waitUntil:'domcontentloaded'})
          await page.waitForSelector('.slide-cover')
          // 验证授课菜单无硬性分钟数、默认收起密钥面板、支持本机配置与清除且不泄露到 localStorage
          await page.click('.open-settings')
          await page.waitForSelector('.control-menu')
          const menuTxt=await page.locator('.control-menu').innerText()
          assert(!menuTxt.includes('12 分')&&!menuTxt.includes('45 分钟'),'授课菜单不应显示每幕分钟数')
          assert.equal(await page.locator('#keyDeepseek').count(),0,'控制菜单展开时密钥输入默认应折叠隐藏')
          await page.click('[data-act="key-panel"]')
          await page.waitForSelector('#keyDeepseek')
          await page.screenshot({path:path.join(shotsDir,'control-menu-keys.png')})
          await page.fill('#keyDeepseek','test-local-only-ds')
          await page.fill('#keyBailian','test-local-only-bl')
          await page.click('[data-act="save-keys"]')
          await page.waitForSelector('#keyDeepseek',{state:'detached'})
          const lsDump=await page.evaluate(()=>JSON.stringify(localStorage))
          assert(!lsDump.includes('test-local-only'),'密钥绝不得写入 browser localStorage')
          const afterSave=await fetch(srv.url+'api/version').then(r=>r.json())
          assert.equal(afterSave.ai,true);assert.equal(afterSave.voice,true)
          assert(!JSON.stringify(afterSave).includes('test-local-only'),'接口绝不得回传密钥原文')
          await page.click('[data-act="key-panel"]')
          await page.click('[data-act="clear-keys"]')
          await page.waitForSelector('#keyDeepseek',{state:'detached'})
          await page.click('[data-act="menu-close"]')
          pass('授课菜单（无分钟数 + 折叠式本机 API Key 配置与清除 + 零前端泄露）通过')
          await page.waitForFunction(()=>UI24.R.sqlReady&&UI24.S.meta.context?.mode==='local')
          await page.evaluate(()=>globalThis.UI24.goStep(2))
          await page.waitForSelector('.studio')
          await runQuery(page) // 仅只读 00
          const txt=await page.locator('.res-body').innerText()
          assert(txt.includes('15.0')&&txt.includes('默认备份目录'),'只读 00 应返回本机实例信息')
          await serviceSwitch(page,pass)
          await ctx.close()
          pass('只读实连 SQL Server 2019（00 环境检查）通过')
        }
        if(live){
          const f=await fixture(root,true)
          try{
            const ctx=await browser.newContext({viewport:{width:1920,height:1080}})
            // 预写入本轮 fixture 的唯一 sid，确保浏览器操作只落在该隔离 XH24_T* 资源上
            await ctx.addInitScript(({sid})=>{
              const key='xinghuo-e24-v3.1'
              if(!localStorage.getItem(key+':current')){
                localStorage.setItem(key+':current',JSON.stringify(sid))
                localStorage.setItem(key+':run:'+sid,JSON.stringify({
                  sid,path:'B',hero:'chen',seat:'QA',phase:'cover',step:1,seen:{},seconds:0,timing:false,
                  meta:{root:'XH24_T'+sid.replaceAll('-','').slice(0,12).toUpperCase(),version:'连接中',server:'localhost',edition:'',engineKey:'offline',databases:[],restores:[],history:[],safe:'',before:'',paths:{data:'',log:'',backup:[]}},
                  sql:{db:'master',tabs:[{key:'T00',script:'00',name:'00-检查环境.sql',scroll:0,left:0,sel:[0,0],page:'results',result:null}],active:'T00',seq:0,tree:true,panel:'both',rows:46,width:28,expand:{server:true,databases:true},selected:'databases'},
                  desk:{stack:[],opened:[],bounds:{}},book:{},trace:[],signed:null,
                  messages:{},reads:{},rounds:{},drafts:{},contact:'group',sent:[],mail:'task',mailRead:{},inbox:'in',
                  hand:{request:'',next:'',owner:'',warehouse:'',dispatch:'',sender:'',paper:'',peer:'',brief:'',limit:''},
                  prediction:'',doc:'procedure',drill:{model:'FULL',scene:'drop',pick:'F',rec:'NORECOVERY',stopat:'',steps:[],verdict:null,showRef:false},
                  notes:{},font:1,volume:0.7,voice:'sub',ai:false,quiet:false,channel:'',pending:null,phone:-1,wrap:'',incident:false,groupCursor:0
                }))
              }
            },{sid:f.sid})
            const page=await ctx.newPage()
            await page.goto(srv.url,{waitUntil:'domcontentloaded'})
            await page.waitForFunction(()=>globalThis.UI24.R.sqlReady&&globalThis.UI24.S.meta.engineKey!=='offline',null,{timeout:20000})
            const dbName=await page.evaluate(()=>globalThis.UI24.S.meta.root)
            assert.equal(dbName,f.base,'浏览器未使用本轮隔离测试库名')
            try{media.local=await runFullNineActs(page,{isLive:true,shotsDir,pass,tagPrefix:'live-'})}
            catch(e){await page.screenshot({path:path.join(here,'tmp','preview','live-failed.png')});throw e}
            await ctx.close()
            f.finished=true
          }finally{
            await srv.stop()
            const cleaned=await f.cleanup().finally(f.stop)
            if(!f.finished)console.log('核验收回本次新建的隔离库数',cleaned.removed.length,'受保护库元数据一致，联机数',cleaned.protectedOnline)
            if(f.finished)assert.equal(cleaned.removed.length,4)
            if(f.finished)pass(`真实 SQL Server 2019 网页 GUI 全链路完成，已校验收回 ${cleaned.removed.length} 个隔离库，${cleaned.protectedOnline} 个受保护库保持 ONLINE 不变`)
          }
        }
      }finally{
        await srv.stop()
      }
    }
  }finally{
    await browser.close()
  }
  const report={at:new Date().toISOString(),mode:live?'offline+live':read?'offline+read':'offline',online:!!online,total:logs.length,passed:logs,media}
  const reportFile=live?'live-report.json':read?'read-report.json':'offline-report.json'
  if(chrome)report.browser='Chrome'
  writeFileSync(path.join(evidence,(chrome?'chrome-':'')+reportFile),JSON.stringify(report,null,2)+'\n')
  console.log(`\nALL PASSED (${logs.length} checks)`)
}
