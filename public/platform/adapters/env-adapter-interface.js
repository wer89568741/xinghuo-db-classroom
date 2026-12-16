/**
 * AG11 全平台环境适配器统一接口（原生 ESM，Node 与浏览器双端兼容，零学科硬编码）
 * 各学科课程通过实现此接口向启动页、教学准备、Esc 控制台与系统设置提供统一的
 * 环境状态、运行方式选项与安全无破坏检测能力。
 */

export const ENV_STATUS = Object.freeze({
  READY: 'ready',
  WARNING: 'warning',
  BLOCKED: 'blocked',
  OFFLINE: 'offline',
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

export function createEnvAdapter(spec) {
  if (!spec || typeof spec.id !== 'string') {
    throw new Error('[env-adapter-interface] adapter.id is required');
  }
  const runModes = Array.isArray(spec.runModes) ? spec.runModes : [];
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
