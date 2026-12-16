import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {lstatSync,readdirSync,readFileSync,realpathSync} from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

export const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex').toUpperCase()
export function inventory(folder){
  const entries={}
  const walk=dir=>{
    for(const item of readdirSync(dir)){
      const full=path.join(dir,item)
      const stat=lstatSync(full)
      const rel=path.relative(folder,full).split(path.sep).join('/')
      assert(!stat.isSymbolicLink()&&realpathSync(full).startsWith(realpathSync(folder)+path.sep),'不打包链接')
      if(stat.isDirectory()){walk(full);continue}
      assert(stat.isFile()&&!/\.(?:bak|mdf|ldf|trn|env|ini|json|log|key|pem|zip|md|dmp|db|sqlite3?)$/i.test(rel))
      if(/\.(?:js|mjs|html|css|txt|sql|cmd|ps1|svg)$/i.test(item)){
        const src=readFileSync(full,'utf8')
        assert(!/\bsk-(?:ws-|sp-)?[a-zA-Z0-9._-]{16,}|-----BEGIN [\w ]*PRIVATE KEY|[A-Z]:\\Users\\[^\\\s]+\\|test-local-only/i.test(src),'文本边界复核失败 '+rel)
      }
      entries[rel]=sha(full)
    }
  }
  walk(folder)
  return entries
}

export function command(file){
  const data=readFileSync(file),lines=data.toString('ascii')
  assert(data.every(v=>v<=127)&&lines.endsWith('\r\n')&&!/[\r\n]/.test(lines.replaceAll('\r\n','')),'启动脚本必须是 ASCII 及完整的 CRLF')
  assert.equal(sha(file),'075666819B7A8429CEDCEB8C29F6938C6391623C78CDF50CDAB9235158C68158')
}

export async function unpacked(teacher,student,url){
  const browser=await chromium.launch({headless:true,channel:'msedge'})
  const errors=[]
  try{
    for(const mode of ['simulation','local']){
      const p=await browser.newPage({viewport:{width:1366,height:768}})
      p.setDefaultTimeout(18000)
      p.on('pageerror',e=>errors.push(e.message))
      p.on('request',r=>{
        if(/^https?:/i.test(r.url())&&(mode==='simulation'||!r.url().startsWith(url)))errors.push('异常网络请求')
        if(r.url().endsWith('/api/submit'))errors.push('解压测试不得写库')
      })
      await p.goto(mode==='simulation'?pathToFileURL(path.join(teacher,'index.html')).href:url)
      await p.waitForSelector('#film[data-opening=ready]')
      await p.waitForFunction(m=>globalThis.UI24?.R.sqlReady&&UI24.S.meta.context?.mode===m,mode)
      await p.click('[data-testid=advance]')
      await p.click('[data-testid=advance]')
      await p.waitForSelector('.conversation')
      await p.waitForSelector('#living[data-living=ready] canvas')
      await p.keyboard.press('Escape')
      await p.click('[data-testid=computer]')
      await p.waitForSelector('#shoulder .work-desktop',{state:'attached'})
      await p.waitForSelector('#stage.desk .work-desktop')
      await p.dblclick('.shortcuts [data-v=pc]')
      await p.dblclick('.frame-pc [data-entry=scripts]')
      assert.equal(await p.locator('.frame-pc tr[data-entry]').count(),9)
      await p.dblclick('.frame-pc [data-entry=sql-01]')
      assert((await p.inputValue('#sqlEditor')).includes('CREATE TABLE dbo.Product'))
      assert.equal(await p.evaluate(()=>UI24.S.trace.length),0)
      await p.close()
    }
    const p=await browser.newPage()
    await p.goto(pathToFileURL(path.join(student,'学生实验记录.html')).href)
    assert.equal(await p.locator('table tbody tr').count(),12)
    assert((await p.locator('body').innerText()).includes('05'))
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
