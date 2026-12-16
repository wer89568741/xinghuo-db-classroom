/**
 * AG11/AG14-B 全平台环境适配器统一接口（原生 ESM，Node 与浏览器双端兼容，零学科硬编码）
 * 各学科课程通过实现此接口向启动页、教学准备、Esc 控制台、系统设置与实验环境管理中心提供：
 * - 环境状态与只读检测能力
 * - 运行方式选项与教师可读文案元数据
 * - 实验工作空间描述、文件列表过滤规范与资源清理计划评估
 */

export const ENV_STATUS = Object.freeze({
  READY: 'ready',
  WARNING: 'warning',
  BLOCKED: 'blocked',
  OFFLINE: 'offline',
});

export const REAL_DELETE_ENABLED = false;

export const DEFAULT_UI_META = Object.freeze({
  courseDisplayName: '当前课程',
  modeLabels: Object.freeze({
    simulation: '教学模拟',
    real: '真实环境',
  }),
  namePlaceholders: Object.freeze([
    '课前试讲',
    '软件2301班',
    '软件2302班',
    '第一次演示',
  ]),
  defaultFileFilterLabel: '仅显示本次实验文件',
  showHistoricalFilesLabel: '显示历史实验文件',
  simDescription: '使用独立教学模拟空间，不触碰真实环境，适合课堂演示与课前试讲。',
  realDescription: '连接本机或机房真实实验环境，系统自动保护既有数据不被覆盖。',
  emptyStateHint: '点击「开始新实验」创建第一条实验记录，或继续上次保存的实验。',
  resourceKindLabels: Object.freeze({
    workspace: '实验空间',
    file: '实验文件',
    snapshot: '模拟快照',
  }),
});

export function createCheckItem({
  id,
  title,
  status = ENV_STATUS.READY,
  affectsTeaching = false,
  summary = '',
  detail = '',
  actionHint = '',
  canContinueRehearsal = true,
  category = 'general',
}) {
  return {
    id: String(id),
    title: String(title),
    status,
    affectsTeaching: Boolean(affectsTeaching),
    summary: String(summary),
    detail: String(detail),
    actionHint: String(actionHint),
    canContinueRehearsal: Boolean(canContinueRehearsal),
    category,
  };
}

export function summarizeChecks(checks = []) {
  const issueItems = checks.filter(
    (c) => c.status === ENV_STATUS.WARNING || c.status === ENV_STATUS.BLOCKED
  );
  const blockingItems = checks.filter((c) => c.status === ENV_STATUS.BLOCKED);
  const issueCount = issueItems.length;
  let overallStatus = ENV_STATUS.READY;
  if (blockingItems.length > 0) {
    overallStatus = ENV_STATUS.BLOCKED;
  } else if (issueCount > 0) {
    overallStatus = ENV_STATUS.WARNING;
  }

  return {
    overallStatus,
    issueCount,
    blockingCount: blockingItems.length,
    statusBannerText:
      issueCount === 0
        ? '教学环境已就绪'
        : `有 ${issueCount} 项需要处理`,
    canStartTeaching: blockingItems.length === 0,
    canStartRehearsal: checks.every((c) => c.canContinueRehearsal !== false),
  };
}

/**
 * 统一规范文件列表过滤响应，确保“已过滤为空”绝不被伪装成“物理目录为空”。
 */
