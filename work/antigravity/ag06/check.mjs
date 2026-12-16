// AG06 · 默认只运行离线回归。SQL 实测仅在显式 --live 时使用全新隔离资源。
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import {readdirSync,readFileSync,mkdirSync} from 'node:fs'
import {Script} from 'node:vm'
const here = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
if (args.some(s => s.startsWith('--') && !['--live','--read','--voice','--online','--chrome'].includes(s))) throw Error('未知参数')
const root = path.resolve(args.find(s => !s.startsWith('--')) || path.join(here, '../../../public/e24'))
if(args.includes('--live')&&args.length!==1)throw Error('--live 必须单独运行，禁止更换实测目录或合并参数。')
mkdirSync(path.join(here,'tmp','preview'),{recursive:true})
for(const file of readdirSync(root).filter(f=>f.endsWith('.js'))){
  new Script(readFileSync(path.join(root,file),'utf8'),{filename:file})
}
const { run } = await import('./tests/main.mjs')
await run({root, here, live:args.includes('--live'), read:args.includes('--read'), voice:args.includes('--voice'), online:args.includes('--online'), chrome:args.includes('--chrome')})
