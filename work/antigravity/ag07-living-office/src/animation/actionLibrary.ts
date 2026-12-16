// Reusable Q-Chibi Character Action Library
// Defines structured animation clips, phase breakdowns, prop handoff windows,
// chair slide curves, and 8-frame walk-cycle indexing for all 5 characters.

import type { CharacterId, Facing } from '../navigation/officeMap'

export type ActionId =
  | 'work_typing'
  | 'work_mouse'
  | 'work_read_doc'
  | 'think'
  | 'drink_coffee_desk'
  | 'stretch'
  | 'slack_signature' // Chen: lean back / snack; Tang: phone / fix hair; Su: handheld game; Lu: thermos; Xu: stretch/coffee
  | 'fix_hair_or_glasses'
  | 'look_neighbor'
  | 'startled_resume'
  | 'greet_seated'
  | 'stand_up'
  | 'sit_down'
  | 'walk'
  | 'coffee_machine'
  | 'restroom'
  | 'visit_peek'
  | 'visit_chat'
  | 'patrol_observe'
  | 'greet_standing'

export interface ActionDefinition {
  id: ActionId
  label: string
  category: 'seated' | 'transition' | 'standing' | 'interaction'
  /** Natural duration in seconds (for non-looping clips) */
  duration: number
  loop: boolean
  /** Description shown in Animation Director Mode */
  directorNotes: string
}

export const ACTION_CATALOG: Record<ActionId, ActionDefinition> = {
  work_typing: {
    id: 'work_typing',
    label: '正常办公 · 敲键盘',
    category: 'seated',
    duration: 4.0,
    loop: true,
    directorNotes: '左右手交替敲击键盘，自然呼吸、眨眼、偶有停顿观察屏幕',
  },
  work_mouse: {
    id: 'work_mouse',
    label: '正常办公 · 操作鼠标',
    category: 'seated',
    duration: 3.2,
    loop: true,
    directorNotes: '右手移至鼠标点击与滑动，身体微前倾，视线跟随屏幕',
  },
  work_read_doc: {
    id: 'work_read_doc',
    label: '翻阅资料 / 蓝色文件夹',
    category: 'seated',
    duration: 4.5,
    loop: false,
    directorNotes: '低头翻阅桌面资料（许岚翻阅蓝色文件夹时桌面文件夹同步消失入库）',
  },
  think: {
    id: 'think',
    label: '思考 / 托腮 / 挠头',
    category: 'seated',
    duration: 3.8,
    loop: false,
    directorNotes: '停手思考、歪头、单手托腮或挠头，眼神移向屏幕一角',
  },
  drink_coffee_desk: {
    id: 'drink_coffee_desk',
    label: '工位喝咖啡（连续杯子）',
    category: 'seated',
    duration: 5.4,
    loop: false,
    directorNotes: '停手→转头看杯→伸手握杯→桌面杯消失→举杯闭眼轻啜→满足放松→放回原位',
  },
  stretch: {
    id: 'stretch',
    label: '伸懒腰',
    category: 'seated',
    duration: 3.6,
    loop: false,
    directorNotes: '停手→身体后靠→双手举高伸展→呼气放松→回到键盘',
  },
  slack_signature: {
    id: 'slack_signature',
    label: '个人习惯 / 短暂摸鱼',
    category: 'seated',
    duration: 5.0,
    loop: false,
    directorNotes: '陈一航偷吃零食/靠椅背、唐悦刷手机、苏瑾戴耳机玩掌机、陆工抿保温杯、许岚伸展',
  },
  fix_hair_or_glasses: {
    id: 'fix_hair_or_glasses',
    label: '小动作（理头发/推眼镜/戴耳机）',
    category: 'seated',
    duration: 3.2,
    loop: false,
    directorNotes: '唐悦整理马尾发圈、陆工推眼镜、苏瑾戴上/摘下耳机、陈一航挠头、许岚翻文件夹',
  },
  look_neighbor: {
    id: 'look_neighbor',
    label: '转头看邻座',
    category: 'seated',
    duration: 3.2,
    loop: false,
    directorNotes: '自然转头看向邻座同事，眼神交流微笑后再转回屏幕',
  },
  startled_resume: {
    id: 'startled_resume',
    label: '发现主管靠近 · 迅速恢复工作',
    category: 'seated',
    duration: 2.2,
    loop: false,
    directorNotes: '苏瑾摸鱼时瞥见许岚走近，瞬间惊觉收起掌机端正坐姿继续工作',
  },
  greet_seated: {
    id: 'greet_seated',
    label: '点击交谈 · 在座转头响应',
    category: 'interaction',
    duration: 4.0,
    loop: true,
    directorNotes: '停止当前动作，转头面向主角微笑等待交谈',
  },
  stand_up: {
    id: 'stand_up',
    label: '起身离座（连续推椅）',
    category: 'transition',
    duration: 1.45,
    loop: false,
    directorNotes: '停手→双脚落稳→椅子向后滑出→身体前倾扶桌起身→站稳转向过道（绝不瞬移）',
  },
  sit_down: {
    id: 'sit_down',
    label: '回座坐下（连续拉椅）',
    category: 'transition',
    duration: 1.45,
    loop: false,
    directorNotes: '走到椅旁→转向工位→弯腰入座→椅子向前拉回→双手回到键盘继续办公',
  },
  walk: {
    id: 'walk',
    label: '多方向平滑行走（8帧步态）',
    category: 'standing',
    duration: 0.96,
    loop: true,
    directorNotes: '8帧标准步态周期（触地/缓冲/经过/蹬地×左右脚），步幅与速度严格匹配无滑步',
  },
  coffee_machine: {
    id: 'coffee_machine',
    label: '操作咖啡机与品尝',
    category: 'standing',
    duration: 6.2,
    loop: false,
    directorNotes: '面向咖啡机接咖啡（咖啡机出液与热气联动）→端杯转身→闭眼小口品尝',
  },
  restroom: {
    id: 'restroom',
    label: '进出洗手间门',
    category: 'standing',
    duration: 7.4,
    loop: false,
    directorNotes: '门板自然开启→走入门后裁切消失（不展示室内）→关门→片刻后开门走出',
  },
  visit_peek: {
    id: 'visit_peek',
    label: '经过串门 · 探头看屏幕',
    category: 'interaction',
    duration: 3.6,
    loop: false,
    directorNotes: '走到同事工位旁停步探头看屏幕，对方转头对视微笑后继续离开',
  },
  visit_chat: {
    id: 'visit_chat',
    label: '同事工位旁简短交流',
    category: 'interaction',
    duration: 4.8,
    loop: false,
    directorNotes: '站立在同事工位旁自然比划交流，对方转头回应',
  },
  patrol_observe: {
    id: 'patrol_observe',
    label: '主管巡视与点头认可',
    category: 'interaction',
    duration: 4.2,
    loop: false,
    directorNotes: '许岚手持蓝文件夹在工位旁观察进度，露出微笑点头认可',
  },
  greet_standing: {
    id: 'greet_standing',
    label: '行走中被点击 · 停步转向响应',
    category: 'interaction',
    duration: 4.0,
    loop: true,
    directorNotes: '行走中自然停下脚步，转身面向主角挥手/微笑准备交谈',
  },
}

