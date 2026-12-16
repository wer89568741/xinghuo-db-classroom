// The original film is a standalone player. Reuse only its drawing routines and artwork.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
const here=path.dirname(fileURLToPath(import.meta.url))
const source=path.resolve(here,'../../../../ag06-opening')
const output=path.resolve(here,'../../../../../public/e24/opening')
const parts=["// 第 24 课开场 · 由 work/antigravity/ag06/integration/opening/build.mjs 生成。",";(()=>{","'use strict'","let drawIris, makeActors, FilmArt"]
for(const name of ['eye','actors','shots','cover','folder']){
  let script=await readFile(path.join(source,name+'.js'),'utf8')
  script=script.replace(/window\.(drawIris|makeActors|FilmArt)\s*=/g,'$1 =')
  if(name==='cover'){
    if(!script.includes("'陈一航、唐悦'")) throw new Error('请复核定稿值班人顺序')
    script=script.replace("'陈一航、唐悦'",'m.names')
  }
  parts.push(';',script.trim())
}
parts.push(';',await readFile(path.join(here,'runtime.js'),'utf8'),'})()','')
const paths=['morning.png','ink.png','xiangjiang.png','portrait-tang.png','portrait-xu.png','spark.svg','reach.jpg','press.jpg','eye.jpg','desk.jpg',
  ...Array.from({length:64},(_,i)=>'run/'+i+'.jpg'),...Array.from({length:60},(_,i)=>'meet/'+i+'.jpg')]
for(const dir of ['run','meet']) await mkdir(path.join(output,'assets',dir),{recursive:true})
for(const file of paths) await copyFile(path.join(source,'assets',file),path.join(output,'assets',file))
await writeFile(path.join(output,'host.js'),parts.join('\n'))
console.log('Opening24',paths.length,'images',output)
