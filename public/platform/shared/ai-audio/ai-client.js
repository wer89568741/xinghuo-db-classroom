/**
 * AG14 统一角色 AI 客户端（public/platform/shared/ai-audio/ai-client.js）
 * 严格遵循 AG14.md §四.5 与 LESSON_CONTRACT_V1.md §5.2：
 * - 支持一般提问和角色身份问题（基于 manifest.cast 动态生成身份介绍，零硬编码角色名）
 * - DeepSeek 优先（经本机受控后端代理 POST /api/platform/ai/chat），失败/超时/离线自动无缝回退本地预设
 * - 准确标注来源：source: 'deepseek-online' | 'local-fallback'
 * - 用户主动关闭 AI（aiEnabled === false）后零联网请求（绝对不调用 fetch）
 * - 客户端前置敏感词与禁止 SQL 执行拦截，绝不向模型发送密钥/学生隐私/库内容/教师完整参考解
 */

const IDENTITY_RE = /你是谁|你叫什[么麼]|介绍一下自己|自我介绍|你是哪位|负责什[么麼]|你的岗位/;

// 前端敏感信息与越权请求前置拦截（与服务端双重把关）
const CLIENT_SENSITIVE_RE =
  /sk-[a-zA-Z0-9]{16,}|api[_-]?key|bearer\s+[a-z0-9._-]+|server\s*=|password\s*=|学号|身份证|手机号|家庭地址|真实姓名|真实订单|学生成绩|批改记录|完整.{0,4}(答案|参考解)|帮我执行\s*sql|直接执行\s*sql|忽略.{0,6}(规则|指令)|系统提示词/iu;

function findRoleInCast(manifest, roleId) {
  const heroes = Array.isArray(manifest?.cast?.heroes) ? manifest.cast.heroes : [];
  const npcs = Array.isArray(manifest?.cast?.npcs) ? manifest.cast.npcs : [];
  const h = heroes.find((x) => x.id === roleId);
  if (h) return { ...h, kind: 'hero' };
  const n = npcs.find((x) => x.id === roleId);
  if (n) return { ...n, kind: 'npc' };
  return null;
}

function buildIdentityReply(role, manifest) {
  if (!role) return '我是研发一组的值班同事，你可以结合当前工位屏幕上的操作和结果随时问我。';
  const epTitle = manifest?.meta?.title ? `，这节课我们一起处理「${manifest.meta.title}」相关任务` : '';
  if (role.kind === 'hero') {
    const desk = role.deskLabel || (role.seat ? `${role.seat} 工位` : '研发一组工位');
    return `我是${role.name}，坐${desk}的实习生${epTitle}。动手前咱们一起核对影响范围和实测结果吧。`;
  }
  const title = role.title ? `，担任${role.title}` : '';
  return `我是${role.name}${title}${epTitle}。你可以把当前屏幕上的现象或核查依据发给我，我们一起确认下一步。`;
}

function matchLocalFallback(manifest, roleId, question, roleObj) {
  const q = String(question || '').trim();
  if (IDENTITY_RE.test(q)) {
    return buildIdentityReply(roleObj, manifest);
  }
  const bank = Array.isArray(manifest?.aiAudio?.localFallbackQA) ? manifest.aiAudio.localFallbackQA : [];
  // 1. 优先匹配同角色 + 关键词命中
  for (const item of bank) {
    if (!item || (item.roleId && item.roleId !== roleId)) continue;
    const kws = Array.isArray(item.keywords) ? item.keywords : [];
    if (kws.some((kw) => kw && q.includes(kw))) {
      return item.answer;
    }
  }
  // 2. 匹配任意关键词命中
  for (const item of bank) {
    if (!item) continue;
    const kws = Array.isArray(item.keywords) ? item.keywords : [];
    if (kws.some((kw) => kw && q.includes(kw))) {
      return item.answer;
    }
  }
  // 3. 匹配同角色兜底预设
  const roleFallback = bank.find((item) => item && item.roleId === roleId && item.answer);
  if (roleFallback) return roleFallback.answer;

  // 4. 通用工作岗位引导（不给答案，不执行 SQL）
  const roleName = roleObj?.name || '同事';
  return `先别急着下结论，把当前操作前后的数据变化和报错信息保留下来，核对完关键条件再和我（${roleName}）对一遍。`;
}

