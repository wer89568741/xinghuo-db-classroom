// 仅用已有 Edge 和 Poppler 做只读分页检查。所有预览落到 AG06 的临时目录。
import {pathToFileURL,fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const here=fileURLToPath(new URL('../',import.meta.url))
const root=path.resolve(here,'../../../public/e24')
const dir=path.join(here,'tmp','print')
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  for(const [i,name] of ['走课单','机房检查与应急方案','实验记录'].entries()){
    const page=await browser.newPage({viewport:{width:1024,height:768}})
    await page.goto(pathToFileURL(path.join(root,name+'.html')).href)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' 横向超出')
    await page.emulateMedia({media:'print'})
    const out=path.join(dir,'check-'+i)
    await page.pdf({path:out+'.pdf',preferCSSPageSize:true,printBackground:true})
    const pdfInfo=execFileSync('pdfinfo',[out+'.pdf'],{encoding:'utf8',windowsHide:true})
    const pages=Number(/Pages:\s*(\d+)/.exec(pdfInfo)?.[1])
    console.log(name,pages,'页')
    execFileSync('pdftoppm',['-scale-to','760','-png',out+'.pdf',out],{windowsHide:true})
    await page.close()
  }
}finally{await browser.close()}
