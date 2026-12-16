// 只通过用户可见的控件执行。生产库不在回归范围，实测实例由 fixture 和 --qa 共同约束。
import assert from 'node:assert/strict'
import path from 'node:path'
import {statSync} from 'node:fs'
const click=(p,s)=>p.locator(s).click({timeout:8000})
const action=(a,scope='')=>scope+' [data-act="'+a+'"]'
const right=(p,node)=>p.locator(`[data-node="${node}"] .node-title`).click({button:'right'})
const pin=(p,id)=>click(p,'.pinned [data-v="'+id+'"]')
const app=(p,id)=>p.dblclick('.shortcuts [data-v="'+id+'"]')
const state=p=>p.evaluate(()=>{const {S}=UI24
  // AG12 lists earlier classroom media as well. Scope round counts to the unique QA prefix.
  const own=x=>!/^XH24_T[A-F0-9]{12}$/.test(S.meta.root) || x.file?.split('\\').pop().startsWith(S.meta.root)
  const history=S.meta.history.filter(own).sort((a,b)=>(a.finish||'').localeCompare(b.finish||''))
  const rank=x=>history.findIndex(h=>h.file===x.file)
  return {
  root:S.meta.root,folder:S.meta.paths.backup[0],trace:S.trace.length,
  // Verification may update a row's chain status. Compare actual media identity and file metadata.
  disk:S.meta.disk.filter(own).sort((a,b)=>rank(a)-rank(b)).map(x=>S.path==='C'?x:({
    file:x.file,bytes:x.bytes,mtimeMs:x.mtimeMs,modified:x.modified,source:x.source,readOnly:x.readOnly,error:x.error
  })),
  other:S.meta.disk.filter(x=>!own(x)).map(({file,bytes,mtimeMs})=>({file,bytes,mtimeMs})).sort((a,b)=>a.file.localeCompare(b.file)),
  bin:Object.keys(S.desk.bin),step:S.step,books:Object.keys(S.book),signed:!!S.signed,
  history:history.map(({id,file,size})=>({id,file,size})),
  databases:S.meta.databases.map(({name,state,owned})=>({name,state,owned}))
}})
const waitFiles=p=>p.waitForFunction(()=>!UI24.R.fileState&&!UI24.R.dialog?.loading&&!UI24.R.dialog?.sub?.loading&&!UI24.R.dialog?.sub?.child?.loading)
const feedback=async(p,expected)=>{
  await p.waitForFunction(()=>!Studio24.busy()&&!!UI24.R.dialog,null,{timeout:60000})
  const err=p.locator('.win-dialog:not([inert]) .win-alert')
  if(await err.count())throw Error('操作未通过：'+await err.first().innerText())
  const text=await p.locator('.win-feedback .feedback').innerText({timeout:5000})
  assert(text.replace('已成功完成','已完成').includes(expected),'预期 '+expected+'，实际 '+text)
  await click(p,action('dlg-ok','.win-feedback'))
}
const subOK=(p,type)=>click(p,action('sub-ok','.sub-'+type))
const cancel=(p,type)=>p.locator('.sub-'+type+' [data-act=dlg-back]').last().click()
const pageOf=(p,name)=>click(p,'[data-act=dlg-page][data-v='+name+']')
const getRow=(p,sel,name)=>p.locator(sel).filter({hasText:name})
const mounted=async(p,mode)=>{
  const {folder}=await state(p)
  assert.match(folder,/^[A-Z]:\\.+\\$/i)
  const folders=folder.split('\\').filter(Boolean)
  let part=''
  for(const name of folders){
    part+=name+'\\'
    if(mode==='picker'){
      const button=p.locator('.loc-folders [data-act=loc-dir]').filter({hasText:name})
      await button.last().click()
      await waitFiles(p)
      assert.equal(await p.inputValue('[data-w=pick-path]'),part)
    }else{
      await p.locator('.frame-pc .fs-items [data-entry]').filter({hasText:name}).first().dblclick()
      await waitFiles(p)
      assert.equal(await p.locator('.frame-pc .fs-address').getAttribute('title'),part)
    }
  }
  return folder
}
const activeHeader=(p)=>p.locator('.win-dialog:not([inert])').last().getAttribute('aria-label')
async function verifyBounds(p,what,selector='.win-dialog:not([inert])'){
  const result=await p.locator(selector).last().evaluate(el=>{
    const r=el.getBoundingClientRect(),f=el.querySelector('.win-foot .primary')
    const fits=b=>b.left>=0&&b.top>=0&&b.right<=innerWidth+.5&&b.bottom<=innerHeight+.5
    const footer=f?.getBoundingClientRect()
    return {box:fits(r),ok:!f||fits(footer)&&document.elementFromPoint(footer.left+footer.width/2,footer.top+footer.height/2)?.closest('button')===f,
      overflow:el.scrollWidth-el.clientWidth}
  })
  assert(result.box&&result.ok&&result.overflow<=2,what+' 窗口或确认按钮越界 '+JSON.stringify(result))
}
export async function backup(p,kind,root,shot=async()=>{}){
  const start=await state(p)
  const count=start.history.length
  await right(p,root)
  await p.locator('.pop-menu [data-v=tasks]').hover()
  await p.waitForSelector('.pop-menu [data-act=backup]')
  for(const menu of await p.locator('.pop-menu').all()){
    const b=await menu.boundingBox(),{width,height}=p.viewportSize()
    assert(b.x>=0&&b.y>=0&&b.x+b.width<=width&&b.y+b.height<=height)
  }
  if(kind==='D')await shot('14-task-menu')
  await click(p,'.pop-menu [data-act=backup]')
  await p.waitForSelector('.win-backup')
  await verifyBounds(p,'备份数据库')
  const row='.win-backup .device-list button'
  assert.equal(await p.inputValue('[data-w=kind]'),'D')
  if(kind==='D'){
    assert((await p.locator(row).innerText()).endsWith(root+'.bak'))
    assert(!await p.isChecked('[data-w=copy]'))
    await shot('15-backup')
  }else{
    await p.selectOption('[data-w=kind]',kind)
    assert.equal(await p.locator(row).innerText(),start.history.at(-1).file)
    await click(p,row)
    if(kind==='I'){
      await click(p,'[data-act=device-content]')
      await waitFiles(p)
      assert.equal(await activeHeader(p),'设备内容',await p.locator('.win-dialog:not([inert])').last().innerText())
      assert((await p.locator('.sub-content').innerText()).includes('湘农鲜达第一次完整备份'))
      await subOK(p,'content')
    }
    await click(p,'.win-backup [data-act=device-remove]')
    assert.equal(await p.locator(row).count(),0)
    assert.deepEqual((await state(p)).bin,start.bin)
    assert.deepEqual((await state(p)).disk,start.disk)
    await click(p,'.win-backup [data-act=device-add]')
    assert.equal(await activeHeader(p),'选择备份目标')
    await click(p,'.sub-add [data-act=device-browse]')
    if(kind==='I'){
      await cancel(p,'picker')
      assert.equal(await activeHeader(p),'选择备份目标')
      await p.keyboard.press('Escape')
      assert.equal(await p.locator(row).count(),0)
      await click(p,'.win-backup [data-act=device-add]')
      await click(p,'.sub-add [data-act=device-browse]')
    }
    const dir=await mounted(p,'picker')
    const filename=root+(kind==='I'?'_diff.bak':'_Log'+(count-1)+'.trn')
    if(kind==='I'){
      await p.fill('[data-w=pick-name]',root+'.bak')
      await subOK(p,'picker')
      assert.match(await p.locator('.sub-picker .win-alert').innerText(),/同名/)
    }
    await p.fill('[data-w=pick-name]',filename)
    await verifyBounds(p,'选择备份目标文件')
    if(kind==='I')await shot('16-add-diff')
    await subOK(p,'picker')
    assert.equal(await activeHeader(p),'选择备份目标')
    assert.equal(await p.inputValue('[data-w=sub-output]'),dir+filename)
    await subOK(p,'add')
    assert.equal(await p.locator(row).innerText(),dir+filename)
    assert.equal((await state(p)).trace,start.trace)
    if(kind==='I')await shot('17-diff')
  }
  await pageOf(p,'media')
  assert(await p.isChecked('[data-w=writeSub][value=append]'))
  if(kind==='L'){
    assert(await p.isChecked('[data-w=logaction][value=truncate]'))
    if(count===2)await shot('24-log-options')
  }
  await pageOf(p,'options')
  const label='湘农鲜达'+['第一次完整','第一次差异','第一次事务日志','第二次事务日志'][count]+'备份'
  await p.fill('[data-w=label]',label)
  await click(p,'.win-backup [data-act=dlg-ok]')
  await feedback(p,'已完成')
  const end=await state(p)
  assert.equal(end.history.length,count+1)
  assert.equal(end.disk.length,count+1)
  assert.deepEqual(end.other,start.other,'其他课堂介质不可改动')
  assert.deepEqual(start.disk,end.disk.slice(0,count))
}
function checkStat(file,root,folder,live){
  assert(file.file.startsWith(folder+root)&&file.bytes>0&&file.modified)
  if(!live){assert(file.sim);return}
  assert.match(root,/^XH24_T[A-F0-9]{12}$/)
  assert.equal(path.win32.dirname(file.file)+'\\',folder)
  assert(new RegExp('^'+root+'(?:\\.bak|_diff\\.bak|_Log[12]\\.trn)$').test(path.win32.basename(file.file)))
  const disk=statSync(file.file)
  assert.equal(file.bytes,disk.size,'文件字节数须来自本轮备份实盘')
  assert.equal(file.mtimeMs,disk.mtimeMs,'修改时间须来自实盘')
}
export async function explorer(p,live,shot,pass){
  const start=await state(p),{folder,root}=start,compare=start.disk.length===2
  const query=await p.inputValue('#sqlEditor'),result=await p.locator('.res-body').innerText()
  await click(p,'.frame-ssms [data-act=minimize]')
  if(await p.locator('.frame').count())await click(p,'[data-act=show-desk]')
  await app(p,'pc')
  await p.waitForSelector('.frame-pc.front')
  await waitFiles(p)
  if(compare){
    await shot('18-this-pc')
    await mounted(p,'pc')
    await click(p,'.frame-pc [aria-label=向上]')
    await click(p,'.frame-pc [data-act=fs-back]')
    await waitFiles(p)
    assert.equal(await p.locator('.frame-pc .fs-address').getAttribute('title'),folder)
    await click(p,'.frame-pc [data-act=fs-forward]')
    await p.keyboard.press('Control+l')
    await p.fill('.fs-address-edit','Z:\\未获准的路径')
    await p.keyboard.press('Enter')
    assert.match(await p.locator('.fs-error').innerText(),/找不到/)
    await p.keyboard.press('Control+l');await p.fill('.fs-address-edit',folder);await p.keyboard.press('Enter')
    await waitFiles(p)
  }
  assert.equal(await p.locator('.frame-pc .fs-address').getAttribute('title'),folder)
  await p.keyboard.press('F5')
  await waitFiles(p)
  const sizeHeader=p.locator('.frame-pc th.col-bytes'),bySize=[...start.disk,...start.other].map(x=>x.bytes).sort((a,b)=>a-b)
  const direction=()=>sizeHeader.getAttribute('aria-sort')
  for(let i=0;i<2;i++){
    const desc=await direction()==='ascending'
    await click(p,'.frame-pc [data-act=fs-sort][data-v=bytes]')
    assert.equal(await direction(),desc?'descending':'ascending')
    const sizes=await p.locator('.frame-pc td[data-bytes]').evaluateAll(els=>els.map(el=>Number(el.dataset.bytes)))
    assert.deepEqual(sizes,desc?[...bySize].reverse():bySize)
  }
  if(await direction()==='descending')await click(p,'.frame-pc [data-act=fs-sort][data-v=bytes]')
  for(const item of start.disk){
    checkStat(item,root,folder,live)
    const tr=getRow(p,'.frame-pc [data-entry]',path.win32.basename(item.file))
    assert.equal(Number(await tr.locator('[data-bytes]').getAttribute('data-bytes')),item.bytes)
    assert.equal(await tr.locator('[data-time]').getAttribute('data-time'),item.modified)
  }
  if(compare)await p.keyboard.press('Control+a')
  await shot(compare?'19-compare-bak':'25-all-files')
  const tr=getRow(p,'.frame-pc [data-entry]',root+'.bak')
  await tr.click()
  await tr.click({button:'right'})
  assert(await p.locator('.fs-menu [data-act=fs-delete]').isDisabled())
  await click(p,'.fs-menu [data-act=fs-props]')
  const desc=await p.locator('.fs-properties').innerText()
  assert(desc.includes(folder)&&desc.includes(start.disk[0].bytes.toLocaleString('zh-CN')))
  if(compare)await shot('20-properties')
  await p.keyboard.press('Escape')
  await p.keyboard.press('Delete')
  assert.equal(await p.locator('.fs-popup').count(),0)
  assert.deepEqual((await state(p)).bin,start.bin)
  await pin(p,'ssms')
  assert.equal(await p.inputValue('#sqlEditor'),query)
  assert.equal(await p.locator('.res-body').innerText(),result)
  assert.deepEqual(await state(p),start)
  pass((live?'实连':'模拟')+'资源管理器逐级目录、排序、只读属性与 '+bySize.length+' 个介质长度和时间核对，切回 SSMS 查询结果保持')
}

