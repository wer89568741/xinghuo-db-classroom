// AG13 P0 · 08 教师权限管理六步预测与验证交互模块（仅教师端可用，绝不向学生暴露 08/99 脚本）
// 全局命名空间：window.PermStepper24
;(function(g){
'use strict'

const STORY_INTRO = Object.freeze({
  speaker: '小林（客服）',
  avatarText: '林',
  chatText: '“你把顾客表导出来发给我吧，我以后查订单方便一点。”',
  discussionLabel: '教师课堂讨论引导',
  discussionQuestion: '客服为了查询配送信息，需要获得所有顾客的完整资料吗？',
  talkingPoints: [
    '业务真实需求：客服只需查订单 O24051 的配送状态、城市与脱敏电话，不需要整张 Customer 表。',
    '最小权限原则（Least Privilege）：按岗位最小必需范围建角色（kefu_role），只授脱敏视图 SELECT，不给底表和写权限。',
    '安全执行规范：实库演示整份运行 08 经审核脚本，所有 EXECUTE AS USER 均在同一连接内成对 REVERT，绝不拆分成无 REVERT 的孤立连接。'
  ]
})

const STEPS = Object.freeze([
  {
    index: 1,
    shortTitle: '1. 客服查脱敏视图',
    actor: 'xn_kefu',
    actorRole: 'kefu_role',
    actorKind: 'kefu',
    opName: '查配送视图',
    target: 'dbo.vw_DeliveryLookup (SELECT)',
    expected: 'allow',
    expectedCode: 0,
    sqlPreview:
`EXECUTE AS USER = N'xn_kefu';
SELECT USER_NAME() AS 执行身份, 订单号, 状态, 城市, 脱敏电话
FROM dbo.vw_DeliveryLookup;
REVERT;`,
    simColumns: ['执行身份', '订单号', '状态', '城市', '脱敏电话'],
    simRows: [['xn_kefu', 'O24051', '待发货', '株洲市', '000****0002']],
    simFeedback: '允许：仅返回脱敏配送字段',
    principle: '通过角色 kefu_role 仅授予脱敏视图 dbo.vw_DeliveryLookup 的 SELECT 权限。借助同架构所有权链，客服无需底表权限即可查到配送必需字段，且手机号自动脱敏为 000****0002。'
  },
  {
    index: 2,
    shortTitle: '2. 客服查顾客底表',
    actor: 'xn_kefu',
    actorRole: 'kefu_role',
    actorKind: 'kefu',
    opName: '查顾客表',
    target: 'dbo.Customer (SELECT)',
    expected: 'deny',
    expectedCode: 229,
    sqlPreview:
`EXECUTE AS USER = N'xn_kefu';
SELECT TOP (1) * FROM dbo.Customer;
REVERT;`,
    simFeedback: '拒绝了对对象 Customer 的 SELECT 权限（错误 229，模拟）。',
    principle: '视图权限不会外溢到底表。即使客服能查配送视图，也无法直接查询或导出完整 dbo.Customer 表，从数据库层直接堵住“导全表发私聊”的越权泄露风险。'
  },
  {
    index: 3,
    shortTitle: '3. 客服试改订单',
    actor: 'xn_kefu',
    actorRole: 'kefu_role',
    actorKind: 'kefu',
    opName: '试改订单',
    target: 'dbo.Orders (UPDATE)',
    expected: 'deny',
    expectedCode: 229,
    sqlPreview:
`EXECUTE AS USER = N'xn_kefu';
BEGIN TRANSACTION;
  UPDATE dbo.Orders SET Status = N'测试修改' WHERE OrderID = 'O24051';
ROLLBACK TRANSACTION;
REVERT;`,
    simFeedback: '拒绝了对对象 Orders 的 UPDATE 权限（错误 229，模拟）。',
    principle: '查询岗位只给只读视图权限，绝不授予 UPDATE/DELETE 等写权限，防止客服误改或越权篡改订单状态（08 脚本中另用必回滚事务做双保险）。'
  },
  {
    index: 4,
    shortTitle: '4. 对账读顾客表',
    actor: 'xn_audit',
    actorRole: 'db_datareader',
    actorKind: 'audit',
    opName: '查顾客表',
    target: 'dbo.Customer (SELECT)',
    expected: 'allow',
    expectedCode: 0,
    sqlPreview:
`EXECUTE AS USER = N'xn_audit';
SELECT USER_NAME() AS 执行身份, CustomerID, Name, Phone, City
FROM dbo.Customer ORDER BY CustomerID;
REVERT;`,
    simColumns: ['执行身份', 'CustomerID', 'Name', 'Phone', 'City'],
    simRows: [
      ['xn_audit', 'C1', '张三', '00000000001', '长沙市'],
      ['xn_audit', 'C2', '李四', '00000000002', '株洲市'],
      ['xn_audit', 'C3', '王五', '00000000003', '湘潭市']
    ],
    simFeedback: '允许：db_datareader 可读全表',
    principle: '与客服角色形成对照：对账/审计用户 xn_audit 加入 db_datareader 后拥有库内全表只读权限。最小权限不是“一刀切全禁”，而是按岗位职责精确划定边界。'
  },
  {
    index: 5,
    shortTitle: '5. 对账试删明细',
    actor: 'xn_audit',
    actorRole: 'db_datareader',
    actorKind: 'audit',
    opName: '试删明细',
    target: 'dbo.OrderItem (DELETE)',
    expected: 'deny',
    expectedCode: 229,
    sqlPreview:
`EXECUTE AS USER = N'xn_audit';
BEGIN TRANSACTION;
  DELETE FROM dbo.OrderItem WHERE OrderID = 'O24051';
ROLLBACK TRANSACTION;
REVERT;`,
    simFeedback: '拒绝了对对象 OrderItem 的 DELETE 权限（错误 229，模拟）。',
    principle: '即便是较宽的只读角色 db_datareader，也严格禁止任何写入与删除操作。对账人员可以完整核对业务数据，但绝不能误删或篡改订单明细。'
  },
  {
    index: 6,
    shortTitle: '6. 回收复查与 REVERT',
    actor: 'xn_kefu → dbo',
    actorRole: 'REVOKE + REVERT',
    actorKind: 'kefu',
    opName: '回收后查配送视图',
    target: 'REVOKE SELECT → dbo.vw_DeliveryLookup',
    expected: 'deny',
    expectedCode: 229,
    sqlPreview:
`REVOKE SELECT ON dbo.vw_DeliveryLookup FROM [kefu_role];
EXECUTE AS USER = N'xn_kefu';
SELECT TOP (1) * FROM dbo.vw_DeliveryLookup;
REVERT; -- 确认恢复 dbo，未结事务=0，回收后授权数=0`,
    simFeedback: '拒绝了对对象 vw_DeliveryLookup 的 SELECT 权限（错误 229，模拟）。',
    simRevert: {
      原身份: 'dbo',
      还原后身份: 'dbo',
      未结事务: 0,
      客服成员: 1,
      对账成员: 1,
      回收后授权数: 0
    },
    principle: '权限生命周期包含“按需授予”与“及时回收（REVOKE）”。回收后同一身份 xn_kefu 立即失去视图查询权（报错 229）；同时验证同连接 REVERT 已恢复 dbo、未结事务为 0、回收后授权数为 0，无任何安全残留。'
  }
])

function esc(s){
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]))
}

