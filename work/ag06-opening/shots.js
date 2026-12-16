// A film camera in 1080-high units. Reframe around each cut's subject at 4:3.
;(()=>{
'use strict'
const {min,max,sin,cos,pow,PI}=Math
const clamp=x=>max(0,min(1,x))
const step=(t,a,b)=>clamp((t-a)/(b-a))
const ease=(t,a,b)=>{const u=step(t,a,b);return u*u*(3-2*u)}
const out=(t,a,b)=>1-pow(1-step(t,a,b),3)
const sans='"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif'
const brush='"STXingkai","华文行楷","KaiTi","STKaiti",serif'
const serif='"Noto Serif SC","STZhongsong","Songti SC","SimSun",serif'
function txt(c,s,x,y,size,color,weight=500,family=sans,tracking=0){
 c.fillStyle=color;c.font=weight+' '+size+'px '+family;c.letterSpacing=tracking+'px'
 c.fillText(s,x,y);c.letterSpacing='0px'
}
function grad(c,x,y,X,Y,stops){
 const g=c.createLinearGradient(x,y,X,Y)
 stops.forEach(([p,col])=>g.addColorStop(p,col));return g
}
function wash(c,col,x=0,y=0,w=1920,h=1080){c.fillStyle=col;c.fillRect(x,y,w,h)}
function glow(c,x,y,r,color){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
 wash(c,g,x-r,y-r,r*2,r*2)
}
function point(c,x,y,r,col){
 c.beginPath();c.arc(x,y,r,0,PI*2);c.fillStyle=col;c.fill()
}
function dust(c,t,w,weight){
 c.save()
 for(let i=1;i<33;i++){
  const d=i*19.371,v=(i%5)*.24+.38
  const x=(w*(.5+.5*cos(14*d))+19*sin(t*.35+d)+t*v*7)%(w+60)-25
  const y=1100-((i*139.7+t*13*v+7*cos(.49*t+d))%1140)
  c.globalAlpha=weight*(.32+.28*cos(d+.91*t));point(c,x,y,1.83*v,'#fff7c4')
 }
 c.restore()
}
function fill(c,img,w,focus=.5,scale=1,fy=.5){
 const s=max(w/img.width,1080/img.height)*scale
 c.drawImage(img,(w-img.width*s)*focus,(1080-img.height*s)*fy,img.width*s,img.height*s)
}
function cel(c,group,t,w,focus){
 const i=min(group.length-1,max(0,Math.floor(t*24+1e-6)))
 fill(c,group[i],w,focus)
}
function blurStill(img,blur){
 const cv=document.createElement('canvas')
 cv.width=1672;cv.height=941
 const c=cv.getContext('2d')
 c.filter='blur('+blur+'px)'
 c.drawImage(img,-20,-12,1712,965)
 return cv
}
function dawn(c,m,t,w){
 const p=step(t,0,1.65)
 c.save()
 const sc=1.21*(1+.08*p)
 c.translate(w*.49-811*sc+24*p,535-447*sc-38*p)
 c.scale(sc,sc);c.drawImage(m.river,0,0)
 // Wind breaks the vertical reflections between island and bridge.
 for(let j=0;j<98;j++){
  const x=370+((j*137)%669),y=595+j%8*8,a=.5+.5*sin(1.4*j+t*5)
  c.globalAlpha=a*.4
  wash(c,'#ffd69d',x+4*cos(t*3+j),y,2+a*10,1)
 }
 c.globalAlpha=1
 for(let j=0;j<12;j++){
  let x=(j*112+t*(j%2?76:-64)+1300)%1300,y=910-.176*x-.000019*x*x
  glow(c,x,y,11,'#ffe299aa');wash(c,'#fff8cf',x,y-1,3.7,1.8)
 }
 for(let j=0;j<6;j++){
  let x=760+190*t-46*j,y=355-48*t+12*Math.sin(j*5)+31*(j%3),u=4*Math.sin(t*10+j*2)
  c.save();c.translate(x,y);c.scale(1-j*.09,1-j*.09);c.fillStyle='#393755'
  c.beginPath();c.moveTo(-10,u);c.quadraticCurveTo(-4,u-2,0,0);c.quadraticCurveTo(4,u-4,11,u-3)
  c.quadraticCurveTo(5,u-2,0,2);c.quadraticCurveTo(-5,u,-10,u);c.fill();c.restore()
 }
 glow(c,815,457,405,'#ffbc686e');c.restore()
 wash(c,grad(c,0,1080,0,634,[[0,'#091d3cb9'],[1,'#17244200']]))
 c.save()
 c.globalAlpha=ease(t,0,.41)*(1-ease(t,1.37,1.64))
 const x=w*.068
 txt(c,'长沙',x,852,58,'#fffdf2',700,serif,12)
 wash(c,'#ffb24d',x,882,45,4)
 txt(c,'湘江 · 清晨',x+67,894,27,'#fff8df',500,sans,5)
 c.restore()
}
function note(c,t,ink){
 c.save();c.translate(620,453);c.rotate(-.075)
 const lift=6+4*(sin(t*3+.4)*.75+cos(t*4.5)*.25)
 c.fillStyle='#090f2466'
 c.fill(new Path2D('M3 2L170 3L169 128L8 138Z'))
 c.fillStyle=grad(c,0,0,22,126,[[0,'#edb947'],[.16,'#ffdf7b'],[.82,'#ffed9f'],[1,'#f5cf65']])
 c.fill(new Path2D('M0 0H170L168 '+(119-lift)+'Q117 128 0 122Z'))
 wash(c,'#d8f0d989',51,-9,63,20)
 c.drawImage(ink,0,1024,536,280,24,19,67,35)
 c.drawImage(ink,0,1304,1144,312,17,64,143,39)
 c.strokeStyle='#da5c38';c.lineWidth=2
 c.beginPath();c.moveTo(26,103);c.quadraticCurveTo(102,96,150,101-lift*.16);c.stroke()
 c.restore()
}
function empty(c,m,t,w){
 const dolly=out(t,0,2.54),rack=ease(t,.88,1.85),sc=1.175+dolly*.20+rack*.83
 const cx=832-102*dolly,cy=466+22*dolly
 c.save();c.translate(w/2-sc*cx,540-sc*cy);c.scale(sc,sc)
 c.drawImage(m.office,0,0);glow(c,1540,240,740,'#ffdc8d38');glow(c,1045,452,43,'#ffce78aa')
 for(let i=0;i<19;i++){
  c.globalAlpha=.23+.22*cos(t*4+i);wash(c,'#fffadd',1100+i*27,454+(i*39)%70,4+4*sin(t*6+i),1.2)
 }
 c.globalAlpha=1;note(c,t,m.ink);c.restore();dust(c,t,w,.58)
 const dx=-w*.57*out(t,0,.54)
 wash(c,grad(c,dx,0,dx+w*.37,0,[[0,'#122337'],[.86,'#273a47'],[.9,'#a9a59b'],[.96,'#fffbdcef'],[1,'#fdfce900']]),dx,0,w*.37)
}
function hand(c,m,t,w){
 const dip=ease(t,.22,.31)-ease(t,.47,.60)
 fill(c,t<.275||t>.56?m.reach:m.press,w,.342,1.02+t*.08,.38+.01*dip)
 dust(c,t,w,.27)
}
function desk(c,m,t,w){
 c.save()
 const z=1.63+.19*out(t,0,.85)
 c.translate(w*.5-594*z,540-335*z);c.scale(z,z)
 c.drawImage(m.desk,0,0)
 c.save();c.beginPath();c.rect(269,158,621,370);c.clip()
 wash(c,'#152238',267,154,628,380);c.globalAlpha=ease(t,.04,.235)
 c.drawImage(m.river,264,141,634,398);wash(c,'#1023405e',265,153,628,381)
 c.globalAlpha=ease(t,.13,.39);c.drawImage(m.spark,468,304,57,57)
 txt(c,'星火数科',538,351,45,'#fffff8',700,sans,2)
 c.globalAlpha=1
 const x=130+1500*t
 wash(c,grad(c,x-160,0,x+5,65,[[0,'#ffffff00'],[.92,'#f9ffff44'],[1,'#ffffff00']]),258,155,640,380)
 c.restore();glow(c,580,350,504,'#b9e6ff31');c.restore()
}
function pupil(c,m,t,w){
 c.save()
 const z=1.46+.12*out(t,0,1.35)
 c.translate(w*.5-665*z-17*t,540-389*z);c.scale(z,z)
 drawIris(c,m.eye,t)
 c.restore()
}
window.FilmArt={step,ease,out,clamp,wash,grad,point,glow,txt,fill,dust,cel,sans,serif,brush,blurStill,dawn,empty,hand,desk,pupil}
})()