export async function restore(p,{target,recover='yes',point='',diff=false},shot=async()=>{}){
  const start=await state(p),{root}=start,first=target.endsWith('_Full')
  await right(p,'databases')
  await click(p,'.pop-menu [data-act=restore]')
  await p.waitForSelector('.win-restore')
  assert.equal(await p.locator('.plan tbody tr').count(),0)
  if(point){
    await p.selectOption('[data-w=database]',root)
    assert.equal(await p.locator('.plan input:checked').count(),4)
  }else{
    await p.check('[data-w=source][value=device]')
    await click(p,'.win-restore [data-act=devices]')
    assert.equal(await p.inputValue('[data-w=mediaType]'),'file')
    assert.equal(await p.locator('.sub-devices .device-name').count(),0)
    await click(p,'.sub-devices [data-act=device-add]')
    if(first){
      await mounted(p,'picker')
      await p.keyboard.press('Escape')
      assert.equal(await activeHeader(p),'选择备份设备')
      await cancel(p,'devices')
      assert.equal(await p.locator('.plan tbody tr').count(),0)
      await click(p,'.win-restore [data-act=devices]')
      await click(p,'.sub-devices [data-act=device-add]')
    }
    await mounted(p,'picker')
    const filename=root+(diff?'_diff.bak':'.bak')
    for(const f of start.disk){
      const tr=getRow(p,'.loc-files [data-medium]',path.win32.basename(f.file))
      assert.equal(Number(await tr.locator('[data-bytes]').getAttribute('data-bytes')),f.bytes)
      assert.equal(await tr.locator('[data-time]').getAttribute('data-time'),f.modified)
    }
    if(first){
      await p.fill('[data-w=pick-name]',root+'_missing.bak')
      await subOK(p,'picker')
      assert.match(await p.locator('.sub-picker .win-alert').innerText(),/不存在/)
    }
    await click(p,'[data-act=loc-file][data-v="'+filename+'"]')
    assert.equal(await p.inputValue('[data-w=pick-name]'),filename)
    await verifyBounds(p,'定位备份文件')
    if(first)await shot('21-locate-backup')
    await subOK(p,'picker')
    assert.equal(await activeHeader(p),'选择备份设备')
    assert.equal(await p.locator('.sub-devices .device-name').innerText(),start.folder+filename)
    assert.equal(await p.locator('.plan tbody tr').count(),0)
    if(first){
      await shot('22-device-list')
      await click(p,'.sub-devices [data-act=device-remove]')
      await click(p,'.sub-devices [data-act=device-add]')
      await mounted(p,'picker')
      await click(p,'[data-act=loc-file][data-v="'+filename+'"]')
      await subOK(p,'picker')
    }
    await subOK(p,'devices')
    await waitFiles(p)
    assert.equal(await activeHeader(p),'还原数据库',await p.locator('.win-dialog:not([inert])').last().innerText())
    assert.equal(await p.locator('.plan tbody tr').count(),1)
    assert.equal(await p.locator('.plan input:checked').count(),1)
    assert.equal(await p.locator('.plan input:checked').getAttribute('data-id'),start.history[diff?1:0].id)
    assert.equal(await p.inputValue('[data-w=target]'),root)
  }
  assert.deepEqual(await state(p),start,'确定选文件不可执行还原')
  await p.fill('[data-w=target]',target);await p.keyboard.press('Tab')
  assert((await p.locator('.win-db-title').innerText()).includes(target))
  if(first){
    await shot('23-restore-plan')
    await click(p,'.win-restore [data-act=dlg-ok]')
    assert.match(await p.locator('.win-restore .win-alert').innerText(),/还原为/)
    assert.deepEqual(await state(p),start)
  }
  if(point){
    await shot('26-history')
    await click(p,'[data-act=timeline]')
    await p.check('[data-w=sub-mode][value=point]')
    const [date,time]=point.split(' ')
    await p.fill('[data-w=sub-date]',date)
    await p.fill('[data-w=sub-time]',time)
    await shot('27-timeline')
    await subOK(p,'timeline')
    assert.equal(await activeHeader(p),'还原数据库')
    assert.equal(await p.locator('.plan input:checked').count(),4)
    assert((await p.locator('.win-restore .win-main').innerText()).includes(point))
  }
  await pageOf(p,'files')
  for(const [i,ext] of ['.mdf','_log.ldf'].entries()){
    const f=await p.inputValue('[data-w=file'+i+']')
    assert(f.endsWith('\\'+target+ext),'还原文件路径不正确')
  }
  if(first){
    await shot('28-restore-files')
    const grip=p.locator('.col-grip'),b=await grip.boundingBox()
    const dest=p.locator('[data-w=file0]')
    const width=(await dest.boundingBox()).width
    await p.mouse.move(b.x+b.width/2,b.y+b.height/2)
    await p.mouse.down()
    await p.mouse.move(Math.min(p.viewportSize().width-1,b.x+45),b.y+b.height/2,{steps:4})
    await p.mouse.up()
    assert((await dest.boundingBox()).width>width+8,'还原为列边界应可拖动')
    await grip.focus()
    await p.keyboard.press('End')
    assert(await dest.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'自动展开应露出整条新目标路径')
    await shot('32-restore-column')
    await p.keyboard.press('Home')
    assert.equal(await dest.inputValue(),(await p.evaluate(()=>UI24.S.meta.paths.data))+target+'.mdf')
  }
  await pageOf(p,'options')
  assert(!await p.isChecked('[data-w=replace]'))
  assert(!await p.isChecked('[data-w=tail]'))
  if(recover!=='yes')await p.selectOption('[data-w=recover]',recover)
  assert.equal(await p.inputValue('[data-w=recover]'),recover)
  if(recover==='no')await shot('29-norecovery')
  assert.equal((await state(p)).trace,start.trace)
  await verifyBounds(p,'还原数据库')
  await click(p,'.win-restore [data-act=dlg-ok]')
  await feedback(p,recover==='no'?'RESTORING':'ONLINE')
  const end=await state(p)
  assert(end.databases.find(d=>d.name===target).owned,'副本须属于本轮')
  assert.equal(end.trace,start.trace+1)
  assert.deepEqual(end.disk,start.disk)
}
export async function exerciseDesktop(p,shot,pass){
  await shot('00-desktop')
  await app(p,'pc')
  const f=p.locator('.frame-pc')
  const b=await f.boundingBox()
  await p.mouse.move(b.x+130,b.y+16)
  await p.mouse.down()
  await p.mouse.move(b.x+70,b.y+36,{steps:5})
  await p.mouse.up()
  assert((await f.boundingBox()).x<b.x)
  await click(p,'.frame-pc [data-act=maximize]')
  const w=await f.boundingBox()
  assert.equal(w.width,p.viewportSize().width)
  await p.dblclick('.frame-pc .frame-title strong')
  assert((await f.boundingBox()).width<w.width)
  await p.dblclick('.frame-pc [data-entry=practice]')
  await click(p,'[data-entry=note-1]');await p.keyboard.press('Delete')
  await click(p,'[data-act=fs-accept]')
  assert.deepEqual((await state(p)).bin,['note-1'])
  await click(p,'[data-act=show-desk]')
  await app(p,'bin')
  await shot('30-bin')
  await click(p,'.frame-bin [data-entry=note-1]');await click(p,'[data-act=fs-recover]')
  assert.deepEqual((await state(p)).bin,[])
  await pin(p,'pc')
  await click(p,'.frame-pc [data-entry=note-2]')
  await click(p,'.frame-pc [data-act=fs-delete]')
  await click(p,'[data-act=fs-accept]')
  await pin(p,'bin')
  await click(p,'[data-act=fs-empty]')
  await click(p,'.fs-popup footer [data-act=fs-cancel]')
  assert.deepEqual((await state(p)).bin,['note-2'])
  await click(p,'[data-act=fs-empty]')
  await click(p,'[data-act=fs-accept]')
  assert.deepEqual((await state(p)).bin,[])
  await click(p,'.frame-bin [data-act=close]')
  await click(p,'.frame-pc [data-act=fs-go][data-v=scripts]')
  await p.dblclick('.frame-pc [data-entry=sql-00]')
  assert.equal((await state(p)).trace,0)
  await click(p,'[data-act=show-desk]')
  await app(p,'ssms')
  assert.equal(await p.locator('.frame-ssms.front').count(),1)
  await click(p,'[data-act=show-desk]')
  await click(p,'[data-act=show-desk]')
  assert.equal(await p.locator('.frame-ssms.front').count(),1)
  await pin(p,'pc')
  await click(p,'.frame-pc .fs-nav [data-act=fs-go][data-v=home]')
  await click(p,'[data-act=show-desk]')
  pass('双击桌面、窗口拖动/还原/显示桌面、虚拟便签删除还原和清空、脚本关联只打开未执行通过')
}
export {verifyBounds,feedback,mounted}

