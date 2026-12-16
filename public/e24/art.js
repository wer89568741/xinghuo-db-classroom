;(function(){
  /* 办公室 1344×756 精确坐标（与 living-office/layers.json、layout.ts 完全一致） */
  var SEATS = {
    chen: { work: 'assets/seat-chen.png', slack: 'assets/seat-chen-slack.png', x: 377.01, y: 355.52, w: 187.02, h: 332.29, head: [448, 437], front: true },
    tang: { work: 'assets/seat-tang.png', slack: 'assets/seat-tang-slack.png', x: 766.62, y: 365.89, w: 171.21, h: 321.92, head: [864, 451], front: true },
    su:   { work: 'assets/seat-su.png',   slack: 'assets/seat-su-slack.png',   x: 669.28, y: 230.01, w: 167.26, h: 229.52, head: [766, 302], front: false },
    xu:   { work: 'assets/seat-xu.png',   slack: 'assets/seat-xu-slack.png',   x: 1028.01, y: 273.49, w: 169.73, h: 274.48, head: [1124, 359], front: false }
  };
  var SCREENS = {
    chen: { x: 468, y: 399, w: 113, h: 73 },
    tang: { x: 738, y: 399, w: 115, h: 72 }
  };
  function pct(r) {
    return 'left:' + (r.x / 13.44).toFixed(3) + '%;top:' + (r.y / 7.56).toFixed(3) + '%;width:' + (r.w / 13.44).toFixed(3) + '%;height:' + (r.h / 7.56).toFixed(3) + '%';
  }
  globalThis.Office24={SEATS,SCREENS,pct}
})()