/** Easing helpers for lifelike anime motion */
export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2
}

export function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  const c1 = 1.35
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2)
}

export interface EvaluatedPose {
  /** Whether to draw using seated-layer bbox coordinates or standing foot-anchor coordinates */
  coordMode: 'seat_layer' | 'seat_sprite' | 'standing_sprite'
  /** Key into character seated layers ('work'|'slack') or sprites manifest */
  spriteKey: string
  flipX: boolean
  /** Micro body transform (breathing, typing lean, rise lift, walk bob) */
  offsetX: number
  offsetY: number
  scaleX: number
  scaleY: number
  rotationDeg: number
  /** Chair slide progress 0 (tucked in) .. 1 (pushed back) */
  chairSlide: number
  /** Whether the character's desktop pickable prop should be hidden (because it's in their hand!) */
  propInHand: boolean
  /** Whether to apply subtle typing hand/wrist oscillation on seat_layer */
  typingHands: 'none' | 'typing' | 'mouse'
  /** Whether to show subtle eye blink (front-facing seated) */
  allowBlink: boolean
  /** Optional gaze shift for thinking (-1 left, 0 center, +1 right) */
  gazeX: number
  /** Subtle anime emote badge (restrained) */
  emote: '' | 'steam' | 'sparkle' | 'question' | 'exclaim' | 'chat' | 'music' | 'smile'
  /** Steam intensity above held cup */
  cupSteam: number
  /** Alpha (used only when stepping behind restroom door frame, never for sit/stand teleport!) */
  alpha: number
  /** Phase label for Director Mode inspector */
  phaseLabel: string
}