// 三档分辨率补测。只在 file:// 的内存模拟器中准备一条超长显示路径，后续使用可见按钮。
export async function projection(p,dir,pass){
  const {width,height}=p.viewportSize()
  const shot=async name=>p.screenshot({path:path.join(dir,'vp-'+width+'x'+height+'-'+name+'.png')})
  p.setDefaultTimeout(7000)
  assert(p.url().startsWith('file:'))
  const db=await p.evaluate(()=>{
    const {S}=UI24
    if(S.path!=='C')throw Error('布局样例只允许在独立模拟运行')
    const m=Sim24.newSim(S.sid)
    const home='V:\\课程实验\\Microsoft SQL Server\\MSSQL15.EDUCATION\\MSSQL\\实训机房第一组\\'
    m.paths.backup[0]=m.mounts[0].path=home+'Backup\\'
    m.paths.data=m.paths.log=home+'Data\\'
    S.meta=m
    S.quiet=UI24.R.quiet=true
    const run=(op,params)=>{S.meta=Sim24.simulate(S.meta,{op,db:m.root,...params}).meta}
    run('exec',{db:'master',text:LAB24['00'].body})
    run('create',{target:m.root,model:'FULL'})
    run('exec',{text:LAB24['01'].body})
    S.sql.db=m.root
    UI24.zoom(3)
    return m.root
  })
  assert.equal(await p.evaluate(()=>UI24.S.font),1.5)
  try{
    const capture=async name=>{
      if([14,15,16,21,22,23,28,32].includes(Number(name.slice(0,2)))){
        if(!name.startsWith('14'))await verifyBounds(p,name)
        await shot(name)
      }
      if(name.startsWith('21')){
        const previous=await state(p)
        await p.keyboard.press('F8')
        await p.keyboard.press('Enter')
        await p.keyboard.press('F5')
        await p.evaluate(()=>document.querySelector('.sub-picker [data-act=sub-ok]').click())
        await p.keyboard.press('F8')
        assert.equal(await activeHeader(p),'定位备份文件')
        assert.deepEqual(await state(p),previous)
      }
    }
    await backup(p,'D',db,capture)
    await p.evaluate(()=>{
      const {S}=UI24
      S.meta=Sim24.simulate(S.meta,{op:'exec',db:S.meta.root,text:LAB24['02'].body}).meta
      UI24.render()
    })
    await backup(p,'I',db,capture)
    await explorer(p,false,async name=>{
      if(name.startsWith('19')||name.startsWith('20'))await shot(name)
    },()=>{})
    await restore(p,{target:db+'_Full'},capture)
    pass(width+'×'+height+' 150% 逐级长路径、二级菜单、差异文件、资源管理器、设备选择、F8 拦截与另库还原通过')
  }catch(e){await shot('last-failure');throw e}
}

