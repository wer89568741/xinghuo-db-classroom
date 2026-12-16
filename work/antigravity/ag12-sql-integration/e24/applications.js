// 组合入口。通用工位按清单创建窗口、任务栏和文件关联，不需要知道查询编辑器的存在。
;(function(g){
'use strict'
const {S,R}=UI24,{apps,lab}=Platform24,F=g.Explorer24,A=g.Story24
const shell=(id,label,view,options={})=>apps.add({id,label,view,title:label,icon:id,...options})
shell('pc','此电脑',()=>F.view('pc'),{title:()=>F.title('pc'),icon:small=>DesktopIcons.icon(small?'folder':'pc'),
  order:1,max:false,x:12,y:7,onShow:()=>F.shown('pc')})
shell('bin','回收站',()=>F.view('bin'),{icon:()=>DesktopIcons.icon(F.full()?'bin-full':'bin'),
  pin:false,max:false,x:18,y:10,onShow:()=>F.shown('bin')})
shell(Course24.software,Course24.softwareLabel,Studio24.render,{title:Course24.softwareTitle,order:2,
  keys:Studio24.keys,resize:Studio24.resize,attach:Studio24.attach,change:Studio24.change,input:Studio24.input,
  accepts:['sql'],openFile:f=>Studio24.open(f.script)})
shell('mail','星火邮箱',A.mail,{order:3,badge:()=>A.unread('mail'),onShow:()=>{if(S.inbox==='in')S.mailRead[S.mail]=true}})
shell('im','星火 IM',A.im,{order:4,badge:()=>A.unread('im'),onShow:()=>{A.readChat(S.contact);R.toBottom=true}})
shell('files','值班手册',Book24.view,{title:'陆工值班手册 · 演练与项目资料',order:5})
shell('shop',Course24.projectName+'后台',Room24.shop,{title:Course24.projectName+' · 商家后台',order:6,max:false,x:55})
const bytes=s=>new TextEncoder().encode(s).length
F.configure({
  folders:[{id:'scripts',name:'课程 SQL',items:()=>Object.entries(LAB24).map(([script,f])=>({
    id:'sql-'+script,script,name:f.name,kind:'script',type:'SQL 脚本',bytes:bytes(f.body)
  }))}],
  practice:[{id:'note-1',name:'试写便签.txt',body:'今天值班，先检查手册和备份目录。'},
    {id:'note-2',name:'交接草稿.txt',body:'练习文件，可在虚拟回收站还原。'}],
  ready:()=>R.sqlReady,version:()=>lab().catalog(S),
  mounts:()=>R.sqlReady?S.meta.mounts||[]:[],
  media:()=>R.sqlReady?(S.meta.disk||[]).map(f=>({...f,id:f.file,name:f.file.split('\\').at(-1),
    kind:'media',type:f.file.toLowerCase().endsWith('.trn')?'事务日志备份':'数据库备份'})):[],
  history:file=>S.meta.history.filter(h=>h.file===file),
  refresh:files=>lab().inspect(S,files),
  update:data=>{for(const k of ['history','mounts','disk'])S.meta[k]=data[k]},
  busy:Studio24.busy
})
})(globalThis)
