import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
const {chromium}=createRequire(import.meta.url)('playwright')
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 const page=await browser.newPage()
 await page.goto(new URL('../教师存读档速查表.html',import.meta.url).href)
 await page.pdf({preferCSSPageSize:true,printBackground:true,path:fileURLToPath(new URL('../教师存读档速查表.pdf',import.meta.url))})
}finally{await browser.close()}