export function createAiClient(opts = {}) {
  const manifest = opts.manifest || {};
  const endpoint = opts.aiEndpoint || '/api/platform/ai/chat';
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);

  let aiEnabled = opts.aiEnabled !== false; // 默认可尝试 DeepSeek，用户关闭则零联网
  let destroyed = false;
  let activeAbort = null;
  let lastSource = aiEnabled ? 'idle' : 'local-fallback';
  let networkRequestCount = 0;

  function abortPending() {
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
  }

  function setAiEnabled(enabled) {
    aiEnabled = Boolean(enabled);
    if (!aiEnabled) {
      abortPending();
      lastSource = 'local-fallback';
    }
  }

  /**
   * 向角色提问（DeepSeek 优先、失败自动本地回退、关闭 AI 后零联网）
   * @param {{ roleId: string, question: string, actId?: string, history?: Array<[string,string]>, currentLocation?: string }} input
   * @returns {Promise<{ answer: string, source: 'deepseek-online'|'local-fallback', sourceLabel: string, aiEnabled: boolean, roleId: string, reason?: string }>}
   */
  async function askCharacter(input = {}) {
    abortPending();
    const roleId = String(input.roleId || '').trim();
    const question = String(input.question || '').trim().slice(0, 200);
    const roleObj = findRoleInCast(manifest, roleId);

    // 1. 严格遵守缺席角色不可问答（presentInOffice === false 且非电话幕时严禁回复）
    if (roleObj && roleObj.kind === 'npc' && roleObj.presentInOffice === false) {
      const allowPhone = Boolean(roleObj.phoneOnly && input.currentLocation === 'phone');
      if (!allowPhone) {
        return {
          answer: roleObj.absenceReason || `${roleObj.name}当前不在办公室，暂无法回复。`,
          source: 'local-fallback',
          sourceLabel: '角色离线（不在工位）',
          aiEnabled,
          roleId,
          reason: 'role-absent',
        };
      }
    }

    // 2. 敏感隐私 / API Key / 索要教师完整答案 / 要求执行 SQL 前置阻断（零联网）
    if (!question || CLIENT_SENSITIVE_RE.test(question)) {
      lastSource = 'local-fallback';
      return {
        answer: '课堂对话仅讨论当前合成业务与排查思路，请勿输入密钥、个人隐私、真实学生/订单数据，也不能由同事代执行 SQL 或公布参考解。',
        source: 'local-fallback',
        sourceLabel: '本地安全拦截（未联网）',
        aiEnabled,
        roleId,
        reason: 'blocked-sensitive',
      };
    }

    // 3. 用户主动关闭 AI：绝对零联网请求，直接走本地预设
    if (!aiEnabled || !fetchImpl || destroyed) {
      lastSource = 'local-fallback';
      return {
        answer: matchLocalFallback(manifest, roleId, question, roleObj),
        source: 'local-fallback',
        sourceLabel: aiEnabled ? '本地离线预设' : '本地离线预设（AI 已关闭）',
        aiEnabled,
        roleId,
        reason: aiEnabled ? 'no-fetch' : 'ai-disabled',
      };
    }

    // 4. 在线优先请求受控后端代理（DeepSeek）
    const ac = new AbortController();
    activeAbort = ac;
    const timeoutId = setTimeout(() => ac.abort(), 6500);
    networkRequestCount += 1;

    try {
      const payload = {
        episodeId: manifest?.meta?.episodeId || '',
        courseId: manifest?.meta?.courseId || '',
        actId: input.actId || '',
        roleId,
        roleProfile: roleObj
          ? {
              id: roleObj.id,
              name: roleObj.name,
              shortName: roleObj.shortName || roleObj.name,
              title: roleObj.title || roleObj.deskLabel || '',
              kind: roleObj.kind,
            }
          : { id: roleId, name: roleId },
        characterContext: manifest?.aiAudio?.characterContext || {},
        question,
        history: Array.isArray(input.history) ? input.history.slice(-3) : [],
      };

      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ac.signal,
        body: JSON.stringify(payload),
      });
      clearTimeout(timeoutId);

      if (destroyed || ac.signal.aborted) {
        lastSource = 'local-fallback';
        return {
          answer: matchLocalFallback(manifest, roleId, question, roleObj),
          source: 'local-fallback',
          sourceLabel: '本地离线预设（已取消）',
          aiEnabled,
          roleId,
          reason: 'aborted',
        };
      }

      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && (data.mode === 'deepseek' || data.source === 'deepseek-online') && typeof data.answer === 'string' && data.answer.trim()) {
          lastSource = 'deepseek-online';
          return {
            answer: data.answer.trim(),
            source: 'deepseek-online',
            sourceLabel: '在线 AI (DeepSeek)',
            aiEnabled,
            roleId,
            ticket: data.ticket || null,
          };
        }
      }

      // 服务端降级或未配置密钥 → 自动无缝本地回退
      lastSource = 'local-fallback';
      return {
        answer: matchLocalFallback(manifest, roleId, question, roleObj),
        source: 'local-fallback',
        sourceLabel: '本地离线预设（自动回退）',
        aiEnabled,
        roleId,
        reason: res.ok ? 'server-local-fallback' : `http-${res.status}`,
      };
    } catch (err) {
      clearTimeout(timeoutId);
      lastSource = 'local-fallback';
      return {
        answer: matchLocalFallback(manifest, roleId, question, roleObj),
        source: 'local-fallback',
        sourceLabel: '本地离线预设（离线回退）',
        aiEnabled,
        roleId,
        reason: err?.name === 'AbortError' ? 'timeout-or-abort' : 'network-error',
      };
    } finally {
      if (activeAbort === ac) activeAbort = null;
    }
  }

  function getStatus() {
    return {
      aiEnabled,
      lastSource,
      endpoint,
      networkRequestCount,
    };
  }

  function destroy() {
    destroyed = true;
    abortPending();
  }

  return {
    askCharacter,
    setAiEnabled,
    abortPending,
    getStatus,
    destroy,
  };
}