export function normalizeFileListResponse(raw = {}, opts = {}) {
  const scope = opts.scope === 'all' ? 'all' : (raw.scope === 'all' ? 'all' : 'current_run');
  const items = Array.isArray(raw.items) ? raw.items : [];
  const currentRunCount = Number.isFinite(raw.currentRunCount)
    ? raw.currentRunCount
    : items.filter((item) => item.isCurrentRun !== false).length;
  const totalCount = Number.isFinite(raw.totalCount)
    ? Math.max(raw.totalCount, items.length, currentRunCount)
    : Math.max(items.length, currentRunCount);
  const historicalCount = Number.isFinite(raw.historicalCount)
    ? raw.historicalCount
    : Math.max(0, totalCount - currentRunCount);
  const filteredToCurrentRun = scope === 'current_run';

  return {
    scope,
    filteredToCurrentRun,
    currentRunCount,
    historicalCount,
    totalCount,
    items,
    experimentId: opts.experimentId ?? raw.experimentId ?? null,
    spaceId: opts.spaceId ?? raw.spaceId ?? null,
    honestFilterNotice: filteredToCurrentRun
      ? (historicalCount > 0
        ? `当前仅显示本次实验文件，已隐藏 ${historicalCount} 个历史实验文件（并非目录为空）。`
        : '当前仅显示本次实验产生的文件。')
      : `当前显示全部实验文件（共 ${totalCount} 项，含 ${historicalCount} 项历史实验文件）。`,
  };
}

/**
 * 平台通用三分类资源清理计划评估器（A 模拟数据 / B 历史显示记录 / C 真实资源计划）
 * 严格策略：
 * - 真实资源删除默认永久锁定关闭（realDeleteEnabled = false）
 * - 任何受保护资源、正在使用的资源、被多个实验引用的共享资源、归属未通过多因素核验的资源，均标记为不可清理并给出中文原因
 */
