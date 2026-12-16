// 课前批量预生成第 24 课固定剧情音频（阿里云百炼北京地域 Qwen-Audio-3.1-TTS-Flash）。
// 密钥只从当前进程环境变量 DASHSCOPE_API_KEY 与 DASHSCOPE_WORKSPACE_ID 读取，绝不写入任何文件。
// 用法：
//   node work/antigravity/ag06/pregen-voice.mjs --dry-run   （仅盘点台词与缓存状态）
//   node work/antigravity/ag06/pregen-voice.mjs             （合成缺失或台词已更新的固定音频）
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root=fileURLToPath(new URL('../../../public/e24/',import.meta.url))
await import(pathToFileURL(path.join(root,'voices.js')))
await import(pathToFileURL(path.join(root,'voice-index.js')))
const {hasVoice,synthesize}=await import(pathToFileURL(path.join(root,'agents.mjs')))

const V=globalThis.Voice24
const existing={...(globalThis.Audio24||{})}
const dry=process.argv.includes('--dry-run')
const cues=Object.entries(V.fixed)

let upToDate=0,todo=[]
for(const [cue,[roleId,line]] of cues){
  const r=V.roles[roleId],cur=existing[cue]
  const src='voice/'+cue+'.wav'
  if(cur&&cur.src===src&&cur.line===line&&cur.voice===r.voice&&cur.model===V.model&&cur.rate===r.rate&&existsSync(path.join(root,src))){
    upToDate++
  }else{
    todo.push([cue,roleId,line,r])
  }
}

console.log(`固定台词共 ${cues.length} 句：已就绪 ${upToDate} 句，待生成 ${todo.length} 句。模型 ${V.model}。`)
if(dry){
  console.log('环境变量就绪：',hasVoice()?'是':'否（需设置 DASHSCOPE_API_KEY，可选 DASHSCOPE_WORKSPACE_ID）')
  process.exit(0)
}
if(!hasVoice()){
  console.error('未检测到有效的 DASHSCOPE_API_KEY。请先在终端设置环境变量，切勿写入代码文件。')
  process.exit(1)
}
mkdirSync(path.join(root,'voice'),{recursive:true})
let ok=0
for(const [cue,roleId,line,r] of todo){
  const wav=await synthesize(roleId,line,AbortSignal.timeout(12000))
  if(!wav){console.warn('合成失败，保留字幕退路：',cue);continue}
  const src='voice/'+cue+'.wav'
  writeFileSync(path.join(root,src),wav)
  existing[cue]={src,line,voice:r.voice,model:V.model,rate:r.rate}
  ok++
  console.log(`已生成 ${src} (${wav.length} 字节)`)
}
writeFileSync(path.join(root,'voice-index.js'),'// 本课已备好的百炼音频。由 pregen-voice.mjs 核对台词版本后更新。\nglobalThis.Audio24 = '+JSON.stringify(existing,null,2)+'\n')
console.log(`完成：新增 ${ok} 句，累计可用 ${Object.keys(existing).length} / ${cues.length} 句。`)