// 两个文件窗口读取同一份离线介质故障，不接触真实备份和目录。
export async function fileFaults(p,dir,pass){
  assert(p.url().startsWith('file:'))
  const initial=await state(p),name=initial.root+'.bak'
  await p.evaluate(()=>{
    const {S}=UI24
    if(S.path!=='C')throw Error('故障注入只允许模拟')
    S.meta.disk[0]={file:S.meta.disk[0].file,error:'找不到文件或目录。请核实介质是否仍在原位置，再刷新。',code:'ENOENT'}
  })
  await pin(p,'pc');await waitFiles(p)
  assert.match(await p.locator('.frame-pc .fs-error').innerText(),/找不到文件/)
  await p.screenshot({path:path.join(dir,'fault-missing.png')})
  await pin(p,'ssms')
  await right(p,'databases')
  await click(p,'.pop-menu [data-act=restore]')
  await p.check('[data-w=source][value=device]')
  await click(p,'.win-restore [data-act=devices]')
  await click(p,'.sub-devices [data-act=device-add]')
  await mounted(p,'picker')
  assert(await p.locator('.sub-picker [data-act=loc-file][data-v="'+name+'"]').isDisabled())
  await p.fill('[data-w=pick-name]',name)
  await subOK(p,'picker')
  assert.match(await p.locator('.sub-picker [role=alert]').innerText(),/找不到/)
  await p.evaluate(()=>{
    const m=UI24.S.meta
    m.mounts[0].error='没有读取权限。请由教师核对目录权限。'
    m.disk=m.disk.map(x=>({file:x.file,code:'EACCES',error:m.mounts[0].error}))
  })
  await click(p,'[data-act=loc-refresh]')
  await waitFiles(p)
  await subOK(p,'picker')
  assert.match(await p.locator('.sub-picker [role=alert]').innerText(),/权限/)
  await p.screenshot({path:path.join(dir,'fault-denied.png')})
  for(let i=0;i<3;i++)await p.keyboard.press('Escape')
  await pin(p,'pc');await waitFiles(p)
  assert.match(await p.locator('.frame-pc .fs-error').innerText(),/权限/)
  const after=await state(p)
  for(const k of ['trace','books','databases','bin','signed'])assert.deepEqual(after[k],initial[k])
  pass('模拟缺失及拒绝访问时，资源管理器与定位窗口一致报错，禁用设备，未提交还原或新增证据')
}
