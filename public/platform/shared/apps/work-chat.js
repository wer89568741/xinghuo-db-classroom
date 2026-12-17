/**
 * AG14 共享办公应用：工作群聊（WorkChat / IM）
 * - 完全由 manifest.apps.chat 与 manifest.aiAudio 驱动，零角色姓名/课号硬编码。
 * - 支持：多频道（工作群/邻座私信）、未读红点、动态事件触发同事反馈与业务告警、
 *   操作结果自动联动（lab:compute-result / app:mail-replied / lesson:act-changed）、
 *   输入中状态动画、同事提问（接入 aiAudio.askCharacter 或 localFallbackQA）、
 *   尊重 F7 安静模式与 F8 暂停。
 */

import {
  esc,
  resolveCast,
  interpolate,
  hasSensitiveData,
  nowTimeLabel,
} from './shared-utils.js';

export function createWorkChat(ctx = {}) {
  const {
    manifest = {},
    bus = null,
    aiAudio = null,
    getHeroId = () => manifest?.cast?.heroes?.[0]?.id || '',
    getCurrentActId = () => manifest?.acts?.[0]?.id || '',
    isQuiet = () => false,
    isPaused = () => false,
    onChromeChange = null,
    onPulse = null,
    onToast = null,
  } = ctx;

  const ac = new AbortController();
  let destroyed = false;
  let bodyEl = null;
  let activeWinFocused = false;
  const timers = new Set();

  const chatCfg = manifest?.apps?.chat || {};
  const rawChannels = Array.isArray(chatCfg.channels) && chatCfg.channels.length
    ? chatCfg.channels
    : [{ id: 'default-group', name: '项目协同群', members: [] }];
  const scriptedMessages = Array.isArray(chatCfg.messages) ? chatCfg.messages : [];
  const fallbackQA = Array.isArray(manifest?.aiAudio?.localFallbackQA) ? manifest.aiAudio.localFallbackQA : [];

  const state = {
    activeChannelId: rawChannels[0].id,
    search: '',
    mentionRoleId: '',
    drafts: {},        // channelId -> string
    threads: {},       // channelId -> [{ id, senderRoleId, text, at, alert?, source? }]
    readCounts: {},    // channelId -> number
    firedIds: {},      // scripted msg id -> true
    typing: null,      // { channelId, roleId }
    asking: false,
  };

  for (const ch of rawChannels) {
    state.threads[ch.id] = [];
    state.readCounts[ch.id] = 0;
  }

  function getCast() {
    return resolveCast(manifest, getHeroId());
  }

  function resolveChannelName(ch, cast) {
    return interpolate(ch.name || ch.id, cast);
  }

  function unreadInChannel(chId) {
    const list = state.threads[chId] || [];
    const seen = state.readCounts[chId] || 0;
    return Math.max(0, list.length - seen);
  }

  function totalUnread() {
    if (isQuiet()) return 0;
    return rawChannels.reduce((sum, ch) => sum + unreadInChannel(ch.id), 0);
  }

  function markChannelRead(chId) {
    const list = state.threads[chId] || [];
    state.readCounts[chId] = list.length;
    onChromeChange?.();
  }

  function pushMessage(channelId, msgSpec, { silent = false, urgent = false } = {}) {
    if (destroyed) return;
    const chId = state.threads[channelId] ? channelId : rawChannels[0].id;
    const list = (state.threads[chId] ||= []);
    const cast = getCast();
    const senderRoleId = msgSpec.senderRoleId || 'system';
    const entry = {
      id: msgSpec.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderRoleId,
      rawText: msgSpec.text || '',
      at: msgSpec.at || nowTimeLabel(),
      alert: Boolean(msgSpec.alert),
      source: msgSpec.source || '',
    };
    list.push(entry);
    if (list.length > 120) {
      list.shift();
      state.readCounts[chId] = Math.max(0, (state.readCounts[chId] || 0) - 1);
    }

    const isSelf = senderRoleId === cast.hero.id || senderRoleId === 'hero';
    if (isSelf || (activeWinFocused && state.activeChannelId === chId)) {
      markChannelRead(chId);
    } else if (!silent && !isQuiet() && !isPaused()) {
      const sender = cast.getRole(senderRoleId);
      onPulse?.('chat', { urgent });
      onToast?.({
        title: `${sender.name} · 工作群聊`,
        text: interpolate(entry.rawText, cast),
        appId: 'chat',
        params: { channelId: chId },
      });
    }

    onChromeChange?.();
    render();
    scrollBottom();
  }

  function deliverScriptedMessage(m, { silent = false } = {}) {
    if (!m || state.firedIds[m.id]) return;
    state.firedIds[m.id] = true;
    const urgent = m.mood === 'urgent' || m.mood === 'anxious' || Boolean(m.alert);
    pushMessage(m.channelId || rawChannels[0].id, {
      id: m.id,
      senderRoleId: m.senderRoleId || 'partner',
      text: m.text,
      alert: urgent,
    }, { silent, urgent });
  }

  function triggerActMessages(actId, { silent = false } = {}) {
    for (const m of scriptedMessages) {
      const triggerOn = m.triggerOn || 'act-enter';
      if (triggerOn === 'act-enter' && (!m.actId || m.actId === actId)) {
        deliverScriptedMessage(m, { silent });
      }
    }
  }

  function triggerEvent(eventName, payload = {}) {
    if (!eventName || destroyed) return;
    for (const m of scriptedMessages) {
      if (m.triggerOn === 'event' && m.triggerEvent === eventName) {
        deliverScriptedMessage(m, { silent: Boolean(payload.silent) });
      }
    }
  }

  function notifyLabResult(result) {
    if (!result || destroyed) return;
    if (result.chatTriggerEvent) {
      triggerEvent(result.chatTriggerEvent, { result });
    }
    if (result.businessMessage) {
      const cast = getCast();
      const chId = rawChannels[0].id;
      const roleId = result.ok ? 'partner' : (manifest?.cast?.npcs?.[0]?.id || 'partner');
      const prefix = result.ok ? '【结果反馈】' : '【异常告警】';
      pushMessage(chId, {
        senderRoleId: roleId,
        text: `${prefix}${interpolate(result.businessMessage, cast)}`,
        alert: !result.ok,
      }, { urgent: !result.ok });
    }
  }

  function localAnswerFor(roleId, question, cast) {
    const q = String(question || '').trim();
    const role = cast.getRole(roleId);
    if (/你是谁|你叫什么|自我介绍|介绍自己/.test(q)) {
      return `我是${role.name}（${role.title || '团队成员'}），随时可以一起核对本课任务与实验证据。`;
    }
    for (const item of fallbackQA) {
      if (item.roleId && item.roleId !== roleId && item.roleId !== 'any') continue;
      const kws = Array.isArray(item.keywords) ? item.keywords : [];
      if (kws.some((kw) => kw && q.includes(kw))) {
        return interpolate(item.answer, cast);
      }
    }
    for (const item of fallbackQA) {
      const kws = Array.isArray(item.keywords) ? item.keywords : [];
      if (kws.some((kw) => kw && q.includes(kw))) {
        return interpolate(item.answer, cast);
      }
    }
    return `收到你的问题：“${q.slice(0, 40)}”。建议先对照值班手册检查本课的核心输入与边界条件，再在实验工具里验证结果变化。`;
  }

  function getReplyTargetRoleId(ch, cast) {
    const members = Array.isArray(ch?.members) ? ch.members : [];
    const candidates = members
      .map((id) => (id === 'partner' ? cast.partner.id : id))
      .filter((id) => id !== cast.hero.id);
    if (state.mentionRoleId && candidates.includes(state.mentionRoleId)) {
      return state.mentionRoleId;
    }
    return candidates[0] || cast.partner.id;
  }

  async function sendUserMessage(overrideText) {
    if (destroyed || isPaused() || state.asking) return;
    const cast = getCast();
    const ch = rawChannels.find((c) => c.id === state.activeChannelId) || rawChannels[0];
    const raw = (overrideText ?? state.drafts[ch.id] ?? '').trim();
    if (!raw) return;
    if (raw.length > 220 || hasSensitiveData(raw)) {
      onToast?.('请仅输入 220 字以内的教学业务问题，切勿包含密钥或真实个人隐私。');
      return;
    }

    const targetRoleId = getReplyTargetRoleId(ch, cast);
    const targetRole = cast.getRole(targetRoleId);
    state.drafts[ch.id] = '';
    pushMessage(ch.id, {
      senderRoleId: cast.hero.id,
      text: (ch.members?.length || 0) > 2 ? `@${targetRole.name} ${raw}` : raw,
    }, { silent: true });

    bus?.emit?.('app:chat-send', {
      channelId: ch.id,
      message: { senderRoleId: cast.hero.id, targetRoleId, text: raw },
    });

    state.asking = true;
    state.typing = { channelId: ch.id, roleId: targetRoleId };
    render();
    scrollBottom();

    let answerText = '';
    let sourceLabel = '本地对白';
    try {
      if (aiAudio && typeof aiAudio.askCharacter === 'function') {
        const res = await aiAudio.askCharacter({ roleId: targetRoleId, question: raw });
        if (!destroyed && res?.answer) {
          answerText = interpolate(res.answer, cast);
          sourceLabel = res.source === 'deepseek-online' ? '在线模型' : '本地对白';
        }
      }
    } catch {
      // 失败自动回退本地对白
    }

    if (destroyed) return;
    if (!answerText) {
      answerText = localAnswerFor(targetRoleId, raw, cast);
      sourceLabel = '本地对白';
    }

    const t = setTimeout(() => {
      timers.delete(t);
      if (destroyed) return;
      state.asking = false;
      state.typing = null;
      pushMessage(ch.id, {
        senderRoleId: targetRoleId,
        text: answerText,
        source: sourceLabel,
      }, { silent: true });
    }, 260);
    timers.add(t);
  }

  function scrollBottom() {
    if (!bodyEl) return;
    const log = bodyEl.querySelector('.chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  }

  function render() {
    if (destroyed || !bodyEl) return;
    const cast = getCast();
    const activeCh = rawChannels.find((c) => c.id === state.activeChannelId) || rawChannels[0];
    const q = state.search.trim().toLowerCase();
    const list = state.threads[activeCh.id] || [];
    const targetRoleId = getReplyTargetRoleId(activeCh, cast);

    const mentionCandidates = (Array.isArray(activeCh.members) ? activeCh.members : [])
      .map((id) => (id === 'partner' ? cast.partner.id : id))
      .filter((id) => id !== cast.hero.id);
    if (!mentionCandidates.length) mentionCandidates.push(cast.partner.id);

    const quickPrompts = fallbackQA.slice(0, 3).map((qa) => qa.keywords?.[0]).filter(Boolean);
    const suggestions = quickPrompts.length
      ? quickPrompts.map((kw) => `请问关于“${kw}”怎么核查？`)
      : ['这步操作的关键核对点是什么？', '哪些内容需要留证交接？'];

    bodyEl.innerHTML = `
      <div class="im">
        <aside>
          <div class="find">
            <input type="search" data-chat-search value="${esc(state.search)}" placeholder="搜索频道或历史消息" aria-label="搜索聊天">
          </div>
          ${rawChannels.map((ch) => {
            const name = resolveChannelName(ch, cast);
            const chMsgs = state.threads[ch.id] || [];
            const last = chMsgs.at(-1);
            const match = !q
              || name.toLowerCase().includes(q)
              || chMsgs.some((m) => interpolate(m.rawText, cast).toLowerCase().includes(q));
            if (!match) return '';
            const n = isQuiet() ? 0 : unreadInChannel(ch.id);
            const isGroup = (ch.members?.length || 0) > 2;
            const preview = last
              ? `${cast.getRole(last.senderRoleId).shortName}：${interpolate(last.rawText, cast)}`
              : (isGroup ? '业务协同群' : '同事私聊');
            return `
              <button type="button" class="contact ${ch.id === activeCh.id ? 'active' : ''}" data-chat-act="channel" data-chat-val="${esc(ch.id)}">
                ${cast.renderAvatar(isGroup ? 'group' : cast.partner.id)}
                <span><b>${esc(name)}</b><small>${esc(preview)}</small></span>
                ${n ? `<i>${n}</i>` : ''}
              </button>
            `;
          }).join('')}
        </aside>
        <section>
          <header>
            <b>${esc(resolveChannelName(activeCh, cast))}</b>
            <small>${(activeCh.members?.length || 2)} 人在线</small>
            <span class="spacer"></span>
          </header>
          <div class="chat-log">
            ${list.length ? list.map((m) => {
              const role = cast.getRole(m.senderRoleId);
              const mine = m.senderRoleId === cast.hero.id || m.senderRoleId === 'hero';
              return `
                <div class="speech ${mine ? 'mine' : ''} ${m.alert ? 'alert' : ''}">
                  ${cast.renderAvatar(m.senderRoleId)}
                  <div>
                    <small>${esc(role.name)}　${esc(m.at)}${m.source ? ` · ${esc(m.source)}` : ''}</small>
                    <div class="bubble">${esc(interpolate(m.rawText, cast))}</div>
                  </div>
                </div>
              `;
            }).join('') : '<div class="blank">暂无消息，可直接向同事提问或完成操作触发动态反馈。</div>'}
            ${state.typing && state.typing.channelId === activeCh.id
              ? `<div class="ag-typing">${esc(cast.getRole(state.typing.roleId).name)} 正在输入…</div>`
              : ''}
          </div>
          <div class="post">
            <div class="suggestions">
              ${mentionCandidates.length > 1 ? `
                <select data-chat-mention aria-label="选择提问同事">
                  ${mentionCandidates.map((rid) => `<option value="${esc(rid)}" ${rid === targetRoleId ? 'selected' : ''}>@${esc(cast.getRole(rid).name)}</option>`).join('')}
                </select>
              ` : ''}
              ${suggestions.map((s) => `<button type="button" data-chat-act="quick" data-chat-val="${esc(s)}" ${state.asking ? 'disabled' : ''}>${esc(s)}</button>`).join('')}
            </div>
            <div class="message-entry">
              <textarea rows="2" maxlength="220" data-chat-input placeholder="输入消息，按 Enter 发送（Shift+Enter 换行）">${esc(state.drafts[activeCh.id] || '')}</textarea>
              <button type="button" class="green" data-chat-act="send" ${state.asking ? 'disabled' : ''}>发送</button>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  function mount(el) {
    bodyEl = el;
    activeWinFocused = true;
    markChannelRead(state.activeChannelId);
    render();
    scrollBottom();

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-chat-act]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.chatAct;
      const val = btn.dataset.chatVal || '';
      if (act === 'channel') {
        state.activeChannelId = val;
        markChannelRead(val);
        render();
        scrollBottom();
      } else if (act === 'quick') {
        sendUserMessage(val);
      } else if (act === 'send') {
        sendUserMessage();
      }
    }, { signal: ac.signal });

    el.addEventListener('input', (e) => {
      if (e.target.matches('[data-chat-search]')) {
        state.search = e.target.value;
        render();
      } else if (e.target.matches('[data-chat-input]')) {
        state.drafts[state.activeChannelId] = e.target.value;
      }
    }, { signal: ac.signal });

    el.addEventListener('change', (e) => {
      if (e.target.matches('[data-chat-mention]')) {
        state.mentionRoleId = e.target.value;
      }
    }, { signal: ac.signal });

    el.addEventListener('keydown', (e) => {
      if (e.target.matches('[data-chat-input]') && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        sendUserMessage();
      }
    }, { signal: ac.signal });
  }

  // 初始幕次消息静默载入
  triggerActMessages(getCurrentActId(), { silent: true });

  function getDescriptor() {
    return {
      id: 'chat',
      aliases: ['im'],
      label: '工作群聊',
      title: '工作群聊',
      icon: 'im',
      order: 4,
      max: false,
      x: 11,
      y: 7,
      w: 74,
      h: 78,
      badge: totalUnread,
      mount,
      onShow: (params) => {
        activeWinFocused = true;
        if (params?.channelId && state.threads[params.channelId]) {
          state.activeChannelId = params.channelId;
        }
        markChannelRead(state.activeChannelId);
        render();
        scrollBottom();
      },
      onFocus: () => {
        activeWinFocused = true;
        markChannelRead(state.activeChannelId);
      },
      onClose: () => {
        activeWinFocused = false;
      },
      destroy,
    };
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    ac.abort();
    for (const t of timers) clearTimeout(t);
    timers.clear();
    bodyEl = null;
  }

  return {
    getDescriptor,
    pushMessage,
    triggerActMessages,
    triggerEvent,
    notifyLabResult,
    refreshTemplates: render,
    getUnreadCount: totalUnread,
    getState: () => JSON.parse(JSON.stringify({
      activeChannelId: state.activeChannelId,
      threads: state.threads,
      readCounts: state.readCounts,
      firedIds: state.firedIds,
    })),
    restoreState: (snap) => {
      if (!snap) return;
      if (snap.activeChannelId) state.activeChannelId = snap.activeChannelId;
      if (snap.threads) state.threads = JSON.parse(JSON.stringify(snap.threads));
      if (snap.readCounts) state.readCounts = { ...snap.readCounts };
      if (snap.firedIds) state.firedIds = { ...snap.firedIds };
      onChromeChange?.();
      render();
    },
    destroy,
  };
}

export default createWorkChat;
