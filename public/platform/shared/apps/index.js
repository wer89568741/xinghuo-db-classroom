/**
 * AG14 共享办公软件套件统一入口（原生 ESM，零硬编码）
 * 对齐 LESSON_CONTRACT_V1.md §5.2：
 *   export function createSharedApps(ctx)
 * 返回：
 *   { getAppDescriptor(appId), listAppDescriptors(), notifyLabResult(result),
 *     refreshTemplates(), destroy(), ... }
 * 内置标准应用 ID：
 *   - mail（星火邮箱）
 *   - chat（工作群聊）
 *   - handbook（值班手册）
 *   - business-viewer（业务单据台）
 *   - handoff-desk（交接验收台）
 *   - file-explorer（此电脑/资源管理器）
 *   - recycle-bin（回收站）
 */

import { platformBus } from '../../core/platform-bus.js';
import { createFileExplorer } from '../desktop/explorer.js';
import { createSparkMail } from './spark-mail.js';
import { createWorkChat } from './work-chat.js';
import { createHandbook } from './handbook.js';
import { createBusinessViewer } from './business-viewer.js';
import { createHandoffDesk } from './handoff-desk.js';
import {
  resolveCast,
  interpolate,
  formatExecCategory,
  hasSensitiveData,
  isVerifiedEvidenceEntry,
  summarizeEvidenceEntry,
} from './shared-utils.js';

let appsStyleLoaded = false;

