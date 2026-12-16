// 第 24 课（AG13）沉浸式剧情数据、19 种标准业务事件映射、13 条业务→剧情响应规则、
// 异常质疑核查、开场预测与实证对比卡、陆工动态电话对白生成器。
// 依赖 window.Events24（平台级事件总线），与 story.js / app.js / studio.js 解耦，待第二波统一接线。
;(function (g) {
'use strict'

const STANDARD = Object.freeze({
  full: Object.freeze({ orders: 3, items: 4, stock: 155, liOrder: 0, wangOrder: 0 }),
  diff: Object.freeze({ orders: 4, items: 6, stock: 152, liOrder: 1, wangOrder: 0, orderId: 'O24051', amount: 206 }),
  time: Object.freeze({ orders: 5, items: 8, stock: 148, liOrder: 1, wangOrder: 1, orderId: 'O24052', amount: 185 }),
  prices: Object.freeze([59, 39, 88, 68]),
  incidentPrices: Object.freeze([1, 1, 1, 1]),
  stocks: Object.freeze({
    init: Object.freeze([40, 60, 20, 35]),
    li: Object.freeze([38, 60, 19, 35]),
    wang: Object.freeze([38, 57, 19, 34])
  }),
  permCodes: Object.freeze([0, 229, 229, 0, 229, 229])
})

// 全部 19 种标准业务事件 + 2 个课堂剧情生命周期事件
const EVENTS = Object.freeze({
  // 1-4：环境与建库初始化
  ENV_CHECKED: 'env.checked',                         // 1. 00 检查环境完成
  DB_CREATED: 'db.created',                           // 2. 新建原库 XiangNong_Lab 完成
  RECOVERY_MODEL_SET: 'db.recovery_model_set',        // 3. 恢复模式设为 FULL 完成
  DB_INITIALIZED: 'db.initialized',                   // 4. 01 四表建表与初始化完成

  // 5-8：完整备份、李四下单、差异备份与文件核对
  BACKUP_FULL: 'backup.full.completed',               // 5. 完整备份完成
  ORDER_LI_PLACED: 'order.li_placed',                 // 6. 02 李四下单 O24051 完成
  BACKUP_DIFF: 'backup.diff.completed',               // 7. 差异备份完成
  BACKUP_FILES_INSPECTED: 'backup.files_inspected',   // 8. 此电脑核对备份文件完成

  // 9-12：完整还原、两库对比、差异还原、三库对比
  RESTORE_FULL: 'restore.full.completed',             // 9. 完整还原到 _Full 完成
  COMPARE_TWO_DB: 'compare.two_db.verified',          // 10. 03 两库对比完成
  RESTORE_DIFF: 'restore.diff.completed',             // 11. 完整+差异还原到 _Diff 完成
  COMPARE_THREE_DB: 'compare.three_db.verified',      // 12. 04 三库对比完成

  // 13-18：日志1、王五下单、误改价事故、日志2、时间点恢复、四库验收
  BACKUP_LOG1: 'backup.log1.completed',               // 13. 事务日志1备份完成
  ORDER_WANG_PLACED: 'order.wang_placed',             // 14. 05 王五下单 O24052 + 记正常时间完成
  INCIDENT_PRICE_TAMPERED: 'incident.price_tampered', // 15. 06 误改价事故发生
  BACKUP_LOG2: 'backup.log2.completed',               // 16. 事务日志2备份完成
  RESTORE_TIME: 'restore.time.completed',             // 17. 时间点恢复到 _Time 完成
  COMPARE_FOUR_DB: 'compare.four_db.verified',        // 18. 07 四库验收对比完成

  // 19：权限最小化与回收验证
  SECURITY_REVOKE_VERIFIED: 'security.revoke_verified', // 19. 08 权限回收与 REVERT 验证完成

  // 课堂剧情生命周期事件
  PREDICTION_SELECTED: 'story.prediction_selected',   // 开场预测选项确认
  HANDOFF_ACCEPTED: 'story.handoff_accepted'          // 交接回信通过 → 触发陆工最后电话
})

const BUSINESS_EVENT_LIST = Object.freeze([
  EVENTS.ENV_CHECKED,
  EVENTS.DB_CREATED,
  EVENTS.RECOVERY_MODEL_SET,
  EVENTS.DB_INITIALIZED,
  EVENTS.BACKUP_FULL,
  EVENTS.ORDER_LI_PLACED,
  EVENTS.BACKUP_DIFF,
  EVENTS.BACKUP_FILES_INSPECTED,
  EVENTS.RESTORE_FULL,
  EVENTS.COMPARE_TWO_DB,
  EVENTS.RESTORE_DIFF,
  EVENTS.COMPARE_THREE_DB,
  EVENTS.BACKUP_LOG1,
  EVENTS.ORDER_WANG_PLACED,
  EVENTS.INCIDENT_PRICE_TAMPERED,
  EVENTS.BACKUP_LOG2,
  EVENTS.RESTORE_TIME,
  EVENTS.COMPARE_FOUR_DB,
  EVENTS.SECURITY_REVOKE_VERIFIED
])

function escHtml(s) {
  if (g.UI24 && typeof g.UI24.esc === 'function') return g.UI24.esc(s)
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function getHeroId(state) {
  return state?.hero === 'tang' ? 'tang' : 'chen'
}

function getPeerId(state) {
  return getHeroId(state) === 'chen' ? 'tang' : 'chen'
}

function getHeroName(state) {
  return getHeroId(state) === 'tang' ? '唐悦' : '陈一航'
}

function getPeerName(state) {
  return getPeerId(state) === 'tang' ? '唐悦' : '陈一航'
}

function envLabel(env) {
  if (!env) return '教学模拟'
  return env.isRealSql ? 'SQL Server 实测' : '教学模拟'
}

function numVal(v) {
  return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : NaN
}

function eqPrices(actual, expected) {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false
  return expected.every((p, i) => numVal(actual[i]) === p)
}

/**
 * 严格核对恢复/对比指标是否符合第 24 课标准口径。
 * 只要出现任一项不符合（如 _Full 非 3/4/155、_Diff 非 4/6/152、_Time 非 5/8/148 或价格非 59/39/88/68），
 * 返回 { ok: false, issues: [...] }，供剧情角色提出质疑并要求复核，绝不无条件宣布成功！
 */
function verifyMetrics(kind, metrics) {
  const issues = []
  if (!metrics || typeof metrics !== 'object') {
    return { ok: true, issues } // 若无明细指标对象，则依赖上层 payload.mismatch
  }

  const checkTriple = (label, data, std) => {
    if (!data) return
    const o = numVal(data.orders), it = numVal(data.items), st = numVal(data.stock)
    if (!Number.isNaN(o) && o !== std.orders) issues.push(`${label} 订单数为 ${o}（应为 ${std.orders}）`)
    if (!Number.isNaN(it) && it !== std.items) issues.push(`${label} 明细数为 ${it}（应为 ${std.items}）`)
    if (!Number.isNaN(st) && st !== std.stock) issues.push(`${label} 库存合计为 ${st}（应为 ${std.stock}）`)
  }

  if (kind === 'full' || kind === 'compare2') {
    checkTriple('_Full', metrics.full || metrics, STANDARD.full)
    if (metrics.prices && !eqPrices(metrics.prices, STANDARD.prices)) {
      issues.push(`_Full 商品售价异常（应为 59/39/88/68）`)
    }
  } else if (kind === 'diff' || kind === 'compare3') {
    if (metrics.full) checkTriple('_Full', metrics.full, STANDARD.full)
    checkTriple('_Diff', metrics.diff || metrics, STANDARD.diff)
    if (metrics.amount != null && numVal(metrics.amount) !== STANDARD.diff.amount) {
      issues.push(`_Diff 中李四订单金额为 ${metrics.amount}（应为 206 元）`)
    }
    if (metrics.prices && !eqPrices(metrics.prices, STANDARD.prices)) {
      issues.push(`_Diff 商品售价异常（应为 59/39/88/68）`)
    }
  } else if (kind === 'wang') {
    checkTriple('原库(05)', metrics.orig || metrics, STANDARD.time)
    if (!metrics.safeTime) issues.push('未取到 05 服务器恢复时间')
  } else if (kind === 'time' || kind === 'compare4') {
    if (metrics.full) checkTriple('_Full', metrics.full, STANDARD.full)
    if (metrics.diff) checkTriple('_Diff', metrics.diff, STANDARD.diff)
    checkTriple('_Time', metrics.time || metrics, STANDARD.time)
    const timePrices = metrics.time?.prices || metrics.prices
    if (timePrices && !eqPrices(timePrices, STANDARD.prices)) {
      issues.push(`_Time 商品售价不是 59/39/88/68（当前为 ${timePrices.join('/')}）`)
    }
    if (metrics.amount != null && numVal(metrics.amount) !== STANDARD.time.amount) {
      issues.push(`_Time 中王五订单 O24052 金额为 ${metrics.amount}（应为 185 元）`)
    }
  } else if (kind === 'security') {
    if (Array.isArray(metrics.codes) && !eqPrices(metrics.codes, STANDARD.permCodes)) {
      issues.push(`权限测试返回码为 ${metrics.codes.join('/')}（应为 0/229/229/0/229/229）`)
    }
    if (metrics.reverted === false) issues.push('未确认 REVERT 恢复回 dbo 身份')
  }

  return { ok: issues.length === 0, issues }
}

function isPayloadStandard(kind, payload) {
  if (!payload || payload.mismatch || payload.anomaly === true) return false
  const check = verifyMetrics(kind, payload.metrics)
  return check.ok
}

function formatMismatchReason(kind, payload) {
  if (payload?.mismatch) return String(payload.mismatch)
  const check = verifyMetrics(kind, payload?.metrics)
  if (!check.ok) return check.issues.join('；')
  return '结果与标准基线不符'
}

/**
 * 将 Studio24 / Proof24 的操作结果翻译为标准业务事件 + 严格校验载荷。
 * 供第二波在 studio.js / dialogs.js / explorer.js 统一接线调用。
 */
function classifyOperation(state, req, result, proofEvent) {
  if (!req || !result) return null
  const isSim = state?.path === 'C'
  const basePayload = {
    verified: !result.error && !result.cancelled && !result.unknown,
    error: !!result.error,
    cancelled: !!result.cancelled,
    mismatch: result.mismatch || '',
    anomaly: !!result.mismatch,
    mode: isSim ? 'simulation' : 'real-sql',
    path: state?.path || 'C',
    op: req.op,
    script: result.id || req.script || '',
    db: req.target || req.db || '',
    receipt: proofEvent?.receipt || null,
    safeTime: state?.meta?.safe || ''
  }

  if (req.op === 'create') {
    return { eventType: EVENTS.DB_CREATED, payload: basePayload }
  }
  if (req.op === 'model') {
    return {
      eventType: EVENTS.RECOVERY_MODEL_SET,
      payload: { ...basePayload, model: req.model, verified: basePayload.verified && req.model === 'FULL' }
    }
  }
  if (req.op === 'backup') {
    const kind = req.kind
    const logCount = (state?.meta?.history || []).filter(h => h.type === 'L').length
    const eventType = kind === 'D'
      ? EVENTS.BACKUP_FULL
      : kind === 'I'
        ? EVENTS.BACKUP_DIFF
        : (logCount <= 1 ? EVENTS.BACKUP_LOG1 : EVENTS.BACKUP_LOG2)
    return { eventType, payload: { ...basePayload, backupKind: kind, file: req.file || '', logCount } }
  }
  if (req.op === 'restore') {
    const root = state?.meta?.root || 'XiangNong_Lab'
    const target = req.target || ''
    if (!req.recover) {
      // NORECOVERY 中间步骤不触发联机验收剧情
      return null
    }
    const eventType = target === root + '_Full'
      ? EVENTS.RESTORE_FULL
      : target === root + '_Diff'
        ? EVENTS.RESTORE_DIFF
        : target === root + '_Time'
          ? EVENTS.RESTORE_TIME
          : null
    if (!eventType) return null
    return { eventType, payload: { ...basePayload, target, point: req.point || '' } }
  }
  if (req.op === 'exec') {
    const id = result.id || req.script
    const map = {
      '00': EVENTS.ENV_CHECKED,
      '01': EVENTS.DB_INITIALIZED,
      '02': EVENTS.ORDER_LI_PLACED,
      '03': EVENTS.COMPARE_TWO_DB,
      '04': EVENTS.COMPARE_THREE_DB,
      '05': EVENTS.ORDER_WANG_PLACED,
      '06': EVENTS.INCIDENT_PRICE_TAMPERED,
      '07': EVENTS.COMPARE_FOUR_DB,
      '08': EVENTS.SECURITY_REVOKE_VERIFIED
    }
    const eventType = map[id]
    if (!eventType) return null
    // 对于有回执校验的脚本，若 proofEvent.type === 'mismatch' 仍标记 verified:true + anomaly:true，以便触发质疑规则而非静默跳过
    const isMismatch = proofEvent?.type === 'mismatch' || !!result.mismatch
    return {
      eventType,
      payload: {
        ...basePayload,
        verified: !result.error && !result.unknown && (id === '00' || !!proofEvent?.receipt || isMismatch),
        anomaly: isMismatch,
        mismatch: result.mismatch || ''
      }
    }
  }
  return null
}

// ============================================================================
// 13 条业务结果 → 剧情响应规则（含异常质疑分支，严格不剧透、不抢焦点）
// ============================================================================
function createRules() {
  return [
    // 规则 1：四表初始化（01）→ 唐悦提醒核对
    {
      id: 'ag13-r01-db-initialized',
      event: EVENTS.DB_INITIALIZED,
      priority: 10,
      build: (payload, ctx) => {
        const peer = getPeerId(ctx.state)
        const ok = isPayloadStandard('full', payload)
        if (!ok) {
          return {
            steps: [{
              type: 'message',
              channel: peer,
              roleId: peer,
              delayMs: 800,
              typingMs: 800,
              sound: 'msg-ping',
              body: `等一下，刚初始化的数据好像不对（${formatMismatchReason('full', payload)}）。咱们先核对清楚 3 单、4 条明细、155 库存，再做备份！`
            }]
          }
        }
        return {
          mood: 'normal',
          steps: [{
            type: 'message',
            channel: peer,
            roleId: peer,
            delayMs: 900,
            typingMs: 900,
            sound: 'msg-ping',
            body: peer === 'tang'
              ? '四张表建好了！你帮我再核对一下底账：是不是 3 笔订单、4 条明细、总库存 155？确认无误，咱们就能做第一份完整备份了。'
              : '四张表初始化完成了。先确认下初始基线：3 单、4 条明细、总库存 155，没问题就开始做完整备份。'
          }]
        }
      }
    },

    // 规则 2：完整备份完成 → 小林发来李四下单 O24051
    {
      id: 'ag13-r02-backup-full-li-order',
      event: EVENTS.BACKUP_FULL,
      priority: 10,
      build: () => ({
        nextSuggestion: { step: 3, title: '第 3 幕 · 接新单与差异备份', reason: '完整备份已完成，客服小林发来李四的新订单 O24051。' },
        steps: [{
          type: 'message',
          channel: 'kefu',
          roleId: 'kefu',
          delayMs: 1100,
          typingMs: 1000,
          sound: 'msg-ping',
          body: '刚好！李四刚下了一笔新单，单号 O24051：两份黔阳冰糖橙、一份安化黑茶，合计 206 元。麻烦帮我录进系统，合作社等着核账呢。'
        }]
      })
    },

    // 规则 3：李四下单完成（02）→ 完整备份是否包含新单的疑问
    {
      id: 'ag13-r03-order-li-doubt',
      event: EVENTS.ORDER_LI_PLACED,
      priority: 10,
      build: (payload, ctx) => {
        const peer = getPeerId(ctx.state)
        if (!isPayloadStandard('diff', payload)) {
          return {
            steps: [{
              type: 'message',
              channel: peer,
              roleId: peer,
              delayMs: 800,
              typingMs: 800,
              sound: 'msg-ping',
              body: `等等，李四这单录完后汇总好像不太对（${formatMismatchReason('diff', payload)}），咱们先核对一下是不是 4 单 / 6 明细 / 库存 152。`
            }]
          }
        }
        return {
          steps: [{
            type: 'message',
            channel: peer,
            roleId: peer,
            delayMs: 1000,
            typingMs: 1100,
            sound: 'msg-ping',
            body: peer === 'tang'
              ? '等等……刚才那份完整备份是在李四下单前做的，那里面包含 O24051 吗？可要是多一笔单就把整库再备一遍，一天两万单怎么扛得住？有没有只记变化的办法？'
              : '刚才的完整备份在李四下单之前，肯定没装进这笔新单。可总不能每多一单就整库重备吧——咱们是不是该做一份只记变化的备份？'
          }]
        }
      }
    },

    // 规则 4：差异备份完成 → 许岚要求证明两份备份真的能用
    {
      id: 'ag13-r04-backup-diff-xu-proof',
      event: EVENTS.BACKUP_DIFF,
      priority: 10,
      build: () => ({
        nextSuggestion: { step: 4, title: '第 4 幕 · 另库还原验证', reason: '许岚要求先核对文件，再分别还原到 _Full 和 _Diff 证明备份可用。' },
        steps: [{
          type: 'message',
          channel: 'xu',
          roleId: 'xu',
          delayMs: 1200,
          typingMs: 1100,
          sound: 'msg-ping',
          body: '两份备份记录我看到了。但光有文件不算数——请先去“此电脑”核对文件名和大小，再保留原库，分别另库还原出 _Full 和 _Diff，拿李四这笔单子证明给我看它们真的能用。'
        }]
      })
    },

    // 规则 5：完整还原 _Full / 03 两库对比 → 小林质疑只有 3 单缺李四（异常时质疑数据不符）
    {
      id: 'ag13-r05-restore-full-kefu-doubt',
      event: [EVENTS.COMPARE_TWO_DB, EVENTS.RESTORE_FULL],
      priority: 10,
      eventKey: (payload, ctx) => {
        const isAnomaly = !isPayloadStandard('full', payload)
        return isAnomaly ? `ag13-r05-anomaly::${ctx.eventType}::${Date.now()}` : `ag13-r05-full::${ctx.eventType}`
      },
      once: true,
      build: (payload, ctx) => {
        const ok = isPayloadStandard('full', payload)
        if (!ok) {
          return {
            steps: [{
              type: 'message',
              channel: 'su',
              roleId: 'su',
              delayMs: 700,
              typingMs: 900,
              sound: 'msg-ping',
              body: `先别急着往下走！我核对 _Full 副本发现数据与标准基线不符（${formatMismatchReason('full', payload)}）。正常完整副本应为 3 单 / 4 明细 / 库存 155，请复查还原选中的备份集。`
            }]
          }
        }
        // 如果只是刚还原完 _Full（尚未跑 03 对比），给轻提示引导回查；跑完 03 对比则由小林发核心质疑
        if (ctx.eventType === EVENTS.RESTORE_FULL) {
          return {
            steps: [{
              type: 'message',
              channel: 'kefu',
              roleId: 'kefu',
              delayMs: 1000,
              typingMs: 900,
              sound: 'msg-ping',
              body: '听说 _Full 已经联机了？我怎么听说里面只有 3 单、好像缺了李四那笔 O24051？你快用两库对比查一下给我看！'
            }]
          }
        }
        return {
          steps: [{
            type: 'message',
            channel: 'kefu',
            roleId: 'kefu',
            delayMs: 900,
            typingMs: 1000,
            sound: 'msg-ping',
            body: '你看吧！_Full 副本里真的只有 3 单、库存 155，缺了李四那笔 O24051！要是拿昨晚那份完整备份顶班，李四的订单不就凭空消失了吗？'
          }]
        }
      }
    },

    // 规则 6：差异还原 _Diff / 04 三库对比 → 小林确认 206 元（两份冰糖橙一份黑茶）；异常时质疑复核
    {
      id: 'ag13-r06-restore-diff-kefu-confirm',
      event: [EVENTS.COMPARE_THREE_DB, EVENTS.RESTORE_DIFF],
      priority: 10,
      eventKey: (payload, ctx) => {
        const isAnomaly = !isPayloadStandard('diff', payload)
        return isAnomaly ? `ag13-r06-anomaly::${ctx.eventType}::${Date.now()}` : `ag13-r06-diff::${ctx.eventType}`
      },
      build: (payload, ctx) => {
        const ok = isPayloadStandard('diff', payload)
        if (!ok) {
          return {
            steps: [{
              type: 'message',
              channel: 'su',
              roleId: 'su',
              delayMs: 700,
              typingMs: 900,
              sound: 'msg-ping',
              body: `慢着，_Diff 副本核对没通过（${formatMismatchReason('diff', payload)}）。按标准应为 4 单 / 6 明细 / 库存 152 且含李四 206 元订单，请检查是否先 NORECOVERY 再接差异备份。`
            }]
          }
        }
        if (ctx.eventType === EVENTS.RESTORE_DIFF) {
          return {
            steps: [{
              type: 'message',
              channel: 'kefu',
              roleId: 'kefu',
              delayMs: 1000,
              typingMs: 900,
              sound: 'msg-ping',
              body: '_Diff 联机了吗？快跑一下三库对比，帮我确认李四那笔 206 元的订单找回来没有！'
            }]
          }
        }
        return {
          nextSuggestion: { step: 5, title: '第 5 幕 · 事务日志与王五新单', reason: '三库对比通过，可以开始日志备份并接下一笔业务订单。' },
          steps: [{
            type: 'message',
            channel: 'kefu',
            roleId: 'kefu',
            delayMs: 900,
            typingMs: 1000,
            sound: 'msg-ping',
            body: `对上了！_Diff 里 4 单都在，李四那笔 O24051 完完整整找回来了——两份黔阳冰糖橙、一份安化黑茶，合计 206 元，库存 152 也分毫不差！（${envLabel(ctx.env)}）`
          }]
        }
      }
    },

    // 规则 7：日志 1 备份完成 → 引入王五订单
    {
      id: 'ag13-r07-backup-log1-wang-intro',
      event: EVENTS.BACKUP_LOG1,
      priority: 10,
      build: () => ({
        steps: [{
          type: 'message',
          channel: 'kefu',
          roleId: 'kefu',
          delayMs: 1000,
          typingMs: 1000,
          sound: 'msg-ping',
          body: '刚松口气，合作社又推过来一笔新单：王五要买 3 份湘西猕猴桃和 1 份宁乡花猪肉，单号 O24052，一共 185 元。我把录单脚本（05）发给你了，录完顺便记一下时间。'
        }]
      })
    },

    // 规则 8：王五下单完成（05：O24052 / 185元 / 5/8/148）→ 小林催确认发货 + 唐悦提醒记恢复时间、保留 05 窗口
    {
      id: 'ag13-r08-order-wang-placed',
      event: EVENTS.ORDER_WANG_PLACED,
      priority: 10,
      build: (payload, ctx) => {
        const peer = getPeerId(ctx.state)
        const ok = isPayloadStandard('wang', payload)
        if (!ok) {
          return {
            steps: [{
              type: 'message',
              channel: peer,
              roleId: peer,
              delayMs: 700,
              typingMs: 850,
              sound: 'msg-ping',
              body: `等一下，05 执行结果好像有缺漏（${formatMismatchReason('wang', payload)}），请核对是否 5 单 / 8 明细 / 库存 148，并确认已取得服务器恢复时间。`
            }]
          }
        }
        const safeStr = payload.safeTime ? `（${payload.safeTime}）` : ''
        return {
          nextSuggestion: { step: 6, title: '第 6 幕 · 保留 05 窗口，进入调价演练', reason: '王五订单 O24052（185 元）与正常时间已记录，保留 05 窗口切入下一幕。' },
          steps: [
            {
              type: 'message',
              channel: 'kefu',
              roleId: 'kefu',
              delayMs: 900,
              typingMs: 950,
              sound: 'msg-ping',
              body: '王五那单 O24052（185 元，现在一共 5 单 8 明细、库存 148）已经付款了，客户正在催着确认发货呢！'
            },
            {
              type: 'message',
              channel: peer,
              roleId: peer,
              delayMs: 1700,
              typingMs: 1100,
              sound: 'msg-ping',
              body: peer === 'tang'
                ? `先记牢刚才服务器返回的那一秒${safeStr}！千万别关掉 05 这个结果窗口，一会儿要用的时间必须以本机这次结果为准。`
                : `把刚才查出的服务器恢复时间${safeStr}记下来，保留 05 这个结果窗口别关，后面核对要用。`
            }
          ]
        }
      }
    },

    // 规则 9：误改价事故（06）→ 三阶段沉浸式事故（短暂安静 → 群提示音 + 任务栏 IM 闪烁 → 小林→唐悦→许岚自然间隔与输入态，无大红框、不剧透时间点恢复）
    {
      id: 'ag13-r09-incident-immersive',
      event: EVENTS.INCIDENT_PRICE_TAMPERED,
      priority: 20,
      requiresTeacherTrigger: (payload, ctx) => !!ctx.requireTeacherForIncident,
      triggerLabel: '触发误改价群聊事故',
      triggerDescription: '展示三阶段沉浸式客服报障与主管响应（无大红框、不剧透恢复方案）',
      build: (payload, ctx) => {
        const peer = getPeerId(ctx.state)
        const heroName = getHeroName(ctx.state)
        return {
          nextSuggestion: { step: 7, title: '第 7 幕 · 保留事故现场与另库恢复', reason: '原库商品价格已异常变为 1 元，保留原库现场并研究恢复方案。' },
          steps: [
            // 阶段 1：短暂安静（1500ms）+ 办公室切入紧张氛围（无夸张红闪、无弹窗）
            {
              type: 'mood',
              stage: 'incident',
              reason: 'price-tampered',
              delayMs: 0
            },
            // 阶段 2：短暂安静后，轻促但不刺耳的群提示音 + 任务栏 IM 徽标闪烁
            {
              type: 'sound',
              sound: 'incident-ping',
              delayMs: 1500
            },
            {
              type: 'badge',
              target: 'im',
              urgent: true,
              delayMs: 100
            },
            // 阶段 3：自然间隔 + 输入态的四条连续群消息（绝不剧透“时间点恢复”）
            {
              type: 'message',
              channel: 'group',
              roleId: 'kefu',
              delayMs: 600,
              typingMs: 850,
              urgent: true,
              toastTitle: '研发一组 · 客服小林',
              body: '等一下！！！'
            },
            {
              type: 'message',
              channel: 'group',
              roleId: 'kefu',
              delayMs: 1100,
              typingMs: 1150,
              sound: 'msg-ping',
              urgent: true,
              toastTitle: '研发一组 · 客服小林',
              body: '商城里的东西怎么全变成一块钱了？客服这边消息一下涌进来十几条！'
            },
            {
              type: 'message',
              channel: 'group',
              roleId: peer,
              delayMs: 1900,
              typingMs: 1200,
              sound: 'msg-ping',
              toastTitle: '研发一组 · ' + getPeerName(ctx.state),
              body: peer === 'tang'
                ? '啊？！刚才调价脚本是不是把所有商品都改掉了……先别急着覆盖原库，王五那笔 185 元的新单还在里面呢！'
                : '糟了，四样商品价格全被改成了 1 元……千万别直接动原库，刚才王五那笔 185 元的订单还得保住！'
            },
            {
              type: 'message',
              channel: 'group',
              roleId: 'xu',
              delayMs: 2200,
              typingMs: 1300,
              sound: 'msg-ping',
              toastTitle: '研发一组 · 许岚',
              body: `先暂停接单，客户这边我来安抚，老周去跟合作社核价。${heroName}，你马上查一下数据库——原库现场原样留着给苏瑾复查，我们另外想办法把原价和王五的订单都保住。`
            }
          ]
        }
      }
    },

    // 规则 10：时间点恢复 _Time 完成 → 许岚灵魂追问（“订单数量一样，能不能说明两个数据库数据完全一样？”）；异常时质疑
    {
      id: 'ag13-r10-restore-time-xu-question',
      event: EVENTS.RESTORE_TIME,
      priority: 10,
      eventKey: payload => isPayloadStandard('time', payload) ? 'ag13-r10-time-standard' : `ag13-r10-anomaly::${Date.now()}`,
      build: payload => {
        const ok = isPayloadStandard('time', payload)
        if (!ok) {
          return {
            steps: [{
              type: 'message',
              channel: 'su',
              roleId: 'su',
              delayMs: 800,
              typingMs: 950,
              sound: 'msg-ping',
              body: `先停一下！_Time 副本核对未通过（${formatMismatchReason('time', payload)}）。请检查是否按本机 05 正常时间做 STOPAT，且接全了完整、差异和两段事务日志！`
            }]
          }
        }
        return {
          steps: [{
            type: 'message',
            channel: 'xu',
            roleId: 'xu',
            delayMs: 1100,
            typingMs: 1150,
            sound: 'msg-ping',
            body: '_Time 副本已经联机了。我先问全班一个关键问题：原库和 _Time 现在都是 5 笔订单——订单数量一样，能不能说明两个数据库的数据完全一样？请跑 07 四库对比把商品单价和库存亮出来！'
          }]
        }
      }
    },

    // 规则 11：四库验收通过（07）→ 苏瑾确认 + 小林私聊要导出顾客表引出权限演示（异常时坚决质疑！）
    {
      id: 'ag13-r11-compare-four-db-pass',
      event: EVENTS.COMPARE_FOUR_DB,
      priority: 10,
      eventKey: payload => isPayloadStandard('compare4', payload) ? 'ag13-r11-four-pass' : `ag13-r11-anomaly::${Date.now()}`,
      build: (payload, ctx) => {
        const ok = isPayloadStandard('compare4', payload)
        if (!ok) {
          return {
            steps: [
              {
                type: 'message',
                channel: 'su',
                roleId: 'su',
                delayMs: 700,
                typingMs: 950,
                sound: 'msg-ping',
                body: `四库验收不通过！检测到数据异常：${formatMismatchReason('compare4', payload)}。标准要求 _Full(3/4/155)、_Diff(4/6/152)、_Time(5/8/148 且售价 59/39/88/68)，请复核后再交验！`
              }
            ]
          }
        }
        return {
          mood: 'recovered',
          nextSuggestion: { step: 8, title: '第 8 幕 · 最小权限与回收验证', reason: '四库验收已通过，客服小林私聊请求导出整张顾客表，引出权限隔离演示。' },
          steps: [
            {
              type: 'message',
              channel: 'su',
              roleId: 'su',
              delayMs: 900,
              typingMs: 950,
              sound: 'msg-ping',
              body: `四库对比核实通过（${envLabel(ctx.env)}）：原库保留 1 元事故现场，_Full(3/4/155)、_Diff(4/6/152)、_Time(5/8/148) 且四种商品原价 59/39/88/68 与王五 O24052（185 元）全部对上。这份证据我先收进交接单。`
            },
            {
              type: 'message',
              channel: 'kefu',
              roleId: 'kefu',
              delayMs: 2600,
              typingMs: 1150,
              sound: 'msg-ping',
              body: '太好了，价格和订单都保住了！对了，我一会儿要帮李四和王五逐个核对配送，你把顾客表整个导出来发给我吧，我以后查订单方便一点。'
            }
          ]
        }
      }
    },

    // 规则 12：权限回收验证（08）→ 苏瑾发起交接（异常时质疑复核）
    {
      id: 'ag13-r12-security-revoke-su-handoff',
      event: EVENTS.SECURITY_REVOKE_VERIFIED,
      priority: 10,
      eventKey: payload => isPayloadStandard('security', payload) ? 'ag13-r12-security-pass' : `ag13-r12-anomaly::${Date.now()}`,
      build: (payload, ctx) => {
        const ok = isPayloadStandard('security', payload)
        if (!ok) {
          return {
            steps: [{
              type: 'message',
              channel: 'su',
              roleId: 'su',
              delayMs: 700,
              typingMs: 900,
              sound: 'msg-ping',
              body: `权限验证还没过关（${formatMismatchReason('security', payload)}）。我必须亲眼看到六项测试 0/229/229/0/229/229 完整结果以及 REVERT 回到 dbo，请复核后再交接。`
            }]
          }
        }
        return {
          nextSuggestion: { step: 9, title: '第 9 幕 · 值班交接与下班', reason: '权限最小化与回收已验收，苏瑾发起正式值班交接。' },
          steps: [{
            type: 'message',
            channel: 'su',
            roleId: 'su',
            delayMs: 1100,
            typingMs: 1100,
            sound: 'msg-ping',
            body: `六项权限核对（0/229/229/0/229/229）和 REVERT 回 dbo 我都记下了（${envLabel(ctx.env)}）。现在轮到我照着手册接班——请把本轮验证证据、可承诺边界和物流核实责任方写进交接回信发我。`
          }]
        }
      }
    },

    // 规则 13：交接通过 → 切换傍晚下班氛围，并由教师控制触发陆工最后电话
    {
      id: 'ag13-r13-handoff-lu-phone',
      event: EVENTS.HANDOFF_ACCEPTED,
      priority: 15,
      requiresTeacherTrigger: true,
      triggerLabel: '拨通 / 接听陆工最后电话',
      triggerDescription: '交接已完成，由教师决定何时进入下班前的陆工通话环节',
      build: (payload, ctx) => ({
        mood: 'dusk',
        steps: [
          {
            type: 'sound',
            sound: 'phone-ring',
            delayMs: 0
          },
          {
            type: 'toast',
            kind: 'phone',
            id: 'lu',
            title: '陆工 · 通话已就绪',
            text: payload.partial
              ? '已记录待办交接，可按本轮实际情况向陆工如实汇报。'
              : '蓝文件夹已合上，可以拨通陆工的电话收课了。',
            delayMs: 200
          }
        ]
      })
    }
  ]
}

// ============================================================================
// 开场预测（许岚邮件三选项 + 唐悦三分支回应 + 预测回顾与实证对比卡）
// ============================================================================
const PREDICTION_OPTIONS = Object.freeze([
  {
    value: '都能找回',
    short: '都能找回',
    hint: '认为昨晚的备份能够覆盖今天的新订单',
    tangReply: '这么有信心呀？先记下来，答案咱们现在不揭晓——一会儿亲手做一次完整还原，看看昨晚那份备份里到底装没装进今天的新单。',
    chenReply: '我第一反应也差点这么想。先记下全班判断，一会儿咱们用完整还原直接验证。',
    reviewNote: '课前全班倾向“都能找回”，而本轮实测证明：单靠昨晚的完整备份（_Full）只能回到 3 单/155 库存，无法自动找回今天的新单；必须结合差异备份与事务日志才能完整追回。'
  },
  {
    value: '只能回到昨晚',
    short: '只能回到昨晚',
    hint: '认为备份就像昨晚拍的快照，今天的新单不在里面',
    tangReply: '我也倾向这么想——备份就像昨晚拍的照片。先不公布答案，可要是今天的新单真丢了合作社肯定不答应，咱们一会儿实验看看有没有办法追回来。',
    chenReply: '听起来很有道理，备份确实只记录了拍快照那一刻的数据。先留着这个判断，一会儿用实验看看怎么保住今天的新单。',
    reviewNote: '课前全班判断“只能回到昨晚”，完整备份还原（_Full，3 单/155 库存）印证了这一半事实；但更关键的是，我们进一步用差异备份（_Diff）和事务日志时间点恢复（_Time）把今天的李四、王五新单都追回来了！'
  },
  {
    value: '还得看其他记录',
    short: '还得看其他记录',
    hint: '认为光靠昨晚的完整备份不够，需要配合后续变化记录',
    tangReply: '思路很稳！光靠昨晚那份备份确实悬，但到底要看哪类记录、怎么按顺序接上去，咱们先保密，一会儿用数据库实验亲手验证。',
    chenReply: '直觉很准。先记下全班这个判断不剧透，一会儿咱们一层层查证后续记录，亲眼看看能不能把今天的新单接回来。',
    reviewNote: '课前全班敏锐地判断“还得看其他记录”！本轮实验完整验证了这套组合：完整基线（_Full）定底账、差异备份（_Diff）追回李四 O24051、连续事务日志（_Time）精准避开 1 元事故并保住王五 O24052。'
  }
])

function getPredictionOption(value) {
  return PREDICTION_OPTIONS.find(o => o.value === value) || null
}

/**
 * 处理教师在许岚开场邮件中点击预测选项。
 * 明确选中态 + 确认反馈 + 唐悦针对性三分支回应 + 持久化到 S.prediction + 暂不公布答案。
 */
function selectPrediction(state, optionValue, hooks = {}) {
  const opt = getPredictionOption(optionValue)
  if (!state || !opt) return null
  const changed = state.prediction !== opt.value
  state.prediction = opt.value
  state.predictionAt = g.X24 ? g.X24.clock() : new Date().toISOString().slice(0, 19).replace('T', ' ')

  const peer = getPeerId(state)
  const replyText = peer === 'tang' ? opt.tangReply : opt.chenReply
  const feedback = {
    selected: opt.value,
    changed,
    confirmation: `已记录全班课前判断：「${opt.value}」（答案暂不公布，将在恢复实验完成后自动对照验证）`,
    peerId: peer,
    peerName: getPeerName(state),
    peerReply: replyText
  }

  if (changed && typeof hooks.onPeerReply === 'function') {
    hooks.onPeerReply({
      channel: peer,
      roleId: peer,
      body: replyText,
      origin: '课前预测互动'
    })
  }
  return feedback
}

function renderPredictionWidget(state) {
  const cur = state?.prediction || ''
  const opt = getPredictionOption(cur)
  const peerName = getPeerName(state)
  return `<div class="predict ag13-predict" data-selected="${escHtml(cur)}">
    <div class="predict-head"><b>课前预测 · 先听听全班的判断：如果只有昨晚的备份，今天的新单呢？</b></div>
    <div class="suggestions" role="group" aria-label="课前预测选项">
      ${PREDICTION_OPTIONS.map(o => {
        const isSel = cur === o.value
        return `<button type="button" data-act="predict" data-v="${escHtml(o.value)}" class="predict-opt ${isSel ? 'selected' : ''}" aria-pressed="${isSel ? 'true' : 'false'}">${isSel ? '✓ ' : ''}${escHtml(o.short)}</button>`
      }).join('')}
    </div>
    ${opt ? `<div class="predict-confirm" role="status">
      <div class="predict-badge">已锁定本班课前判断：<strong>${escHtml(opt.value)}</strong>　<span>（暂不公布答案，稍后用实测结果揭晓）</span></div>
      <div class="predict-peer"><b>${escHtml(peerName)}：</b>“${escHtml(getPeerId(state) === 'tang' ? opt.tangReply : opt.chenReply)}”</div>
    </div>` : '<div class="predict-hint">请选择一个全班共识选项，结果将自动保存在本轮记录中并在恢复实验后对照回顾。</div>'}
  </div>`
}

/**
 * 恢复实验完成后生成“预测回顾与实证对比卡”数据对象。
 */
function buildPredictionReviewCard(state, runtime) {
  if (!state) return null
  const receipt = id => g.Proof24 ? g.Proof24.receipt(state, id) : (state.book?.[id] || null)
  const r03 = receipt('03')
  const r04 = receipt('04')
  const r07 = receipt('07')
  const ready = !!(r04 || r07)
  if (!ready) return null

  const opt = getPredictionOption(state.prediction)
  const isReal = state.path !== 'C' && !!runtime?.sqlReady
  const envTag = isReal ? 'SQL Server 实测 · 教师机' : '教学模拟推演'

  const rows = [
    {
      db: '_Full（仅完整备份）',
      verified: !!r03 || !!r04 || !!r07,
      metrics: '3 单 / 4 明细 / 库存 155',
      finding: '只回到昨晚基线，不含今天李四、王五的新单'
    },
    {
      db: '_Diff（完整 + 差异）',
      verified: !!r04 || !!r07,
      metrics: '4 单 / 6 明细 / 库存 152',
      finding: '找回李四 O24051（206 元），但覆盖不到差异之后的王五新单'
    },
    {
      db: '_Time（完整 + 差异 + 事务日志）',
      verified: !!r07,
      metrics: r07 ? '5 单 / 8 明细 / 库存 148 · 原价 59/39/88/68' : '待完成第 7 幕时间点恢复与四库对比',
      finding: r07 ? '精准回到 05 正常时刻：既找回原价，又保住王五 O24052（185 元）' : '完成 07 四库对比后补齐最终实证'
    }
  ]

  return {
    ready: true,
    complete: !!r07,
    envTag,
    prediction: state.prediction || '课前未作答',
    conclusion: opt
      ? opt.reviewNote
      : '课前未记录预测选项。本轮实证清晰展示了完整备份、差异备份与事务日志时间点恢复三层防线的边界。',
    rows
  }
}

function renderPredictionReviewCard(state, runtime) {
  const card = buildPredictionReviewCard(state, runtime)
  if (!card) return ''
  return `<section class="ag13-review-card" aria-label="预测回顾与实证对比卡">
    <header><strong>预测回顾与实证对比卡</strong><span class="review-env">${escHtml(card.envTag)}</span></header>
    <div class="review-choice">课前全班判断：<b>${escHtml(card.prediction)}</b></div>
    <table class="review-table">
      <thead><tr><th>恢复副本</th><th>本轮实证指标</th><th>验证结论</th></tr></thead>
      <tbody>${card.rows.map(r => `<tr class="${r.verified ? 'verified' : 'pending'}">
        <td>${escHtml(r.db)}</td><td>${escHtml(r.metrics)}</td><td>${escHtml(r.finding)}</td>
      </tr>`).join('')}</tbody>
    </table>
    <p class="review-summary">${escHtml(card.conclusion)}</p>
  </section>`
}

// ============================================================================
// 陆工动态电话对白生成器（仅在最终电话出现，严格诚实反映本轮真实状态）
// ============================================================================
function buildLuPhoneScript(state, runtime) {
  const hero = getHeroId(state)
  const heroName = getHeroName(state)
  const isSim = !state || state.path === 'C'
  const isReal = !isSim && !!runtime?.sqlReady

  const hasReceipt = id => {
    if (!state) return false
    if (g.Proof24 && typeof g.Proof24.receipt === 'function') return !!g.Proof24.receipt(state, id)
    return !!state.book?.[id]
  }

  const checks = [
    { id: '03', label: '两库对比(_Full)' },
    { id: '04', label: '三库对比(_Diff)' },
    { id: '07', label: '四库时间点恢复(_Time)' },
    { id: '08', label: '权限最小化与回收' }
  ]
  const missing = checks.filter(c => !hasReceipt(c.id)).map(c => c.label)
  const allVerified = missing.length === 0 && !state?.reviewDue
  const fullySigned = !!(state?.signed && !state.signed.partial) && allVerified

  // 情况 1：真实 SQL 实测 + 全部验收通过 + 正式签收
  if (isReal && fullySigned) {
    return {
      variant: 'real-verified-pass',
      honestyTag: 'SQL Server 实测 · 全部验收通过',
      isSimulation: false,
      allVerified: true,
      missing: [],
      lines: [
        { speaker: 'lu', name: '陆工', text: '数据库怎么了？', cue: 'luCall', subtitleOnly: false },
        {
          speaker: hero,
          name: heroName,
          text: '没事，陆工。今天实机演练把完整、差异、时间点恢复和权限回收都跑通了，四库证据全对上，岚姐和苏师姐刚签完交接。想问问您回来喝什么咖啡？',
          cue: '',
          subtitleOnly: true
        },
        {
          speaker: 'lu',
          name: '陆工',
          text: '……保温杯里还有。实机库都核对清楚就行，物流分车记得让老周跟仓库核实签收单。辛苦了，早点下班。',
          cue: 'luCup',
          subtitleOnly: false
        }
      ]
    }
  }

  // 情况 2：教学模拟（路径 C）+ 全部推演步骤完成（绝不编造“真实 SQL 恢复成功”！）
  if (isSim && allVerified && (fullySigned || !!state?.signed)) {
    return {
      variant: 'simulation-complete',
      honestyTag: '教学模拟 · 全流程推演完成（实机待复核）',
      isSimulation: true,
      allVerified: true,
      missing: [],
      lines: [
        { speaker: 'lu', name: '陆工', text: '数据库怎么了？', cue: 'luCall', subtitleOnly: false },
        {
          speaker: hero,
          name: heroName,
          text: '没事，陆工。今天我们先在教学模拟环境里把备份、时间点恢复和权限回收全流程推演完了，也把实机复核清单写进了交接单。想问问您回来喝什么咖啡？',
          cue: '',
          subtitleOnly: true
        },
        {
          speaker: 'lu',
          name: '陆工',
          text: '……保温杯里还有。推演跑顺了是好事，不过模拟归模拟，真正上实机库前还得照手册亲手验一遍。今天先下班吧。',
          cue: '',
          subtitleOnly: true
        }
      ]
    }
  }

  // 情况 3：部分完成 / 存在未验项 / 待复核 / 实连断开未核实
  const reasonParts = []
  if (isSim) reasonParts.push('本轮为教学模拟')
  else if (!isReal) reasonParts.push('本机 SQL 实例尚未实连确认')
  if (missing.length) reasonParts.push('尚缺 ' + missing.join('、'))
  if (state?.reviewDue) reasonParts.push('存在待复查异常')
  if (!state?.signed && !state?.deferred) reasonParts.push('交接回信尚未正式签收')
  const reasonSummary = reasonParts.length ? reasonParts.join('；') : '仍有待复查项'

  return {
    variant: 'partial-or-pending',
    honestyTag: (isSim ? '教学模拟 · ' : '实机环境 · ') + '部分完成 / 待复核',
    isSimulation: isSim,
    allVerified: false,
    missing,
    lines: [
      { speaker: 'lu', name: '陆工', text: '数据库怎么了？', cue: 'luCall', subtitleOnly: false },
      {
        speaker: hero,
        name: heroName,
        text: `陆工，今天值班还有几项没完全验完（${reasonSummary}），我们没敢硬签，已经如实写进交接待办单里了。`,
        cue: '',
        subtitleOnly: true
      },
      {
        speaker: 'lu',
        name: '陆工',
        text: '……保温杯里还有。没验完就老实记待办、不瞎报平安，这才叫靠谱。把原库现场和手册留好，回头咱们把缺项逐一补测。',
        cue: '',
        subtitleOnly: true
      }
    ]
  }
}

// ============================================================================
// 一键装配到 Events24（支持自定义 hooks 或自动桥接 SFX24 / OfficeMood24）
// ============================================================================
const RULES = createRules()

function install(bus = g.Events24, customHooks = {}) {
  if (!bus || typeof bus.registerAll !== 'function') {
    throw new Error('StoryAG13.install requires Events24 bus')
  }
  const defaultAudioMoodHooks = {
    onSound: (soundKey, opts) => {
      const sfx = g.SFX24
      if (!sfx) return
      if (soundKey === 'msg-ping') sfx.playMsgPing?.(opts)
      else if (soundKey === 'incident-ping') sfx.playIncidentPing?.(opts)
      else if (soundKey === 'phone-ring') sfx.playPhoneRing?.(opts)
      else if (soundKey === 'glass-door') sfx.playGlassDoor?.(opts)
    },
    onMood: (stage, opts) => {
      const mood = g.OfficeMood24
      if (mood && typeof mood.applyMood === 'function') {
        mood.applyMood(stage, null, null, opts)
      }
    }
  }
  const storyHooks = g.Story24 && typeof g.Story24.createEventHooks === 'function'
    ? g.Story24.createEventHooks()
    : {}
  bus.setHooks({ ...defaultAudioMoodHooks, ...storyHooks, ...customHooks })
  bus.registerAll(RULES)
  return RULES.map(r => r.id)
}

g.StoryAG13 = {
  version: '1.0.0',
  STANDARD,
  EVENTS,
  BUSINESS_EVENT_LIST,
  RULES,
  PREDICTION_OPTIONS,
  install,
  classifyOperation,
  verifyMetrics,
  selectPrediction,
  renderPredictionWidget,
  buildPredictionReviewCard,
  renderPredictionReviewCard,
  buildLuPhoneScript
}
})(globalThis)
