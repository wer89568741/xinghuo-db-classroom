/**
 * AG14 共享办公应用：星火邮箱（SparkMail）
 * - 完全由 manifest.apps.mail + manifest.fiveStepLoop.prediction 驱动，零硬编码。
 * - 支持：收件箱/已发送切换、未读角标与总数分离、搜索、附件联动打开、
 *   开场预测互动（与 runtime.recordPrediction 双向同步）、带选项/证据回信、
 *   证据型交接邮件实时展示各核心项已达成/缺失状态与实际证据摘要。
 */

import { icon } from '../desktop/icons.js';
import {
  esc,
  resolveCast,
  interpolate,
  hasSensitiveData,
  nowTimeLabel,
  isVerifiedEvidenceEntry,
  summarizeEvidenceEntry,
} from './shared-utils.js';

export function createSparkMail(ctx = {}) {
  const {
    manifest = {},
    runtime = null,
    bus = null,
    getHeroId = () => manifest?.cast?.heroes?.[0]?.id || '',
    getCurrentActIndex = () => 1,
    getEvidenceMap = () => ({}),
    onRecordEvidence = null,
    onChromeChange = null,
    onToast = null,
    onOpenFile = null,
  } = ctx;

  const ac = new AbortController();
  let destroyed = false;
  let bodyEl = null;

  const mailCfg = manifest?.apps?.mail || {};
  const predictionCfg = manifest?.fiveStepLoop?.prediction || null;
  const hoChecklist = Array.isArray(manifest?.apps?.handoffDesk?.checklist)
    ? manifest.apps.handoffDesk.checklist
    : [];

  const state = {
    folder: 'inbox', // 'inbox' | 'sent'
    selectedId: '',
    search: '',
    readMap: {},         // mailId -> true
    optionReplies: {},   // mailId -> { optionId, isCorrect, feedback }
    prediction: null,    // { choiceId, label, feedback, isRecommended }
    replyOpenFor: '',
    drafts: {},          // mailId -> text
    sent: [],            // [{ id, to, subject, body, timestamp }]
    dynamicInbox: [],    // 运行期动态追加的邮件
  };

  function getCast() {
    return resolveCast(manifest, getHeroId());
  }

  function syncFromRuntimeEvidence(cast) {
    const evMap = getEvidenceMap() || {};
    if (predictionCfg?.evidenceKey && isVerifiedEvidenceEntry(evMap[predictionCfg.evidenceKey])) {
      const p = evMap[predictionCfg.evidenceKey]?.payload || evMap[predictionCfg.evidenceKey];
      if (p?.choiceId && (!state.prediction || state.prediction.choiceId !== p.choiceId)) {
        const choice = (predictionCfg.choices || []).find((c) => c.id === p.choiceId);
        state.prediction = {
          choiceId: p.choiceId,
          label: p.label || (choice ? interpolate(choice.label, cast) : p.choiceId),
          feedback: p.feedback || (choice ? interpolate(choice.feedback || '', cast) : ''),
          isRecommended: Boolean(p.isRecommended ?? choice?.isRecommended),
        };
      }
    }
    const rtReplies = runtime?.getState?.()?.mailReplies;
    if (rtReplies && typeof rtReplies === 'object') {
      for (const [mid, rec] of Object.entries(rtReplies)) {
        if (rec && !state.optionReplies[mid]) {
          state.optionReplies[mid] = {
            optionId: rec.optionId,
            isCorrect: Boolean(rec.isCorrect),
            feedback: rec.feedback || '',
          };
        }
      }
    }
  }

  function isActReached(actId) {
    if (!actId) return true;
    const acts = manifest?.acts;
    if (!Array.isArray(acts) || !acts.length) return true;
    const targetIdx = acts.findIndex((a) => a.id === actId);
    if (targetIdx === -1) return true;
    return getCurrentActIndex() >= targetIdx + 1;
  }

  function getVisibleInbox() {
    const base = Array.isArray(mailCfg.inbox) ? mailCfg.inbox : [];
    const merged = [...base, ...state.dynamicInbox];
    return merged.filter((m) => isActReached(m.actId));
  }

  function unreadCount() {
    return getVisibleInbox().filter((m) => !state.readMap[m.id]).length;
  }

  function selectDefaultMail() {
    const list = state.folder === 'sent' ? state.sent : getVisibleInbox();
    if (!list.length) {
      state.selectedId = '';
      return null;
    }
    const found = list.find((m) => m.id === state.selectedId);
    if (found) return found;
    state.selectedId = list[0].id;
    return list[0];
  }

  function markRead(mailId) {
    if (!mailId) return;
    if (!state.readMap[mailId]) {
      state.readMap[mailId] = true;
      onChromeChange?.();
    }
  }

  function renderAttachmentButton(att, idx) {
    if (typeof att === 'string') {
      const name = att.split(/[\\/]/).at(-1) || att;
      return `<button type="button" class="attachment" data-mail-act="open-att" data-mail-val="${esc(att)}">${icon('file')}<span>${esc(name)}</span></button>`;
    }
    const label = att?.name || att?.label || `附件 ${idx + 1}`;
    const payload = JSON.stringify({
      appId: att?.appId || '',
      path: att?.path || att?.relativePath || '',
      sectionId: att?.sectionId || '',
      id: att?.id || '',
      name: label,
    });
    return `<button type="button" class="attachment" data-mail-act="open-att-obj" data-mail-val="${esc(payload)}">${icon('file')}<span>${esc(label)}</span></button>`;
  }

  function renderPredictionBox(cast) {
    if (!predictionCfg) return '';
    const prompt = interpolate(predictionCfg.prompt, cast);
    const choices = Array.isArray(predictionCfg.choices) ? predictionCfg.choices : [];
    const chosen = state.prediction;
    return `
      <div class="mail-card-box" data-testid="mail-prediction-widget">
        <strong>课前预测：${esc(prompt)}</strong>
        <div class="mail-opt-list">
          ${choices.map((c) => {
            const isSel = chosen?.choiceId === c.id;
            return `<button type="button" class="mail-opt-btn ${isSel ? 'selected' : ''}" data-mail-act="choose-prediction" data-mail-val="${esc(c.id)}">${esc(interpolate(c.label, cast))}</button>`;
          }).join('')}
        </div>
        ${chosen ? `<div class="mail-feedback"><strong>已记录预测：</strong>${esc(chosen.label)}<br>${esc(chosen.feedback)}</div>` : '<small style="color:var(--mute)">请先选择你的预测判断，随后用实验工具验证。</small>'}
      </div>
    `;
  }

  function renderOptionReplyBox(mail, cast) {
    if (mail.replyMode !== 'options' || !Array.isArray(mail.replyOptions) || !mail.replyOptions.length) return '';
    const res = state.optionReplies[mail.id] || null;
    return `
      <div class="mail-card-box ${res && !res.isCorrect ? 'warn' : ''}" data-testid="mail-option-reply">
        <strong>选择业务回信判断</strong>
        <div class="mail-opt-list">
          ${mail.replyOptions.map((opt) => {
            const isSel = res?.optionId === opt.id;
            const cls = isSel ? (opt.isCorrect ? 'selected' : 'wrong') : '';
            return `<button type="button" class="mail-opt-btn ${cls}" data-mail-act="choose-option" data-mail-val="${esc(opt.id)}">${esc(interpolate(opt.label, cast))}</button>`;
          }).join('')}
        </div>
        ${res ? `<div class="mail-feedback ${res.isCorrect ? '' : 'err'}"><strong>${res.isCorrect ? '回信判断通过：' : '发现风险，请重新核对：'}</strong>${esc(res.feedback)}</div>` : ''}
      </div>
    `;
  }

  function labelForEvidenceKey(key, cast) {
    const found = hoChecklist.find((c) => c.evidenceKey === key);
    if (found?.label) return interpolate(found.label, cast);
    return key;
  }

  function renderEvidenceFormBox(mail, cast) {
    if (mail.replyMode !== 'evidence-form') return '';
    const keys = Array.isArray(mail.requiredEvidenceKeys) ? mail.requiredEvidenceKeys : [];
    const evMap = getEvidenceMap() || {};
    const items = keys.map((k) => {
      const ev = evMap[k];
      const ok = isVerifiedEvidenceEntry(ev);
      return {
        key: k,
        label: labelForEvidenceKey(k, cast),
        ok,
        summary: ev ? summarizeEvidenceEntry(ev) : '尚未完成对应操作或核验',
      };
    });
    const doneCount = items.filter((i) => i.ok).length;
    const missingCount = items.length - doneCount;

    return `
      <div class="mail-card-box ${missingCount > 0 ? 'warn' : ''}" data-testid="mail-evidence-gate">
        <strong>证据型交接回信核验（已达成 ${doneCount} / ${items.length} 项${missingCount > 0 ? ` · 尚缺 ${missingCount} 项` : ' · 全部就绪'}）</strong>
        <div style="display:grid;gap:.38em;">
          ${items.map((it) => `
            <div style="display:flex;align-items:flex-start;gap:.5em;font-size:.88em;padding:.38em .55em;background:#fff;border:1px solid ${it.ok ? '#b8e0cd' : '#e8c4be'};border-radius:.42em;">
              <span class="ag-exec-badge ${it.ok ? 'exec-sandbox' : 'exec-sim'}">${it.ok ? '✓ 已达成' : '✗ 缺失'}</span>
              <div style="min-width:0;flex:1;">
                <div><strong>${esc(it.label)}</strong> <small style="color:var(--mute);">[${esc(it.key)}]</small></div>
                <div style="color:var(--ink2);font-size:.86em;">${esc(it.summary)}</div>
              </div>
            </div>
          `).join('')}
        </div>
        <div>
          <button type="button" class="green" data-mail-act="open-handoff">
            ${missingCount > 0 ? '前往交接验收台查看缺失项' : '前往交接验收台提交并导出报告'}
          </button>
        </div>
      </div>
    `;
  }

  function render() {
    if (destroyed || !bodyEl) return;
    const cast = getCast();
    syncFromRuntimeEvidence(cast);
    const inboxList = getVisibleInbox();
    const unread = unreadCount();
    const q = state.search.trim().toLowerCase();
    const rawList = state.folder === 'sent' ? state.sent : inboxList;
    const activeMail = selectDefaultMail();
    if (state.folder === 'inbox' && activeMail) {
      markRead(activeMail.id);
    }

    const filtered = rawList.filter((m) => {
      if (!q) return true;
      const subj = interpolate(m.subject, cast).toLowerCase();
      const body = interpolate(m.body, cast).toLowerCase();
      return subj.includes(q) || body.includes(q);
    });

    const isFirstTaskMail = activeMail && state.folder === 'inbox'
      && ((predictionCfg?.actId && activeMail.actId === predictionCfg.actId) || inboxList[0]?.id === activeMail.id);

    let detailHtml = '<div class="blank">当前文件夹暂无邮件。</div>';
    if (activeMail) {
      const sender = state.folder === 'sent' ? cast.hero : cast.getRole(activeMail.fromRoleId);
      const subjectText = interpolate(activeMail.subject, cast);
      const bodyText = interpolate(activeMail.body, cast);
      const toText = state.folder === 'sent'
        ? activeMail.to
        : (activeMail.to || `${cast.hero.name}`);

      detailHtml = `
        <div class="letter">
          <h2>${esc(subjectText)}</h2>
          <header>
            ${cast.renderAvatar(state.folder === 'sent' ? cast.hero.id : activeMail.fromRoleId)}
            <div>
              <b>${esc(sender.name)}</b>${sender.title ? `　${esc(sender.title)}` : ''}
              <small>收件人：${esc(toText)}　·　${esc(activeMail.timestamp || '')}</small>
            </div>
            <span class="spacer"></span>
            ${state.folder === 'inbox' ? `<button type="button" data-mail-act="toggle-reply">快捷回信</button>` : ''}
          </header>
          <div class="letter-body">${esc(bodyText)}</div>
          ${Array.isArray(activeMail.attachments) && activeMail.attachments.length
            ? `<div class="attach-list">${activeMail.attachments.map(renderAttachmentButton).join('')}</div>`
            : ''}
          ${isFirstTaskMail ? renderPredictionBox(cast) : ''}
          ${state.folder === 'inbox' ? renderOptionReplyBox(activeMail, cast) : ''}
          ${state.folder === 'inbox' ? renderEvidenceFormBox(activeMail, cast) : ''}
          ${state.replyOpenFor === activeMail.id ? `
            <div class="mail-reply">
              <b>回复给 ${esc(sender.name)}</b>
              <textarea rows="3" maxlength="500" data-mail-draft="${esc(activeMail.id)}" placeholder="请输入合成业务回信内容（请勿包含真实隐私或密钥）">${esc(state.drafts[activeMail.id] || '')}</textarea>
              <button type="button" class="green" data-mail-act="send-reply" data-mail-val="${esc(activeMail.id)}">发送回信</button>
              <button type="button" data-mail-act="cancel-reply">收起</button>
            </div>
          ` : ''}
        </div>
      `;
    }

    bodyEl.innerHTML = `
      <div class="mail-app">
        <aside>
          <h3>星火邮箱</h3>
          <button type="button" class="mail-btn ${state.folder === 'inbox' ? 'active' : ''}" data-mail-act="folder" data-mail-val="inbox">
            <span>收件箱</span>
            ${unread ? `<i class="mail-unread">${unread}</i>` : `<small class="mail-total">${inboxList.length}</small>`}
          </button>
          <button type="button" class="mail-btn ${state.folder === 'sent' ? 'active' : ''}" data-mail-act="folder" data-mail-val="sent">
            <span>已发送</span>
            <small class="mail-total">${state.sent.length}</small>
          </button>
          <button type="button" class="mail-btn" data-mail-act="open-handoff">
            <span>交接验收台</span>
          </button>
          <div class="spacer"></div>
          <small>${esc(cast.hero.name)}<br>${esc(cast.hero.deskLabel || '')}</small>
        </aside>
        <nav>
          <div class="find">
            <input type="search" data-mail-search value="${esc(state.search)}" placeholder="搜索邮件主题或正文" aria-label="搜索邮件">
          </div>
          ${filtered.map((m) => {
            const sender = state.folder === 'sent' ? { name: m.to || '收件人' } : cast.getRole(m.fromRoleId);
            const isNew = state.folder === 'inbox' && !state.readMap[m.id];
            return `
              <button type="button" class="envelope ${m.id === state.selectedId ? 'on' : ''} ${isNew ? 'new' : ''}" data-mail-act="select" data-mail-val="${esc(m.id)}">
                <b>${esc(sender.name)}<small>${esc(m.timestamp || '')}</small></b>
                <strong>${esc(interpolate(m.subject, cast))}</strong>
                <span>${esc(interpolate(m.body, cast).slice(0, 40))}</span>
              </button>
            `;
          }).join('')}
          ${filtered.length ? '' : '<div class="blank">无匹配邮件</div>'}
        </nav>
        <section>${detailHtml}</section>
      </div>
    `;
  }

  function handleAction(act, val) {
    const cast = getCast();
    if (act === 'folder') {
      state.folder = val === 'sent' ? 'sent' : 'inbox';
      state.replyOpenFor = '';
      selectDefaultMail();
      render();
      return;
    }
    if (act === 'select') {
      state.selectedId = val;
      state.replyOpenFor = '';
      if (state.folder === 'inbox') markRead(val);
      render();
      return;
    }
    if (act === 'toggle-reply') {
      state.replyOpenFor = state.replyOpenFor === state.selectedId ? '' : state.selectedId;
      render();
      return;
    }
    if (act === 'cancel-reply') {
      state.replyOpenFor = '';
      render();
      return;
    }
    if (act === 'open-handoff') {
      bus?.emit?.('desktop:open-app', { appId: 'handoff-desk' });
      return;
    }
    if (act === 'open-att') {
      if (onOpenFile?.(val)) return;
      bus?.emit?.('desktop:open-app', { appId: 'file-explorer', params: { path: val } });
      return;
    }
    if (act === 'open-att-obj') {
      try {
        const obj = JSON.parse(val);
        if (obj.appId) {
          bus?.emit?.('desktop:open-app', { appId: obj.appId, params: obj });
        } else if (obj.sectionId) {
          bus?.emit?.('desktop:open-app', { appId: 'handbook', params: { sectionId: obj.sectionId } });
        } else if (obj.path) {
          if (!onOpenFile?.(obj.path)) {
            bus?.emit?.('desktop:open-app', { appId: 'file-explorer', params: { path: obj.path } });
          }
        }
      } catch {}
      return;
    }
    if (act === 'choose-prediction' && predictionCfg) {
      const choice = (predictionCfg.choices || []).find((c) => c.id === val);
      if (!choice) return;
      if (runtime && typeof runtime.recordPrediction === 'function') {
        const res = runtime.recordPrediction(choice.id);
        if (!res?.ok) {
          onToast?.(res?.message || '当前暂停状态，无法提交预测。');
          return;
        }
      }
      state.prediction = {
        choiceId: choice.id,
        label: interpolate(choice.label, cast),
        feedback: interpolate(choice.feedback || '', cast),
        isRecommended: Boolean(choice.isRecommended),
      };
      if (!runtime || typeof runtime.recordPrediction !== 'function') {
        const evKey = predictionCfg.evidenceKey || 'prediction';
        const entry = {
          key: evKey,
          stepKind: 'prediction',
          passed: true,
          choiceId: choice.id,
          label: state.prediction.label,
          detail: state.prediction.feedback,
          executionCategory: 'teaching-simulation',
          recordedAt: nowTimeLabel(),
        };
        onRecordEvidence?.(evKey, entry);
        bus?.emit?.('lesson:evidence-updated', { evidenceKey: evKey, entry, summary: state.prediction.label });
      }
      onToast?.(`已记录课前预测：${state.prediction.label.slice(0, 28)}`);
      render();
      return;
    }
    if (act === 'choose-option') {
      const mail = getVisibleInbox().find((m) => m.id === state.selectedId);
      const opt = mail?.replyOptions?.find((o) => o.id === val);
      if (!mail || !opt) return;
      const fb = interpolate(opt.feedback || '', cast);
      if (runtime && typeof runtime.replyMail === 'function') {
        const rtRes = runtime.replyMail(mail.id, opt.id);
        if (!rtRes?.ok) {
          onToast?.(rtRes?.message || '当前暂停状态，无法回信。');
          return;
        }
      }
      state.optionReplies[mail.id] = {
        optionId: opt.id,
        isCorrect: Boolean(opt.isCorrect),
        feedback: fb,
      };
      const evidencePatch = {};
      if (!runtime || typeof runtime.replyMail !== 'function') {
        if (opt.isCorrect && opt.effects?.evidenceKey) {
          const ek = opt.effects.evidenceKey;
          const entry = {
            key: ek,
            stepKind: 'mail-reply',
            passed: true,
            label: interpolate(opt.label, cast),
            detail: fb,
            executionCategory: 'teaching-simulation',
            recordedAt: nowTimeLabel(),
          };
          evidencePatch[ek] = entry;
          onRecordEvidence?.(ek, entry);
          bus?.emit?.('lesson:evidence-updated', { evidenceKey: ek, entry, summary: entry.label });
        }
        bus?.emit?.('app:mail-replied', {
          mailId: mail.id,
          optionId: opt.id,
          isCorrect: Boolean(opt.isCorrect),
          evidencePatch,
        });
      }
      if (opt.isCorrect) {
        state.sent.unshift({
          id: `sent-${Date.now()}`,
          to: cast.getRole(mail.fromRoleId).name,
          subject: `Re: ${interpolate(mail.subject, cast)}`,
          body: interpolate(opt.label, cast),
          timestamp: nowTimeLabel(),
        });
      }
      render();
      return;
    }
    if (act === 'send-reply') {
      const mail = getVisibleInbox().find((m) => m.id === val);
      const text = String(state.drafts[val] || '').trim();
      if (!mail || !text) {
        onToast?.('请先输入回信内容。');
        return;
      }
      if (hasSensitiveData(text)) {
        onToast?.('检测到敏感信息或密钥特征，请仅填写合成教学业务内容。');
        return;
      }
      const sender = cast.getRole(mail.fromRoleId);
      const sentItem = {
        id: `sent-${Date.now()}`,
        to: sender.name,
        subject: `Re: ${interpolate(mail.subject, cast)}`,
        body: text,
        timestamp: nowTimeLabel(),
      };
      state.sent.unshift(sentItem);
      state.drafts[val] = '';
      state.replyOpenFor = '';
      state.folder = 'sent';
      state.selectedId = sentItem.id;
      bus?.emit?.('app:mail-replied', {
        mailId: mail.id,
        optionId: null,
        isCorrect: true,
        replyText: text,
        evidencePatch: {},
      });
      onToast?.('回信已写入本机“已发送”。');
      render();
    }
  }

  function mount(el) {
    bodyEl = el;
    render();
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mail-act]');
      if (!btn || btn.disabled) return;
      handleAction(btn.dataset.mailAct, btn.dataset.mailVal || '');
    }, { signal: ac.signal });

    el.addEventListener('input', (e) => {
      if (e.target.matches('[data-mail-search]')) {
        state.search = e.target.value;
        render();
      } else if (e.target.matches('[data-mail-draft]')) {
        state.drafts[e.target.dataset.mailDraft] = e.target.value;
      }
    }, { signal: ac.signal });
  }

  function addMail(mailSpec) {
    if (!mailSpec?.id) return;
    if (state.dynamicInbox.some((m) => m.id === mailSpec.id)) return;
    state.dynamicInbox.unshift(mailSpec);
    onChromeChange?.();
    render();
  }

  function getDescriptor() {
    return {
      id: 'mail',
      label: '星火邮箱',
      title: '星火邮箱',
      icon: 'mail',
      order: 3,
      max: false,
      x: 8,
      y: 6,
      w: 78,
      h: 80,
      badge: unreadCount,
      mount,
      onShow: (params) => {
        if (params?.mailId) {
          state.folder = 'inbox';
          state.selectedId = params.mailId;
          markRead(params.mailId);
        }
        render();
      },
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
    addMail,
    refreshTemplates: render,
    getUnreadCount: unreadCount,
    getPrediction: () => state.prediction,
    getState: () => JSON.parse(JSON.stringify(state)),
    restoreState: (snap) => {
      if (!snap) return;
      Object.assign(state, snap);
      onChromeChange?.();
      render();
    },
    destroy,
  };
}

export default createSparkMail;