function isAllowed(state, opts){
  if(opts?.student === true || opts?.isTeacher === false) return false
  const S = state || g.UI24?.S
  if(S?.path === 'A') return false
  try{
    const qs = new URLSearchParams(g.location?.search || '')
    if(qs.get('role') === 'student' || qs.get('mode') === 'student') return false
  }catch{}
  return true
}

function resultSetToObjects(rs){
  if(!rs || !Array.isArray(rs.columns) || !Array.isArray(rs.rows)) return []
  return rs.rows.map(row => {
    const obj = {}
    rs.columns.forEach((col, i) => { obj[col] = row[i] })
    return obj
  })
}

function findResultSet(sets, columnName){
  if(!Array.isArray(sets)) return null
  return sets.find(rs => Array.isArray(rs?.columns) && rs.columns.includes(columnName)) || null
}

/**
 * 从 08 经审核脚本完整执行的返回结果中提取六步分段验证数据。
 * 绝不拆分成无 REVERT 的独立连接执行！
 */
function extractVerified(result){
  if(!result || result.error || !Array.isArray(result.results) || !result.results.length){
    return null
  }
  const sets = result.results
  const deliverySet = findResultSet(sets, '脱敏电话')
  const auditSet = findResultSet(sets, 'Phone')
  const logSet = findResultSet(sets, '原始反馈')
  const endSet = findResultSet(sets, '还原后身份')
  if(!logSet) return null

  const logRows = resultSetToObjects(logSet)
  if(logRows.length < 6) return null

  const byStep = {}
  for(const row of logRows){
    const idx = Number(row['序号'])
    if(idx >= 1 && idx <= 6){
      const code = Number(row['消息编号'])
      byStep[idx] = {
        index: idx,
        actor: String(row['执行身份'] ?? ''),
        opName: String(row['操作'] ?? ''),
        code: Number.isFinite(code) ? code : -1,
        allowed: code === 0,
        feedback: String(row['原始反馈'] ?? ''),
        table: idx === 1 ? deliverySet : idx === 4 ? auditSet : null
      }
    }
  }
  if(Object.keys(byStep).length < 6) return null

  const endRows = resultSetToObjects(endSet)
  const revertSummary = endRows[0] || null
  const isSim = !!(result.sim || String(result.from || '').includes('教学模拟'))

  return {
    valid: true,
    isSim,
    from: result.from || (isSim ? '教学模拟' : 'SQL Server · 教师机'),
    steps: byStep,
    revertSummary
  }
}

