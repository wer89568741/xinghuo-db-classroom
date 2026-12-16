// Calligraphic display type. The angled matte follows each character's pen direction.
;(()=>{
'use strict'
const {step,ease,out,wash,grad,glow,txt,fill,dust,cel,sans,serif,brush,dawn,empty,hand,desk,pupil}=FilmArt
function lettering(c,t,ink){
 const layout=[
 ['陆',-4,206,209,-.105],['工',190,193,169,-.07],['休',345,178,206,-.083],['假',529,163,215,-.092],
 ['的',99,377,148,-.115],['一',243,372,193,-.094],['天',425,392,245,-.092]]
 c.save();c.transform(1,0,-.06,1,0,0)
 for(let i=0;i<layout.length;i++){
  const [s,x,y,size,a]=layout[i]
  const k=out(t,.45+i*.142,.93+i*.142)
  if(!k)continue
  c.save();c.translate(x+8*(1-k),y);c.rotate(a)
  if(k<1){
   const w=(k*1.85-.39)*size
   c.beginPath();c.moveTo(-65,-size*1.15);c.lineTo(w+55,-size*1.15);c.lineTo(w-40,55);c.lineTo(-65,55);c.clip()
  }
  const unit=size/400
  c.drawImage(ink,(i%4)*512,Math.floor(i/4)*512,512,512,-56*unit,-427*unit,512*unit,512*unit)
  c.restore()
 }
 const u=out(t,1.51,1.92)
 if(u>0){
  c.save();c.translate(698,347);c.rotate(-.28);c.scale(1,.87)
  c.strokeStyle='#ff9d50';c.lineWidth=11;c.lineCap='round';c.beginPath()
  c.arc(0,0,20,-1.7,-1.7+Math.PI*2*u);c.stroke();c.restore()
 }
 const k=out(t,1.31,2.18)
 c.beginPath();c.rect(-55,240,k*945,306);c.clip()
 c.fillStyle='#ffb35b';c.fill(new Path2D('M47 472Q279 404 829 398Q410 411 79 480L98 471L39 485Z M18 483Q48 470 150 452L35 481Z M92 488Q175 462 312 450Q189 462 92 488'))
 c.restore()
}
function portrait(c,m,t,w,blurred,actors){
 const narrow=(1920-w)/480
 const p=out(t,0,1.68),drift=Math.sin(.3*t)
 fill(c,blurred,w,.57,1.13-.085*p,.5)
 wash(c,grad(c,0,200,w,75,[[0,'#061e35e6'],[.34,'#09253ecd'],[.56,'#0a2a4942'],[.8,'#19447000']]),0,0,w)
 wash(c,grad(c,0,1080,0,678,[[0,'#071b32a0'],[1,'#0a112700']]))
 glow(c,w*.905,145,631,'#ffe6a679')
 c.save()
 const s=(1.455-.205*narrow)*(1+.215*(1-p))
 c.translate(w*(.782+.035*narrow)+44*(1-p),405-34*(1-p))
 c.scale(s,s);c.translate(-495,-297);actors.tang(c,t)
 c.restore()
 glow(c,w*.967,186+16*drift,524,'#ffdf985e')
 dust(c,t,w,t<3?.78:.30)
 const x=w*.071
 c.save();c.globalAlpha=ease(t,.12,.64);c.drawImage(m.spark,x,68,51,51)
 txt(c,'星火数科',x+64,108,35,'#fdfdf7',700,sans,4)
 wash(c,'#fff8e780',x+255,80,1.6,27)
 txt(c,'数据库原理与应用',x+279,105,24,'#fcf4e2',500,sans,3)
 c.restore();c.save()
 c.translate(x+1,252+40*narrow);c.scale(1.065-.22*narrow,1.065-.22*narrow)
 c.save();c.globalAlpha=ease(t,.24,.81)
 txt(c,'第 24 课',0,-18,29,'#ffd69d',700,sans,3)
 wash(c,'#ffbd78',160,-31,59,2)
 txt(c,'工单 10',246,-18,29,'#ffd69d',700,sans,3)
 c.restore()
 c.save();c.translate(-15,1);c.scale(1-.055*narrow,1);lettering(c,t,m.ink);c.restore()
 c.save();c.globalAlpha=ease(t,1.63,2.31)
 txt(c,'备份恢复与安全管理',3,557,52,'#fffdf4',700,serif,6)
 c.restore();c.save();c.globalAlpha=ease(t,2.02,2.69)
 txt(c,'研发一组值班人',5,624,26,'#e4eef3',400,sans,3)
 txt(c,'陈一航、唐悦',241,624,28,'#fcf5e7',600,sans,2)
 c.restore();c.restore()
}
FilmArt.cover=function(c,m,t,w,blurred,actors){
 if(t<1.65)dawn(c,m,t,w)
 else if(t<4.31)cel(c,m.run,t-1.65,w,.65)
 else if(t<6.62)empty(c,m,t-4.31,w)
 else if(t<7.26)hand(c,m,t-6.62,w)
 else if(t<8.04)desk(c,m,t-7.26,w)
 else if(t<9.39)pupil(c,m,t-8.04,w)
 else portrait(c,m,t-9.39,w,blurred,actors)
 if(t<.28)wash(c,'rgba(6,17,42,'+(.42*(1-ease(t,0,.28)))+')')
 if(t>1.47&&t<1.91){
  c.save();c.globalAlpha=Math.sin(Math.PI*(t-1.47)/.44)
  glow(c,w*(.4+1.21*(t-1.47)),409,w*.88,'#fff3cece');c.restore()
 }
 if(t>9.24&&t<9.76){
  c.save();c.globalAlpha=.72*(ease(t,9.24,9.39)-ease(t,9.39,9.76));wash(c,'#fff2d9');c.restore()
 }
}
})()