export function ensureAppsStyles() {
  if (appsStyleLoaded || typeof document === 'undefined') return;
  appsStyleLoaded = true;
  const href = new URL('./apps.css', import.meta.url).href;
  if (!document.querySelector('link[data-ag14-style="apps.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.ag14Style = 'apps.css';
    document.head.appendChild(link);
  }
}

export function createSharedApps(ctx = {}) {
  ensureAppsStyles();

  const manifest = ctx.manifest || {};
  const runtime = ctx.runtime || null;
  const bus = ctx.bus || platformBus;
  const busScope = typeof bus.createScope === 'function' ? bus.createScope() : null;

  let destroyed = false;
  let boundDesktop = ctx.desktop || null;
  const rtInit = runtime?.getState?.() || null;

  let activeHeroId = ctx.heroId || rtInit?.heroId || manifest?.cast?.heroes?.[0]?.id || '';
  let currentActId = ctx.actId || runtime?.getCurrentAct?.()?.id || manifest?.acts?.[0]?.id || '';
  let currentActIndex = Number(ctx.actIndex || (rtInit ? rtInit.actIndex + 1 : 1));
  let currentRunMode = ctx.runMode
    || (rtInit?.runMode === 'real' ? 'real' : (manifest?.lab?.executionCategory || 'teaching-simulation'));
  let quiet = Boolean(ctx.quiet ?? rtInit?.quiet);
  let paused = Boolean(ctx.paused ?? rtInit?.paused);

  const evidenceMap = { ...(ctx.initialEvidence || {}), ...(rtInit?.evidence || {}) };

  function recordEvidence(key, entry) {
    if (!key) return;
    evidenceMap[key] = entry;
    if (runtime && typeof runtime.recordEvidence === 'function') {
      const exec = formatExecCategory(entry?.executionCategory || currentRunMode);
      runtime.recordEvidence(key, entry, {
        executionCategory: exec.key,
        executionLabel: exec.label,
      });
    }
    ctx.onEvidence?.(key, entry);
  }

  function getEvidenceMap() {
    const fromRt = runtime?.getState?.()?.evidence || {};
    const fromCb = typeof ctx.getEvidenceMap === 'function' ? (ctx.getEvidenceMap() || {}) : {};
    return { ...evidenceMap, ...fromRt, ...fromCb };
  }

  function onToast(notice) {
    if (quiet || paused) return;
    if (typeof ctx.onToast === 'function') {
      ctx.onToast(notice);
    } else if (typeof boundDesktop?.notify === 'function') {
      boundDesktop.notify(notice);
    }
  }

  function onChromeChange() {
    ctx.onChromeChange?.();
    boundDesktop?.render?.();
  }

  function onPulse(appId, opts) {
    if (quiet || paused) return;
    boundDesktop?.pulseApp?.(appId, opts);
  }

  const sharedCallbacks = {
    manifest,
    runtime,
    bus,
    aiAudio: ctx.aiAudio || null,
    getHeroId: () => runtime?.getState?.()?.heroId || activeHeroId,
    getCurrentActId: () => runtime?.getCurrentAct?.()?.id || currentActId,
    getCurrentActIndex: () => {
      const rtIdx = runtime?.getState?.()?.actIndex;
      return Number.isFinite(rtIdx) ? rtIdx + 1 : currentActIndex;
    },
    getRunMode: () => {
      const rtMode = runtime?.getState?.()?.runMode;
      if (rtMode === 'real') return 'live';
      return currentRunMode;
    },
    getEvidenceMap,
    isQuiet: () => Boolean(runtime?.getState?.()?.quiet ?? quiet),
    isPaused: () => Boolean(runtime?.getState?.()?.paused ?? paused),
    onRecordEvidence: recordEvidence,
    onChromeChange,
    onPulse,
    onToast,
  };

  const explorer = createFileExplorer({
    vfs: ctx.vfs || manifest?.desktop?.vfs || null,
    runMode: currentRunMode,
    listVerifiedFiles: ctx.listVerifiedFiles || null,
    bus,
    onOpenFile: (file) => {
      if (typeof ctx.onOpenFile === 'function') return ctx.onOpenFile(file);
      if (typeof boundDesktop?.openFile === 'function') return boundDesktop.openFile(file);
      return false;
    },
    onToast: (msg) => onToast({ title: '文件保护提示', text: msg }),
    onChange: onChromeChange,
  });

  const mail = createSparkMail({
    ...sharedCallbacks,
    onOpenFile: (filePath) => explorer.openFileByPath(filePath),
  });
  const chat = createWorkChat(sharedCallbacks);
  const handbook = createHandbook(sharedCallbacks);
  const businessViewer = createBusinessViewer(sharedCallbacks);
  const handoffDesk = createHandoffDesk({
    ...sharedCallbacks,
    customFields: ctx.customHandoffFields || null,
  });

  const manifestIcons = Array.isArray(manifest?.desktop?.icons) ? manifest.desktop.icons : [];
  function applyIconMeta(desc) {
    const match = manifestIcons.find((ic) => (
      ic.appId === desc.id
      || ic.id === desc.id
      || (Array.isArray(desc.aliases) && desc.aliases.includes(ic.appId))
    ));
    if (!match) return desc;
    return {
      ...desc,
      label: match.label || desc.label,
      icon: match.icon || desc.icon,
      visibleFromAct: match.visibleFromAct ?? desc.visibleFromAct,
    };
  }

  const descriptorMap = new Map();
  const aliasMap = new Map();
  const allDescriptors = [
    ...explorer.getDescriptors(),
    mail.getDescriptor(),
    chat.getDescriptor(),
    handbook.getDescriptor(),
    businessViewer.getDescriptor(),
    handoffDesk.getDescriptor(),
  ].map(applyIconMeta);

  for (const d of allDescriptors) {
    descriptorMap.set(d.id, d);
    if (Array.isArray(d.aliases)) {
      for (const al of d.aliases) aliasMap.set(al, d.id);
    }
  }

  function getAppDescriptor(appId) {
    const key = descriptorMap.has(appId) ? appId : (aliasMap.get(appId) || appId);
    return descriptorMap.get(key) || null;
  }

  function listAppDescriptors() {
    return Array.from(descriptorMap.values()).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
  }

  function notifyLabResult(result) {
    if (destroyed || !result) return;
    if (result.evidencePatch && typeof result.evidencePatch === 'object') {
      for (const [k, v] of Object.entries(result.evidencePatch)) {
        if (k && v) evidenceMap[k] = v;
      }
    }
    chat.notifyLabResult(result);
    businessViewer.notifyLabResult(result);
    handoffDesk.notifyLabResult(result);
    handbook.refreshTemplates();
    mail.refreshTemplates();
  }

  function refreshTemplates() {
    if (destroyed) return;
    mail.refreshTemplates();
    chat.refreshTemplates();
    handbook.refreshTemplates();
    businessViewer.refreshTemplates();
    handoffDesk.refreshTemplates();
    onChromeChange();
  }

  function bindDesktop(desk) {
    boundDesktop = desk || null;
  }

  // 订阅平台总线标准事件（对齐 LESSON_CONTRACT_V1 §5.1）
  if (busScope) {
    busScope.on('lesson:hero-changed', (payload) => {
      if (payload?.heroId) {
        activeHeroId = payload.heroId;
        refreshTemplates();
      }
    });
    busScope.on('lesson:act-changed', (payload) => {
      if (payload?.actId) {
        currentActId = payload.actId;
        const foundIdx = Array.isArray(manifest?.acts)
          ? manifest.acts.findIndex((a) => a.id === payload.actId)
          : -1;
        if (foundIdx >= 0) currentActIndex = foundIdx + 1;
      } else if (Number.isFinite(payload?.actIndex)) {
        currentActIndex = payload.actIndex + 1;
      }
      if (payload?.runMode) {
        currentRunMode = payload.runMode === 'real' ? 'live' : payload.runMode;
        explorer.setRunMode(currentRunMode);
      }
      chat.triggerActMessages(currentActId, { silent: Boolean(payload?.isJumpIn) });
      refreshTemplates();
    });
    busScope.on('lesson:runmode-changed', (payload) => {
      if (payload?.runMode) {
        currentRunMode = payload.runMode === 'real' ? 'live' : (manifest?.lab?.executionCategory || 'teaching-simulation');
        explorer.setRunMode(currentRunMode);
        refreshTemplates();
      }
    });
    busScope.on('lesson:evidence-updated', (payload) => {
      if (payload?.evidenceKey && payload?.entry) {
        evidenceMap[payload.evidenceKey] = payload.entry;
      }
      refreshTemplates();
    });
    busScope.on('lab:compute-result', (payload) => {
      if (payload?.result) {
        notifyLabResult({ ...payload.result, action: payload.action, toolId: payload.toolId });
      }
    });
    busScope.on('app:mail-replied', (payload) => {
      if (payload?.isCorrect) {
        chat.triggerEvent(`mail_replied_${payload.mailId}`);
      } else if (payload && payload.isCorrect === false) {
        chat.triggerEvent(`mail_wrong_${payload.mailId}`);
      }
      refreshTemplates();
    });
    busScope.on('app:handoff-submitted', (payload) => {
      if (!payload?.partial) {
        chat.triggerEvent('handoff_ready');
        const ep = String(manifest?.meta?.episodeId || '').toLowerCase();
        if (ep) chat.triggerEvent(`${ep}_handoff_ready`);
      }
    });
    busScope.on('teacher:quiet-changed', (payload) => {
      quiet = Boolean(payload?.quietMode);
      onChromeChange();
    });
    busScope.on('teacher:pause-changed', (payload) => {
      paused = Boolean(payload?.paused);
    });
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    busScope?.dispose?.();
    boundDesktop = null;
    try { explorer.destroy(); } catch {}
    try { mail.destroy(); } catch {}
    try { chat.destroy(); } catch {}
    try { handbook.destroy(); } catch {}
    try { businessViewer.destroy(); } catch {}
    try { handoffDesk.destroy(); } catch {}
    descriptorMap.clear();
    aliasMap.clear();
  }

  return {
    getAppDescriptor,
    listAppDescriptors,
    notifyLabResult,
    refreshTemplates,
    bindDesktop,
    instances: { explorer, mail, chat, handbook, businessViewer, handoffDesk },
    getEvidenceMap,
    setRunMode(mode) {
      currentRunMode = mode;
      explorer.setRunMode(mode);
      refreshTemplates();
    },
    getState() {
      return {
        explorer: explorer.getState(),
        mail: mail.getState(),
        chat: chat.getState(),
        handbook: handbook.getState(),
        businessViewer: businessViewer.getState(),
        handoffDesk: handoffDesk.getState(),
        evidenceMap: JSON.parse(JSON.stringify(evidenceMap)),
      };
    },
    restoreState(snap) {
      if (!snap) return;
      if (snap.evidenceMap) Object.assign(evidenceMap, snap.evidenceMap);
      if (snap.explorer) explorer.restoreState(snap.explorer);
      if (snap.mail) mail.restoreState(snap.mail);
      if (snap.chat) chat.restoreState(snap.chat);
      if (snap.handbook) handbook.restoreState(snap.handbook);
      if (snap.businessViewer) businessViewer.restoreState(snap.businessViewer);
      if (snap.handoffDesk) handoffDesk.restoreState(snap.handoffDesk);
      refreshTemplates();
    },
    destroy,
  };
}

export {
  createSparkMail,
  createWorkChat,
  createHandbook,
  createBusinessViewer,
  createHandoffDesk,
  resolveCast,
  interpolate,
  formatExecCategory,
  hasSensitiveData,
  isVerifiedEvidenceEntry,
  summarizeEvidenceEntry,
};

export default { createSharedApps, ensureAppsStyles };