export function evaluateDefaultCleanupPlan(experiments = [], opts = {}) {
  const allExperiments = Array.isArray(opts.allExperiments) ? opts.allExperiments : experiments;
  const activeIds = new Set(Array.isArray(opts.activeExperimentIds) ? opts.activeExperimentIds : []);
  const protectedIds = new Set(Array.isArray(opts.protectedIdentifiers) ? opts.protectedIdentifiers : []);

  // 统计每个真实资源 ID 在全部实验中的引用次数（防止误删共享资源）
  const refCountMap = new Map();
  for (const exp of allExperiments) {
    const resources = Array.isArray(exp?.workspace?.resources) ? exp.workspace.resources : [];
    for (const res of resources) {
      const key = String(res.id || res.path || res.label || '');
      if (!key) continue;
      if (!refCountMap.has(key)) refCountMap.set(key, new Set());
      refCountMap.get(key).add(exp.id);
    }
  }

  const simItems = [];
  const historyItems = [];
  const realItems = [];
  const seenRealKeys = new Set();

  for (const exp of experiments) {
    if (!exp || !exp.id) continue;
    const isActive = activeIds.has(exp.id) || exp.status === 'active';
    const isSim = exp.mode === 'simulation' || exp.workspace?.ownership === 'simulation';

    if (isSim) {
      const snapshotBytes = exp.simSnapshot ? JSON.stringify(exp.simSnapshot).length : 0;
      simItems.push({
        id: `sim:${exp.id}`,
        experimentId: exp.id,
        experimentName: exp.name || exp.id,
        kind: 'snapshot',
        label: `${exp.name || exp.id}（教学模拟快照）`,
        sizeBytes: snapshotBytes,
        selected: false,
        eligible: !isActive,
        protected: isActive,
        blockReason: isActive ? '当前正在使用该实验，请先切换或新建实验后再清理模拟数据。' : '',
      });
    }

    historyItems.push({
      id: `history:${exp.id}`,
      experimentId: exp.id,
      experimentName: exp.name || exp.id,
      kind: 'history-record',
      label: exp.name || exp.id,
      mode: exp.mode,
      modeLabel: exp.modeLabel || (isSim ? '教学模拟' : '真实环境'),
      selected: false,
      eligible: !isActive && !exp.important,
      protected: isActive || Boolean(exp.important),
      blockReason: isActive
        ? '当前正在使用该实验，不可隐藏。'
        : (exp.important ? '已标记为重要实验，取消重要标记后才可隐藏记录。' : ''),
    });

    if (!isSim) {
      const resources = Array.isArray(exp?.workspace?.resources) ? exp.workspace.resources : [];
      for (const res of resources) {
        const key = String(res.id || res.path || res.label || '');
        if (!key || seenRealKeys.has(key)) continue;
        seenRealKeys.add(key);

        const referencingExps = Array.from(refCountMap.get(key) || [exp.id]);
        const refCount = Math.max(referencingExps.length, Number(res.refCount) || 1);
        const isProtectedId = Boolean(res.protected)
          || protectedIds.has(res.id)
          || protectedIds.has(res.label)
          || exp.workspace?.protected === true;
        const verifiedOwnership = Boolean(res.verifiedOwnership)
          && res.ownershipFactors?.serverRecord === true
          && res.ownershipFactors?.experimentTag === true;

        let blockReason = '';
        if (isProtectedId) {
          blockReason = res.protectionReason || exp.workspace?.protectionReason || '受保护的既有资源或标准教学空间，禁止清理。';
        } else if (isActive || referencingExps.some((id) => activeIds.has(id))) {
          blockReason = '该资源正被当前进行中的实验使用，禁止清理。';
        } else if (refCount > 1) {
          blockReason = `该资源被 ${refCount} 个实验共同引用，禁止清理。`;
        } else if (!verifiedOwnership) {
          blockReason = '资源归属未通过多因素核验（不能仅凭名称或时间判断），已自动保护。';
        } else if (res.abnormalState) {
          blockReason = '资源状态异常或无法完整核验，已自动保护。';
        }

        const eligibleInPlan = !blockReason;
        realItems.push({
          id: key,
          kind: res.kind || 'workspace',
          label: res.label || key,
          path: res.path || null,
          sizeBytes: Number.isFinite(res.sizeBytes) ? res.sizeBytes : null,
          experimentIds: referencingExps,
          refCount,
          selected: false,
          protected: !eligibleInPlan,
          eligible: eligibleInPlan,
          verifiedOwnership,
          executable: false, // 真实删除功能硬锁定关闭
          blockReason: blockReason || '真实实验资源删除功能默认已关闭，仅展示清理计划。',
        });
      }
    }
  }

  const estimatedSimBytes = simItems.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  const estimatedRealBytes = realItems
    .filter((item) => item.eligible && Number.isFinite(item.sizeBytes))
    .reduce((sum, item) => sum + item.sizeBytes, 0);

  return {
    generatedAt: new Date().toISOString(),
    realDeleteEnabled: REAL_DELETE_ENABLED,
    categories: {
      sim: {
        id: 'sim',
        title: '清除模拟实验数据',
        description: '仅清空教学模拟产生的内存与本地快照数据，绝不触碰任何真实实验资源。',
        executable: true,
        items: simItems,
        estimatedReclaimBytes: estimatedSimBytes,
      },
      history: {
        id: 'history',
        title: '移除历史显示记录',
        description: '仅从实验管理列表中隐藏历史记录，不删除任何真实数据或文件，随时可重新显示。',
        executable: true,
        items: historyItems,
        estimatedReclaimBytes: 0,
      },
      real: {
        id: 'real',
        title: '真实实验资源清理计划',
        description: '仅列出可核验归属的真实实验资源供教师评估空间占用；默认不勾选，且真实删除功能当前处于关闭状态。',
        executable: false,
        locked: true,
        lockedReason: '真实实验资源删除功能默认已关闭（仅支持清理计划预览，绝不执行真实删除）。',
        requiresTwoStepConfirm: true,
        items: realItems,
        estimatedReclaimBytes: estimatedRealBytes,
      },
    },
    estimatedReclaimBytes: estimatedSimBytes + estimatedRealBytes,
  };
}