/**
 * Evaluate exact continuous pose for any character and any action at local time `t` (seconds).
 * Guarantees zero flickering, continuous prop ownership, and smooth chair+body sit/stand transitions.
 */
export function evaluateActionPose(
  who: CharacterId,
  action: ActionId,
  t: number,
  facing: Facing,
  availableSprites: Set<string>,
  walkDistancePx = 0,
): EvaluatedPose {
  const has = (k: string) => availableSprites.has(k)

  const base: EvaluatedPose = {
    coordMode: 'seat_layer',
    spriteKey: 'work',
    flipX: false,
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
    rotationDeg: 0,
    chairSlide: 0,
    propInHand: false,
    typingHands: 'none',
    allowBlink: true,
    gazeX: 0,
    emote: '',
    cupSteam: 0,
    alpha: 1,
    phaseLabel: '正常办公',
  }

  // Gentle individualized breathing rhythm (out of phase per character)
  const phaseOffset = { chen: 0.0, tang: 1.3, lu: 2.6, su: 3.9, xu: 5.1 }[who]
  const breath = Math.sin(t * 2.1 + phaseOffset)

  switch (action) {
    case 'work_typing': {
      // Subtle forward lean during bursts, brief pause to read screen
      const burst = Math.sin(t * 0.75 + phaseOffset)
      const isReadingPause = burst < -0.58
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        offsetY: breath * 0.6 + (isReadingPause ? -0.5 : 0.4),
        scaleY: 1 + breath * 0.005,
        typingHands: isReadingPause ? 'none' : 'typing',
        phaseLabel: isReadingPause ? '停顿观察屏幕' : '交替敲击键盘',
      }
    }

    case 'work_mouse': {
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        offsetX: who === 'chen' ? 1.2 : who === 'tang' ? -1.0 : 0.6,
        offsetY: breath * 0.5 + 0.6,
        scaleY: 1 + breath * 0.004,
        typingHands: 'mouse',
        phaseLabel: '操作鼠标浏览',
      }
    }

    case 'work_read_doc': {
      if (who === 'xu' && has('seat_folder')) {
        const p = Math.min(1, t / 4.5)
        const holding = p > 0.14 && p < 0.86
        return {
          ...base,
          coordMode: holding ? 'seat_sprite' : 'seat_layer',
          spriteKey: holding ? 'seat_folder' : 'work',
          propInHand: holding,
          offsetY: breath * 0.6,
          allowBlink: !holding,
          phaseLabel: p < 0.14 ? '拿起蓝色文件夹' : p < 0.86 ? '翻阅项目文件夹' : '放回文件夹',
        }
      }
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        offsetY: 1.5 + breath * 0.5,
        rotationDeg: who === 'tang' ? -1.5 : 1.2,
        phaseLabel: '低头查看桌面资料',
      }
    }

    case 'think': {
      const p = Math.min(1, t / 3.8)
      const active = p > 0.12 && p < 0.88
      if (active) {
        if (who === 'chen' && has('seat_scratch_head')) {
          return {
            ...base,
            coordMode: 'seat_sprite',
            spriteKey: 'seat_scratch_head',
            offsetY: breath * 0.6,
            rotationDeg: Math.sin(t * 5.2) * 1.4,
            emote: p > 0.28 && p < 0.78 ? 'question' : '',
            allowBlink: false,
            phaseLabel: '挠头思考问题',
          }
        }
        if ((who === 'su' || who === 'xu' || who === 'lu') && has('seat_think')) {
          return {
            ...base,
            coordMode: 'seat_sprite',
            spriteKey: 'seat_think',
            offsetY: breath * 0.5,
            rotationDeg: Math.sin(t * 1.4) * 1.2,
            emote: p > 0.3 && p < 0.75 ? 'question' : '',
            allowBlink: false,
            phaseLabel: '单手托腮思考',
          }
        }
        if (who === 'tang' && has('seat_fix_hair')) {
          return {
            ...base,
            coordMode: 'seat_sprite',
            spriteKey: 'seat_fix_hair',
            offsetY: breath * 0.6,
            rotationDeg: -1.8 + Math.sin(t * 2.0) * 1.0,
            emote: p > 0.3 && p < 0.75 ? 'question' : '',
            allowBlink: false,
            phaseLabel: '歪头整理思路',
          }
        }
      }
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        rotationDeg: active ? (who === 'tang' ? -2.2 : 2.0) : 0,
        gazeX: active ? 1 : 0,
        phaseLabel: active ? '停手观察屏幕' : '准备继续办公',
      }
    }

    case 'drink_coffee_desk': {
      // Full continuous coffee sequence:
      // 0.00-0.15: stop typing & turn toward cup
      // 0.15-0.28: reach hand & grasp cup -> prop leaves desk!
      // 0.28-0.74: lift cup to mouth & sip eyes closed (propInHand = true, steam!)
      // 0.74-0.88: lower cup back to coaster -> prop reappears on desk at 0.86
      // 0.88-1.00: relaxed exhale & return to keyboard
      const dur = 5.4
      const p = Math.min(1, t / dur)
      const propInHand = p >= 0.18 && p <= 0.86

      if (who === 'lu') {
        // Lu's seated slack pose IS sipping his dark navy thermos with eyes closed!
        const sipping = p >= 0.2 && p <= 0.84
        return {
          ...base,
          coordMode: 'seat_layer',
          spriteKey: sipping ? 'slack' : 'work',
          propInHand,
          offsetY: sipping ? -0.8 + breath * 0.6 : breath * 0.5,
          cupSteam: sipping ? 0.9 : 0,
          emote: p > 0.45 && p < 0.72 ? 'steam' : '',
          allowBlink: !sipping,
          phaseLabel:
            p < 0.2 ? '停手看向保温杯' : p < 0.35 ? '拿起保温杯' : p < 0.72 ? '闭眼抿一口咖啡' : p < 0.86 ? '放回保温杯' : '继续看代码',
        }
      }

      if ((who === 'tang' || who === 'xu') && has('seat_drink_coffee')) {
        const sipping = p >= 0.22 && p <= 0.82
        const reachAngle = p < 0.22 ? easeInOutCubic(p / 0.22) * 3.5 : p > 0.82 ? easeInOutCubic((1 - p) / 0.18) * 3.5 : 0
        return {
          ...base,
          coordMode: sipping ? 'seat_sprite' : 'seat_layer',
          spriteKey: sipping ? 'seat_drink_coffee' : 'work',
          propInHand: who === 'tang' ? propInHand : false, // Xu uses a separate mug, keeping her blue folder on desk!
          offsetY: sipping ? -1.0 + Math.sin(t * 2.5) * 0.6 : breath * 0.5,
          rotationDeg: sipping ? Math.sin((p - 0.22) * Math.PI * 1.6) * 1.2 : reachAngle,
          cupSteam: sipping ? 1.0 : 0,
          emote: p > 0.5 && p < 0.78 ? 'smile' : '',
          allowBlink: !sipping,
          phaseLabel:
            p < 0.18
              ? '停手转头看咖啡杯'
              : p < 0.26
                ? '伸手握住杯柄拿起'
                : p < 0.68
                  ? '送到嘴边闭眼轻啜'
                  : p < 0.82
                    ? '满足放松表情'
                    : p < 0.9
                      ? '将杯子放回原位'
                      : '回到键盘继续工作',
        }
      }

      // Fallback for characters without seated mug sprite: brief coffee sip posture
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        offsetY: breath * 0.7,
        cupSteam: p > 0.25 && p < 0.75 ? 0.8 : 0,
        phaseLabel: '短暂喝水放松',
      }
    }

    case 'stretch': {
      const dur = 3.6
      const p = Math.min(1, t / dur)
      const stretching = p > 0.14 && p < 0.86
      const lift = stretching ? Math.sin(((p - 0.14) / 0.72) * Math.PI) : 0
      const chairPush = lift * 0.25

      if (who === 'xu') {
        // Xu's original slack layer IS her classic overhead arm stretch!
        return {
          ...base,
          coordMode: 'seat_layer',
          spriteKey: stretching ? 'slack' : 'work',
          offsetY: -lift * 2.5,
          scaleY: 1 + lift * 0.02,
          chairSlide: chairPush,
          allowBlink: !stretching,
          phaseLabel: p < 0.14 ? '停手准备后靠' : p < 0.6 ? '双手举高伸展' : p < 0.86 ? '舒展放松' : '回到工位姿势',
        }
      }
      if (stretching && has('seat_stretch')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_stretch',
          offsetY: -lift * 2.8,
          scaleY: 1 + lift * 0.022,
          chairSlide: chairPush,
          allowBlink: false,
          phaseLabel: p < 0.55 ? '双手举起伸懒腰' : '呼气放松回落',
        }
      }
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: stretching ? 'slack' : 'work',
        offsetY: -lift * 2.0,
        chairSlide: chairPush,
        phaseLabel: stretching ? '后靠伸展' : '回到办公',
      }
    }

    case 'slack_signature': {
      const dur = 5.0
      const p = Math.min(1, t / dur)
      const active = p > 0.1 && p < 0.9
      if (who === 'chen' && active && has('seat_snack')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_snack',
          propInHand: true,
          offsetY: Math.sin(t * 7.5) * 0.8,
          emote: p > 0.3 && p < 0.75 ? 'music' : '',
          allowBlink: false,
          phaseLabel: '偷偷吃桌面小零食',
        }
      }
      // Su playing handheld game (hides headphones on desk because they're on her ears!)
      // Tang scrolling phone, Lu sipping thermos, Chen leaning back
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: active ? 'slack' : 'work',
        propInHand: active && (who === 'su' || who === 'lu'),
        offsetY: breath * 0.8,
        scaleY: 1 + breath * 0.006,
        emote: active && p > 0.25 && p < 0.75 ? (who === 'su' ? 'music' : '') : '',
        allowBlink: !active || who === 'su',
        phaseLabel:
          who === 'su'
            ? '戴耳机偷偷玩掌机'
            : who === 'tang'
              ? '短暂刷手机消息'
              : who === 'lu'
                ? '捧保温杯小憩'
                : who === 'chen'
                  ? '双手抱头靠椅休息'
                  : '伸展放松',
      }
    }

    case 'fix_hair_or_glasses': {
      const dur = 3.2
      const p = Math.min(1, t / dur)
      const active = p > 0.14 && p < 0.86
      if (who === 'tang' && active && has('seat_fix_hair')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_fix_hair',
          offsetY: breath * 0.6,
          rotationDeg: Math.sin(t * 3.0) * 1.4,
          allowBlink: false,
          phaseLabel: '轻轻整理马尾发圈',
        }
      }
      if (who === 'su' && active && has('seat_headphones')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_headphones',
          propInHand: true,
          offsetY: breath * 0.5,
          allowBlink: false,
          phaseLabel: '戴上/调整头戴耳机',
        }
      }
      if (who === 'lu' && active && has('seat_glasses')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_glasses',
          offsetY: breath * 0.5,
          emote: p > 0.35 && p < 0.65 ? 'sparkle' : '',
          allowBlink: false,
          phaseLabel: '推了推方框眼镜',
        }
      }
      if (who === 'chen' && active && has('seat_scratch_head')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_scratch_head',
          offsetY: breath * 0.5,
          allowBlink: false,
          phaseLabel: '挠头琢磨代码',
        }
      }
      if (who === 'xu' && active && has('seat_folder')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_folder',
          propInHand: true,
          offsetY: breath * 0.5,
          allowBlink: false,
          phaseLabel: '核对蓝色文件夹',
        }
      }
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        offsetY: breath * 0.6,
        phaseLabel: '微调坐姿',
      }
    }

    case 'look_neighbor': {
      const dur = 3.2
      const p = Math.min(1, t / dur)
      const turned = p > 0.03 && p < 0.92
      if (turned && has('seat_look_neighbor')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_look_neighbor',
          offsetY: breath * 0.5,
          emote: p > 0.12 && p < 0.82 ? 'smile' : '',
          allowBlink: false,
          phaseLabel: '转头看向邻座微笑',
        }
      }
      if (turned && has('seat_look_camera')) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_look_camera',
          offsetY: breath * 0.5,
          allowBlink: false,
          phaseLabel: '转头观察同事',
        }
      }
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        rotationDeg: turned ? (who === 'tang' ? -2.8 : 2.8) : 0,
        phaseLabel: turned ? '偏头看邻座' : '转回屏幕',
      }
    }

    case 'startled_resume': {
      const dur = 2.2
      const p = Math.min(1, t / dur)
      if (p < 0.48 && has('seat_startled')) {
        const jolt = Math.sin((p / 0.48) * Math.PI)
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: 'seat_startled',
          offsetY: -jolt * 3.5,
          emote: p < 0.36 ? 'exclaim' : '',
          allowBlink: false,
          phaseLabel: '察觉主管靠近 · 瞬间惊觉！',
        }
      }
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        typingHands: 'typing',
        offsetY: breath * 0.4,
        phaseLabel: '迅速收起游戏恢复专注工作',
      }
    }

    case 'greet_seated': {
      const greetKey =
        has('seat_look_neighbor')
          ? 'seat_look_neighbor'
          : has('seat_look_camera')
            ? 'seat_look_camera'
            : ''
      if (greetKey) {
        return {
          ...base,
          coordMode: 'seat_sprite',
          spriteKey: greetKey,
          offsetY: breath * 0.7,
          emote: 'chat',
          allowBlink: false,
          phaseLabel: '停下手头工作 · 转头面向主角',
        }
      }
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        offsetY: breath * 0.6,
        emote: 'chat',
        phaseLabel: '停下手头工作 · 准备交谈',
      }
    }

    case 'stand_up': {
      // Continuous physical sit-to-stand sequence (1.45s):
      // 0.00-0.25: stop typing, plant feet, chair begins sliding back
      // 0.25-0.65: chair slides fully back, body leans forward & braces (`stand_rise` crouch!)
      // 0.65-0.88: knees straighten rising smoothly to full standing height
      // 0.88-1.00: turn cleanly toward aisle ready to take first step!
      const dur = 1.45
      const p = Math.min(1, t / dur)
      if (p < 0.26) {
        const k = easeInOutCubic(p / 0.26)
        return {
          ...base,
          coordMode: 'seat_layer',
          spriteKey: 'work',
          chairSlide: k * 0.45,
          offsetY: k * 3.0,
          offsetX: (who === 'tang' ? 1 : who === 'chen' ? -1 : who === 'xu' ? 1.2 : 0) * k * 5,
          phaseLabel: '停手双脚落地 · 椅子开始后滑',
        }
      }
      if (p < 0.68) {
        const k = easeInOutCubic((p - 0.26) / 0.42)
        const chairSlide = 0.45 + k * 0.55
        const riseKey = has('stand_rise') ? 'stand_rise' : 'idle'
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: riseKey,
          chairSlide,
          offsetY: 16 * (1 - k) - 2 * k,
          scaleY: 0.93 + 0.07 * k,
          scaleX: 1.03 - 0.03 * k,
          allowBlink: false,
          phaseLabel: k < 0.5 ? '椅子滑出 · 身体前倾扶桌起身' : '双腿发力站起',
        }
      }
      const k = easeInOutCubic((p - 0.68) / 0.32)
      const turnSprite =
        k > 0.55
          ? facing === 'left' || facing === 'right'
            ? has('walk_side_0')
              ? 'walk_side_0'
              : 'side_a'
            : facing === 'back'
              ? 'back_a'
              : 'idle'
          : 'idle'
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: turnSprite,
        flipX: turnSprite !== 'idle' && facing === 'left',
        chairSlide: 1.0,
        offsetY: -2 * (1 - k),
        allowBlink: false,
        phaseLabel: k < 0.55 ? '站稳身形' : '转身迈向过道',
      }
    }

    case 'sit_down': {
      // Exact logical reverse of stand_up (1.45s):
      // 0.00-0.30: arrive beside chair, turn toward desk
      // 0.30-0.72: bend knees (`stand_rise`) lowering smoothly into chair
      // 0.72-1.00: settle into seat, pull chair forward under desk, hands onto keyboard!
      const dur = 1.45
      const p = Math.min(1, t / dur)
      if (p < 0.28) {
        const k = easeInOutCubic(p / 0.28)
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: 'idle',
          chairSlide: 1.0,
          offsetY: k * 2,
          allowBlink: false,
          phaseLabel: '走到椅旁 · 调整站姿转身',
        }
      }
      if (p < 0.72) {
        const k = easeInOutCubic((p - 0.28) / 0.44)
        const riseKey = has('stand_rise') ? 'stand_rise' : 'idle'
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: riseKey,
          chairSlide: 1.0 - k * 0.35,
          offsetY: 2 + k * 14,
          scaleY: 1.0 - 0.07 * k,
          scaleX: 1.0 + 0.03 * k,
          allowBlink: false,
          phaseLabel: '弯腰稳稳坐入座椅',
        }
      }
      const k = easeInOutCubic((p - 0.72) / 0.28)
      return {
        ...base,
        coordMode: 'seat_layer',
        spriteKey: 'work',
        chairSlide: 0.65 * (1 - k),
        offsetY: 3 * (1 - k),
        offsetX: (who === 'tang' ? 1 : who === 'chen' ? -1 : who === 'xu' ? 1.2 : 0) * (1 - k) * 5,
        typingHands: k > 0.75 ? 'typing' : 'none',
        phaseLabel: '拉近椅子 · 恢复办公姿势',
      }
    }

    case 'walk': {
      // Distance-driven gait cycle prevents foot sliding!
      // Full stride cycle (2 steps) ≈ 116 logical px -> 8 phases (14.5px per phase)
      const stridePx = 112
      const cyclePos = ((walkDistancePx > 0 ? walkDistancePx / stridePx : t * 1.15) % 1 + 1) % 1
      const stepIdx8 = Math.floor(cyclePos * 8) % 8

      // Subtle vertical body bob synced strictly to contact (0,4 low) & passing/up (2,3,6,7 high)
      const bobCurve = [-0.5, 1.5, -1.8, -2.6, -0.5, 1.5, -1.8, -2.6]
      const bobY = bobCurve[stepIdx8]

      if (facing === 'left' || facing === 'right') {
        const flip = facing === 'left'
        // Use true 8-frame side walk sheet if available!
        if (has(`walk_side_${stepIdx8}`)) {
          return {
            ...base,
            coordMode: 'standing_sprite',
            spriteKey: `walk_side_${stepIdx8}`,
            flipX: flip,
            offsetY: bobY * 0.55,
            rotationDeg: (flip ? -1 : 1) * (stepIdx8 === 2 || stepIdx8 === 6 ? 0.6 : -0.4),
            allowBlink: false,
            phaseLabel: `侧向行走 · 第 ${stepIdx8 + 1}/8 步态帧`,
          }
        }
        // Smooth 6-phase synthesized stride from side_a (contact/wide) + side_b (passing) with real bob & lean
        const phaseMap: Array<{ key: string; dy: number; tilt: number; sx: number; sy: number }> = [
          { key: 'side_a', dy: 0.5, tilt: 1.4, sx: 1.0, sy: 0.99 },
          { key: 'side_a', dy: 2.0, tilt: 0.8, sx: 1.01, sy: 0.975 },
          { key: 'side_b', dy: -1.2, tilt: -0.4, sx: 0.99, sy: 1.01 },
          { key: 'side_b', dy: -2.4, tilt: 0.6, sx: 0.985, sy: 1.02 },
          { key: 'side_a', dy: 0.5, tilt: 1.2, sx: 1.0, sy: 0.99 },
          { key: 'side_a', dy: 2.0, tilt: 0.6, sx: 1.01, sy: 0.975 },
          { key: 'side_b', dy: -1.2, tilt: -0.5, sx: 0.99, sy: 1.01 },
          { key: 'side_b', dy: -2.4, tilt: 0.5, sx: 0.985, sy: 1.02 },
        ]
        const ph = phaseMap[stepIdx8]
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: ph.key,
          flipX: flip,
          offsetY: ph.dy,
          scaleX: ph.sx,
          scaleY: ph.sy,
          rotationDeg: (flip ? -1 : 1) * ph.tilt,
          allowBlink: false,
          phaseLabel: `侧向行走 · 步态相 ${stepIdx8 + 1}/8`,
        }
      }

      if (facing === 'back') {
        // 8-phase front/back stride using back_a (L step), idle-pass blend, back_b (R step)
        const seq = ['back_a', 'back_a', 'back_b', 'back_b', 'back_b', 'back_b', 'back_a', 'back_a']
        const sway = [1.0, 1.5, 0.3, -0.5, -1.0, -1.5, -0.3, 0.5]
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: seq[stepIdx8],
          offsetY: bobY,
          rotationDeg: sway[stepIdx8],
          allowBlink: false,
          phaseLabel: `背向行走 · 步态相 ${stepIdx8 + 1}/8`,
        }
      }

      // Front walk (toward viewer): idle passing + front_a (L) + front_b (R)
      const fSeq = ['front_a', 'front_a', 'idle', 'front_b', 'front_b', 'front_b', 'idle', 'front_a']
      const fSway = [-1.1, -1.4, 0, 1.1, 1.4, 1.0, 0, -0.9]
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: fSeq[stepIdx8],
        offsetY: bobY,
        rotationDeg: fSway[stepIdx8],
        allowBlink: false,
        phaseLabel: `正向行走 · 步态相 ${stepIdx8 + 1}/8`,
      }
    }

    case 'coffee_machine': {
      // 0.0-0.45: facing coffee machine operating/brewing (`coffee_brew`)
      // 0.45-0.55: turning to front holding hot cup
      // 0.55-1.00: sipping coffee with eyes closed (`coffee`) + steam wisps!
      const dur = 6.2
      const p = Math.min(1, t / dur)
      if (p < 0.46) {
        const brewKey = has('coffee_brew') ? 'coffee_brew' : 'side_b'
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: brewKey,
          flipX: brewKey === 'side_b',
          offsetY: breath * 0.6,
          cupSteam: p > 0.16 ? 0.9 : 0,
          allowBlink: false,
          phaseLabel: p < 0.16 ? '放置咖啡杯 · 按下冲煮键' : '等待现磨咖啡萃取',
        }
      }
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: 'coffee',
        offsetY: breath * 0.7 - (p > 0.6 && p < 0.85 ? 1.2 : 0),
        cupSteam: 1.1,
        emote: p > 0.62 && p < 0.88 ? 'steam' : '',
        allowBlink: false,
        phaseLabel: p < 0.62 ? '端起热咖啡转身' : '闭眼品尝香醇咖啡',
      }
    }

    case 'restroom': {
      // 0-0.5s: door opens; 0.5-0.95s: walk into doorway & clip; 0.95-1.35s: door closes
      // 1.35-5.6s: inside (hidden, door closed, NEVER showing interior!)
      // 5.6-6.05s: door opens; 6.05-6.55s: step out facing front; 6.55-7.1s: door closes
      const t0 = t
      if (t0 < 0.5) {
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: 'back_a',
          alpha: 1,
          phaseLabel: '推开洗手间门',
        }
      }
      if (t0 < 0.95) {
        const k = (t0 - 0.5) / 0.45
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: k < 0.5 ? 'back_a' : 'back_b',
          offsetY: -k * 10,
          alpha: 1 - k,
          phaseLabel: '步入洗手间门内',
        }
      }
      if (t0 < 5.95) {
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: 'idle',
          alpha: 0,
          phaseLabel: '门已合上（不展示室内）',
        }
      }
      if (t0 < 6.45) {
        const k = (t0 - 5.95) / 0.5
        return {
          ...base,
          coordMode: 'standing_sprite',
          spriteKey: k < 0.5 ? 'front_a' : 'front_b',
          offsetY: -(1 - k) * 10,
          alpha: k,
          phaseLabel: '推门走出洗手间',
        }
      }
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: 'idle',
        alpha: 1,
        phaseLabel: '随手关门准备回工位',
      }
    }

    case 'visit_peek': {
      const peekKey = has('stand_peek') ? 'stand_peek' : has('stand_ask') ? 'stand_ask' : 'side_b'
      const lean = Math.sin(Math.min(1, t / 3.6) * Math.PI)
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: peekKey,
        flipX: peekKey === 'side_b' && facing === 'left',
        offsetY: breath * 0.6,
        rotationDeg: (facing === 'left' ? -1 : 1) * lean * 2.4,
        emote: t > 0.8 && t < 2.8 ? 'smile' : '',
        allowBlink: false,
        phaseLabel: '探头看看邻座的屏幕 · 短暂对视微笑',
      }
    }

    case 'visit_chat': {
      const chatKey = has('stand_ask') ? 'stand_ask' : has('stand_guide') ? 'stand_guide' : has('stand_peek') ? 'stand_peek' : 'side_b'
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: chatKey,
        flipX: chatKey === 'side_b' && facing === 'left',
        offsetY: Math.sin(t * 4.2) * 0.9,
        emote: 'chat',
        allowBlink: false,
        phaseLabel: '在同事工位旁简短交流',
      }
    }

    case 'patrol_observe': {
      const p = Math.min(1, t / 4.2)
      const approving = p > 0.55
      const key = approving
        ? has('stand_nod')
          ? 'stand_nod'
          : has('stand_patrol')
            ? 'stand_patrol'
            : 'idle'
        : has('stand_patrol')
          ? 'stand_patrol'
          : 'idle'
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: key,
        propInHand: who === 'xu',
        offsetY: approving ? Math.sin((p - 0.55) * Math.PI * 4) * 1.4 : breath * 0.6,
        emote: approving ? 'sparkle' : '',
        allowBlink: false,
        phaseLabel: approving ? '微笑点头认可工作进度' : '持蓝色文件夹巡视观察工位',
      }
    }

    case 'greet_standing': {
      const key = has('stand_wave') ? 'stand_wave' : has('stand_nod') ? 'stand_nod' : 'idle'
      return {
        ...base,
        coordMode: 'standing_sprite',
        spriteKey: key,
        offsetY: breath * 0.8,
        emote: 'chat',
        allowBlink: false,
        phaseLabel: '停下脚步 · 转向主角微笑回应',
      }
    }
  }
}
