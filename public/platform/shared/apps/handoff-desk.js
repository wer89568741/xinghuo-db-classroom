/**
 * AG14 共享办公应用：任务交接与证据验收台（HandoffDesk）
 * - 完全由 manifest.apps.handoffDesk + manifest.fiveStepLoop 驱动，零硬编码。
 * - 严格门禁（AG14-R2）：真实展示本课已达成/缺失的证据项；缺失核心证据、仅有跳幕占位或仅有错例时
 *   真实拒绝提交并逐项解释缺失原因，绝不放水过关。
 * - 真实导出（.json / .md / .txt）：写入本轮实际操作数据、查询结果行、错误复现与修正轨迹、
 *   业务影响解释与核验结论，绝不输出空模板占位。
 */

import {
  esc,
  resolveCast,
  interpolate,
  hasSensitiveData,
  formatExecCategory,
  nowTimeLabel,
  nowIsoStamp,
  downloadTextFile,
  isVerifiedEvidenceEntry,
  summarizeEvidenceEntry,
} from './shared-utils.js';

function compactResultSnapshot(result) {
  if (!result || typeof result !== 'object') return null;
  const snap = {};
  if (result.sql) snap.sql = String(result.sql).slice(0, 400);
  if (result.action) snap.action = result.action;
  if (result.executionLabel) snap.executionLabel = result.executionLabel;
  if (result.businessMessage) snap.businessMessage = result.businessMessage;
  if (Array.isArray(result.results) && result.results.length) {
    snap.resultSets = result.results.slice(0, 3).map((rs) => ({
      columns: Array.isArray(rs?.columns) ? rs.columns : [],
      rowCount: Array.isArray(rs?.rows) ? rs.rows.length : 0,
      rows: Array.isArray(rs?.rows) ? rs.rows.slice(0, 12) : [],
    }));
  } else if (result.outputs && typeof result.outputs === 'object') {
    snap.outputs = result.outputs;
  }
  if (Array.isArray(result.errors) && result.errors.length) {
    snap.errors = result.errors.slice(0, 4).map((e) => ({
      code: e?.code || 'ERR',
      message: e?.message || String(e),
    }));
  }
  return snap;
}