export function createEnvAdapter(spec) {
  if (!spec || typeof spec.id !== 'string') {
    throw new Error('[env-adapter-interface] adapter.id is required');
  }
  const runModes = Array.isArray(spec.runModes) ? spec.runModes : [];
  const uiMeta = Object.freeze({
    ...DEFAULT_UI_META,
    ...(spec.uiMeta || {}),
    modeLabels: Object.freeze({
      ...DEFAULT_UI_META.modeLabels,
      ...(spec.uiMeta?.modeLabels || {}),
    }),
    resourceKindLabels: Object.freeze({
      ...DEFAULT_UI_META.resourceKindLabels,
      ...(spec.uiMeta?.resourceKindLabels || {}),
    }),
  });
  const protectedIdentifiers = Array.isArray(spec.protectedIdentifiers)
    ? Object.freeze([...spec.protectedIdentifiers])
    : Object.freeze([]);

  return {
    id: spec.id,
    courseId: spec.courseId || spec.id,
    displayName: spec.displayName || spec.id,
    defaultRunMode: spec.defaultRunMode || (runModes.find((m) => m.recommended)?.id ?? runModes[0]?.id ?? 'simulation'),
    runModes,
    getRunModes() {
      return runModes.map((m) => ({
        id: m.id,
        label: m.label,
        description: m.description,
        available: Boolean(m.available),
        recommended: Boolean(m.recommended),
        isSimulation: Boolean(m.isSimulation),
        badgeText: m.badgeText || (m.available ? '已就绪' : '未接入'),
      }));
    },
    getUiMeta() {
      return uiMeta;
    },
    getProtectedIdentifiers() {
      return protectedIdentifiers;
    },
    createWorkspaceDescriptor(context = {}) {
      if (typeof spec.createWorkspaceDescriptor === 'function') {
        return spec.createWorkspaceDescriptor(context);
      }
      const isSim = context.mode === 'simulation' || context.mode === this.defaultRunMode;
      return {
        spaceId: context.spaceId || (isSim ? `sim_${context.experimentId || 'default'}` : null),
        displayLabel: isSim ? uiMeta.modeLabels.simulation : uiMeta.modeLabels.real,
        ownership: isSim ? 'simulation' : 'unknown',
        readOnly: false,
        protected: false,
        protectionReason: '',
        resources: [],
        technicalDetails: {
          adapterId: spec.id,
          mode: context.mode || this.defaultRunMode,
        },
      };
    },
    evaluateCleanupPlan(experiments = [], opts = {}) {
      if (typeof spec.evaluateCleanupPlan === 'function') {
        const result = spec.evaluateCleanupPlan(experiments, {
          ...opts,
          protectedIdentifiers: [...protectedIdentifiers, ...(opts.protectedIdentifiers || [])],
        });
        // 硬保证：任何适配器都不得绕过真实删除锁定
        if (result?.categories?.real) {
          result.categories.real.executable = false;
          result.categories.real.locked = true;
        }
        return { ...result, realDeleteEnabled: REAL_DELETE_ENABLED };
      }
      return evaluateDefaultCleanupPlan(experiments, {
        ...opts,
        protectedIdentifiers: [...protectedIdentifiers, ...(opts.protectedIdentifiers || [])],
      });
    },
    normalizeFileListResponse(raw = {}, opts = {}) {
      if (typeof spec.normalizeFileListResponse === 'function') {
        return spec.normalizeFileListResponse(raw, opts);
      }
      return normalizeFileListResponse(raw, opts);
    },
    getConsoleDescriptor(context = {}) {
      if (typeof spec.getConsoleDescriptor === 'function') {
        return spec.getConsoleDescriptor(context);
      }
      return {
        adapterId: spec.id,
        title: spec.displayName || '实验环境',
        runModes: this.getRunModes(),
        actions: [],
        honestNotice: '',
      };
    },
    async runEnvCheck(context = {}) {
      const checks = typeof spec.runChecks === 'function'
        ? await spec.runChecks(context)
        : [];
      const summary = summarizeChecks(checks);
      return {
        adapterId: spec.id,
        courseId: context.courseId || spec.courseId || spec.id,
        episodeId: context.epId || null,
        checkedAt: new Date().toISOString(),
        nonDestructive: true,
        runModes: this.getRunModes(),
        defaultRunMode: this.defaultRunMode,
        ...summary,
        checks,
        honestNotice: typeof spec.honestNotice === 'function'
          ? spec.honestNotice(context, summary)
          : (spec.honestNotice || ''),
      };
    },
  };
}
