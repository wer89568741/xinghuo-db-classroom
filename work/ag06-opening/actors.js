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
window.makeActors=(m)=>{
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