export function createHandoffDesk(ctx = {}) {
  const {
    manifest = {},
    runtime = null,
    bus = null,
    getHeroId = () => manifest?.cast?.heroes?.[0]?.id || '',
    getRunMode = () => manifest?.lab?.executionCategory || 'teaching-simulation',
    getEvidenceMap = () => ({}),
    onRecordEvidence = null,
    onToast = null,
    customFields = null,
  } = ctx;

  const ac = new AbortController();
  let destroyed = false;
  let bodyEl = null;

  const hoCfg = manifest?.apps?.handoffDesk || {};
  const loopCfg = manifest?.fiveStepLoop || {};
  const checklist = Array.isArray(hoCfg.checklist) ? hoCfg.checklist : [];
  const impactCfg = loopCfg.businessImpact || null;
  const deliverableCfg = loopCfg.deliverable || null;

  const extraFormFields = Array.isArray(customFields)
    ? customFields
    : (Array.isArray(hoCfg.fields) ? hoCfg.fields : []);

  const state = {
    impactChoice: '',
    impactText: '',
    impactFeedback: null, // { ok, text }
    deliverableSummary: '',
    customValues: {},     // fieldKey -> string
    submitted: null,      // { at, summary, modeLabel, targetName, verifiedCount, totalCount }
    rejection: null,      // { at, missingKeys, missingLabels, message }
    errorFixLog: [],      // [{ at, ok, code, message, snapshot }]
    lastExported: null,   // { filename, format, content, at }
  };

  function getCast() {
    return resolveCast(manifest, getHeroId());
  }

  function resolveExecBadge() {
    const mode = getRunMode();
    const liveLabel = manifest?.realSql?.liveLabel || '真实环境实测';
    return formatExecCategory(mode, liveLabel);
  }

  function hydrateFromEvidence() {
    const evMap = getEvidenceMap() || {};
    const impactKey = impactCfg?.evidenceKey;
    if (impactKey && isVerifiedEvidenceEntry(evMap[impactKey])) {
      const savedExp = evMap[impactKey]?.payload?.explanation || evMap[impactKey]?.detail || '';
      if (savedExp && !state.impactText.trim()) {
        state.impactText = savedExp;
      }
    }
    const delivKey = deliverableCfg?.evidenceKey;
    if (delivKey && isVerifiedEvidenceEntry(evMap[delivKey])) {
      const p = evMap[delivKey]?.payload || evMap[delivKey];
      if (p?.summaryNote && !state.deliverableSummary.trim()) {
        state.deliverableSummary = p.summaryNote;
      }
      if (!state.submitted) {
        const cast = getCast();
        const targetRole = cast.getRole(hoCfg.targetRoleId || deliverableCfg?.targetRoleId || '');
        state.submitted = {
          at: evMap[delivKey]?.recordedAt || nowIsoStamp(),
          summary: p?.summaryNote || summarizeEvidenceEntry(evMap[delivKey]),
          modeLabel: evMap[delivKey]?.executionLabel || resolveExecBadge().label,
          targetName: targetRole.name,
        };
      }
    }
  }

  function buildLabelByKey(cast) {
    const map = new Map();
    for (const item of checklist) {
      if (item.evidenceKey) map.set(item.evidenceKey, interpolate(item.label || item.evidenceKey, cast));
    }
    if (loopCfg.prediction?.evidenceKey && !map.has(loopCfg.prediction.evidenceKey)) {
      map.set(loopCfg.prediction.evidenceKey, '课前预测');
    }
    if (loopCfg.coreAction?.evidenceKey && !map.has(loopCfg.coreAction.evidenceKey)) {
      map.set(loopCfg.coreAction.evidenceKey, '核心改状态操作');
    }
    if (loopCfg.reproducibleErrorAndFix?.evidenceKey && !map.has(loopCfg.reproducibleErrorAndFix.evidenceKey)) {
      map.set(loopCfg.reproducibleErrorAndFix.evidenceKey, '可复现错误与修正');
    }
    if (loopCfg.businessImpact?.evidenceKey && !map.has(loopCfg.businessImpact.evidenceKey)) {
      map.set(loopCfg.businessImpact.evidenceKey, '业务影响解释');
    }
    if (loopCfg.deliverable?.evidenceKey && !map.has(loopCfg.deliverable.evidenceKey)) {
      map.set(loopCfg.deliverable.evidenceKey, '最终工作交接');
    }
    return map;
  }

  function evaluateChecklist() {
    const evMap = getEvidenceMap() || {};
    const cast = getCast();
    return checklist.map((item) => {
      const ev = item.evidenceKey ? evMap[item.evidenceKey] : null;
      const isJumpPatch = Boolean(ev?.autoPatchedOnJumpIn || ev?.payload?.autoPatchedOnJumpIn);
      const isFailed = Boolean(ev && !isJumpPatch && !isVerifiedEvidenceEntry(ev));
      const passed = isVerifiedEvidenceEntry(ev);
      const exec = ev?.executionCategory
        ? formatExecCategory(ev.executionCategory, manifest?.realSql?.liveLabel)
        : resolveExecBadge();
      const execLabel = ev?.executionLabel || exec.label;
      let statusLabel = '未达成';
      if (passed) statusLabel = `已核实 · ${execLabel}`;
      else if (isJumpPatch) statusLabel = '跳幕占位（未实操）';
      else if (isFailed) statusLabel = '未通过（需修正）';

      const detail = ev
        ? summarizeEvidenceEntry(ev)
        : '尚缺本轮核验记录，请在对应工具完成操作并通过判定。';

      return {
        ...item,
        displayLabel: interpolate(item.label || item.evidenceKey || item.id, cast),
        passed,
        isJumpPatch,
        isFailed,
        evidence: ev || null,
        statusLabel,
        detail,
      };
    });
  }

  function collectRequiredEvidenceKeys() {
    const delivKey = deliverableCfg?.evidenceKey || '';
    const keys = new Set();
    if (Array.isArray(deliverableCfg?.requiredEvidenceKeys)) {
      for (const k of deliverableCfg.requiredEvidenceKeys) {
        if (k && k !== delivKey) keys.add(k);
      }
    }
    for (const item of checklist) {
      if (item.evidenceKey && item.evidenceKey !== delivKey && item.stepKind !== 'deliverable') {
        keys.add(item.evidenceKey);
      }
    }
    for (const k of [
      loopCfg.prediction?.evidenceKey,
      loopCfg.coreAction?.evidenceKey,
      loopCfg.reproducibleErrorAndFix?.evidenceKey,
      loopCfg.businessImpact?.evidenceKey,
    ]) {
      if (k && k !== delivKey) keys.add(k);
    }
    return Array.from(keys);
  }

  function evaluateGate() {
    hydrateFromEvidence();
    const cast = getCast();
    const evMap = getEvidenceMap() || {};
    const rows = evaluateChecklist();
    const labelByKey = buildLabelByKey(cast);
    const reqKeys = collectRequiredEvidenceKeys();

    const missingKeys = reqKeys.filter((k) => !isVerifiedEvidenceEntry(evMap[k]));
    const missingLabels = missingKeys.map((k) => `${labelByKey.get(k) || k}（${k}）`);

    const allTexts = [
      state.impactText,
      state.deliverableSummary,
      ...Object.values(state.customValues),
    ];
    const sensitiveFound = allTexts.some((t) => hasSensitiveData(t));

    const missingFields = [];
    if (String(state.deliverableSummary || '').trim().length < 4) {
      missingFields.push('交接结论（至少 4 字）');
    }
    for (const f of extraFormFields) {
      if (f.required !== false && String(state.customValues[f.key] || '').trim().length < 2) {
        missingFields.push(f.label || f.key);
      }
    }

    const hasErrorOnly = state.errorFixLog.some((e) => !e.ok) && !state.errorFixLog.some((e) => e.ok);

    return {
      rows,
      requiredKeys: reqKeys,
      missingKeys,
      missingLabels,
      missingFields,
      sensitiveFound,
      hasErrorOnly,
      ready: !sensitiveFound && missingKeys.length === 0 && missingFields.length === 0,
    };
  }

  function buildReportPayload() {
    const cast = getCast();
    const gate = evaluateGate();
    const exec = resolveExecBadge();
    const evMap = getEvidenceMap() || {};
    const rtState = runtime?.getState?.() || null;
    const rtHandoff = typeof runtime?.exportHandoff === 'function' ? runtime.exportHandoff() : null;
    const targetRole = cast.getRole(hoCfg.targetRoleId || deliverableCfg?.targetRoleId || '');
    const title = interpolate(hoCfg.exportTitle || hoCfg.title || '课堂任务交接报告', cast);

    const impactKey = impactCfg?.evidenceKey || 'business_impact';
    const impactEvidence = evMap[impactKey] || null;
    const impactExplanation = state.impactText.trim()
      || impactEvidence?.payload?.explanation
      || impactEvidence?.detail
      || '';

    // 整理本轮完整证据对象（保留真实操作数据与查询结果）
    const evidenceDetails = {};
    for (const [k, ev] of Object.entries(evMap)) {
      if (!ev || typeof ev !== 'object') continue;
      evidenceDetails[k] = {
        verified: isVerifiedEvidenceEntry(ev),
        recordedAt: ev.recordedAt || '',
        executionCategory: ev.executionCategory || exec.key,
        executionLabel: ev.executionLabel || exec.label,
        summary: summarizeEvidenceEntry(ev),
        payload: ev.payload ?? ev,
      };
    }

    return {
      contractVersion: manifest?.contractVersion || 'ag14.lesson.v1',
      title,
      exportedAt: nowIsoStamp(),
      episodeId: manifest?.meta?.episodeId || '',
      lessonTitle: manifest?.meta?.title || '',
      storyTitle: manifest?.meta?.storyTitle || '',
      hero: { id: cast.hero.id, name: cast.hero.name, seat: cast.hero.seat },
      partner: { id: cast.partner.id, name: cast.partner.name, seat: cast.partner.seat },
      targetRecipient: targetRole.name,
      executionCategory: exec.key,
      executionLabel: exec.label,
      submitted: Boolean(state.submitted),
      submittedAt: state.submitted?.at || null,
      verifiedCount: gate.rows.filter((r) => r.passed).length,
      totalChecklistCount: gate.rows.length,
      missingEvidenceKeys: gate.missingKeys,
      checklist: gate.rows.map((r) => ({
        id: r.id,
        label: r.displayLabel,
        stepKind: r.stepKind || '',
        evidenceKey: r.evidenceKey || '',
        passed: r.passed,
        statusLabel: r.statusLabel,
        detail: r.detail,
        evidencePayload: r.evidence?.payload ?? r.evidence ?? null,
      })),
      businessImpact: {
        choice: state.impactChoice || '',
        explanation: impactExplanation,
        matchedRubricCount: impactEvidence?.payload?.matchedRubricCount ?? null,
        totalRubricCount: impactEvidence?.payload?.totalRubricCount ?? null,
      },
      deliverableSummary: state.deliverableSummary.trim() || state.submitted?.summary || '',
      customFields: { ...state.customValues },
      evidence: evidenceDetails,
      errorAndFixTrace: state.errorFixLog.slice(-30),
      lastLabResult: rtState?.lastLabResult ? compactResultSnapshot(rtState.lastLabResult) : null,
      runtimeAuditCount: Array.isArray(rtHandoff?.auditTrail) ? rtHandoff.auditTrail.length : 0,
    };
  }

  function buildReportText(format = 'md') {
    const data = buildReportPayload();
    if (format === 'json') {
      return JSON.stringify(data, null, 2);
    }

    const lines = [
      format === 'md' ? `# ${data.title}` : `【${data.title}】`,
      '',
      `- 导出时间：${data.exportedAt}`,
      `- 课次：${data.episodeId} ${data.lessonTitle}${data.storyTitle ? `（${data.storyTitle}）` : ''}`,
      `- 值班成员：${data.hero.name}（${data.hero.seat} 工位）、${data.partner.name}（${data.partner.seat} 工位）`,
      `- 验收人：${data.targetRecipient}`,
      `- 运行口径：${data.executionLabel}（仅使用合成教学数据）`,
      `- 交接状态：${data.submitted ? `已通过核验并提交（${data.submittedAt}）` : `未提交（尚缺 ${data.missingEvidenceKeys.length} 项：${data.missingEvidenceKeys.join(', ') || '结论'}）`}`,
      '',
      format === 'md' ? '## 一、五步闭环核验清单与实际证据' : '一、五步闭环核验清单与实际证据',
      '',
      ...(format === 'md'
        ? [
            '| 核验项 | 证据键 | 状态 | 本轮实测证据摘要 |',
            '|---|---|---|---|',
            ...data.checklist.map((r) => `| ${r.label} | \`${r.evidenceKey}\` | ${r.statusLabel} | ${String(r.detail || '').replaceAll('|', '｜')} |`),
          ]
        : data.checklist.map((r, i) => `${i + 1}. ${r.label} [${r.evidenceKey}] -> ${r.statusLabel}：${r.detail}`)),
      '',
      format === 'md' ? '## 二、本轮实际操作数据与查询结果明细' : '二、本轮实际操作数据与查询结果明细',
      ...Object.entries(data.evidence).map(([k, ev]) => `- [${k}]（${ev.verified ? '已核实' : '未通过'} · ${ev.executionLabel}）：${ev.summary}`),
      ...(data.lastLabResult ? [`- 最近一次计算快照：${JSON.stringify(data.lastLabResult)}`] : []),
      '',
      format === 'md' ? '## 三、错误复现与修正记录' : '三、错误复现与修正记录',
      ...(data.errorAndFixTrace.length
        ? data.errorAndFixTrace.map((e) => `- [${e.at}] ${e.ok ? '修正通过' : `复现错误 ${e.code || ''}`}：${e.message}${e.snapshot?.resultSets ? ` ｜ 结果：${JSON.stringify(e.snapshot.resultSets)}` : ''}`)
        : ['- （已记录于上方证据明细中）']),
      '',
      format === 'md' ? '## 四、业务影响解释' : '四、业务影响解释',
      data.businessImpact.choice ? `- 关键判断：${data.businessImpact.choice}` : '',
      `- 业务影响说明：${data.businessImpact.explanation || '（尚未填写）'}`,
      '',
      format === 'md' ? '## 五、最终交接结论与边界说明' : '五、最终交接结论与边界说明',
      data.deliverableSummary || '（尚未填写）',
      ...extraFormFields.map((f) => `- ${f.label}：${data.customFields[f.key] || '（未填写）'}`),
    ];

    return lines.filter((l) => l !== null && l !== undefined).join('\n');
  }

  function renderBusinessImpactSection(cast, evMap) {
    if (!impactCfg) return '';
    const prompt = interpolate(impactCfg.prompt, cast);
    const rubrics = Array.isArray(impactCfg.rubricPoints) ? impactCfg.rubricPoints : [];
    const choices = Array.isArray(impactCfg.choicesOrPrompt) ? impactCfg.choicesOrPrompt : null;
    const evKey = impactCfg.evidenceKey || 'business_impact';
    const isSaved = isVerifiedEvidenceEntry(evMap?.[evKey]);

    return `
      <div class="handoff-section" data-testid="handoff-business-impact">
        <h4>
          <span>业务影响解释</span>
          <span class="ag-exec-badge ${isSaved ? 'exec-sandbox' : 'exec-sim'}">${isSaved ? '✓ 已通过核验' : '待完成'}</span>
        </h4>
        <p style="margin:0;color:var(--ink2);">${esc(prompt)}</p>
        ${rubrics.length ? `
          <ul class="ag-md-list" style="margin:0;color:var(--mute);font-size:.88em;">
            ${rubrics.map((pt) => `<li>得分要点：${esc(interpolate(pt, cast))}</li>`).join('')}
          </ul>
        ` : ''}
        ${choices ? `
          <div class="mail-opt-list">
            ${choices.map((c, idx) => {
              const cid = typeof c === 'string' ? `opt-${idx}` : (c.id || `opt-${idx}`);
              const lbl = interpolate(typeof c === 'string' ? c : (c.label || ''), cast);
              return `<button type="button" class="mail-opt-btn ${state.impactChoice === lbl ? 'selected' : ''}" data-ho-act="pick-impact" data-ho-val="${esc(lbl)}" data-ho-id="${esc(cid)}">${esc(lbl)}</button>`;
            }).join('')}
          </div>
        ` : ''}
        <div class="hand-fields">
          <label>
            <span>结合本课实际操作数据与结果，用业务语言解释影响与治理建议</span>
            <textarea rows="3" maxlength="540" data-ho-field="impactText" placeholder="请结合具体数值、单据、口径或报错修复结果，说明对业务方与团队的真实影响…">${esc(state.impactText)}</textarea>
          </label>
        </div>
        ${state.impactFeedback ? `
          <div class="mail-feedback ${state.impactFeedback.ok ? '' : 'err'}" data-testid="handoff-impact-feedback">${esc(state.impactFeedback.text)}</div>
        ` : ''}
        <div>
          <button type="button" class="green" data-ho-act="save-impact">确认并登记业务影响解释</button>
        </div>
      </div>
    `;
  }

  function render() {
    if (destroyed || !bodyEl) return;
    const cast = getCast();
    const evMap = getEvidenceMap() || {};
    const gate = evaluateGate();
    const exec = resolveExecBadge();
    const targetRole = cast.getRole(hoCfg.targetRoleId || deliverableCfg?.targetRoleId || '');
    const doneCount = gate.rows.filter((r) => r.passed).length;

    bodyEl.innerHTML = `
      <div class="handoff-app" data-testid="handoff-desk">
        <div class="handoff-top">
          <h3>${esc(interpolate(hoCfg.title || '任务交接与证据验收台', cast))}</h3>
          <span class="ag-exec-badge ${exec.cls}">${esc(exec.label)}</span>
          <span style="font-size:.86em;color:var(--mute);">验收人：${esc(targetRole.name)} · 已核实 ${doneCount}/${gate.rows.length} 项</span>
        </div>

        <div class="handoff-scroll">
          ${state.rejection ? `
            <div class="handoff-reject" role="alert" data-testid="handoff-reject">
              <strong>提交已被拒绝：${esc(state.rejection.message)}</strong>
              ${state.rejection.missingLabels?.length ? `
                <ul>
                  ${state.rejection.missingLabels.map((lbl) => `<li>缺失/未通过项：${esc(lbl)}</li>`).join('')}
                </ul>
              ` : ''}
            </div>
          ` : ''}

          ${state.submitted ? `
            <div class="handoff-ack" data-testid="handoff-ack">
              <strong>已通过核验并正式提交交接给 ${esc(state.submitted.targetName)}</strong>
              <span>提交时间：${esc(state.submitted.at)} · 环境口径：${esc(state.submitted.modeLabel)}</span>
              <span>交接结论：${esc(state.submitted.summary)}</span>
            </div>
          ` : ''}

          <div class="handoff-section" data-testid="handoff-checklist">
            <h4>
              <span>一、本课五步闭环证据核验清单</span>
              <small style="color:var(--mute);font-weight:500;">${doneCount} / ${gate.rows.length} 已达成${gate.missingKeys.length ? ` · 尚缺 ${gate.missingKeys.length} 项` : ''}</small>
            </h4>
            <table class="receipt">
              <thead>
                <tr><th>核验项</th><th>状态</th><th>本轮实际操作证据</th></tr>
              </thead>
              <tbody>
                ${gate.rows.map((r) => `
                  <tr data-evidence-key="${esc(r.evidenceKey || r.id)}" data-evidence-passed="${r.passed ? 'true' : 'false'}">
                    <td>${esc(r.displayLabel)}</td>
                    <td class="${r.passed ? 'status-ok' : 'status-wait'}">${esc(r.statusLabel)}</td>
                    <td><div class="handoff-ev-snippet">${esc(r.detail)}</div></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>

          ${state.errorFixLog.length ? `
            <div class="handoff-section" data-testid="handoff-error-fix-log">
              <h4><span>二、错误复现与修正轨迹</span><small style="color:var(--mute)">${state.errorFixLog.length} 条记录</small></h4>
              <ul class="ag-md-list" style="margin:0;font-size:.88em;">
                ${state.errorFixLog.slice(-8).map((e) => `
                  <li>[${esc(e.at)}] <strong>${e.ok ? '修正/执行通过' : `复现异常 ${esc(e.code || '')}`}</strong>：${esc(e.message)}</li>
                `).join('')}
              </ul>
            </div>
          ` : ''}

          ${renderBusinessImpactSection(cast, evMap)}

          <div class="handoff-section" data-testid="handoff-form">
            <h4><span>最终工作交付与交接结论</span></h4>
            ${deliverableCfg?.acceptanceSummary ? `<p style="margin:0;color:var(--ink2);font-size:.9em;">验收标准：${esc(interpolate(deliverableCfg.acceptanceSummary, cast))}</p>` : ''}
            <div class="hand-fields">
              <label>
                <span>交接结论（写清本轮已证实的结果、修复前后对比与待业务方核实的边界）</span>
                <textarea rows="3" maxlength="540" data-ho-field="deliverableSummary" placeholder="请汇总本课已核实的业务结果、错误修正证据及后续跟进边界…">${esc(state.deliverableSummary)}</textarea>
              </label>
              ${extraFormFields.map((f) => `
                <label>
                  <span>${esc(interpolate(f.label || f.key, cast))}</span>
                  <input type="text" maxlength="200" data-ho-custom="${esc(f.key)}" value="${esc(state.customValues[f.key] || '')}" placeholder="${esc(interpolate(f.placeholder || '', cast))}">
                </label>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="handoff-footer">
          <span style="font-size:.86em;color:${gate.sensitiveFound || gate.missingKeys.length ? 'var(--red)' : 'var(--mute)'};" data-testid="handoff-gate-tip">
            ${gate.sensitiveFound
              ? '检测到敏感信息或密钥特征，请先清除后再提交或导出。'
              : gate.missingKeys.length
                ? `尚缺 ${gate.missingKeys.length} 项核心证据，点击提交将说明缺失原因并拦截。`
                : gate.missingFields.length
                  ? `核心证据已齐，还需补写：${gate.missingFields.join('、')}`
                  : '全部核心证据已核实，可正式提交交接并导出本轮完整证据报告。'}
          </span>
          <span class="spacer"></span>
          <button type="button" data-ho-act="export-json" ${gate.sensitiveFound ? 'disabled' : ''}>导出 JSON 证据</button>
          <button type="button" data-ho-act="export-md" ${gate.sensitiveFound ? 'disabled' : ''}>导出 Markdown</button>
          <button type="button" data-ho-act="export-txt" ${gate.sensitiveFound ? 'disabled' : ''}>导出 TXT 交接单</button>
          <button type="button" class="green" data-ho-act="submit" ${gate.sensitiveFound ? 'disabled' : ''}>提交最终交接</button>
        </div>
      </div>
    `;
  }

  function exportReport(format = 'json') {
    const gate = evaluateGate();
    if (gate.sensitiveFound) {
      onToast?.('请先清除敏感信息后再导出。');
      return { ok: false, message: '含敏感信息，已拦截导出。' };
    }
    const ep = manifest?.meta?.episodeId || 'lesson';
    const baseName = hoCfg.exportTitle || `交接报告_${ep}`;
    const ext = format === 'json' ? 'json' : format === 'txt' ? 'txt' : 'md';
    const mime = format === 'json'
      ? 'application/json;charset=utf-8'
      : format === 'txt'
        ? 'text/plain;charset=utf-8'
        : 'text/markdown;charset=utf-8';
    const content = buildReportText(ext);
    const filename = `${baseName}.${ext}`;
    state.lastExported = { filename, format: ext, content, at: nowIsoStamp() };
    downloadTextFile(filename, content, mime);
    onToast?.(`已导出 ${filename}（含本轮实际操作数据与核验结果）。`);
    return { ok: true, filename, format: ext, content };
  }

  function submit() {
    const cast = getCast();
    const gate = evaluateGate();
    if (gate.sensitiveFound) {
      const msg = '检测到敏感信息或密钥特征，已拒绝提交，请清理后重试。';
      state.submitted = null;
      state.rejection = { at: nowIsoStamp(), missingKeys: [], missingLabels: [], message: msg };
      bus?.emit?.('app:handoff-rejected', { episodeId: manifest?.meta?.episodeId || '', reason: 'sensitive', message: msg });
      onToast?.(msg);
      render();
      return { ok: false, message: msg };
    }

    if (gate.missingKeys.length > 0) {
      const extraHint = gate.hasErrorOnly
        ? '当前仅触发了错误反例，尚未完成修复后的正确操作复核。'
        : '请先在对应实验工具或流程中完成真实操作并复核通过后再提交。';
      const msg = `尚缺 ${gate.missingKeys.length} 项核心证据（${gate.missingLabels.join('、')}），${extraHint}`;
      state.submitted = null;
      state.rejection = {
        at: nowIsoStamp(),
        missingKeys: gate.missingKeys,
        missingLabels: gate.missingLabels,
        message: msg,
      };
      bus?.emit?.('app:handoff-rejected', {
        episodeId: manifest?.meta?.episodeId || '',
        missingKeys: gate.missingKeys,
        message: msg,
      });
      onToast?.(msg);
      render();
      return { ok: false, missingKeys: gate.missingKeys, message: msg };
    }

    if (gate.missingFields.length > 0) {
      const msg = `尚需补全交接表单必填项：${gate.missingFields.join('、')}。`;
      state.submitted = null;
      state.rejection = { at: nowIsoStamp(), missingKeys: [], missingLabels: gate.missingFields, message: msg };
      bus?.emit?.('app:handoff-rejected', { episodeId: manifest?.meta?.episodeId || '', reason: 'missing_fields', message: msg });
      onToast?.(msg);
      render();
      return { ok: false, missingFields: gate.missingFields, message: msg };
    }

    const summary = state.deliverableSummary.trim();
    // 若接入了 lesson-runtime，必须通过 runtime.submitDeliverable 的严格二次门禁
    if (runtime && typeof runtime.submitDeliverable === 'function') {
      const rtRes = runtime.submitDeliverable(summary);
      if (!rtRes?.ok) {
        const msg = rtRes?.message || '运行引擎校验未通过，已拒绝提交交接。';
        const mk = Array.isArray(rtRes?.missingKeys) ? rtRes.missingKeys : [];
        const labelByKey = buildLabelByKey(cast);
        state.submitted = null;
        state.rejection = {
          at: nowIsoStamp(),
          missingKeys: mk,
          missingLabels: mk.map((k) => `${labelByKey.get(k) || k}（${k}）`),
          message: msg,
        };
        bus?.emit?.('app:handoff-rejected', { episodeId: manifest?.meta?.episodeId || '', missingKeys: mk, message: msg });
        onToast?.(msg);
        render();
        return { ok: false, missingKeys: mk, message: msg };
      }
    }

    const exec = resolveExecBadge();
    const targetRole = cast.getRole(hoCfg.targetRoleId || deliverableCfg?.targetRoleId || '');
    state.rejection = null;
    state.submitted = {
      at: nowIsoStamp(),
      summary,
      modeLabel: exec.label,
      targetName: targetRole.name,
    };

    const evKey = deliverableCfg?.evidenceKey || 'deliverable';
    const entry = {
      key: evKey,
      stepKind: 'deliverable',
      passed: true,
      label: `已通过核验并向 ${targetRole.name} 提交正式交接`,
      detail: summary,
      summaryNote: summary,
      verifiedEvidenceKeys: gate.requiredKeys,
      executionCategory: exec.key,
      executionLabel: exec.label,
      recordedAt: nowIsoStamp(),
    };
    if (!runtime || typeof runtime.submitDeliverable !== 'function') {
      onRecordEvidence?.(evKey, entry);
      bus?.emit?.('lesson:evidence-updated', { evidenceKey: evKey, entry, summary: entry.label });
    }
    bus?.emit?.('app:handoff-submitted', {
      episodeId: manifest?.meta?.episodeId || '',
      partial: false,
      evidenceKey: evKey,
      targetRoleId: targetRole.id,
      reportPayload: buildReportPayload(),
    });
    onToast?.(`最终工作交接已通过验收并提交给 ${targetRole.name}！`);
    render();
    return { ok: true, submitted: state.submitted, report: buildReportPayload() };
  }

  function handleAction(act, val) {
    if (act === 'pick-impact') {
      state.impactChoice = val;
      if (!state.impactText.trim()) state.impactText = val;
      state.impactFeedback = null;
      render();
      return;
    }
    if (act === 'save-impact') {
      const text = (state.impactText || state.impactChoice || '').trim();
      if (text.length < 6) {
        state.impactFeedback = { ok: false, text: '请结合本课操作结果，至少填写一句完整的业务影响解释（不少于 6 字）。' };
        onToast?.(state.impactFeedback.text);
        render();
        return;
      }
      if (hasSensitiveData(text)) {
        state.impactFeedback = { ok: false, text: '内容含敏感信息或密钥特征，已拒绝登记，请修改后再试。' };
        onToast?.(state.impactFeedback.text);
        render();
        return;
      }
      if (runtime && typeof runtime.recordBusinessImpact === 'function') {
        const res = runtime.recordBusinessImpact(text);
        if (!res?.ok) {
          state.impactFeedback = { ok: false, text: res?.message || '业务影响解释未通过校验，请结合本课关键数据补充说明。' };
          onToast?.(state.impactFeedback.text);
          render();
          return;
        }
        state.impactFeedback = { ok: true, text: res.feedback || '已核验并登记业务影响解释。' };
        state.rejection = null;
        onToast?.(state.impactFeedback.text);
        render();
        return;
      }
      const evKey = impactCfg?.evidenceKey || 'business_impact';
      const entry = {
        key: evKey,
        stepKind: 'businessImpact',
        passed: true,
        label: text.slice(0, 100),
        detail: text,
        explanation: text,
        executionCategory: getRunMode(),
        recordedAt: nowIsoStamp(),
      };
      onRecordEvidence?.(evKey, entry);
      bus?.emit?.('lesson:evidence-updated', { evidenceKey: evKey, entry, summary: entry.label });
      state.impactFeedback = { ok: true, text: '已登记业务影响解释，核验清单已同步更新。' };
      state.rejection = null;
      onToast?.(state.impactFeedback.text);
      render();
      return;
    }
    if (act === 'export-json') { exportReport('json'); return; }
    if (act === 'export-md') { exportReport('md'); return; }
    if (act === 'export-txt') { exportReport('txt'); return; }
    if (act === 'submit') { submit(); }
  }

  function notifyLabResult(result) {
    if (!result || destroyed) return;
    const snap = compactResultSnapshot(result);
    if (Array.isArray(result.errors) && result.errors.length) {
      const firstErr = result.errors[0];
      state.errorFixLog.push({
        at: nowTimeLabel(),
        ok: false,
        code: firstErr?.code || 'ERR',
        message: firstErr?.message || String(firstErr),
        snapshot: snap,
      });
    } else if (result.ok) {
      const rowInfo = snap?.resultSets?.[0]?.rowCount != null ? `（返回 ${snap.resultSets[0].rowCount} 行）` : '';
      state.errorFixLog.push({
        at: nowTimeLabel(),
        ok: true,
        code: '',
        message: (result.businessMessage || result.executionLabel || '操作执行完成') + rowInfo,
        snapshot: snap,
      });
    }
    if (state.errorFixLog.length > 40) state.errorFixLog.shift();
    render();
  }

  function mount(el) {
    bodyEl = el;
    render();

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ho-act]');
      if (!btn || btn.disabled) return;
      handleAction(btn.dataset.hoAct, btn.dataset.hoVal || '');
    }, { signal: ac.signal });

    el.addEventListener('input', (e) => {
      const f = e.target.dataset.hoField;
      if (f) {
        state[f] = e.target.value;
        state.submitted = null;
        renderFooterOnly();
        return;
      }
      const cf = e.target.dataset.hoCustom;
      if (cf) {
        state.customValues[cf] = e.target.value;
        state.submitted = null;
        renderFooterOnly();
      }
    }, { signal: ac.signal });
  }

  function renderFooterOnly() {
    if (!bodyEl) return;
    const gate = evaluateGate();
    for (const sel of ['[data-ho-act="submit"]', '[data-ho-act="export-json"]', '[data-ho-act="export-md"]', '[data-ho-act="export-txt"]']) {
      const btn = bodyEl.querySelector(sel);
      if (btn) btn.disabled = gate.sensitiveFound;
    }
    const statusSpan = bodyEl.querySelector('[data-testid="handoff-gate-tip"]');
    if (statusSpan) {
      statusSpan.style.color = gate.sensitiveFound || gate.missingKeys.length ? 'var(--red)' : 'var(--mute)';
      statusSpan.textContent = gate.sensitiveFound
        ? '检测到敏感信息或密钥特征，请先清除后再提交或导出。'
        : gate.missingKeys.length
          ? `尚缺 ${gate.missingKeys.length} 项核心证据，点击提交将说明缺失原因并拦截。`
          : gate.missingFields.length
            ? `核心证据已齐，还需补写：${gate.missingFields.join('、')}`
            : '全部核心证据已核实，可正式提交交接并导出本轮完整证据报告。';
    }
  }

  function getDescriptor() {
    return {
      id: 'handoff-desk',
      label: '交接验收台',
      title: () => interpolate(hoCfg.title || '任务交接与证据验收台', getCast()),
      icon: 'handoff',
      order: 7,
      max: false,
      x: 10,
      y: 6,
      w: 80,
      h: 82,
      mount,
      onShow: () => render(),
      destroy,
    };
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    ac.abort();
    bodyEl = null;
  }

  return {
    getDescriptor,
    notifyLabResult,
    refreshTemplates: render,
    getGateStatus: evaluateGate,
    buildReportPayload,
    buildReportText,
    exportReport,
    submit,
    getLastExported: () => state.lastExported,
    getState: () => JSON.parse(JSON.stringify(state)),
    restoreState: (snap) => {
      if (!snap) return;
      Object.assign(state, snap);
      render();
    },
    destroy,
  };
}

export default createHandoffDesk;
