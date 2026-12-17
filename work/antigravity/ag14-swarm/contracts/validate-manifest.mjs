/**
 * AG14 统一单课契约 v1 校验器（零外部依赖，Node/浏览器双端兼容）
 * 供各课 verify.mjs、课堂加载器与 qa-verifier-1 共用。
 */

const PROTECTED_DB_NAMES = new Set([
  'xiangnong_lab',
  'xiangnong_lab_full',
  'xiangnong_lab_diff',
  'xiangnong_lab_time',
  'xn24_01',
]);

const FORBIDDEN_SECRET_RE = /sk-[a-zA-Z0-9]{16,}/;
const FORBIDDEN_PII_KEYS = new Set([
  'studentId',
  'studentName',
  'studentNumber',
  'idCard',
  'realScore',
  'apiKey',
  'DASHSCOPE_API_KEY',
  'DEEPSEEK_API_KEY',
]);

export function scanSensitive(value, path = 'root', issues = []) {
  if (value === null || value === undefined) return issues;
  if (typeof value === 'string') {
    if (FORBIDDEN_SECRET_RE.test(value)) {
      issues.push(`[安全] ${path} 检测到疑似明文 API Key`);
    }
    return issues;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => scanSensitive(v, `${path}[${i}]`, issues));
    return issues;
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_PII_KEYS.has(k) && v !== null && v !== undefined && v !== '') {
        issues.push(`[安全] ${path}.${k} 禁止存储敏感隐私或密钥字段`);
      }
      scanSensitive(v, `${path}.${k}`, issues);
    }
  }
  return issues;
}

