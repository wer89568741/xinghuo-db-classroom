// 教师工位与本地桥接使用同一组 UTF-8 脚本。99 从不发往网页。
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import {fileURLToPath} from 'node:url'
const root = fileURLToPath(new URL('../../../public/e24/', import.meta.url))
const scripts = {}
for (const name of readdirSync(root+'lab').sort()) {
  if (!/^0[0-8]-.+\.sql$/.test(name)) continue
  const body = readFileSync(root+'lab/'+name,'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n')
  scripts[name.slice(0,2)]={name,body}
}
if (Object.keys(scripts).length!==9) throw Error('课内文件缺失')
writeFileSync(root+'lab-bundle.js','// 由 work/antigravity/ag06/bundle.mjs 从 lab/ 生成。\nglobalThis.LAB24 = '+JSON.stringify(scripts,null,2)+'\n')
