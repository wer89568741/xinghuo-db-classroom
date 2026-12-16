// 唐悦 · B 桌。1344 × 756 局部描线，保留原画虹膜、角膜反射和眉眼间距。
;(function () {
  'use strict'
  const ramp = (a,b,t) => {
    const n=Math.max(0,Math.min(1,(t-a)/(b-a)))
    return n*n*(3-2*n)
  }
  window.drawIris = function drawIris(c,img,t) {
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
