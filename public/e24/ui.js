;(function(g){
'use strict'
const S={},R={paused:false,quiet:false,menu:null,dialog:null,busy:false,bar:false,focus:'',sqlReady:false,
  channel:0,popup:null,talk:null,pendingText:'',transition:null,answer:null,notice:'',lastY:0}
const $=(s,parent=document)=>parent.querySelector(s)
const $$=(s,parent=document)=>[...parent.querySelectorAll(s)]
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const btn=(action,title,val='',cls='',attr='')=>`<button type="button" data-act="${action}" data-v="${esc(val)}" class="${cls}" ${attr}>${title}</button>`
const opts=(list,selected)=>Object.entries(list).map(([k,title])=>`<option value="${esc(k)}" ${String(selected)===k?'selected':''}>${esc(title)}</option>`).join('')
const mapOpts=list=>Object.fromEntries(list.map(x=>[x,x]))
const icon=(name)=>{
  const items={
    file:'<path fill="#fff" stroke="#567289" d="M4 1h9l4 4v14H4z"/><path stroke="#346fa3" d="M12 2v5h5M6 10h8m-8 3h8m-8 3h5"/>',
    new:'<path fill="#fff" stroke="#386391" d="M3 2h9l4 4v12H3z"/><path fill="#386391" d="M12 2v5h4"/><path stroke-width="2.5" stroke="#32812a" d="M13 11v9M8.5 15.5h9"/>',
    folder:'<path fill="#f5d278" stroke="#99772e" d="M1 4h6l2 2h9v11H1z"/><path fill="#ffdf94" stroke="#a57c23" d="M4 8h15l-2 9H1z"/>',
    db:'<path fill="#7aa4c6" stroke="#34536c" d="M3 4v12c0 4 14 4 14 0V4z"/><ellipse cx="10" cy="4" rx="7" ry="3" fill="#dfedf9" stroke="#34536c"/><path stroke="#fff" d="M5 7v8"/>',
    table:'<path fill="#fff" stroke="#446d94" d="M1 3h18v14H1z"/><path fill="#5391c2" d="M1 3h18v4H1z"/><path stroke="#557799" d="M1 11h18M7 7v10m6-10v10"/>',
    server:'<rect x="3" y="1" width="13" height="18" fill="#becbd5" stroke="#3e5669"/><path stroke="#334f60" d="M5 4h9M5 7h9"/><circle cx="15" cy="14" r="5" fill="#37974c"/><path d="M13 11l5 3-5 3" fill="white"/>',
    run:'<path d="M4 2L18 10 4 18Z" fill="#277930"/>',
    refresh:'<path fill="none" stroke="#245d92" stroke-width="2.2" d="M16 8a7 7 0 1 0 0 6M16 2v6h-6"/>',
    lock:'<path d="M5 9V7a5 5 0 0 1 10 0v2" stroke="#4d6283" stroke-width="2" fill="none"/><rect x="2" y="8" width="16" height="11" rx="2" fill="#ddb253"/><circle cx="10" cy="13" r="2" fill="#5a4529"/>',
    save:'<path d="M2 2h13l3 3v13H2z" fill="#366c9a"/><path fill="#fff" d="M5 2h8v6H5zM5 11h10v6H5z"/>'
  }
  return `<svg class="ico" viewBox="0 0 20 20" aria-hidden="true">${items[name]||items.file}</svg>`
}
const prettySize=n=>Number(n)>1048576?(Number(n)/1048576).toFixed(2)+' MB':(Number(n)/1024).toFixed(1)+' KB'
function grid(cols,rows,cls=''){
  return `<table class="grid ${cls}"><thead><tr><th></th>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((row,i)=>`<tr><th>${i+1}</th>${row.map(x=>x==null?'<td class="null">NULL</td>':`<td class="${x==='待查'?'danger':''}">${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}
const {service}=g.Platform24
const peer=()=>S.hero==='chen'?'tang':'chen'
const role=id=>Voice24.roles[id]
const face=(id,cls='')=>['kefu','group'].includes(id)?`<span class="avatar ${id} ${cls}">${id==='group'?'组':'客'}</span>`:
  `<img class="avatar ${cls}" alt="${role(id).name}" src="assets/avatar-${id}.jpg">`
const current=()=>S.phase==='desk'?S.desk.stack.at(-1):null
const mode=()=>g.Platform24.lab().modeLabel(S,R.sqlReady)
const shortMode=()=>S.path==='C'?'教学模拟':!R.sqlReady?'未连实库':S.meta?.mockFixture?'离线夹具':'SQL Server 实测'
const tag=()=>`<span class="source ${S.path==='C'||!R.sqlReady?'sim':''}" title="${esc(mode())}">${shortMode()}</span>`
function toast(msg,delay=3800){
  const el=$('#notice')
  if(R.paused)return
  el.textContent=msg
  el.classList.toggle('visible',!!msg)
  clearTimeout(R.toastTimer)
  R.toastTimer=setTimeout(()=>{if(!R.paused)el.classList.remove('visible')},delay)
}
function download(name,text){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff'+text.replace(/\r?\n/g,'\r\n')],{type:'text/plain;charset=utf-8'}))
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
g.UI24={S,R,$,$$,esc,btn,opts,mapOpts,icon,prettySize,grid,service,peer,role,face,current,mode,tag,toast,download}
})(globalThis)