export function validateLessonManifest(manifest) {
  const errors = [];
  const warnings = [];

  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, errors: ['manifest 必须是非空 JSON 对象'], warnings };
  }

  if (manifest.contractVersion !== 'ag14.lesson.v1') {
    errors.push(`contractVersion 必须为 "ag14.lesson.v1"，实际为 ${JSON.stringify(manifest.contractVersion)}`);
  }

  // meta
  const m = manifest.meta;
  if (!m || typeof m !== 'object') {
    errors.push('缺少 meta 对象');
  } else {
    for (const f of ['courseId', 'episodeId', 'title', 'storyTitle', 'subtitle', 'stageId', 'stageLabel', 'room', 'format']) {
      if (typeof m[f] !== 'string' || !m[f].trim()) errors.push(`meta.${f} 必须为非空字符串`);
    }
    if (!Number.isInteger(m.lessonNo) || m.lessonNo < 1) errors.push('meta.lessonNo 必须为正整数');
    if (!Number.isInteger(m.week) || m.week < 1) errors.push('meta.week 必须为正整数');
    if (!Array.isArray(m.tickets)) errors.push('meta.tickets 必须为数组');
    if (!Array.isArray(m.knowledgePoints)) errors.push('meta.knowledgePoints 必须为数组');
    if (!m.pacing || m.pacing.hardCountdown !== false) {
      errors.push('meta.pacing.hardCountdown 必须显式为 false（永久禁止每幕硬性倒计时）');
    }
    if (m.pacing && (!m.pacing.routes?.normal || !m.pacing.routes?.simplified || !m.pacing.routes?.extended || !m.pacing.routes?.compressed)) {
      errors.push('meta.pacing.routes 必须包含 normal / simplified / extended / compressed 四条路线');
    }
  }

  // realSql
  const rs = manifest.realSql;
  if (!rs || typeof rs !== 'object') {
    errors.push('缺少 realSql 配置');
  } else {
    if (!['not_applicable', 'applicable_pending_live', 'applicable_verified_live'].includes(rs.applicability)) {
      errors.push(`realSql.applicability 非法: ${rs.applicability}`);
    }
    if (typeof rs.rationale !== 'string' || rs.rationale.trim().length < 4) {
      errors.push('realSql.rationale 必须说明适用/不适用依据');
    }
    if (!['沙盒实算', '教学模拟'].includes(rs.sandboxLabel)) {
      errors.push('realSql.sandboxLabel 必须为 "沙盒实算" 或 "教学模拟"');
    }
    const prefix = String(rs.liveAdapterConfig?.lessonPrefix || '').toLowerCase();
    for (const p of PROTECTED_DB_NAMES) {
      if (prefix && (prefix === p || prefix.startsWith(p))) {
        errors.push(`[安全] realSql.liveAdapterConfig.lessonPrefix 严禁指向受保护库: ${prefix}`);
      }
    }
  }

  // opening
  const op = manifest.opening;
  if (!op?.page1?.title || !op?.page1?.subtitle || !op?.page1?.badge) {
    errors.push('opening.page1 必须包含 badge / title / subtitle');
  }
  if (!Array.isArray(op?.page2?.objectives) || op.page2.objectives.length !== 3) {
    errors.push('opening.page2.objectives 必须恰好包含 3 条可观察学习目标');
  }

  // cast
  const cast = manifest.cast;
  if (!Array.isArray(cast?.heroes) || cast.heroes.length < 1) {
    errors.push('cast.heroes 至少声明 1 名主角（数据库篇必须支持双主角 chen/tang）');
  } else if (m?.courseId === 'db-principles' && cast.heroes.length < 2) {
    errors.push('数据库篇 cast.heroes 必须包含陈一航与唐悦双主角及 partnerId 邻座映射');
  }
  if (!Array.isArray(cast?.npcs)) {
    errors.push('cast.npcs 必须为数组');
  } else if (m?.episodeId === 'E24') {
    const lu = cast.npcs.find((n) => n.id === 'lu');
    if (lu && (lu.presentInOffice !== false || lu.phoneOnly !== true)) {
      errors.push('E24 剧情红线：陆工必须声明 presentInOffice: false 且 phoneOnly: true');
    }
  }

  // acts
  if (!Array.isArray(manifest.acts) || manifest.acts.length < 3) {
    errors.push('acts 至少包含 3 幕');
  } else {
    for (const act of manifest.acts) {
      if (!act.id || !act.title) errors.push('存在缺少 id 或 title 的 act');
      if (!act.jumpInPatch || act.jumpInPatch.allowAutoReplayInRealEnv !== false) {
        errors.push(`幕次 ${act.id || '?'} 的 jumpInPatch.allowAutoReplayInRealEnv 必须为 false`);
      }
    }
  }

  // desktop & apps
  if (!manifest.desktop || !Array.isArray(manifest.desktop.icons) || !manifest.desktop.vfs?.virtualDriveLabel) {
    errors.push('desktop 必须包含 icons[] 与 vfs.virtualDriveLabel');
  }
  const apps = manifest.apps;
  for (const k of ['mail', 'chat', 'handbook', 'businessViewer', 'handoffDesk']) {
    if (!apps?.[k]) errors.push(`apps.${k} 缺失`);
  }
  if (apps?.handoffDesk && (!Array.isArray(apps.handoffDesk.checklist) || apps.handoffDesk.checklist.length < 5)) {
    errors.push('apps.handoffDesk.checklist 至少包含 5 项验收条目（对应五步闭环）');
  }

  // fiveStepLoop
  const loop = manifest.fiveStepLoop;
  const requiredSteps = ['prediction', 'coreAction', 'reproducibleErrorAndFix', 'businessImpact', 'deliverable'];
  const evidenceKeys = new Set();
  for (const s of requiredSteps) {
    if (!loop?.[s]) {
      errors.push(`fiveStepLoop.${s} 缺失`);
    } else if (!loop[s].evidenceKey) {
      errors.push(`fiveStepLoop.${s}.evidenceKey 缺失`);
    } else {
      if (evidenceKeys.has(loop[s].evidenceKey)) {
        errors.push(`fiveStepLoop.${s}.evidenceKey 重复: ${loop[s].evidenceKey}`);
      }
      evidenceKeys.add(loop[s].evidenceKey);
    }
  }

  // lab
  if (!manifest.lab?.pluginId || !manifest.lab?.primaryToolId) {
    errors.push('lab.pluginId 与 lab.primaryToolId 必填');
  }
  if (!['sandbox-compute', 'teaching-simulation'].includes(manifest.lab?.executionCategory)) {
    errors.push('lab.executionCategory 必须为 sandbox-compute 或 teaching-simulation');
  }

  // aiAudio
  if (!manifest.aiAudio || !Array.isArray(manifest.aiAudio.localFallbackQA) || !Array.isArray(manifest.aiAudio.voiceLines)) {
    errors.push('aiAudio 必须包含 characterContext、localFallbackQA[] 与 voiceLines[]');
  }

  // sensitive data scan
  scanSensitive(manifest, 'manifest', errors);

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export default validateLessonManifest;
