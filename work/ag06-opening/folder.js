// Paper and hinges are projected around a shared spine. Lettering stays on the image plane.
;(()=>{
'use strict'
const {step,ease,out,clamp,wash,grad,point,glow,txt,fill,dust,cel,sans,serif,brush}=FilmArt
// Copied literally from the current office.js opening. Layout never elides paragraphs.
const jobs=[
 ['掌握备份策略与另库还原','分清完整、差异与事务日志备份的依赖关系；在 SSMS 完成备份与两次另库还原，区分 NORECOVERY 与 RECOVERY，用三库对比验证备份可用。'],
 ['完成日志链与时间点恢复','理解恢复模式对日志链的影响；面对已提交的商品改价事故，保留原库现场，按本机服务器正常时间完成 STOPAT 时间点还原，找回原价并保住最新订单。'],
 ['落实安全层级与最小权限原则','区分登录名、数据库用户与角色；核对视图脱敏、越权拒绝（229）与权限回收效果，并在交接中写清可证实范围与待仓库核实的物流边界。']
]
const intro='下班前，给主管的提交',title='今天要学会三件事，拿证据交班。'
FilmArt.transcript=['本课学习目标',intro,title,...jobs.flat(),'许岚　/　研发主管'].join('　')
const ink='#122f49',blue='#105680',marigold='#e4832f'
// Break after a complete clause, even when another few characters would fit.
const rows=jobs.map(([_,text],i)=>{
 const stops=[['；','，区分'],['事故，','还原，'],['；','效果，']][i]
 const a=text.indexOf(stops[0])+stops[0].length
 const b=text.indexOf(stops[1])+ (i===0?1:stops[1].length)
 return [text.slice(0,a),text.slice(a,b),text.slice(b)]
})
function emblem(c,id,x,y,k,scale){
 c.save();c.translate(x,y);c.rotate(-.1*(1-k));c.scale(scale,scale)
 c.strokeStyle=blue;c.lineWidth=4.3;c.lineCap='round';c.lineJoin='round'
 c.fillStyle='#ffc572'
 const draw=d=>c.stroke(new Path2D(d))
 if(id===0){
  c.beginPath();c.ellipse(0,-17,25,10,0,0,Math.PI*2);c.fill();c.stroke()
  draw('M-25 -17v33c0 13 50 13 50 0v-33 M-25 -1c0 14 50 14 50 0')
  point(c,14,14,2.8,marigold)
 }else if(id===1){
  c.beginPath();c.arc(0,0,26,-2.76,2.99);c.stroke()
  draw('M-26 -24l1 16 15-4')
  c.strokeStyle=marigold;c.lineWidth=5
  c.rotate(-1.6*(1-k));draw('M0 -15V0L12 8')
 }else{
  draw('M0 -27Q14 -19 24 -19Q28 14 0 30Q-28 14 -24 -19Q-14 -19 0 -27Z')
  point(c,0,-3,6.3,marigold);c.strokeStyle=marigold;draw('M0 1v8')
 }
 c.restore()
}
function fastener(c,y){
 const metallic=grad(c,0,y-10,0,y+11,[[0,'#425b74'],[.19,'#bccad5'],[.36,'#f4f9ff'],[.63,'#abb7c2'],[.94,'#516579'],[1,'#2d3e5a']])
 point(c,58,y,14,'#b6c0c4');point(c,58,y,11,'#27364d')
 c.lineCap='round';c.lineWidth=15;c.strokeStyle='#182d4450'
 c.stroke(new Path2D('M-9 '+(y+4)+' q40 7 67 0'))
 c.strokeStyle=metallic;c.lineWidth=13;c.stroke(new Path2D('M-9 '+y+' q39 -8 67 0'))
}
function sheet(c,m,t,w,n){
 // Blue backing, a sheaf of warm paper and metal binder rings.
 c.save()
 const g=out(t,2.85,3.48)
 const span=1320-225*n
 // Complete the match cut on the same blue material, then ease out to the hinge.
 const zoom=1+1.09*(1-g)
 c.translate(-span*.395*(1-g),-560*(1-g));c.scale(zoom,zoom);c.rotate(-.012*(1-g))
 wash(c,'#15365b',0,-20,span+14,1150)
 wash(c,grad(c,2,0,span,940,[[0,'#1b4974'],[.6,'#285e9b'],[1,'#154376']]),0,-20,span+9,1150)
 c.save();c.translate(span,0);c.rotate(.015)
 wash(c,'#d4d6d6',-span+26,-40,span-31,1170)
 wash(c,'#f4eddf',-span+26,-40,span-34,1170)
 c.restore()
 const edge=span-34
 wash(c,'#c7c8c7',28,-10,edge-24,1110)
 wash(c,grad(c,34,0,edge,340,[[0,'#e2e4df'],[.048,'#faf8f0'],[.68,'#fffdf5'],[.93,'#fffef9'],[1,'#faf5e7']]),33,-20,edge-33,1120)
 wash(c,grad(c,edge-33,0,edge,0,[[0,'#fdf8ec00'],[1,'#b0a38a29']]),edge-33,-20,33,1120)
 c.save();c.beginPath();c.rect(33,0,edge-33,1080);c.clip()
 // Reflected window light on the paper edge.
 c.fillStyle='#e5d3af25'
 c.fill(new Path2D('M630 0H860L32 419V287ZM1010 0H1410L996 222L622 187Z'))
 c.restore()
 for(let y of [182,251,831,900])fastener(c,y)
 const x=108-n*19
 c.drawImage(m.spark,x-4,60,43,43)
 txt(c,'本课学习目标',x+54,94,29,'#145779',700,sans,2)
 txt(c,'/',x+270,94,27,'#a9885a',400,sans)
 txt(c,intro,x+307,94,29,'#145779',600,sans,1)
 const big=61-n*9
 txt(c,title,x,186,big,ink,800,serif)
 const u=out(t,3.61,4.39)
 c.save();c.translate(x+big*8,202);c.scale(big/60,1)
 c.beginPath();c.rect(-3,-32,397*u,59);c.clip()
 c.fillStyle='#f09843';c.fill(new Path2D('M0 9Q185 -10 377 4Q146 6 14 16Z M304 7Q368 8 388 12Q340 11 304 7'));c.restore()
 const bodyX=x+88-n*12,fs=35-4*n
 for(let i=0;i<3;i++){
  const y=310+i*250
  const s=3.78+1.22*i
  const k=out(t,s,s+.63)
  if(!k)continue
  c.save()
  c.globalAlpha=k
  emblem(c,i,x+30,y-14,k,1-n*.15)
  c.save();c.beginPath();c.rect(bodyX-5,y-65,k*(edge-bodyX),88);c.clip()
  txt(c,jobs[i][0],bodyX,y,43-n*3,blue,700)
  c.restore()
  const block=rows[i]
  for(let j=0;j<block.length;j++){
   const p=out(t,s+.18+j*.095,s+.63+j*.095)
   c.globalAlpha=p
   c.fillStyle='#1b344c';c.font='500 '+fs+'px '+sans;c.fillText(block[j],bodyX,y+56+j*(48-n*4)+9*(1-p),edge-bodyX-32)
  }
  c.restore()
  if(i<2){
   const l=out(t,s+.33,s+.96)
   wash(c,'#9cadb992',bodyX,y+174,(edge-bodyX-40)*l,1.6)
  }
 }
 // Project the cover. The far edge comes closer to the lens until it crosses the spine.
 const a=ease(t,3.24,4.18)*Math.PI
 if(a<Math.PI/2){
  const far=span*Math.cos(a)/(1-.37*Math.sin(a)),rise=300*Math.sin(a)
  c.save()
  const board=new Path2D('M0 -90L'+far+' '+(-90-rise)+'V'+(1160+rise)+'L0 1160Z')
  c.fillStyle=grad(c,0,0,Math.max(far,1),625,[[0,'#143864'],[.48,'#366bb1'],[1,'#193e72']])
  c.fill(board);c.clip(board)
  wash(c,'#122d50',0,-100,23,1300)
  wash(c,'#d9edff68',far-7,-100,5,1300)
  for(const fx of [.31,.69]){
   const x=far*fx,y=260-rise*.32
   point(c,x,y,14,'#142c46')
   point(c,x,y,11,'#7d95b6')
   point(c,x-2,y-2,8,'#d7e8f8')
   point(c,x,y,4,'#375477')
  }
  c.translate(far*.5,510);c.scale(far/span,1+rise/820);c.textAlign='center'
  c.drawImage(m.spark,-54,-158,108,108)
  txt(c,'研发一组',0,54,75,'#f8f4e7',700,serif,12)
  txt(c,'工单 10',0,143,36,'#ebf3ff',500,sans,6)
  c.restore()
 }
 if(a<Math.PI){
  let shadow=clamp(Math.sin(a))*.24
  wash(c,grad(c,0,0,span,0,[[0,'rgba(14,34,60,'+shadow+')'],[1,'#15274400']]),0,0,span,1080)
 }
 c.restore()
}
FilmArt.goals=function(c,m,t,w,soft,actors,previous){
 const n=(1920-w)/480
 // Match the sightline. The diagonal foreground is the edge of the blue folder.
 if(t<.235)FilmArt.cover(c,m,previous+t,w,soft,actors)
 else if(t<2.85){
  // Push into the folder between the supervisor's fingers, on the source motion.
  const u=step(t,2.23,2.85), a=u*u, z=1+6.1*a*a
  const px=1482-(1920-w)*.66,py=735
  const dx=Math.min(w/2,(px-w/2)*a)
  const x=Math.max(w-1920*z,Math.min(0,px*(1-z)-dx-(1920-w)*.66*z))
  const y=Math.max(1080-1080*z,py*(1-z)-(py-540)*a)
  c.save()
  c.translate(x,y);c.scale(z,z)
  c.drawImage(m.meet[Math.min(59,Math.max(0,Math.floor((t-.29)*24)))],0,0,1920,1080)
  c.restore()
  c.save();c.globalAlpha=ease(t,2.708,2.85)
  wash(c,grad(c,0,0,w,500,[[0,'#214576'],[1,'#305b92']]))
  c.restore()
 }
 else{
  const p=out(t,2.85,3.85)
  fill(c,soft,w,.31,1.24,.3)
  glow(c,w-100,70,520,'#fff0be7d')
  c.save()
  const s=(1.04-.165*n)*(1+.055*(1-p))
  c.translate(w-(306-122*n)-14*(1-p),282+n*30)
  c.scale(s,s);c.translate(-427,-246)
  actors.xu(c,t-2.85);c.restore()
  dust(c,t,w,.32)
  wash(c,grad(c,0,1080,0,851,[[0,'#0b2545ed'],[.73,'#091d3e40'],[1,'#06183500']]))
  c.save();c.globalAlpha=ease(t,3.7,4.12)
  const x=w-459+171*n
  txt(c,'许岚',x,990,55-n*9,'#fff9ec',700,serif,5)
  txt(c,'研发主管',x+157-n*32,989,31-n*5,'#ffdf9e',600,sans,3)
  c.restore()
 }
 if(t<.55){
  const u=step(t,0,.55)
  c.save();c.translate(w*(1.27-3.25*u),0);c.transform(1,0,-.16,1,0,0)
  wash(c,grad(c,0,0,w*1.57,0,[[0,'#5694d2'],[.014,'#29548e'],[.73,'#153865'],[.98,'#234b81'],[1,'#6286aa']]),0,0,w*1.57)
  wash(c,'#acdeff62',33,0,3);c.restore()
 }
 if(t>=2.85)sheet(c,m,t,w,n)
}
})()

