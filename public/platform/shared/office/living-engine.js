/**
 * AG14 全平台统一分层/帧动画动态办公室渲染引擎（public/platform/shared/office/living-engine.js）
 * 严格数据驱动（读取 office-stage-config.json、scene-layers.json、characters/manifest.json），零硬编码角色姓名或课号：
 * - 支持全 5 席位（含导师工位在岗/休假空位切换），由 manifest.cast.npcs 的 presentInOffice 严格控制
 * - 真分层 + 逐帧动画：局部打字手势、眨眼、工位喝咖啡（杯子从桌面拿起并冒热气）、翻文件夹、推眼镜/理头发/戴耳机、伸懒腰、看邻座、推椅起身、8 帧平滑步态走动、咖啡机冲煮、洗手间门进出、巡视串门、点击转向应答
 * - 严禁整张图来回放缩冒充人物动作
 * - 对于无 Q 版素材包的外部学科插件（如 dummy-ext-test），自动渲染清爽矢量工位舞台
 * - 提供 destroy() 彻底取消 rAF 并释放资源
 */

const WALK_SPEED = 96;

const ACTIONS = Object.freeze({
  work_typing: { duration: 4.0, loop: true },
  work_mouse: { duration: 3.2, loop: true },
  work_read_doc: { duration: 4.5, loop: false },
  think: { duration: 3.8, loop: false },
  drink_coffee_desk: { duration: 5.4, loop: false },
  stretch: { duration: 3.6, loop: false },
  slack_signature: { duration: 5.0, loop: false },
  fix_hair_or_glasses: { duration: 3.2, loop: false },
  look_neighbor: { duration: 3.2, loop: false },
  startled_resume: { duration: 2.2, loop: false },
  greet_seated: { duration: 4.0, loop: true },
  stand_up: { duration: 1.45, loop: false },
  sit_down: { duration: 1.45, loop: false },
  walk: { duration: 0.96, loop: true },
  coffee_machine: { duration: 6.2, loop: false },
  restroom: { duration: 7.4, loop: false },
  visit_peek: { duration: 3.6, loop: false },
  visit_chat: { duration: 4.8, loop: false },
  patrol_observe: { duration: 4.2, loop: false },
  greet_standing: { duration: 4.0, loop: true },
});

