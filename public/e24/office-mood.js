// AG13 动态办公室四阶段环境与人物状态联动控制器（零侵入适配 #living 画布与 .office-world）
;(function (g) {
  'use strict'

  const STYLE_ID = 'office-mood-ag13-style'
  const VALID_STAGES = ['normal', 'incident', 'recovered', 'dusk']

  const STAGGER_TIMINGS = {
    chen: { dur: '3.1s', delay: '0s' },
    tang: { dur: '3.7s', delay: '-1.3s' },
    su:   { dur: '4.1s', delay: '-2.6s' },
    xu:   { dur: '4.6s', delay: '-0.8s' }
  }

  // 与 public/e24/art.js 保持一致的 1344×756 头部锚点参考（若 Office24 可用优先读取）
  const FALLBACK_HEADS = {
    chen: [448, 437],
    tang: [864, 451],
    su:   [766, 302],
    xu:   [1124, 359]
  }
  const FALLBACK_SCREENS = {
    chen: { x: 468, y: 399, w: 113, h: 73 },
    tang: { x: 738, y: 399, w: 115, h: 72 }
  }

  let currentStage = 'normal'
  let lastPhase = ''
  let observer = null
  let syncRaf = 0

  function injectStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = `
/* AG13 四阶段办公室光影与环境联动（克制、无红闪、不遮挡点击） */
#living,
.room .office-world {
  transition: filter .75s ease;
}

/* 1. 正常工作：清澈日光，自然错峰 */
#living[data-office-mood="normal"],
.room[data-office-mood="normal"] .office-world {
  filter: none;
}

/* 2. 事故阶段：微妙冷调专注光影，无夸张红闪 */
#living[data-office-mood="incident"] {
  filter: saturate(.90) contrast(1.04) brightness(.97) hue-rotate(-5deg);
}
.room[data-office-mood="incident"] .office-world .back {
  filter: saturate(.90) contrast(1.04) brightness(.97) hue-rotate(-5deg);
}

/* 3. 恢复完成：明朗微暖，紧张解除 */
#living[data-office-mood="recovered"] {
  filter: saturate(1.03) brightness(1.015);
}
.room[data-office-mood="recovered"] .office-world .back {
  filter: saturate(1.03) brightness(1.015);
}

/* 4. 下班傍晚：自然金色夕阳光晕 */
#living[data-office-mood="dusk"] {
  filter: sepia(.15) saturate(1.08) brightness(.96) hue-rotate(-6deg);
}
.room[data-office-mood="dusk"] .office-world .back {
  filter: sepia(.15) saturate(1.08) brightness(.96) hue-rotate(-6deg);
}

/* 覆盖层：严格 pointer-events: none，不拦截同事/显示器点击 */
.ag13-mood-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3;
  overflow: hidden;
}

/* 窗外光影渐变层 */
.ag13-mood-light {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity .85s ease, background .85s ease;
}
.ag13-mood-layer[data-mood="incident"] .ag13-mood-light {
  opacity: 1;
  background:
    radial-gradient(ellipse 70% 60% at 50% 45%, transparent 45%, rgba(22, 42, 66, .14) 100%),
    linear-gradient(160deg, rgba(168, 200, 232, .10), transparent 55%);
}
.ag13-mood-layer[data-mood="recovered"] .ag13-mood-light {
  opacity: 1;
  background: linear-gradient(135deg, rgba(235, 252, 244, .11) 0%, transparent 55%, rgba(255, 246, 224, .08) 100%);
}
.ag13-mood-layer[data-mood="dusk"] .ag13-mood-light {
  opacity: 1;
  background:
    linear-gradient(235deg, rgba(255, 178, 92, .26) 0%, rgba(255, 198, 128, .13) 38%, rgba(44, 58, 92, .08) 100%),
    radial-gradient(ellipse 55% 48% at 88% 18%, rgba(255, 212, 138, .28), transparent 72%);
}

/* 显示器/任务栏克制呼应（事故时温和琥珀微光，恢复时青绿微光） */
.ag13-screen-echo {
  position: absolute;
  border-radius: 3px;
  opacity: 0;
  transition: opacity .45s ease, box-shadow .45s ease;
}
.ag13-mood-layer[data-mood="incident"] .ag13-screen-echo {
  opacity: 1;
  box-shadow: 0 0 1.2cqw rgba(228, 134, 42, .52), inset 0 0 0 1.5px rgba(244, 166, 78, .65);
}
.ag13-mood-layer[data-mood="incident"] .ag13-screen-echo::after {
  content: "";
  position: absolute;
  right: 7%;
  bottom: 9%;
  width: 11%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #e68a2e;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, .9);
}
.ag13-mood-layer[data-mood="recovered"] .ag13-screen-echo {
  opacity: 1;
  box-shadow: 0 0 1.1cqw rgba(46, 168, 126, .42), inset 0 0 0 1.5px rgba(102, 208, 168, .55);
}

/* 同事状态微胶囊（克制且不喧宾夺主，安静模式隐藏） */
.ag13-posture-pill {
  position: absolute;
  transform: translate(-50%, -100%);
  padding: .22cqw .62cqw;
  border-radius: 999px;
  font-size: max(11px, .88cqw);
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
  color: #1f3347;
  background: rgba(255, 255, 255, .92);
  border: 1px solid rgba(56, 86, 118, .22);
  box-shadow: 0 2px 8px rgba(20, 38, 56, .14);
  opacity: .92;
  transition: opacity .35s ease, transform .35s ease;
}
.ag13-mood-layer[data-mood="incident"] .ag13-posture-pill {
  border-color: rgba(196, 120, 44, .42);
  color: #5b3412;
  background: rgba(255, 250, 242, .94);
}
.ag13-mood-layer[data-mood="recovered"] .ag13-posture-pill {
  border-color: rgba(42, 138, 104, .34);
  color: #164d3b;
  background: rgba(244, 253, 249, .93);
}
.ag13-mood-layer[data-mood="dusk"] .ag13-posture-pill {
  border-color: rgba(182, 118, 58, .34);
  color: #56351a;
  background: rgba(255, 248, 236, .93);
}
.ag13-mood-layer.is-quiet .ag13-posture-pill,
.ag13-mood-layer.is-talking .ag13-posture-pill {
  opacity: 0;
}

/* 第 1 课呼应：下班时桌面上的“蓝色文件夹”元素 */
.ag13-blue-folder {
  position: absolute;
  left: 44.2%;
  top: 63.4%;
  width: 6.4%;
  aspect-ratio: 96 / 54;
  transform: rotate(-5deg);
  filter: drop-shadow(0 .28cqw .48cqw rgba(28, 44, 68, .28));
  opacity: 0;
  transition: opacity .65s ease, transform .65s ease;
}
.ag13-mood-layer[data-mood="dusk"] .ag13-blue-folder {
  opacity: 1;
  transform: rotate(-3deg) translateY(0);
}
.ag13-blue-folder svg {
  display: block;
  width: 100%;
  height: 100%;
}
.ag13-blue-folder-tag {
  position: absolute;
  left: 50%;
  top: calc(100% + .25cqw);
  transform: translateX(-50%);
  background: rgba(26, 58, 96, .88);
  color: #eef6ff;
  font-size: max(10px, .76cqw);
  padding: .14cqw .48cqw;
  border-radius: 999px;
  white-space: nowrap;
  letter-spacing: .02em;
}

/* 顶部极轻阶段氛围角标（仅事故/恢复/傍晚显示，不挡导航） */
.ag13-mood-badge {
  position: absolute;
  right: 1.8%;
  top: 2.2%;
  padding: .28cqw .78cqw;
  border-radius: 999px;
  font-size: max(11px, .92cqw);
  font-weight: 600;
  letter-spacing: .02em;
  background: rgba(255, 255, 255, .86);
  color: #243b53;
  border: 1px solid rgba(36, 59, 83, .16);
  box-shadow: 0 2px 10px rgba(15, 28, 44, .10);
  backdrop-filter: blur(4px);
}
.ag13-mood-layer[data-mood="incident"] .ag13-mood-badge {
  background: rgba(255, 248, 238, .92);
  color: #7c4212;
  border-color: rgba(212, 132, 52, .38);
}
.ag13-mood-layer[data-mood="recovered"] .ag13-mood-badge {
  background: rgba(240, 252, 246, .92);
  color: #145640;
  border-color: rgba(46, 152, 114, .34);
}
.ag13-mood-layer[data-mood="dusk"] .ag13-mood-badge {
  background: rgba(255, 244, 228, .92);
  color: #6b3d16;
  border-color: rgba(204, 134, 68, .38);
}

@media (prefers-reduced-motion: reduce) {
  #living, .room .office-world, .ag13-mood-light, .ag13-screen-echo, .ag13-posture-pill, .ag13-blue-folder {
    transition: none !important;
  }
}
`
    document.head.appendChild(style)
  }

  function normalizeStage(stage) {
    return VALID_STAGES.includes(stage) ? stage : 'normal'
  }

  function resolveStage(stateInput) {
    const S = stateInput || g.UI24?.S
    if (!S || typeof S !== 'object') return 'normal'
    const step = Number(S.step || 1)
    const receipts = S.meta?.receipts || {}
    const has07 = !!receipts['07'] || !!(S.trace && S.trace.some?.(t => t?.script === '07' && t?.ok))
    if (S.phase === 'end' || S.phone >= 0 || S.signed || step >= 9) return 'dusk'
    if (step === 7 || step === 8 || (S.incident && has07)) return 'recovered'
    if (step === 6 || S.incident) return 'incident'
    return 'normal'
  }

  function toPctStyle(rect) {
    return `left:${(rect.x / 13.44).toFixed(3)}%;top:${(rect.y / 7.56).toFixed(3)}%;width:${(rect.w / 13.44).toFixed(3)}%;height:${(rect.h / 7.56).toFixed(3)}%;`
  }

  function applyStaggeredMotion(worldEl, stage) {
    if (!worldEl) return
    const seatedNodes = worldEl.querySelectorAll('.seated')
    for (const node of seatedNodes) {
      for (const [id, timing] of Object.entries(STAGGER_TIMINGS)) {
        if (!node.classList.contains(id)) continue
        const gesture = node.querySelector('img.gesture')
        if (!gesture) continue
        if (stage === 'incident') {
          // 事故期间动作略微紧凑、专注屏幕，仍保持错峰不同步
          gesture.style.animationDuration = id === 'tang' ? '2.5s' : id === 'chen' ? '2.3s' : '3.2s'
          gesture.style.animationDelay = timing.delay
        } else if (stage === 'dusk') {
          // 下班傍晚：节奏放缓、收拾准备离场
          gesture.style.animationDuration = id === 'xu' ? '5.4s' : '4.8s'
          gesture.style.animationDelay = timing.delay
        } else {
          gesture.style.animationDuration = timing.dur
          gesture.style.animationDelay = timing.delay
        }
      }
    }
  }

  function buildBlueFolderSvg() {
    return `<svg viewBox="0 0 96 54" aria-hidden="true">
      <path d="M8 12h26l6 6h48a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z" fill="#2d63a8" stroke="#1b4275" stroke-width="2"/>
      <path d="M12 20h72v24H12z" fill="#f7f9fc" opacity=".92"/>
      <path d="M6 22h84l-3 26a3 3 0 0 1-3 2H12a3 3 0 0 1-3-2L6 22z" fill="#3c7ac7" stroke="#1f4d87" stroke-width="2"/>
      <rect x="26" y="30" width="44" height="8" rx="2" fill="#e8f2ff" opacity=".9"/>
      <line x1="32" y1="34" x2="64" y2="34" stroke="#2a5a96" stroke-width="1.8" stroke-linecap="round"/>
    </svg><span class="ag13-blue-folder-tag">蓝色文件夹 · 交接归档</span>`
  }

  function buildPosturePills(stage, hero) {
    const seats = g.Office24?.SEATS || {}
    const headOf = (id) => seats[id]?.head || FALLBACK_HEADS[id]
    const peer = hero === 'chen' ? 'tang' : 'chen'
    const items = []

    if (stage === 'incident') {
      items.push({ id: peer, text: peer === 'tang' ? '盯住屏幕 · 查群消息' : '盯住屏幕 · 保留现场' })
      items.push({ id: 'su', text: '核对日志时间线' })
      items.push({ id: 'xu', text: '稳住客户 · 先保原库' })
    } else if (stage === 'recovered') {
      items.push({ id: peer, text: '松了口气 · 价格和订单都对上了' })
      items.push({ id: 'su', text: '准备核验最小权限' })
    } else if (stage === 'dusk') {
      items.push({ id: peer, text: '收拾桌面 · 准备下班' })
      items.push({ id: 'xu', text: '核对蓝色文件夹交接' })
    }

    return items.map(({ id, text }) => {
      const h = headOf(id)
      if (!h) return ''
      const left = (h[0] / 13.44).toFixed(2)
      const top = Math.max(8, (h[1] - 78) / 7.56).toFixed(2)
      return `<div class="ag13-posture-pill" data-actor="${id}" style="left:${left}%;top:${top}%">${text}</div>`
    }).join('')
  }

  function badgeTextFor(stage) {
    if (stage === 'incident') return '事故处置中 · 保留原库现场'
    if (stage === 'recovered') return '已恢复验证 · 确认结果'
    if (stage === 'dusk') return '傍晚交班 · 收拾桌面准备离场'
    return ''
  }

  function syncLivingApi(stage, livingApi, hero) {
    if (!livingApi || typeof livingApi !== 'object') return
    try {
      // 兼容未来扩展的 livingApi 接口，当前只读 host.js 仅暴露 sync 时安全跳过
      if (typeof livingApi.setMood === 'function') {
        livingApi.setMood(stage)
      }
      if (typeof livingApi.triggerBehavior === 'function') {
        const peer = hero === 'chen' ? 'tang' : 'chen'
        if (stage === 'incident') {
          livingApi.triggerBehavior(peer, 'think')
          livingApi.triggerBehavior('su', 'work_typing')
        } else if (stage === 'recovered') {
          livingApi.triggerBehavior(peer, 'look_neighbor')
        } else if (stage === 'dusk') {
          livingApi.triggerBehavior('xu', 'work_read_doc')
        }
      }
    } catch {}
  }

  /**
   * 应用四阶段办公室环境与视觉联动
   * @param {'normal'|'incident'|'recovered'|'dusk'} stage
   * @param {HTMLElement|null} containerEl - .room、.office-world 或 #stage
   * @param {object|null} livingApi - window.Living24 或其扩展句柄
   */
  function applyMood(stage, containerEl, livingApi) {
    injectStyles()
    const mood = normalizeStage(stage)
    currentStage = mood

    const S = g.UI24?.S || {}
    const R = g.UI24?.R || {}
    const hero = S.hero === 'tang' ? 'tang' : 'chen'
    const quiet = !!(R.quiet || S.quiet)
    const talking = !!R.talk || S.phone >= 0

    // 同步 #living 画布光影属性
    const livingEl = typeof document !== 'undefined' ? document.getElementById('living') : null
    if (livingEl) {
      livingEl.dataset.officeMood = mood
    }

    // 定位 .room 与 .office-world
    const root = containerEl || (typeof document !== 'undefined' ? document.querySelector('#stage .room') : null)
    const roomEl = root?.classList?.contains('room') ? root : root?.querySelector?.('.room') || root
    const worldEl = root?.classList?.contains('office-world') ? root : roomEl?.querySelector?.('.office-world') || null

    if (roomEl && roomEl.dataset) {
      roomEl.dataset.officeMood = mood
    }

    if (worldEl) {
      applyStaggeredMotion(worldEl, mood)

      let layer = worldEl.querySelector('.ag13-mood-layer')
      if (!layer) {
        layer = document.createElement('div')
        layer.className = 'ag13-mood-layer'
        layer.setAttribute('aria-hidden', 'true')
        worldEl.appendChild(layer)
      }

      layer.dataset.mood = mood
      layer.classList.toggle('is-quiet', quiet)
      layer.classList.toggle('is-talking', talking)

      const screens = g.Office24?.SCREENS || FALLBACK_SCREENS
      const monRect = screens[hero] || FALLBACK_SCREENS.chen
      const badge = badgeTextFor(mood)

      layer.innerHTML =
        `<div class="ag13-mood-light"></div>` +
        `<div class="ag13-screen-echo" style="${toPctStyle(monRect)}"></div>` +
        buildPosturePills(mood, hero) +
        `<div class="ag13-blue-folder" title="第1课 · 蓝色项目文件夹（值班交接归档）">${buildBlueFolderSvg()}</div>` +
        (badge && !quiet ? `<div class="ag13-mood-badge">${badge}</div>` : '')
    }

    syncLivingApi(mood, livingApi || g.Living24, hero)
    return mood
  }

  /**
   * 根据当前课堂状态自动同步办公室阶段与克制环境音
   */
  function syncFromHost(containerEl, livingApi) {
    const S = g.UI24?.S || {}
    const R = g.UI24?.R || {}
    const phase = S.phase || ''
    const stage = resolveStage(S)

    if (phase === 'office') {
      applyMood(stage, containerEl, livingApi)
      if (g.SFX24 && !R.paused) {
        const ambMode = stage === 'incident' ? 'tense' : stage === 'dusk' ? 'dusk' : 'normal'
        g.SFX24.setAmbient(ambMode)
      }
    } else {
      // 离开办公室（进入虚拟电脑或开场）时关闭办公室环境声，保持讲课清净
      if (g.SFX24 && lastPhase === 'office') {
        g.SFX24.setAmbient('off')
      }
    }

    lastPhase = phase
    return stage
  }

  /**
   * 监听 #stage 切换：从虚拟电脑退回办公室时自动同步当前剧情阶段
   */
  function attachAutoSync() {
    if (typeof document === 'undefined' || observer) return
    const stageEl = document.getElementById('stage')
    if (!stageEl || typeof MutationObserver === 'undefined') return

    const scheduleSync = () => {
      if (syncRaf) return
      syncRaf = requestAnimationFrame(() => {
        syncRaf = 0
        syncFromHost()
      })
    }

    observer = new MutationObserver(scheduleSync)
    observer.observe(stageEl, { attributes: true, attributeFilter: ['class'], childList: true })
    scheduleSync()
  }

  function detachAutoSync() {
    if (observer) {
      observer.disconnect()
      observer = null
    }
    if (syncRaf) {
      cancelAnimationFrame(syncRaf)
      syncRaf = 0
    }
  }

  function getState() {
    return {
      stage: currentStage,
      lastPhase,
      autoSyncActive: !!observer
    }
  }

  // 页面就绪后自动挂载无侵入同步（退回办公室即刻生效）
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', attachAutoSync, { once: true })
    } else {
      attachAutoSync()
    }
  }

  g.OfficeMood24 = Object.freeze({
    STAGES: Object.freeze([...VALID_STAGES]),
    resolveStage,
    applyMood,
    syncFromHost,
    attachAutoSync,
    detachAutoSync,
    getState
  })
})(globalThis)