function renderMiniTable(columns, rows){
  if(!columns?.length) return ''
  return `<table class="perm-mini-table">
    <thead><tr>${columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${(rows || []).map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>`
}

function renderRevertTable(summary){
  if(!summary) return ''
  const cols = ['原身份', '还原后身份', '未结事务', '客服成员', '对账成员', '回收后授权数']
  const vals = cols.map(k => summary[k] ?? '')
  return `<div class="perm-revert-box">
    <div class="perm-revert-title">同连接 REVERT 与权限回收核验</div>
    ${renderMiniTable(cols, [vals])}
  </div>`
}

function createController(initialOpts){
  let container = null
  let ctx = { ...(initialOpts || {}) }
  let stepIndex = 0 // 0 = 剧情起头, 1..6 = 六步验证
  let predictions = {} // { [1..6]: 'allow' | 'deny' }
  let revealed = {}    // { [1..6]: true }

  function getModeInfo(){
    const S = ctx.state || g.UI24?.S
    const isSimEnv = (S?.path || 'C') === 'C'
    const result08 = resolveResult08()
    const verified = extractVerified(result08)
    return { isSimEnv, verified }
  }

  function resolveResult08(){
    if(ctx.result08) return ctx.result08
    const tabs = (ctx.state || g.UI24?.S)?.sql?.tabs
    if(Array.isArray(tabs)){
      const t08 = tabs.find(t => t.script === '08' && t.result && !t.result.error)
      if(t08) return t08.result
    }
    return null
  }

  function getStepOutcome(step, modeInfo){
    if(modeInfo.verified?.steps?.[step.index]){
      const v = modeInfo.verified.steps[step.index]
      return {
        ready: true,
        source: modeInfo.verified.isSim ? '教学模拟（已执行 08）' : 'SQL Server 实库已验证分段结果',
        allowed: v.allowed,
        code: v.code,
        feedback: v.feedback,
        columns: v.table?.columns || null,
        rows: v.table?.rows || null,
        revert: step.index === 6 ? modeInfo.verified.revertSummary : null
      }
    }
    if(modeInfo.isSimEnv){
      return {
        ready: true,
        source: '教学模拟演示结果',
        allowed: step.expected === 'allow',
        code: step.expectedCode,
        feedback: step.simFeedback,
        columns: step.simColumns || null,
        rows: step.simRows || null,
        revert: step.index === 6 ? step.simRevert : null
      }
    }
    return {
      ready: false,
      source: '等待整份执行 08 实库脚本',
      allowed: null,
      code: null,
      feedback: '',
      columns: null,
      rows: null,
      revert: null
    }
  }

  function renderHtml(){
    if(!isAllowed(ctx.state, ctx)){
      return ''
    }
    const modeInfo = getModeInfo()
    const modeKey = modeInfo.isSimEnv
      ? 'sim'
      : modeInfo.verified ? 'live-ready' : 'live-wait'
    const modeText = modeInfo.isSimEnv
      ? '教学模拟 · 可直接分步揭晓'
      : modeInfo.verified
        ? '实库 08 已验证分段结果'
        : '实连模式 · 请先运行 08 完整脚本'

    const navPills = [
      `<button type="button" class="perm-step-pill ${stepIndex === 0 ? 'is-current' : ''}" data-perm-act="goto" data-perm-val="0">起头 · 情境</button>`,
      ...STEPS.map(st => {
        const isRev = !!revealed[st.index]
        const outcome = isRev ? getStepOutcome(st, modeInfo) : null
        const cls = [
          'perm-step-pill',
          stepIndex === st.index ? 'is-current' : '',
          isRev && outcome?.ready ? (outcome.allowed ? 'is-done-allow' : 'is-done-deny') : ''
        ].filter(Boolean).join(' ')
        const mark = isRev && outcome?.ready ? (outcome.allowed ? ' ✓' : ' ✕') : ''
        return `<button type="button" class="${cls}" data-perm-act="goto" data-perm-val="${st.index}">${esc(st.shortTitle)}${mark}</button>`
      })
    ].join('')

    let bodyHtml = ''
    if(stepIndex === 0){
      bodyHtml = `<section class="perm-story-card">
        <div class="perm-chat-bubble">
          <div class="perm-chat-avatar" aria-hidden="true">${esc(STORY_INTRO.avatarText)}</div>
          <div>
            <div class="perm-chat-meta">${esc(STORY_INTRO.speaker)} · 私聊消息</div>
            <div class="perm-chat-text">${esc(STORY_INTRO.chatText)}</div>
          </div>
        </div>
        <div class="perm-discussion-box">
          <div class="perm-discussion-label">${esc(STORY_INTRO.discussionLabel)}</div>
          <div class="perm-discussion-q">${esc(STORY_INTRO.discussionQuestion)}</div>
        </div>
        <ul class="perm-story-points">
          ${STORY_INTRO.talkingPoints.map(p => `<li>${esc(p)}</li>`).join('')}
        </ul>
      </section>`
    }else{
      const step = STEPS[stepIndex - 1]
      const pred = predictions[step.index] || ''
      const isRev = !!revealed[step.index]
      const outcome = getStepOutcome(step, modeInfo)

      const matchBadge = isRev && outcome.ready && pred
        ? ((pred === 'allow') === outcome.allowed
            ? '<span class="perm-match-tag">班级预测一致 ✓</span>'
            : '<span class="perm-match-tag">与预测不同 · 趁机辨析</span>')
        : ''

      const liveGateHtml = !outcome.ready
        ? `<div class="perm-live-gate">
            <span>当前为 SQL Server 实连模式：为保证同连接 REVERT 安全，请先整份执行 08 经审核脚本获取实库分段验证结果，再揭晓本步。</span>
            ${typeof ctx.onRun08 === 'function' ? '<button type="button" class="perm-reveal-btn" data-perm-act="run-08">执行 08 完整脚本 (F5)</button>' : ''}
          </div>`
        : ''

      const revealBlockHtml = isRev && outcome.ready
        ? `<div class="perm-result-box ${outcome.allowed ? 'is-allow' : 'is-deny'}">
            <div class="perm-result-banner">
              <span>${outcome.allowed ? '✓ 实际结果：允许（消息 0）' : `✕ 实际结果：拒绝（错误 ${esc(outcome.code)}）`}</span>
              <span style="font-weight:400;font-size:.86em;opacity:.85">来源：${esc(outcome.source)}</span>
              ${matchBadge}
            </div>
            <div class="perm-result-content">
              ${outcome.allowed && outcome.columns
                ? renderMiniTable(outcome.columns, outcome.rows)
                : `<div class="perm-error-msg">消息 ${esc(outcome.code)}：${esc(outcome.feedback)}</div>`}
              ${outcome.revert ? renderRevertTable(outcome.revert) : ''}
            </div>
          </div>
          <div class="perm-explain-box">
            <strong>最小权限原理解析：</strong>${esc(step.principle)}
          </div>`
        : ''

      bodyHtml = `<section class="perm-step-card">
        <div class="perm-step-head">
          <span class="perm-actor-tag ${esc(step.actorKind)}">${esc(step.actor)}</span>
          <span class="perm-step-heading">步骤 ${step.index} / 6 · ${esc(step.opName)}</span>
          <span style="margin-left:auto;font-size:.86em;color:#4f647a">${esc(step.actorRole)} · ${esc(step.target)}</span>
        </div>
        <pre class="perm-sql-box">${esc(step.sqlPreview)}</pre>
        <div class="perm-predict-bar">
          <span class="perm-predict-prompt">教师暂停 · 请全班先预测：</span>
          <button type="button" class="perm-choice-btn allow ${pred === 'allow' ? 'selected' : ''}" data-perm-act="predict" data-perm-val="allow">预测：允许 (0)</button>
          <button type="button" class="perm-choice-btn deny ${pred === 'deny' ? 'selected' : ''}" data-perm-act="predict" data-perm-val="deny">预测：拒绝 (229)</button>
          <button type="button" class="perm-reveal-btn" data-perm-act="reveal" ${!outcome.ready ? 'disabled' : ''}>${isRev ? '已揭晓' : '揭晓实际结果'}</button>
        </div>
        ${liveGateHtml}
        ${revealBlockHtml}
      </section>`
    }

    const revealedCount = Object.keys(revealed).length
    const nextLabel = stepIndex === 0
      ? '进入步骤 1 →'
      : stepIndex < 6
        ? `下一步（步骤 ${stepIndex + 1}）→`
        : '六步验证完成'

    return `<div class="perm-stepper" data-perm-root="1">
      <div class="perm-header">
        <span class="perm-title">08 权限管理 · 六步预测与验证</span>
        <span class="perm-mode-pill" data-mode="${modeKey}">${esc(modeText)}</span>
        <div class="perm-header-actions">
          ${typeof ctx.onRun08 === 'function' ? '<button type="button" class="perm-header-btn" data-perm-act="run-08" title="在 SSMS 中整份执行 08 经审核脚本">运行 08 脚本</button>' : ''}
          <button type="button" class="perm-header-btn" data-perm-act="reset" title="重置六步预测与揭晓状态">重置进度</button>
          ${typeof ctx.onClose === 'function' ? '<button type="button" class="perm-header-btn" data-perm-act="close" title="关闭分步面板，返回普通结果视图">收起面板</button>' : ''}
        </div>
      </div>
      <nav class="perm-nav" aria-label="权限验证步骤">${navPills}</nav>
      <div class="perm-body">${bodyHtml}</div>
      <div class="perm-footer">
        <button type="button" class="perm-foot-btn" data-perm-act="prev" ${stepIndex === 0 ? 'disabled' : ''}>← 上一步</button>
        <span class="perm-progress-text">已揭晓 ${revealedCount} / 6 步</span>
        <button type="button" class="perm-foot-btn primary" data-perm-act="next" ${stepIndex >= 6 ? 'disabled' : ''}>${esc(nextLabel)}</button>
      </div>
    </div>`
  }

  function paint(){
    if(!container) return
    if(!isAllowed(ctx.state, ctx)){
      container.replaceChildren()
      return
    }
    container.innerHTML = renderHtml()
  }

  function onClick(ev){
    const btn = ev.target.closest('[data-perm-act]')
    if(!btn || !container?.contains(btn) || btn.disabled) return
    ev.preventDefault()
    ev.stopPropagation()

    const act = btn.dataset.permAct
    const val = btn.dataset.permVal
    if(act === 'goto'){
      setStep(Number(val))
    }else if(act === 'prev'){
      prev()
    }else if(act === 'next'){
      next()
    }else if(act === 'predict'){
      if(stepIndex >= 1 && stepIndex <= 6) predict(stepIndex, val)
    }else if(act === 'reveal'){
      if(stepIndex >= 1 && stepIndex <= 6) reveal(stepIndex)
    }else if(act === 'reset'){
      reset()
    }else if(act === 'run-08'){
      ctx.onRun08?.()
    }else if(act === 'close'){
      ctx.onClose?.()
    }
  }

  function mount(containerEl, context){
    if(context) ctx = { ...ctx, ...context }
    if(!isAllowed(ctx.state, ctx)){
      if(containerEl) containerEl.replaceChildren()
      return false
    }
    if(container && container !== containerEl){
      container.removeEventListener('click', onClick)
    }
    container = containerEl
    if(container){
      container.addEventListener('click', onClick)
      paint()
    }
    return true
  }

  function update(context){
    if(context) ctx = { ...ctx, ...context }
    paint()
  }

  function unmount(){
    if(container){
      container.removeEventListener('click', onClick)
      container.replaceChildren()
      container = null
    }
  }

  function setStep(idx){
    const nextIdx = Math.max(0, Math.min(6, Number(idx) || 0))
    stepIndex = nextIdx
    paint()
  }

  function predict(idx, choice){
    if(idx < 1 || idx > 6) return
    if(choice !== 'allow' && choice !== 'deny') return
    predictions[idx] = choice
    paint()
  }

  function reveal(idx){
    if(idx < 1 || idx > 6) return
    const modeInfo = getModeInfo()
    const outcome = getStepOutcome(STEPS[idx - 1], modeInfo)
    if(!outcome.ready) return false
    revealed[idx] = true
    paint()
    return true
  }

  function next(){
    if(stepIndex < 6){
      stepIndex++
      paint()
    }
  }

  function prev(){
    if(stepIndex > 0){
      stepIndex--
      paint()
    }
  }

  function reset(){
    stepIndex = 0
    predictions = {}
    revealed = {}
    paint()
  }

  function getState(){
    return {
      stepIndex,
      predictions: { ...predictions },
      revealed: { ...revealed }
    }
  }

  function restore(saved){
    stepIndex=saved.stepIndex
    predictions={...saved.predictions}
    revealed={...saved.revealed}
  }
  return { mount, update, unmount, setStep, predict, reveal, next, prev, reset, getState, restore }
}

// 单例便捷接口，方便 studio.js 二波低侵入挂载
let sharedCtrl = null
let sharedOpen = false

function open(containerEl, context){
  if(!isAllowed(context?.state, context)) return false
  if(!sharedCtrl) sharedCtrl = createController(context)
  sharedOpen = true
  return sharedCtrl.mount(containerEl, context)
}

function sync(containerEl, context){
  if(!sharedOpen || !sharedCtrl) return false
  if(!isAllowed(context?.state, context)){
    close()
    return false
  }
  return sharedCtrl.mount(containerEl, context)
}

function close(){
  sharedOpen = false
  sharedCtrl?.unmount()
}

g.PermStepper24 = {
  STORY_INTRO,
  STEPS,
  isAllowed,
  extractVerified,
  createController,
  open,
  sync,
  close,
  isOpen: () => sharedOpen,
  getController: () => sharedCtrl,
  snapshot: () => sharedCtrl ? {...sharedCtrl.getState(),open:sharedOpen} : null,
  restore(saved){
    close()
    sharedCtrl=null
    if(saved){
      sharedCtrl=createController()
      sharedCtrl.restore(saved)
      sharedOpen=!!saved.open
    }
  }
}
})(globalThis)