function easeInOut(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function loadImg(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Image load failed: ${url}`));
    img.src = url;
  });
}

function depthScale(y) {
  return 0.78 + 0.22 * Math.min(1, Math.max(0, (y - 472) / 272));
}

function isBehindDesk(pos) {
  return pos.y < 492 && pos.x > 340 && pos.x < 1110;
}

function projectToSpine(pt, spine) {
  let best = { seg: 0, t: 0, q: spine[0], d: Infinity };
  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / len2));
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = Math.hypot(pt.x - q.x, pt.y - q.y);
    if (d < best.d) best = { seg: i, t, q, d };
  }
  return best;
}

function buildSpinePath(from, to, spine, laneBias = 0) {
  const start = projectToSpine(from, spine);
  const end = projectToSpine(to, spine);
  const offset = (p, seg) => {
    if (!laneBias) return { ...p };
    if (seg === 1) return { x: p.x, y: Math.min(748, Math.max(714, p.y + laneBias)) };
    if (seg === 0) return { x: Math.min(286, Math.max(236, p.x + laneBias * 0.7)), y: p.y };
    return { x: Math.min(1272, Math.max(1228, p.x + laneBias * 0.6)), y: p.y };
  };
  const pts = [from, offset(start.q, start.seg)];
  const sPos = start.seg + start.t;
  const ePos = end.seg + end.t;
  if (sPos < ePos) {
    for (let i = start.seg + 1; i <= end.seg; i++) pts.push(offset(spine[i], i === 1 ? 1 : i === 2 ? 1 : 0));
  } else if (sPos > ePos) {
    for (let i = start.seg; i > end.seg; i--) pts.push(offset(spine[i], i === 1 ? 1 : i === 2 ? 1 : 0));
  }
  pts.push(offset(end.q, end.seg), to);
  return pts.filter((p, idx) => idx === 0 || Math.hypot(p.x - pts[idx - 1].x, p.y - pts[idx - 1].y) > 1.5);
}

function evaluatePose(slotCfg, action, actionTime, facing, spriteSet, walkDist = 0) {
  const has = (k) => spriteSet.has(k);
  const base = {
    coordMode: 'seat_layer',
    spriteKey: 'work',
    flipX: false,
    offsetX: 0,
    offsetY: 0,
    rotationDeg: 0,
    chairSlide: 0,
    propInHand: false,
    typingHands: 'none',
    allowBlink: true,
    emote: '',
    cupSteam: 0,
    alpha: 1,
  };
  const ph = slotCfg.phaseOffset || 0;
  const breathe = Math.sin(actionTime * 2.1 + ph);
  const isRightSide = slotCfg.exitFacing === 'right';

  switch (action) {
    case 'work_typing': {
      const pauseLook = Math.sin(actionTime * 0.75 + ph) < -0.58;
      return {
        ...base,
        offsetY: breathe * 0.55 + (pauseLook ? -0.4 : 0.35),
        typingHands: pauseLook ? 'none' : 'typing',
      };
    }
    case 'work_mouse':
      return {
        ...base,
        offsetX: isRightSide ? -0.9 : 1.0,
        offsetY: breathe * 0.45 + 0.5,
        typingHands: 'mouse',
      };
    case 'work_read_doc': {
      if (has('seat_folder')) {
        const u = Math.min(1, actionTime / 4.5);
        const holding = u > 0.14 && u < 0.86;
        return {
          ...base,
          coordMode: holding ? 'seat_sprite' : 'seat_layer',
          spriteKey: holding ? 'seat_folder' : 'work',
          propInHand: holding,
          offsetY: breathe * 0.5,
          allowBlink: !holding,
        };
      }
      return { ...base, offsetY: 1.4 + breathe * 0.45, rotationDeg: isRightSide ? -1.4 : 1.2 };
    }
    case 'think': {
      const u = Math.min(1, actionTime / 3.8);
      const mid = u > 0.12 && u < 0.88;
      if (mid) {
        const key = has('seat_scratch_head')
          ? 'seat_scratch_head'
          : has('seat_think')
            ? 'seat_think'
            : has('seat_fix_hair')
              ? 'seat_fix_hair'
              : null;
        if (key) {
          return {
            ...base,
            coordMode: 'seat_sprite',
            spriteKey: key,
            offsetY: breathe * 0.5,
            rotationDeg: Math.sin(actionTime * 2.4) * 1.1,
            emote: u > 0.28 && u < 0.76 ? 'question' : '',
            allowBlink: false,
          };
        }
      }
      return { ...base, rotationDeg: mid ? (isRightSide ? -2.0 : 1.8) : 0 };
    }
    case 'drink_coffee_desk': {
      const u = Math.min(1, actionTime / 5.4);
      const inHand = u >= 0.18 && u <= 0.86;
      if (has('seat_drink_coffee')) {
        const sipping = u >= 0.22 && u <= 0.82;
        return {
          ...base,
          coordMode: sipping ? 'seat_sprite' : 'seat_layer',
          spriteKey: sipping ? 'seat_drink_coffee' : 'work',
          propInHand: inHand && Boolean(slotCfg.propHideWhenInHand),
          offsetY: sipping ? -0.9 + Math.sin(actionTime * 2.4) * 0.5 : breathe * 0.45,
          cupSteam: sipping ? 1 : 0,
          emote: u > 0.5 && u < 0.78 ? 'smile' : '',
          allowBlink: !sipping,
        };
      }
      const sipping = u >= 0.2 && u <= 0.84;
      return {
        ...base,
        spriteKey: sipping ? 'slack' : 'work',
        propInHand: inHand && Boolean(slotCfg.propHideWhenInHand),
        offsetY: sipping ? -0.6 + breathe * 0.5 : breathe * 0.45,
        cupSteam: sipping ? 0.9 : 0,
        allowBlink: !sipping,
      };
    }
    case 'stretch': {
      const u = Math.min(1, actionTime / 3.6);
      const active = u > 0.14 && u < 0.86;
      const arc = active ? Math.sin(((u - 0.14) / 0.72) * Math.PI) : 0;
      if (active && has('seat_stretch')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_stretch',
          offsetY: -arc * 2.4,
          chairSlide: arc * 0.25,
          allowBlink: false,
        };
      }
      return { ...base, spriteKey: active ? 'slack' : 'work', offsetY: -arc * 1.8, chairSlide: arc * 0.22, allowBlink: !active };
    }
    case 'slack_signature': {
      const u = Math.min(1, actionTime / 5.0);
      const active = u > 0.1 && u < 0.9;
      if (active && has('seat_snack')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_snack',
          propInHand: true,
          offsetY: Math.sin(actionTime * 7.2) * 0.7,
          emote: u > 0.3 && u < 0.75 ? 'music' : '',
          allowBlink: false,
        };
      }
      return {
        ...base,
        spriteKey: active ? 'slack' : 'work',
        propInHand: active && Boolean(slotCfg.propHideWhenInHand),
        offsetY: breathe * 0.7,
        allowBlink: !active,
      };
    }
    case 'fix_hair_or_glasses': {
      const u = Math.min(1, actionTime / 3.2);
      const active = u > 0.14 && u < 0.86;
      if (active) {
        const key = ['seat_fix_hair', 'seat_headphones', 'seat_glasses', 'seat_scratch_head', 'seat_folder'].find((k) => has(k));
        if (key) {
          return {
            ...base,
            coordMode: 'seat_sprite',
            spriteKey: key,
            propInHand: key === 'seat_headphones' || key === 'seat_folder',
            offsetY: breathe * 0.5,
            emote: key === 'seat_glasses' && u > 0.35 && u < 0.65 ? 'sparkle' : '',
            allowBlink: false,
          };
        }
      }
      return { ...base, offsetY: breathe * 0.5 };
    }
    case 'look_neighbor': {
      const u = Math.min(1, actionTime / 3.2);
      const active = u > 0.04 && u < 0.92;
      const key = has('seat_look_neighbor') ? 'seat_look_neighbor' : has('seat_look_camera') ? 'seat_look_camera' : null;
      if (active && key) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: key,
          offsetY: breathe * 0.45,
          emote: u > 0.14 && u < 0.8 ? 'smile' : '',
          allowBlink: false,
        };
      }
      return { ...base, rotationDeg: active ? (isRightSide ? -2.4 : 2.4) : 0 };
    }
    case 'startled_resume': {
      const u = Math.min(1, actionTime / 2.2);
      if (u < 0.48 && has('seat_startled')) {
        const jump = Math.sin((u / 0.48) * Math.PI);
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_startled',
          offsetY: -jump * 3.2,
          emote: u < 0.36 ? 'exclaim' : '',
          allowBlink: false,
        };
      }
      return { ...base, typingHands: 'typing', offsetY: breathe * 0.4 };
    }
    case 'greet_seated': {
      const key = has('seat_look_neighbor') ? 'seat_look_neighbor' : has('seat_look_camera') ? 'seat_look_camera' : null;
      return key
        ? { ...base, coordMode: 'seat_sprite', spriteKey: key, offsetY: breathe * 0.6, emote: 'chat', allowBlink: false }
        : { ...base, offsetY: breathe * 0.5, emote: 'chat' };
    }
    case 'stand_up': {
      const u = Math.min(1, actionTime / 1.45);
      if (u < 0.26) {
        const p = easeInOut(u / 0.26);
        return {
          ...base,
          chairSlide: p * 0.45,
          offsetY: p * 3,
          offsetX: (isRightSide ? 1 : -1) * p * 5,
        };
      }
      if (u < 0.68) {
        const p = easeInOut((u - 0.26) / 0.42);
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: has('stand_rise') ? 'stand_rise' : 'idle',
          chairSlide: 0.45 + p * 0.55,
          offsetY: 16 * (1 - p) - 2 * p,
          allowBlink: false,
        };
      }
      const p = easeInOut((u - 0.68) / 0.32);
      const nextKey =
        p > 0.55
          ? facing === 'left' || facing === 'right'
            ? has('walk_side_0')
              ? 'walk_side_0'
              : 'side_a'
            : facing === 'back'
              ? 'back_a'
              : 'idle'
          : 'idle';
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: nextKey,
        flipX: nextKey !== 'idle' && facing === 'left',
        chairSlide: 1,
        offsetY: -2 * (1 - p),
        allowBlink: false,
      };
    }
    case 'sit_down': {
      const u = Math.min(1, actionTime / 1.45);
      if (u < 0.28) {
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: 'idle',
          chairSlide: 1,
          offsetY: easeInOut(u / 0.28) * 2,
          allowBlink: false,
        };
      }
      if (u < 0.72) {
        const p = easeInOut((u - 0.28) / 0.44);
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: has('stand_rise') ? 'stand_rise' : 'idle',
          chairSlide: 1 - p * 0.35,
          offsetY: 2 + p * 14,
          allowBlink: false,
        };
      }
      const p = easeInOut((u - 0.72) / 0.28);
      return {
        ...base,
        chairSlide: 0.65 * (1 - p),
        offsetY: 3 * (1 - p),
        offsetX: (isRightSide ? 1 : -1) * (1 - p) * 5,
        typingHands: p > 0.75 ? 'typing' : 'none',
      };
    }
    case 'walk': {
      const cycle = ((walkDist > 0 ? walkDist / 112 : actionTime * 1.15) % 1 + 1) % 1;
      const frame = Math.floor(cycle * 8) % 8;
      const bob = [-0.5, 1.5, -1.8, -2.6, -0.5, 1.5, -1.8, -2.6][frame];
      if (facing === 'left' || facing === 'right') {
        const flip = facing === 'left';
        const walkKey = `walk_side_${frame}`;
        if (has(walkKey)) {
          return {
            ...base,
            coordMode: 'standing_sprite',
            spriteKey: walkKey,
            flipX: flip,
            offsetY: bob * 0.55,
            rotationDeg: (flip ? -1 : 1) * (frame === 2 || frame === 6 ? 0.6 : -0.4),
            allowBlink: false,
          };
        }
        const key = frame % 4 < 2 ? 'side_a' : 'side_b';
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: key,
          flipX: flip,
          offsetY: bob * 0.7,
          allowBlink: false,
        };
      }
      if (facing === 'back') {
        const seq = ['back_a', 'back_a', 'back_b', 'back_b', 'back_b', 'back_b', 'back_a', 'back_a'];
        return { ...base, coordMode: 'standing_sprite', spriteKey: seq[frame], offsetY: bob, allowBlink: false };
      }
      const seq = ['front_a', 'front_a', 'idle', 'front_b', 'front_b', 'front_b', 'idle', 'front_a'];
      return { ...base, coordMode: 'standing_sprite', spriteKey: seq[frame], offsetY: bob, allowBlink: false };
    }
    case 'coffee_machine': {
      const u = Math.min(1, actionTime / 6.2);
      if (u < 0.46) {
        const key = has('coffee_brew') ? 'coffee_brew' : 'side_b';
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: key,
          flipX: key === 'side_b',
          offsetY: breathe * 0.55,
          cupSteam: u > 0.16 ? 0.9 : 0,
          allowBlink: false,
        };
      }
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: has('coffee') ? 'coffee' : 'idle',
        offsetY: breathe * 0.65 - (u > 0.6 && u < 0.85 ? 1.1 : 0),
        cupSteam: 1.1,
        allowBlink: false,
      };
    }
    case 'restroom': {
      if (actionTime < 0.5) return { ...base, coordMode: 'standing_sprite', spriteKey: 'back_a', alpha: 1 };
      if (actionTime < 0.95) {
        const u = (actionTime - 0.5) / 0.45;
        return { ...base, coordMode: 'standing_sprite', spriteKey: u < 0.5 ? 'back_a' : 'back_b', offsetY: -u * 10, alpha: 1 - u };
      }
      if (actionTime < 5.95) return { ...base, coordMode: 'standing_sprite', spriteKey: 'idle', alpha: 0 };
      if (actionTime < 6.45) {
        const u = (actionTime - 5.95) / 0.5;
        return { ...base, coordMode: 'standing_sprite', spriteKey: u < 0.5 ? 'front_a' : 'front_b', offsetY: -(1 - u) * 10, alpha: u };
      }
      return { ...base, coordMode: 'standing_sprite', spriteKey: 'idle', alpha: 1 };
    }
    case 'visit_peek': {
      const key = has('stand_peek') ? 'stand_peek' : has('stand_ask') ? 'stand_ask' : 'side_b';
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: key,
        flipX: key === 'side_b' && facing === 'left',
        offsetY: breathe * 0.5,
        emote: actionTime > 0.8 && actionTime < 2.8 ? 'smile' : '',
        allowBlink: false,
      };
    }
    case 'visit_chat': {
      const key = has('stand_ask') ? 'stand_ask' : has('stand_guide') ? 'stand_guide' : has('stand_peek') ? 'stand_peek' : 'side_b';
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: key,
        flipX: key === 'side_b' && facing === 'left',
        offsetY: Math.sin(actionTime * 4.0) * 0.8,
        emote: 'chat',
        allowBlink: false,
      };
    }
    case 'patrol_observe': {
      const u = Math.min(1, actionTime / 4.2);
      const nod = u > 0.55;
      const key = nod && has('stand_nod') ? 'stand_nod' : has('stand_patrol') ? 'stand_patrol' : 'idle';
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: key,
        propInHand: Boolean(slotCfg.propHideWhenInHand),
        offsetY: nod ? Math.sin((u - 0.55) * Math.PI * 4) * 1.2 : breathe * 0.5,
        emote: nod ? 'sparkle' : '',
        allowBlink: false,
      };
    }
    case 'greet_standing': {
      const key = has('stand_wave') ? 'stand_wave' : has('stand_nod') ? 'stand_nod' : 'idle';
      return { ...base, coordMode: 'standing_sprite', spriteKey: key, offsetY: breathe * 0.7, emote: 'chat', allowBlink: false };
    }
    default:
      return base;
  }
}

function drawSteam(ctx, x, y, t, strength = 1) {
  if (strength <= 0.01) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.55 + i * 0.34) % 1;
    const h = p * 22;
    const sway = Math.sin(p * Math.PI * 2 + i * 1.7) * 3.5;
    ctx.strokeStyle = `rgba(255,255,255,${Math.sin(p * Math.PI) * 0.34 * strength})`;
    ctx.lineWidth = 2 - p * 0.7;
    ctx.beginPath();
    ctx.moveTo(x + (i - 1) * 5 + sway * 0.4, y - h * 0.4);
    ctx.quadraticCurveTo(x + (i - 1) * 5 + sway, y - h * 0.75, x + (i - 1) * 5 - sway * 0.5, y - h - 6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEmote(ctx, kind, x, y, t) {
  if (!kind || kind === 'steam') return;
  const dy = Math.sin(t * 4.2) * 2.5;
  ctx.save();
  ctx.translate(x, y + dy);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.shadowColor = 'rgba(24,42,64,0.16)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.roundRect(-14, -14, 28, 22, 11);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 13px "Microsoft YaHei UI", sans-serif';
  const map = {
    question: ['#3b73b8', '?'],
    exclaim: ['#e0533c', '!'],
    chat: ['#1f7a68', '···'],
    music: ['#e07a32', '♪'],
    sparkle: ['#e69b28', '✦'],
    smile: ['#df6b64', '◡'],
  };
  const [color, glyph] = map[kind] || ['#2b4c6f', '·'];
  ctx.fillStyle = color;
  ctx.fillText(glyph, 0, -2);
  ctx.restore();
}

function drawMiniScreen(ctx, rect, slotId, isHero, typing, vacant, t) {
  const { x, y, w, h } = rect;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  if (vacant) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#dff5e7');
    g.addColorStop(1, '#bce4cb');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  } else if (isHero) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#e3f4ec');
    g.addColorStop(1, '#c8e9da');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 12, y + 6, w - 20, h - 18);
    ctx.fillStyle = '#255e8a';
    ctx.fillRect(x + 12, y + 6, w - 20, 7);
    ctx.fillStyle = '#edf2f7';
    ctx.fillRect(x + 12, y + 13, 20, h - 25);
    const shift = typing ? Math.floor(t * 2.2) % 6 : 0;
    for (let i = 0; i < 6; i++) {
      const ly = y + 17 + i * 5.2;
      const lw = 18 + ((i + shift) * 19) % 44;
      ctx.fillStyle = i === 0 ? '#2b7de9' : i % 3 === 0 ? '#2a9d6e' : '#718096';
      ctx.fillRect(x + 36, ly, lw, 2.2);
    }
    ctx.fillStyle = 'rgba(246,250,255,0.92)';
    ctx.fillRect(x, y + h - 8, w, 8);
  } else {
    ctx.fillStyle = '#1f2d3d';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#2b3c4f';
    ctx.fillRect(x, y, w, 8);
    const shift = typing ? Math.floor(t * 2.6) % 7 : 0;
    for (let i = 0; i < 7; i++) {
      const ly = y + 13 + i * 6.5;
      const lw = 14 + ((i + shift) * 23) % (w - 30);
      ctx.fillStyle = i % 3 === 0 ? '#79c0ff' : i % 2 === 0 ? '#a5d6ff' : '#7ee787';
      ctx.fillRect(x + 8, ly, lw, 2.4);
    }
    ctx.fillStyle = '#15202b';
    ctx.fillRect(x, y + h - 7, w, 7);
  }
  ctx.restore();
}

/**
 * 创建分层/逐帧动态办公室引擎
 * @param {HTMLCanvasElement} canvas
 * @param {object} opts - { assetBase?, cast?, heroSlot?, onBoundsUpdate? }
 */
export function createLivingOfficeEngine(canvas, opts = {}) {
  const assetBase = opts.assetBase || new URL('../../assets/', import.meta.url).href;
  const officeBase = new URL('office/', assetBase).href;

  let destroyed = false;
  let ready = false;
  let fallbackVectorMode = false;
  let rafId = 0;
  let lastNow = 0;
  let lastDrawNow = 0;

  let stageCfg = null;
  let sceneLayers = null;
  let charManifest = null;
  let assets = null;

  const engineState = {
    clock: 0,
    heroSlot: opts.heroSlot || '',
    quiet: false,
    paused: false,
    reducedMotion:
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    mood: 'normal',
    coffeeUser: null,
    doorUser: null,
    activeTalker: null,
    env: {
      time: 0,
      coffeeBrewing: false,
      doorOpen: 0,
      sunPhase: 0,
      clouds: [
        { x: 710, y: 120, scale: 0.9, speed: 3.4, alpha: 0.42, group: 'back' },
        { x: 890, y: 112, scale: 1.15, speed: 2.6, alpha: 0.38, group: 'back' },
        { x: 1170, y: 115, scale: 0.85, speed: 3.0, alpha: 0.36, group: 'right' },
      ],
    },
    actors: {},
    presence: {}, // slotId -> boolean
  };

  function paintVectorFallback() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#eef3f0');
    g.addColorStop(1, '#d7e2dd');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 简洁工位示意图（用于非 Q 版扩展测试插件）
    ctx.fillStyle = '#c5d2cd';
    ctx.fillRect(w * 0.22, h * 0.46, w * 0.56, h * 0.24);
    ctx.fillStyle = '#25394d';
    ctx.fillRect(w * 0.34, h * 0.48, w * 0.1, h * 0.1);
    ctx.fillRect(w * 0.56, h * 0.48, w * 0.1, h * 0.1);
  }

  function makeActor(slotId, idx, spriteKeys) {
    const sc = stageCfg.slots[slotId];
    const act = sc.defaultAction || 'work_typing';
    return {
      id: slotId,
      present: engineState.presence[slotId] !== false,
      macroState: 'seated',
      action: act,
      actionTime: idx * 0.9,
      actionDuration: 4,
      pos: { ...sc.standFeet },
      facing: 'front',
      path: [],
      walkDistance: 0,
      speedMul: 1,
      laneBias: 0,
      trip: 'none',
      tripStep: 'outbound',
      visitTarget: null,
      visitedBy: null,
      patrolIndex: 0,
      nextDecision: rand(2.5 + idx * 1.2, 6.0 + idx * 1.6),
      cooldowns: {},
      savedBeforeTalk: null,
      blinkTimer: rand(1.4, 4.5),
      isBlinking: false,
      spriteKeys,
      pose: evaluatePose(sc, act, idx * 0.9, 'front', spriteKeys, 0),
    };
  }

  function awayCount() {
    return Object.values(engineState.actors).filter(
      (a) => a.present && a.macroState !== 'seated' && !(a.macroState === 'talking' && a.savedBeforeTalk?.macroState === 'seated')
    ).length;
  }

  function canLeaveSeat(slotId) {
    if (engineState.quiet || engineState.reducedMotion || engineState.mood === 'incident' || engineState.mood === 'dusk') {
      return false;
    }
    const actor = engineState.actors[slotId];
    if (!actor || !actor.present) return false;
    if (slotId === engineState.heroSlot) return false;
    return true;
  }

  function setSeatedAction(actor, actionId, duration) {
    actor.action = actionId;
    actor.actionTime = 0;
    actor.actionDuration = duration || ACTIONS[actionId]?.duration || 4;
    actor.cooldowns[actionId] = engineState.clock + rand(12, 24);
  }

  function isOnCooldown(actor, actionId) {
    return (actor.cooldowns[actionId] || 0) > engineState.clock;
  }

  function pickLaneBias(slotId) {
    const used = Object.values(engineState.actors)
      .filter((a) => a.id !== slotId && a.macroState === 'walking')
      .map((a) => a.laneBias);
    for (const b of [0, -13, 13, -7, 7]) {
      if (!used.some((u) => Math.abs(u - b) < 6)) return b;
    }
    return 0;
  }

  function buildOutboundPath(actor) {
    const sc = stageCfg.slots[actor.id];
    const startPts = sc.useBackRightRoute ? [...stageCfg.backRightRoute.slice(1)] : [sc.aisleEntry];
    const fromPt = startPts[startPts.length - 1];
    let target = stageCfg.coffeePoint;
    if (actor.trip === 'restroom') target = stageCfg.restroomPoint;
    else if (actor.trip === 'visit' && actor.visitTarget && stageCfg.slots[actor.visitTarget]) {
      target = stageCfg.slots[actor.visitTarget].visitPoint.p;
    } else if (actor.trip === 'patrol') {
      target = stageCfg.patrolStops[actor.patrolIndex % stageCfg.patrolStops.length].p;
    }
    return [...startPts, ...buildSpinePath(fromPt, target, stageCfg.aisleSpine, actor.laneBias).slice(1)];
  }

  function buildReturnPath(actor) {
    const sc = stageCfg.slots[actor.id];
    if (sc.useBackRightRoute) {
      const br = stageCfg.backRightRoute;
      return [...buildSpinePath(actor.pos, br[2], stageCfg.aisleSpine, actor.laneBias).slice(1), br[1], sc.standFeet];
    }
    return [...buildSpinePath(actor.pos, sc.aisleEntry, stageCfg.aisleSpine, actor.laneBias).slice(1), sc.standFeet];
  }

  function releaseResources(actor) {
    if (engineState.coffeeUser === actor.id) {
      engineState.coffeeUser = null;
      engineState.env.coffeeBrewing = false;
    }
    if (engineState.doorUser === actor.id) {
      engineState.doorUser = null;
      engineState.env.doorOpen = 0;
    }
    if (actor.visitTarget && engineState.actors[actor.visitTarget]?.visitedBy === actor.id) {
      engineState.actors[actor.visitTarget].visitedBy = null;
    }
    actor.visitTarget = null;
  }

  function recallToSeat(actor, speedMul = 1.6) {
    releaseResources(actor);
    if (actor.macroState === 'seated') return;
    if (actor.macroState === 'standing_up') {
      actor.macroState = 'sitting_down';
      actor.action = 'sit_down';
      actor.actionTime = ACTIONS.sit_down.duration * 0.45;
      actor.actionDuration = ACTIONS.sit_down.duration;
      return;
    }
    actor.macroState = 'walking';
    actor.action = 'walk';
    actor.actionTime = 0;
    actor.tripStep = 'returning';
    actor.speedMul = speedMul;
    actor.path = buildReturnPath(actor);
  }

  function startAwayTrip(actor, trip, forced = false) {
    if (!actor.spriteKeys.has('idle')) return;
    if (!forced && awayCount() >= 2) return;
    if (trip === 'coffee') {
      if (engineState.coffeeUser && engineState.coffeeUser !== actor.id) return;
      engineState.coffeeUser = actor.id;
    } else if (trip === 'restroom') {
      if (engineState.doorUser && engineState.doorUser !== actor.id) return;
      engineState.doorUser = actor.id;
    } else if (trip === 'visit') {
      const candidates = Object.values(engineState.actors).filter(
        (a) => a.id !== actor.id && a.present && a.macroState === 'seated' && !a.visitedBy
      );
      if (!candidates.length) return;
      const target = candidates[Math.floor(Math.random() * candidates.length)];
      actor.visitTarget = target.id;
      target.visitedBy = actor.id;
    } else if (trip === 'patrol') {
      actor.patrolIndex = 0;
    }
    const sc = stageCfg.slots[actor.id];
    actor.trip = trip;
    actor.tripStep = 'outbound';
    actor.macroState = 'standing_up';
    actor.action = 'stand_up';
    actor.actionTime = 0;
    actor.actionDuration = ACTIONS.stand_up.duration;
    actor.pos = { ...sc.standFeet };
    actor.facing = sc.exitFacing;
    actor.cooldowns[trip] = engineState.clock + rand(22, 38);
  }

  function makeSeatedDecision(actor) {
    actor.nextDecision = rand(4.5, 9.5);
    if (engineState.quiet || engineState.mood === 'incident' || engineState.mood === 'dusk') {
      const baseAct = stageCfg.slots[actor.id].defaultAction || 'work_typing';
      if (actor.action !== baseAct) setSeatedAction(actor, baseAct, 4.5);
      return;
    }
    if (actor.visitedBy) return;

    const sc = stageCfg.slots[actor.id];
    if (canLeaveSeat(actor.id) && awayCount() < 2 && Math.random() < 0.25) {
      const r = Math.random();
      if (sc.canPatrol && !isOnCooldown(actor, 'patrol') && r < 0.45) {
        startAwayTrip(actor, 'patrol');
        return;
      }
      if (!engineState.coffeeUser && !isOnCooldown(actor, 'coffee') && r < 0.72) {
        startAwayTrip(actor, 'coffee');
        return;
      }
      if (!engineState.doorUser && !isOnCooldown(actor, 'restroom')) {
        startAwayTrip(actor, 'restroom');
        return;
      }
    }

    const r = Math.random();
    if (r < 0.3) setSeatedAction(actor, 'work_typing', 4.6);
    else if (r < 0.45) setSeatedAction(actor, 'work_mouse', 3.4);
    else if (r < 0.6 && !isOnCooldown(actor, 'drink_coffee_desk')) setSeatedAction(actor, 'drink_coffee_desk');
    else if (r < 0.72 && !isOnCooldown(actor, 'think')) setSeatedAction(actor, 'think');
    else if (r < 0.84 && !isOnCooldown(actor, 'fix_hair_or_glasses')) setSeatedAction(actor, 'fix_hair_or_glasses');
    else if (r < 0.92 && !isOnCooldown(actor, 'stretch')) setSeatedAction(actor, 'stretch');
    else if (!isOnCooldown(actor, 'look_neighbor') && sc.neighborSlot && engineState.actors[sc.neighborSlot]?.present) {
      setSeatedAction(actor, 'look_neighbor');
    } else setSeatedAction(actor, 'work_typing', 4.4);
  }

  function advanceWalk(actor, dt) {
    let dist = WALK_SPEED * actor.speedMul * dt;
    while (dist > 0 && actor.path.length > 0) {
      const pt = actor.path[0];
      const dx = pt.x - actor.pos.x;
      const dy = pt.y - actor.pos.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.8) {
        actor.pos.x = pt.x;
        actor.pos.y = pt.y;
        actor.path.shift();
        continue;
      }
      if (Math.abs(dx) >= Math.abs(dy) * 0.92) actor.facing = dx > 0 ? 'right' : 'left';
      else actor.facing = dy > 0 ? 'front' : 'back';
      const step = Math.min(d, dist);
      actor.pos.x += (dx / d) * step;
      actor.pos.y += (dy / d) * step;
      actor.walkDistance += step;
      dist -= step;
      if (step >= d - 0.01) actor.path.shift();
    }
    return actor.path.length === 0;
  }

  function doorOpenAt(t) {
    if (t < 0.5) return t / 0.5;
    if (t < 0.95) return 1;
    if (t < 1.35) return 1 - (t - 0.95) / 0.4;
    if (t < 5.6) return 0;
    if (t < 6.0) return (t - 5.6) / 0.4;
    if (t < 6.5) return 1;
    if (t < 7.0) return 1 - (t - 6.5) / 0.5;
    return 0;
  }

  function stepEngine(dt) {
    if (engineState.paused || !ready) return;
    const stepDt = Math.min(0.05, Math.max(0, dt));
    engineState.clock += stepDt;
    if (!engineState.reducedMotion) {
      engineState.env.time += stepDt;
      engineState.env.sunPhase = (engineState.env.sunPhase + stepDt * 0.065) % (Math.PI * 2);
      for (const c of engineState.env.clouds) {
        c.x += c.speed * stepDt;
        if (c.group === 'back' && c.x > 1055) c.x = 655;
        if (c.group === 'right' && c.x > 1385) c.x = 1110;
      }
    }

    if (engineState.reducedMotion) return;

    for (const slotId of stageCfg.slotOrder) {
      const actor = engineState.actors[slotId];
      if (!actor || !actor.present) continue;
      actor.blinkTimer -= stepDt;
      if (actor.blinkTimer <= 0) {
        actor.isBlinking = !actor.isBlinking;
        actor.blinkTimer = actor.isBlinking ? rand(0.11, 0.16) : rand(2.6, 5.8);
      }
      actor.actionTime += stepDt;

      switch (actor.macroState) {
        case 'seated':
          if (actor.action !== 'work_typing' && actor.action !== 'work_mouse' && actor.actionTime >= actor.actionDuration) {
            setSeatedAction(actor, stageCfg.slots[slotId].defaultAction || 'work_typing', 4.2);
          }
          actor.nextDecision -= stepDt;
          if (actor.nextDecision <= 0) makeSeatedDecision(actor);
          break;
        case 'standing_up':
          if (actor.actionTime >= actor.actionDuration) {
            actor.macroState = 'walking';
            actor.action = 'walk';
            actor.actionTime = 0;
            actor.walkDistance = 0;
            actor.laneBias = pickLaneBias(slotId);
            actor.path = buildOutboundPath(actor);
          }
          break;
        case 'walking':
          if (advanceWalk(actor, stepDt)) {
            if (actor.tripStep === 'returning') {
              actor.macroState = 'sitting_down';
              actor.action = 'sit_down';
              actor.actionTime = 0;
              actor.actionDuration = ACTIONS.sit_down.duration;
              actor.facing = 'front';
            } else {
              actor.macroState = 'at_goal';
              actor.tripStep = 'goal';
              actor.actionTime = 0;
              if (actor.trip === 'coffee') {
                actor.action = 'coffee_machine';
                actor.actionDuration = ACTIONS.coffee_machine.duration;
                actor.facing = 'left';
                actor.pos = { ...stageCfg.coffeePoint };
              } else if (actor.trip === 'restroom') {
                actor.action = 'restroom';
                actor.actionDuration = ACTIONS.restroom.duration;
                actor.facing = 'back';
                actor.pos = { ...stageCfg.restroomPoint };
              } else if (actor.trip === 'visit') {
                actor.action = 'visit_chat';
                actor.actionDuration = ACTIONS.visit_chat.duration;
                actor.facing = stageCfg.slots[actor.visitTarget]?.visitPoint?.face || 'front';
                const target = engineState.actors[actor.visitTarget];
                if (target?.present && target.macroState === 'seated') setSeatedAction(target, 'look_neighbor', actor.actionDuration);
              } else if (actor.trip === 'patrol') {
                const stop = stageCfg.patrolStops[actor.patrolIndex % stageCfg.patrolStops.length];
                actor.action = 'patrol_observe';
                actor.actionDuration = ACTIONS.patrol_observe.duration;
                actor.facing = stop.face;
              }
            }
          }
          break;
        case 'at_goal':
          if (actor.trip === 'restroom') engineState.env.doorOpen = doorOpenAt(actor.actionTime);
          else if (actor.trip === 'coffee') engineState.env.coffeeBrewing = actor.actionTime < actor.actionDuration * 0.46;
          if (actor.actionTime >= actor.actionDuration) {
            if (actor.trip === 'coffee') {
              engineState.env.coffeeBrewing = false;
              if (engineState.coffeeUser === slotId) engineState.coffeeUser = null;
              actor.pos = { ...stageCfg.coffeeExitPoint };
            } else if (actor.trip === 'restroom') {
              engineState.env.doorOpen = 0;
              if (engineState.doorUser === slotId) engineState.doorUser = null;
            } else if (actor.trip === 'visit') {
              releaseResources(actor);
            } else if (actor.trip === 'patrol' && actor.patrolIndex < 1 && !engineState.quiet) {
              actor.patrolIndex += 1;
              const nextStop = stageCfg.patrolStops[actor.patrolIndex];
              actor.macroState = 'walking';
              actor.action = 'walk';
              actor.actionTime = 0;
              actor.tripStep = 'outbound';
              actor.path = buildSpinePath(actor.pos, nextStop.p, stageCfg.aisleSpine, actor.laneBias).slice(1);
              break;
            }
            actor.macroState = 'walking';
            actor.action = 'walk';
            actor.actionTime = 0;
            actor.tripStep = 'returning';
            actor.path = buildReturnPath(actor);
          }
          break;
        case 'sitting_down':
          if (actor.actionTime >= actor.actionDuration) {
            actor.macroState = 'seated';
            actor.trip = 'none';
            actor.speedMul = 1;
            actor.pos = { ...stageCfg.slots[slotId].standFeet };
            setSeatedAction(actor, stageCfg.slots[slotId].defaultAction || 'work_typing', 4.2);
            actor.nextDecision = rand(5.5, 11.5);
          }
          break;
        case 'talking':
          break;
      }

      actor.pose = evaluatePose(stageCfg.slots[slotId], actor.action, actor.actionTime, actor.facing, actor.spriteKeys, actor.walkDistance);
    }
  }

  function renderFrame() {
    if (destroyed) return;
    if (fallbackVectorMode || !ready || !assets) {
      paintVectorFallback();
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = stageCfg.canvas.w;
    const H = stageCfg.canvas.h;
    const t = engineState.env.time;
    const envOn = !engineState.reducedMotion;
    const hitBoxes = [];

    ctx.save();
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.drawImage(assets.bgClean, 0, 0, W, H);

    // 1. 窗外飘云
    if (envOn) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(686, 95, 158, 98);
      ctx.rect(856, 95, 158, 98);
      ctx.clip();
      for (const c of engineState.env.clouds) {
        if (c.group !== 'back') continue;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.scale, c.scale);
        ctx.fillStyle = `rgba(255,255,255,${c.alpha})`;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.arc(14, -4, 17, 0, Math.PI * 2);
        ctx.arc(30, 0, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 2. 洗手间门开合
    if (engineState.env.doorOpen > 0.005) {
      const { x, y, w, h } = stageCfg.door;
      ctx.save();
      const g = ctx.createLinearGradient(x, y, x + w, y);
      g.addColorStop(0, '#3a3c42');
      g.addColorStop(1, '#555862');
      ctx.fillStyle = g;
      ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
      const leafW = w * Math.max(0.16, Math.cos(engineState.env.doorOpen * 1.24));
      const sx = (x / W) * assets.bgClean.width;
      const sy = (y / H) * assets.bgClean.height;
      const sw = (w / W) * assets.bgClean.width;
      const sh = (h / H) * assets.bgClean.height;
      ctx.drawImage(assets.bgClean, sx, sy, sw, sh, x + w - leafW, y, leafW, h);
      ctx.restore();
    }

    // 3. 咖啡机灯与热气
    if (envOn) {
      const pulse = 0.65 + 0.35 * Math.sin(t * (engineState.env.coffeeBrewing ? 7 : 1.8));
      ctx.fillStyle = engineState.env.coffeeBrewing ? `rgba(255,168,48,${pulse})` : `rgba(82,204,134,${pulse * 0.85})`;
      ctx.beginPath();
      ctx.arc(85.5, 339.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
      if (engineState.env.coffeeBrewing) {
        ctx.strokeStyle = 'rgba(104,64,38,0.85)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(103.5, 363);
        ctx.lineTo(103.5, 376);
        ctx.stroke();
        drawSteam(ctx, 104, 366, t * 1.4, 1.15);
      } else {
        drawSteam(ctx, 104, 368, t * 0.7, 0.38);
      }
    }

    const drawChair = (slotId, slide) => {
      const ch = assets.chairs[slotId];
      if (!ch) return;
      const sc = stageCfg.slots[slotId];
      const dx = sc.chairSlide.dx * slide;
      const dy = sc.chairSlide.dy * slide;
      const rot = (sc.chairSlide.rotDeg * slide * Math.PI) / 180;
      ctx.save();
      ctx.translate(ch.rect.x + ch.rect.w * 0.5 + dx, ch.rect.y + ch.rect.h * 0.6 + dy);
      if (Math.abs(rot) > 0.001) ctx.rotate(rot);
      ctx.drawImage(ch.img, -ch.rect.w * 0.5, -ch.rect.h * 0.6, ch.rect.w, ch.rect.h);
      ctx.restore();
    };

    const drawSeated = (actor) => {
      const pack = assets.characters[actor.id];
      if (!pack) return;
      const sc = stageCfg.slots[actor.id];
      const pose = actor.pose;
      ctx.save();
      if (engineState.activeTalker === actor.id) {
        ctx.shadowColor = 'rgba(255,250,210,0.92)';
        ctx.shadowBlur = 14;
      }
      if (pose.coordMode === 'seat_layer') {
        const key = pose.spriteKey === 'slack' ? 'slack' : 'work';
        const layer = pack.seated[key];
        const { x, y, w, h } = layer.rect;
        ctx.translate(x + w * 0.5 + pose.offsetX, y + h + pose.offsetY);
        if (pose.rotationDeg) ctx.rotate((pose.rotationDeg * Math.PI) / 180);
        ctx.drawImage(layer.img, -w * 0.5, -h, w, h);

        // 局部打字/鼠标手势裁切微动（绝非整图缩放！）
        if (key === 'work' && pose.typingHands !== 'none' && !engineState.reducedMotion && sc.typingClip) {
          const tc = sc.typingClip;
          const phase = t * 11.5 * (sc.typingSpeed || 1) + (sc.phaseOffset || 0);
          const ox = pose.typingHands === 'mouse' ? Math.sin(phase * 0.35) * 2.1 : Math.cos(phase) * 1.1;
          const oy = pose.typingHands === 'mouse' ? Math.cos(phase * 0.3) * 1.0 : Math.abs(Math.sin(phase)) * -1.4;
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(-w * 0.5 + tc.cx * w, -h + tc.cy * h, tc.rx * w, tc.ry * h, 0, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(layer.img, -w * 0.5 + ox, -h + oy, w, h);
          ctx.restore();
        }
        // 眨眼
        if (key === 'work' && pose.allowBlink && actor.isBlinking && sc.blinkEyes && !engineState.reducedMotion) {
          const b = sc.blinkEyes;
          const x1 = -w * 0.5 + b.rx1 * w;
          const y1 = -h + b.ry1 * h;
          const x2 = -w * 0.5 + b.rx2 * w;
          const y2 = -h + b.ry2 * h;
          const rad = b.rad * w;
          ctx.fillStyle = '#ffdfc8';
          ctx.beginPath();
          ctx.ellipse(x1, y1, rad * 1.1, rad, 0, 0, Math.PI * 2);
          ctx.ellipse(x2, y2, rad * 1.1, rad, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#3f2a22';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1 - rad * 0.8, y1 + 1);
          ctx.quadraticCurveTo(x1, y1 + rad * 0.55, x1 + rad * 0.8, y1 + 1);
          ctx.moveTo(x2 - rad * 0.8, y2 + 1);
          ctx.quadraticCurveTo(x2, y2 + rad * 0.55, x2 + rad * 0.8, y2 + 1);
          ctx.stroke();
        }

        const ha = sc.headAnchor;
        const scr = stageCfg.screens[actor.id];
        const left = scr && sc.seat === 'B' ? scr.x + scr.w + 2 : ha.x - 58;
        const right = scr && sc.seat === 'A' ? scr.x - 2 : ha.x + 58;
        hitBoxes.push({ id: actor.id, x: left, y: ha.y - 24, w: Math.max(54, right - left), h: 145 });
      } else {
        const sp = pack.sprites[pose.spriteKey] || pack.sprites.idle;
        if (!sp) {
          const layer = pack.seated.work;
          const { x, y, w, h } = layer.rect;
          ctx.translate(x + w * 0.5, y + h);
          ctx.drawImage(layer.img, -w * 0.5, -h, w, h);
        } else {
          const sa = sc.seatSpriteAnchor;
          const sw = sp.info.w * sa.scale;
          const sh = sp.info.h * sa.scale;
          const lx = sa.x + pose.offsetX;
          const ly = sa.y + pose.offsetY;
          ctx.translate(lx, ly);
          if (pose.rotationDeg) ctx.rotate((pose.rotationDeg * Math.PI) / 180);
          if (pose.flipX) ctx.scale(-1, 1);
          ctx.drawImage(sp.img, -sw * 0.5, -sh, sw, sh);
          hitBoxes.push({ id: actor.id, x: lx - sw * 0.42, y: ly - sh, w: sw * 0.84, h: sh * 0.85 });
        }
      }
      ctx.restore();
      if (pose.cupSteam > 0.05 && envOn) {
        const sa = sc.seatSpriteAnchor;
        drawSteam(ctx, sa.x + (sc.exitFacing === 'right' ? 40 : -24), sa.y - 130, t, pose.cupSteam);
      }
      if (pose.emote) drawEmote(ctx, pose.emote, sc.headAnchor.x + 34, sc.headAnchor.y - 12, t);
    };

    const drawStanding = (actor) => {
      const pose = actor.pose;
      if (pose.alpha <= 0.01) return;
      const pack = assets.characters[actor.id];
      if (!pack) return;
      const sp = pack.sprites[pose.spriteKey] || pack.sprites.idle;
      if (!sp) return;
      const sc = depthScale(actor.pos.y);
      const sw = sp.info.w * sc;
      const sh = sp.info.h * sc;
      ctx.save();
      ctx.globalAlpha = pose.alpha;
      if (actor.macroState === 'at_goal' && actor.trip === 'restroom') {
        ctx.beginPath();
        ctx.rect(stageCfg.door.x - 30, 0, W - (stageCfg.door.x - 30), H);
        ctx.clip();
      }
      // 地面接触阴影
      const shadR = sw * 0.34;
      const sg = ctx.createRadialGradient(actor.pos.x, actor.pos.y - 1, 1, actor.pos.x, actor.pos.y - 1, shadR);
      sg.addColorStop(0, 'rgba(72,48,28,0.28)');
      sg.addColorStop(1, 'rgba(72,48,28,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(actor.pos.x, actor.pos.y - 1, shadR, Math.max(4, sh * 0.036), 0, 0, Math.PI * 2);
      ctx.fill();

      if (engineState.activeTalker === actor.id) {
        ctx.shadowColor = 'rgba(255,250,210,0.95)';
        ctx.shadowBlur = 15;
      }
      const vx = actor.pos.x + pose.offsetX;
      const vy = actor.pos.y + pose.offsetY;
      ctx.translate(vx, vy);
      if (pose.rotationDeg) ctx.rotate((pose.rotationDeg * Math.PI) / 180);
      if (pose.flipX) ctx.scale(-1, 1);
      ctx.drawImage(sp.img, -sw * 0.5, -sh, sw, sh);
      ctx.restore();

      if (pose.cupSteam > 0.05 && envOn) {
        drawSteam(ctx, vx + (actor.facing === 'left' ? -22 * sc : 6 * sc), vy - sh * 0.52, t, pose.cupSteam);
      }
      if (pose.emote) drawEmote(ctx, pose.emote, vx + sw * 0.34, vy - sh + 6, t);
      if (pose.alpha > 0.35) {
        hitBoxes.push({ id: actor.id, x: vx - sw * 0.45, y: vy - sh, w: sw * 0.9, h: sh });
      }
    };

    // 4. 后排椅子与后排角色（包括在岗导师与测试工程师）
    for (const slotId of stageCfg.slotOrder) {
      if (stageCfg.slots[slotId].seatRow !== 'back') continue;
      const actor = engineState.actors[slotId];
      drawChair(slotId, actor?.pose?.chairSlide || 0);
    }
    for (const slotId of stageCfg.slotOrder) {
      if (stageCfg.slots[slotId].seatRow !== 'back') continue;
      const actor = engineState.actors[slotId];
      if (actor?.present) {
        if (actor.pose.coordMode === 'standing_sprite') {
          if (isBehindDesk(actor.pos)) drawStanding(actor);
        } else {
          drawSeated(actor);
        }
      }
    }

    // 5. 中景办公桌岛与两台前排显示器
    const desk = sceneLayers.midground.desk_island;
    ctx.drawImage(assets.deskMidground, desk.x, desk.y, desk.w, desk.h);
    for (const [slotId, scrRect] of Object.entries(stageCfg.screens)) {
      const actor = engineState.actors[slotId];
      const isHero = engineState.heroSlot === slotId;
      const vacant = !actor?.present || actor.macroState !== 'seated';
      const typing = !vacant && (actor.action === 'work_typing' || actor.action === 'work_mouse');
      drawMiniScreen(ctx, scrRect, slotId, isHero, typing, vacant, t);
    }

    // 6. 桌面物件（人物端起杯子/文件夹/耳机时桌面同步隐藏）
    for (const slotId of stageCfg.slotOrder) {
      const sc = stageCfg.slots[slotId];
      const prop = assets.props[sc.deskPropKey];
      if (!prop) continue;
      const actor = engineState.actors[slotId];
      if (sc.propHideWhenInHand && actor?.present && actor.pose.propInHand) continue;
      ctx.drawImage(prop.img, prop.rect.x, prop.rect.y, prop.rect.w, prop.rect.h);
      if (sc.propSteam && envOn) {
        drawSteam(ctx, prop.rect.x + prop.rect.w * 0.45, prop.rect.y + 4, t * 0.85, 0.55);
      }
    }

    // 7. 主管位 + 前排椅子与前排角色
    for (const row of ['head', 'front']) {
      for (const slotId of stageCfg.slotOrder) {
        if (stageCfg.slots[slotId].seatRow !== row) continue;
        const actor = engineState.actors[slotId];
        drawChair(slotId, actor?.pose?.chairSlide || 0);
        if (actor?.present && actor.pose.coordMode !== 'standing_sprite') {
          drawSeated(actor);
        }
      }
    }

    // 8. 前景站立走动角色（按 Y 深度排序）
    const walkers = Object.values(engineState.actors)
      .filter((a) => a.present && a.pose.coordMode === 'standing_sprite' && !isBehindDesk(a.pos))
      .sort((a, b) => a.pos.y - b.pos.y);
    for (const actor of walkers) drawStanding(actor);

    // 9. 柔和窗光
    if (envOn) {
      const a = 0.045 + 0.022 * Math.sin(engineState.env.sunPhase);
      const lg = ctx.createLinearGradient(W, 60, 740, 560);
      lg.addColorStop(0, `rgba(255,246,214,${a * 1.4})`);
      lg.addColorStop(0.45, `rgba(255,242,204,${a * 0.7})`);
      lg.addColorStop(1, 'rgba(255,242,204,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(620, 0, 724, 660);
    }

    ctx.restore();
    opts.onBoundsUpdate?.(hitBoxes);
  }

  function loop(now) {
    rafId = 0;
    if (destroyed || engineState.paused) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (now - lastDrawNow >= 32) {
      const dt = lastNow ? (now - lastNow) / 1000 : 0.033;
      lastNow = now;
      lastDrawNow = now;
      stepEngine(dt);
      renderFrame();
    }
    rafId = requestAnimationFrame(loop);
  }

  function syncLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (destroyed || !ready || fallbackVectorMode || engineState.paused || engineState.reducedMotion) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    lastNow = performance.now();
    lastDrawNow = 0;
    rafId = requestAnimationFrame(loop);
  }

  async function init(initialPresence = {}, initialHeroSlot = '') {
    engineState.presence = { ...initialPresence };
    engineState.heroSlot = initialHeroSlot || engineState.heroSlot;
    try {
      const [cfgRes, layersRes, charRes] = await Promise.all([
        fetch(new URL('office-stage-config.json', officeBase).href),
        fetch(new URL('scene/scene-layers.json', officeBase).href),
        fetch(new URL('characters/manifest.json', officeBase).href),
      ]);
      if (!cfgRes.ok || !layersRes.ok || !charRes.ok) throw new Error('missing-office-json');
      stageCfg = await cfgRes.json();
      sceneLayers = await layersRes.json();
      charManifest = await charRes.json();
      if (destroyed) return { ready: false, cfg: null };

      // 若当前课程没有任何角色匹配 Q 版工位（如非数据库扩展测试插件），则使用清爽矢量工位回退
      const knownSlots = new Set(stageCfg.slotOrder || []);
      const hasAnyKnownSlot = Object.keys(engineState.presence).some((k) => knownSlots.has(k));
      if (!hasAnyKnownSlot && Object.keys(engineState.presence).length > 0) {
        fallbackVectorMode = true;
        paintVectorFallback();
        return { ready: false, cfg: stageCfg };
      }

      // 阶段 1（首帧关键路径，仅加载底图、办公桌、椅子、物件与在岗坐姿图，极速首帧出图）
      const [bgClean, deskMidground] = await Promise.all([
        loadImg(new URL('scene/bg-clean.jpg', officeBase).href),
        loadImg(new URL('scene/' + sceneLayers.midground.desk_island.file, officeBase).href),
      ]);
      if (destroyed) return { ready: false, cfg: null };

      // 拿到洁净底图立即先绘背景，杜绝任何灰块闪烁
      const ctx0 = canvas.getContext('2d');
      if (ctx0) {
        ctx0.save();
        ctx0.setTransform(canvas.width / stageCfg.canvas.w, 0, 0, canvas.height / stageCfg.canvas.h, 0, 0);
        ctx0.drawImage(bgClean, 0, 0, stageCfg.canvas.w, stageCfg.canvas.h);
        ctx0.restore();
      }

      const chairs = {};
      const props = {};
      const characters = {};

      await Promise.all([
        ...Object.entries(sceneLayers.chairs).map(async ([slotId, c]) => {
          chairs[slotId] = {
            img: await loadImg(new URL('scene/' + c.file, officeBase).href),
            rect: { x: c.x, y: c.y, w: c.w, h: c.h },
          };
        }),
        ...Object.entries(sceneLayers.props).map(async ([key, p]) => {
          props[key] = {
            img: await loadImg(new URL('props/' + p.file, officeBase).href),
            rect: { x: p.x, y: p.y, w: p.w, h: p.h },
          };
        }),
        ...stageCfg.slotOrder.map(async (slotId) => {
          const spec = charManifest.characters[slotId];
          if (!spec) return;
          const [workImg, slackImg] = await Promise.all([
            loadImg(new URL('characters/' + spec.seated.work.file, officeBase).href),
            loadImg(new URL('characters/' + spec.seated.slack.file, officeBase).href),
          ]);
          characters[slotId] = {
            seated: {
              work: { img: workImg, rect: spec.seated.work },
              slack: { img: slackImg, rect: spec.seated.slack },
            },
            sprites: {},
            spriteKeys: new Set(),
          };
        }),
      ]);

      if (destroyed) return { ready: false, cfg: null };

      assets = { bgClean, deskMidground, chairs, props, characters };
      stageCfg.slotOrder.forEach((slotId, idx) => {
        engineState.actors[slotId] = makeActor(slotId, idx, characters[slotId]?.spriteKeys || new Set());
      });

      ready = true;
      canvas.dataset.livingReady = 'true';
      renderFrame();
      syncLoop();

      // 阶段 2（后台非阻塞加载全部走动/喝咖啡/互动逐帧精灵，不阻塞首帧投影与交互）
      Promise.all(
        stageCfg.slotOrder.map(async (slotId) => {
          const spec = charManifest.characters[slotId];
          const pack = characters[slotId];
          if (!spec || !pack) return;
          const entries = Object.entries(spec.sprites || {});
          await Promise.all(
            entries.map(async ([k, info]) => {
              try {
                const img = await loadImg(new URL('characters/' + info.file, officeBase).href);
                if (destroyed) return;
                pack.sprites[k] = { img, info };
                pack.spriteKeys.add(k);
              } catch {}
            })
          );
        })
      ).catch(() => {});

      return { ready: true, cfg: stageCfg };
    } catch {
      fallbackVectorMode = true;
      paintVectorFallback();
      return { ready: false, cfg: stageCfg };
    }
  }

  function setPresence(presenceMap = {}) {
    engineState.presence = { ...engineState.presence, ...presenceMap };
    if (!ready) return;
    for (const [slotId, isPresent] of Object.entries(engineState.presence)) {
      const actor = engineState.actors[slotId];
      if (!actor) continue;
      actor.present = Boolean(isPresent);
      if (!actor.present) {
        releaseResources(actor);
        actor.macroState = 'seated';
        if (engineState.activeTalker === slotId) engineState.activeTalker = null;
      }
    }
    renderFrame();
  }

  function setHeroSlot(slotId) {
    if (!slotId || engineState.heroSlot === slotId) return;
    engineState.heroSlot = slotId;
    const actor = engineState.actors[slotId];
    if (actor && actor.macroState !== 'seated') {
      releaseResources(actor);
      actor.macroState = 'seated';
      actor.pos = { ...stageCfg.slots[slotId].standFeet };
      setSeatedAction(actor, stageCfg.slots[slotId].defaultAction || 'work_typing', 4);
    }
    renderFrame();
  }

  function setMood(mood) {
    engineState.mood = mood || 'normal';
    if (!ready) return;
    if (engineState.mood === 'incident' || engineState.mood === 'dusk') {
      for (const actor of Object.values(engineState.actors)) {
        if (!actor.present) continue;
        if (actor.macroState !== 'seated' && actor.macroState !== 'talking') recallToSeat(actor, 1.8);
        else if (actor.macroState === 'seated') setSeatedAction(actor, 'work_typing', 4.5);
      }
    }
    renderFrame();
  }

  function setQuiet(flag) {
    engineState.quiet = Boolean(flag);
    if (!ready) return;
    if (engineState.quiet) {
      for (const actor of Object.values(engineState.actors)) {
        if (!actor.present || actor.macroState === 'talking') continue;
        if (actor.macroState !== 'seated') recallToSeat(actor, 1.8);
        else setSeatedAction(actor, 'work_typing', 4.5);
      }
    }
    renderFrame();
  }

  function setPaused(flag) {
    engineState.paused = Boolean(flag);
    syncLoop();
  }

  function clickColleague(slotId) {
    if (!ready) return;
    const actor = engineState.actors[slotId];
    if (!actor || !actor.present) return;
    if (engineState.activeTalker && engineState.activeTalker !== slotId) {
      resumeColleague(engineState.activeTalker);
    }
    if (engineState.activeTalker === slotId) return;
    const standing = actor.macroState === 'walking' || actor.macroState === 'at_goal' || actor.macroState === 'standing_up';
    actor.savedBeforeTalk = {
      macroState: actor.macroState,
      action: actor.action,
      actionTime: actor.actionTime,
      actionDuration: actor.actionDuration,
      facing: actor.facing,
      path: actor.path.map((p) => ({ ...p })),
    };
    actor.macroState = 'talking';
    actor.facing = 'front';
    actor.action = standing ? 'greet_standing' : 'greet_seated';
    actor.actionTime = 0;
    actor.actionDuration = 999;
    actor.pose = evaluatePose(stageCfg.slots[slotId], actor.action, 0, actor.facing, actor.spriteKeys, actor.walkDistance);
    engineState.activeTalker = slotId;
    renderFrame();
  }

  function resumeColleague(slotId) {
    const targetId = slotId || engineState.activeTalker;
    if (!ready || !targetId) return;
    const actor = engineState.actors[targetId];
    if (!actor || actor.macroState !== 'talking') return;
    const saved = actor.savedBeforeTalk;
    actor.savedBeforeTalk = null;
    if (engineState.activeTalker === targetId) engineState.activeTalker = null;
    if (saved && saved.macroState !== 'seated') {
      actor.macroState = saved.macroState;
      actor.action = saved.action;
      actor.actionTime = saved.actionTime;
      actor.actionDuration = saved.actionDuration;
      actor.facing = saved.facing;
      actor.path = saved.path;
    } else {
      actor.macroState = 'seated';
      setSeatedAction(actor, stageCfg.slots[targetId].defaultAction || 'work_typing', 4);
    }
    actor.pose = evaluatePose(stageCfg.slots[targetId], actor.action, actor.actionTime, actor.facing, actor.spriteKeys, actor.walkDistance);
    renderFrame();
  }

  function triggerBehavior(slotId, actionName) {
    if (!ready) return false;
    const actor = engineState.actors[slotId];
    if (!actor || !actor.present) return false;
    if (actor.macroState === 'talking') resumeColleague(slotId);
    if (actionName === 'coffee_trip') { startAwayTrip(actor, 'coffee', true); return true; }
    if (actionName === 'restroom_trip') { startAwayTrip(actor, 'restroom', true); return true; }
    if (actionName === 'visit_trip') { startAwayTrip(actor, 'visit', true); return true; }
    if (actionName === 'patrol_trip') { startAwayTrip(actor, 'patrol', true); return true; }
    if (ACTIONS[actionName]) {
      if (actor.macroState !== 'seated') recallToSeat(actor, 2.0);
      else setSeatedAction(actor, actionName);
      renderFrame();
      return true;
    }
    return false;
  }

  function handleVisibility() {
    syncLoop();
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
    assets = null;
  }

  return {
    init,
    setPresence,
    setHeroSlot,
    setMood,
    setQuiet,
    setPaused,
    clickColleague,
    resumeColleague,
    triggerBehavior,
    renderFrame,
    isReady: () => ready,
    getConfig: () => stageCfg,
    destroy,
  };
}
