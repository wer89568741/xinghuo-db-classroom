// 仅限内存合成响应。阻止线上请求，不持久化任何配置。
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
process.env.LOCALAPPDATA=join(tmpdir(),randomUUID())
globalThis.fetch=()=>{throw Error('测试禁止联网')}
const {ask,setKeys,sensitive}=await import('../../../../public/e24/agents.mjs')
setKeys({deepseek:randomUUID()},{persist:false})
let sent=0
function turn(answer,history=[],question='你是谁'){
  return ask({role:'tang',channel:'im',step:1,question,history},new AbortController().signal,async()=>{
    sent++
    return Response.json({choices:[{message:{content:answer}}]})
  })
}
const self='我是唐悦，今天和你一起值班。'
assert(sensitive(self))
assert.equal((await turn(self)).mode,'deepseek')
assert.equal((await turn('先看看岚姐的邮件吧。',[['你是谁',self]],'我们今天负责什么？')).mode,'deepseek')
for(const bad of ['我叫其他人，今天值班。','我是唐悦，学生的学号是12345678。','我是唐悦，已经恢复了。']){
  assert.equal((await turn(bad)).mode,'local')
}
const before=sent
assert.equal((await turn(self,[],self)).mode,'blocked')
assert.equal((await turn(self,[['你是谁','我是陈一航，今天值班。']])).mode,'blocked')
assert.equal((await turn(self,[[self,'你好。']])).mode,'blocked')
assert.equal(sent,before)
console.log('PASS 角色自报身份、历史追问、输入与其他身份拦截、越权结论降级')
