// 第 24 课开场 · 由 work/antigravity/ag06/integration/opening/build.mjs 生成。
;(()=>{
'use strict'
let drawIris, makeActors, FilmArt
;
// 唐悦 · B 桌。1344 × 756 局部描线，保留原画虹膜、角膜反射和眉眼间距。
;(function () {
  'use strict'
  const ramp = (a,b,t) => {
    const n=Math.max(0,Math.min(1,(t-a)/(b-a)))
    return n*n*(3-2*n)
  }
  drawIris = function drawIris(c,img,t) {
    c.save()
    c.drawImage(img,0,0,1344,756)
    const blink=ramp(.346,.442,t)-ramp(.473,.656,t)
    const k=blink-.016*(ramp(.656,.687,t)-ramp(.687,.79,t))
    const move=ramp(.158,.25,t), lock=ramp(.25,.325,t)
    const x=-28+35*move-5*lock+7*ramp(.435,.555,t)-3*ramp(.785,.855,t)
    const y=-6+6*move-3*lock+5*ramp(.42,.595,t)-1.5*ramp(.92,1,t)
    const light=.05+.85*ramp(.55,.87,t)-.2*ramp(.95,1.31,t)
    function grad(a,b,d,e,colors) {
      const g=c.createLinearGradient(a,b,d,e)
      colors.forEach((f,i)=>g.addColorStop(i/(colors.length-1),f))
      return g
    }
    function fill(d,col) {
      c.fillStyle=col
      c.fill(typeof d==='string'?new Path2D(d):d)
    }
    // 局部肤色从发影内侧到颊侧过渡，避开眉毛、刘海和鬓角。
    fill('M428 498 Q441 409 507 363 C658 310 853 292 929 295 L990 301 L1109 333 L1157 349 Q1117 549 892 612 Q772 672 537 615 Q424 590 428 498',
      grad(452,437,1098,375,['#f0d3c8','#f3d6ca','#f5d8cc','#f6d8ca']))
    c.save()
    c.translate(807,505)
    c.rotate(-.254)
    c.scale(1,.55)
    const warm=c.createRadialGradient(0,0,76,0,0,327)
    warm.addColorStop(0,'#da928979');warm.addColorStop(1,'#dc958a00')
    c.fillStyle=warm;c.fillRect(-330,-330,660,660)
    c.restore()
    // 上睑下落时折痕变浅，外眼角的珊瑚色跟随睫缘。
    c.save()
    c.globalAlpha*=1-.66*blink
    c.translate(0,19*blink)
    fill('M437 459 Q461 406 488 390 Q592 334 776 316 Q566 343 437 459',
      grad(486,421,725,322,['#ac858a','#bb9191','#d7aca6']))
    fill('M437 459 Q504 389 597 350 Q510 390 437 459 M468 407 C584 339 792 294 963 320 C810 302 600 328 468 407','#664238')
    c.restore()
    const p=(a,b)=>a+(b-a)*k
    const upper='M485 '+p(543,545)+' C'+[514,p(420,557),740,p(313,573),1015,p(395,475)].join(' ')
    const lower=' C'+[975,p(522,535),878,p(600,580),749,p(596,576)].join(' ')+' Q'+[629,p(596,577),523,p(581,558)].join(' ')+' Q'+[497,p(578,554),485,p(543,545)].join(' ')
    fill('M476 '+p(559,551)+' Q480 '+p(546,546)+' 498 '+p(529,539)+' L526 '+p(579,559)+' Q466 '+p(579,566)+' 476 '+p(559,551),'#e9b2a7')
    const coral=new Path2D()
    coral.moveTo(774,p(347,545))
    coral.quadraticCurveTo(905,p(311,521),1128,p(355,444))
    coral.quadraticCurveTo(1053,p(472,493),932,p(520,542))
    fill(coral,grad(856,338,1100,429,['#db867147','#dd8975','#efaa95']))
    if(blink<.98) {
      c.save()
      const slit=new Path2D(upper+lower)
      c.clip(slit)
      fill(slit,grad(732,394,735,601,['#e6dfdf','#efeae7','#e8e3df']))
      fill('M470 331 H1030 L1000 469 L949 506 Q1007 434 949 432 C782 385 562 448 482 547 Z','#a8aabc')
      c.save()
      c.translate(x,y)
      // 原画的两点高光、虹膜边线和反射作为一个整体，眼白与眼角不跟着转。
      c.clip(new Path2D('M576 416 Q716 367 835 370 C846 407 852 460 843 491 Q902 503 830 521 Q774 599 661 574 Q611 548 608 537 Q555 532 578 516 L593 508 Q582 484 576 416 Z'))
      c.drawImage(img,551,353,334,237,551,353,334,237)
      c.restore()
      c.save()
      c.globalAlpha*=light
      c.globalCompositeOperation='screen'
      const g=c.createRadialGradient(677+x,471+y,2,677+x,471+y,167)
      g.addColorStop(0,'#9bd8e83d');g.addColorStop(1,'#97dce900')
      c.fillStyle=g;c.fillRect(465,350,535,260)
      c.translate(7*light+x*.25,y*.25)
      c.fillStyle='#d2fbffbd'
      for (let i=0;i<5;i++) {
        const xx=580+i*24+light*11
        c.beginPath(); c.ellipse(xx,450-(xx-580)*.17,9.4,1.2,-.165,0,Math.PI*2); c.fill()
      }
      fill('M567 462 L570 495 L574 493 L570 454 M574 450 Q601 443 657 436 Q619 439 574 447 M643 527 Q661 522 671 523 Q662 531 643 527 M868 445 Q887 441 921 445 L887 447 Z','#bbfcffcc')
      c.restore()
      if(blink>0) {
        c.globalAlpha*=blink
        c.fillStyle='#48344888'; c.fillRect(439,305,672,349)
      }
      c.restore()
    }
    // 睫毛沿弧线收拢，上眼皮走大弧，下眼皮只抬起约二十像素。
    const lash=new Path2D()
    lash.moveTo(439,p(546,531))
    lash.quadraticCurveTo(487,p(493,552),519,p(435,545))
    lash.quadraticCurveTo(477,p(456,543),447,p(482,525))
    lash.bezierCurveTo(594,p(349,560),841,p(306,568),1020,p(361,465))
    lash.quadraticCurveTo(1078,p(373,454),1138,p(348,428))
    lash.quadraticCurveTo(1101,p(384,470),1047,p(400,489))
    lash.quadraticCurveTo(1000,p(480,513),947,p(518,532))
    lash.quadraticCurveTo(991,p(457,517),1007,p(400,504))
    lash.bezierCurveTo(867,p(350,575),632,p(378,600),517,p(475,553))
    lash.closePath()
    const dark=grad(460,484,1062,411,['#49312d','#302628','#392820','#5c312a'])
    fill(lash,dark)
    // 睫尖在翻转时从上扬过渡到向外弯。
    function tuft(ax,ay,cx,cy,tx,ty,bx,by) {
      const f=new Path2D()
      f.moveTo(ax,ay);f.quadraticCurveTo(cx,cy,tx,ty);f.quadraticCurveTo((tx+bx)*.5-3,(ty+by)*.5+3,bx,by)
      fill(f,dark)
    }
    tuft(851,p(344,538),899,p(323,550),924,p(296,568),879,p(347,530))
    tuft(943,p(350,517),987,p(340,525),1029,p(314,529),972,p(356,505))
    tuft(997,p(458,501),1017,p(455,505),1050,p(465,512),991,p(469,510))
    tuft(902,p(372,525),928,p(391,538),962,p(399,552),924,p(376,521))
    tuft(818,p(372,550),844,p(386,569),888,p(391,580),846,p(375,543))
    tuft(594,p(400,561),567,p(449,573),547,p(463,582),569,p(411,560))
    c.save()
    c.translate(0,-20*k)
    c.globalAlpha*=1-.94*blink
    fill('M526 581 C652 595 788 606 854 578 Q884 568 925 540 C846 608 756 614 526 581 M866 589 Q932 560 969 518 Q940 560 866 589 M541 599 Q545 591 560 588 M585 604 Q585 598 593 594 M781 602 Q787 604 790 616 M849 590 Q858 593 867 607 M901 563 Q920 565 936 584 Q915 568 907 570 M940 542 Q954 533 975 549 Q954 541 940 542','#593730')
    c.restore()
    c.restore()
  }
})()
;
// Registration grid: 900 x 1200, traced against AG03. The texture is the untouched 4K master.
// Each transform rotates about a joint. Occlusion is painted back to front. No mesh on faces.
(() => {
'use strict'
const shapes={
  pony:`M441 111Q428 54 365 70C345 76 322 107 310 117C263 159 254 216 267 245Q255 187 311 135C283 210 293 312 252 377C245 359 244 312 246 305Q249 272 302 188C284 214 218 299 249 381C208 433 127 450 106 413C121 452 191 453 231 421C207 444 202 458 181 475Q105 534 129 586Q108 545 175 498C143 537 140 624 179 632Q146 618 189 542Q175 592 209 611Q181 595 214 527Q222 516 231 513Q221 542 240 572L242 571Q230 551 244 507Q286 488 324 448Q292 508 248 534Q225 547 202 544Q240 556 296 515Q286 532 269 549L313 535Q368 469 374 426Q367 485 339 515L370 505Q413 450 403 375L427 303Z`,
  coat:`M436 367L434 439L406 446L380 481L357 504L335 513L264 551Q249 558 239 579L191 664C177 687 174 730 157 760Q112 844 76 941Q69 961 86 994C113 1045 140 1071 166 1117C183 1138 213 1144 232 1164L222 1175L224 1200H744L735 1169L738 1159L729 1122L723 1119Q726 1090 712 1079L700 1020L716 1028L725 1067Q728 1076 736 1065L768 1023Q773 1017 770 1007L741 893L734 866L709 742L703 649Q702 639 687 634L679 602L692 604L678 591Q672 570 660 557L653 543L612 526L589 509L548 474L568 417Z M248 935Q280 920 282 911Q291 927 282 1003L273 994Q271 953 258 949L248 946Z M324 1046L353 1056L348 1068L331 1058Z`,
  tang:`M402 125Q385 114 383 147C356 175 342 247 357 305Q372 360 397 364C391 374 415 384 421 389L424 410Q404 417 413 438Q412 417 425 415L438 439L475 409Q512 446 573 459Q586 463 594 448L605 428C613 412 633 394 633 368C645 391 659 444 636 465Q661 446 652 392C662 421 679 482 648 506C678 484 693 413 656 350Q722 441 682 454C727 438 670 384 656 332Q675 310 666 237Q681 307 658 331Q688 305 669 232Q700 270 687 308C709 248 653 184 635 167Q724 224 706 256Q729 202 608 141Q561 101 471 104Q460 82 452 87L437 91Q432 37 359 55Q411 37 428 90L416 88Z`,
  ribbon:`M372 178Q331 214 319 255Q300 290 277 295C239 308 216 312 184 349Q184 367 179 392Q211 347 242 320C255 298 304 304 323 286Q350 254 361 218L375 188Z`,
  bow:`M371 182Q359 177 364 164Q355 148 375 136Q375 109 399 112Q411 103 414 91Q421 85 438 92L457 87Q466 91 471 104Q395 120 371 182Z`,
  suit:`M422 382L425 412Q413 417 398 429L342 470L338 480L254 514C236 517 228 579 226 626L222 696Q214 729 210 780L197 847L199 878L184 905L184 929L170 968L154 1039L133 1112L111 1195L122 1200H688L683 1175L709 1181Q714 1181 716 1174L753 1036L777 997L818 921Q824 910 820 890L800 783L778 698L780 656L766 631L765 578L751 506Q744 476 731 475L606 440L596 440L593 432Q572 417 559 399L547 395L542 385L525 380L518 326L492 307Z M646 854L670 781L683 826L680 860Q681 873 698 883L685 895L650 880Z`,
  xu:`M282 324C245 305 257 240 276 194C285 143 309 86 367 73Q386 38 435 59Q522 46 563 160Q596 201 571 227L573 245Q595 224 616 241Q596 227 570 253Q607 234 623 291Q612 254 572 258Q606 268 604 310Q602 325 579 337Q580 361 555 379Q573 370 574 347Q551 366 527 355L514 325C502 350 446 388 429 396Q415 401 406 394L372 363L365 373Q345 363 351 341L342 323Q341 395 311 427Q333 415 327 362Q304 352 293 313Q285 353 308 379Q285 367 282 324Z M281 316Q248 290 276 218Q277 254 282 275Z M295 321L308 297Q307 331 325 354Q305 341 295 321Z M570 219Q583 204 569 174Z`
}
// Create a cache of cropped cels at twice the registration resolution, including hair gaps.
function cut(img,outline,box) {
 const [x,y,w,h]=box, canvas=document.createElement('canvas')
 canvas.width=w*2;canvas.height=h*2
 const ctx=canvas.getContext('2d')
 ctx.scale(2,2);ctx.translate(-x,-y)
 ctx.clip(new Path2D(outline),'evenodd')
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(img,0,0,900,1200)
 return c=>c.drawImage(canvas,x,y,w,h)
}
function pivot(c,x,y,a){c.translate(x,y);c.rotate(a);c.translate(-x,-y)}
function beat(t,points) {
 let v=0
 for(const s of points){
  let d=t-s
  if(d>=0&&d<.205)v=Math.max(v,Math.min(1,d/.065,(.205-d)/.106))
 }
 return v
}
// Outer corner, inner corner, upper lash control, lower lash control, lid colour.
const eyes={
 tang:[[466,328,544,336,503,303,503,373,'#edc6b4'],[596,330,635,299,609,290,620,345,'#f6d6c4']],
 xu:[[319,264,371,272,350,246,344,295,'#efcebf'],[414,259,476,230,430,226,453,264,'#efcbba']]
}
function eyelids(c,id,k) {
 if(k<=0)return
 for(const [x,y,u,v,a,b,d,e,skin] of eyes[id]){
  c.save()
  const mx=a+(d-a)*k, my=b+(e-b-3)*k
  c.fillStyle=skin
  c.beginPath();c.moveTo(x-1,y-2);c.quadraticCurveTo(a,b-5,u+1,v-2)
  c.lineTo(u+1,v);c.quadraticCurveTo(mx,my+3,x-1,y);c.fill()
  c.fillStyle='#38242b'
  c.beginPath();c.moveTo(x-2,y-1);c.quadraticCurveTo(mx,my-6,u+2,v-2)
  c.quadraticCurveTo(mx,my+3,x-2,y);c.fill()
  c.restore()
 }
}
const clamp=n=>Math.min(1,Math.max(0,n))
makeActors =(m)=>{
 const a=m.tang,b=m.xu
 const pony=cut(a,shapes.pony,[90,40,370,610]),coat=cut(a,shapes.coat,[60,360,735,840])
 const head=cut(a,shapes.tang,[330,34,400,502]),bow=cut(a,shapes.bow,[350,75,140,130]),ribbon=cut(a,shapes.ribbon,[165,170,220,240])
 const suit=cut(b,shapes.suit,[100,300,740,900]),boss=cut(b,shapes.xu,[246,35,390,408])
 return {
 tang(c,t){
  const settle=Math.exp(-t*2.1),breath=Math.sin(t*1.55-.8)
  const air=Math.sin(t*1.34)+.55*Math.sin(2.46*t-.5)
  const turn=settle*(-.082*Math.cos(t*3.1))+.003*breath
  c.save()
  pivot(c,450,1050,.016*settle+.0016*breath)
  c.save();pivot(c,445,404,turn)
  pivot(c,399,142,.016*air+.146*Math.exp(-t*1.7)*Math.sin(t*5.4+1.1))
  pony(c)
  c.save();pivot(c,371,182,.025*Math.sin(t*2.62)+.12*settle);ribbon(c);c.restore();c.restore()
  // Hair behind the neck, then coat, face and overlapping front strands.
  c.fillStyle='#302835'
  c.fill(new Path2D('M500 359L608 419Q595 443 615 485Q619 516 591 517L576 506Q594 494 583 479Q589 500 573 506L531 477L503 434Z'))
  coat(c)
  c.save();pivot(c,445,404,turn);head(c);bow(c)
  c.fillStyle='#201f28'
  c.fill(new Path2D('M420 346Q423 454 443 465Q423 423 428 339M439 328Q455 502 518 531Q484 501 463 373Z'))
  c.fillStyle='#453b41'
  c.fill(new Path2D('M453 400Q480 502 505 521Q476 480 453 400'))
  eyelids(c,'tang',beat(t%13.7,[.26,4.67,9.98,10.28]))
  c.restore();c.restore()
 },
 xu(c,t){
  let intake=Math.sin(t*1.62-.6)
  const nod=clamp(1-Math.abs(t-1.22)/.66)
  c.save();pivot(c,490,1130,-.0016*intake-.012*Math.exp(-t*1.6))
  suit(c)
  c.save();pivot(c,466,357,.004*intake-.035*nod*nod*(3-2*nod))
  boss(c);eyelids(c,'xu',beat(t%14.3,[1.07,6.12,11.54]))
  c.restore();c.restore()
 }}
}
})()
;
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
FilmArt ={step,ease,out,clamp,wash,grad,point,glow,txt,fill,dust,cel,sans,serif,brush,blurStill,dawn,empty,hand,desk,pupil}
})()
;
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
 txt(c,m.names,241,624,28,'#fcf5e7',600,sans,2)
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
;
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
;
// One host clock. The classroom owns the keyboard, controls, pause mask and page changes.
const base=new URL('assets/',document.currentScript.src)
const ends=[0,12.25,7.55], reduced=matchMedia('(prefers-reduced-motion: reduce)')
const film=document.createElement('canvas'), ctx=film.getContext('2d',{alpha:false})
film.style.cssText='position:absolute;inset:0;margin:auto;display:block;pointer-events:none'
film.setAttribute('role','img')
const images={}
let root,preparing,actors,blurred,ready=false,previous=ends[1],width=1920
let page=0,phase='',time=0,hero='',paused=false,quiet=false,frame=0,last=0,drawn=0
const state=()=>({page,phase,time,hero,paused,quiet,ready,holding:!!page&&time>=ends[page]})
function load(path){
  return new Promise((resolve,reject)=>{
    const img=new Image()
    img.onload=()=>resolve(img)
    img.onerror=()=>reject(new Error('缺少开场素材 '+path))
    img.src=new URL(path,base).href
  })
}
async function prepare(){
  const list={office:'morning.png',ink:'ink.png',river:'xiangjiang.png',tang:'portrait-tang.png',xu:'portrait-xu.png',spark:'spark.svg',
    reach:'reach.jpg',press:'press.jpg',eye:'eye.jpg',desk:'desk.jpg'}
  const track=async(key,n)=>{images[key]=await Promise.all(Array.from({length:n},(_,i)=>load(key+'/'+i+'.jpg')))}
  await Promise.all([...Object.entries(list).map(async([k,v])=>{images[k]=await load(v)}),track('run',64),track('meet',60)])
  await Promise.all(['office','river','xu','tang','eye'].map(key=>images[key].decode()))
  actors=makeActors(images);blurred=FilmArt.blurStill(images.office,6.2)
  delete images.xu;delete images.tang
  ready=true
  resize()
  root.dataset.opening='ready'
  clock()
}
function draw(){
  if(!page||!ready)return
  ctx.setTransform(film.width/width,0,0,film.height/1080,0,0)
  ctx.imageSmoothingQuality='medium';ctx.save()
  const paint=page===1?FilmArt.cover:FilmArt.goals
  paint(ctx,images,time,width,blurred,actors,previous)
  ctx.restore()
}
function resize(){
  if(!page||!ready)return
  const w=root.clientWidth||innerWidth,h=root.clientHeight||innerHeight
  width=Math.max(1440,Math.min(1920,Math.round(w/h*1080)))
  const scale=Math.min(w/width,h/1080)
  const res=Math.min(1,scale*devicePixelRatio)
  film.width=Math.round(width*res);film.height=Math.round(1080*res)
  film.style.width=Math.round(width*scale)+'px';film.style.height=Math.round(1080*scale)+'px'
  draw()
}
function playing(){
  return page&&ready&&!paused&&!document.hidden&&(time<ends[page]||(!quiet&&!reduced.matches))
}
function tick(now){
  frame=0
  if(!playing())return
  const before=time
  time+=Math.min(.16,Math.max(0,(now-last)/1000))
  last=now
  if((before<ends[page]&&time>=ends[page])||now-drawn>=(time>=ends[page]?80:15)){
    draw();drawn=now
  }
  if(playing())frame=requestAnimationFrame(tick)
}
function clock(){
  if(frame)cancelAnimationFrame(frame)
  frame=0;last=performance.now()
  if(playing())frame=requestAnimationFrame(tick)
}
const observer=new ResizeObserver(resize)
document.addEventListener('visibilitychange',clock)
function sync(element,options){
  if(!element)return
  const next=options.phase==='cover'?1:options.phase==='goals'?2:0
  const nextHero=options.hero==='tang'?'tang':'chen'
  if(root===element&&phase===options.phase&&hero===nextHero&&paused===!!options.paused&&quiet===!!options.quiet)return
  if(root!==element){
    observer.disconnect();root=element;observer.observe(root)
    root.append(film)
    root.dataset.opening=ready?'ready':'loading'
  }
  const changed=page!==next, reorder=hero!==nextHero
  if(changed){
    if(page===1)previous=time
    time=(next===1&&page===2)||reduced.matches?ends[next]:0
  }
  phase=options.phase;page=next;paused=!!options.paused;quiet=!!options.quiet;hero=nextHero
  film.style.display=page?'block':'none'
  if(page){
    images.names=hero==='tang'?'唐悦、陈一航':'陈一航、唐悦'
    film.setAttribute('aria-label',page===1?'星火数科　数据库原理与应用　第 24 课，工单 10。陆工休假的一天。备份恢复与安全管理。研发一组值班人　'+images.names:FilmArt.transcript)
    if(!preparing)preparing=prepare().catch(error=>{
      ready=false;root.dataset.opening='error';film.style.display='none'
      console.warn('使用课件静态开场',error.message)
    })
    if(changed)resize()
    else if(reorder)draw()
  }
  clock()
}
function command(name){
  if(!page||paused||!['skip','replay'].includes(name))return
  time=name==='skip'?ends[page]:0
  draw();clock()
}
window.Opening24=Object.freeze({sync,command,state})

})()
