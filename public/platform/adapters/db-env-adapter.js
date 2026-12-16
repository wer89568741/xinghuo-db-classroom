/**
 * AG11/AG14-B 数据库课程环境适配器（Node 与浏览器双端兼容）
 * 职责边界：
 *   1. 承担全部数据库学科专属规则：运行模式文案、可读空间命名（XiangNong_Lab / XiangNong_Lab_02+）、
 *      旧空间（XN24_S*）只读/兼容识别、受保护数据库名单、备份文件类型标签与多因素归属核验。
 *   2. 严禁直连或修改任何真实 SQL Server 实例或业务/练习库。
 *   3. 严禁读取或返回任何真实 API Key 原文（仅检测配置开关状态）。
 *   4. 真实实验资源删除默认永久锁定关闭（realDeleteEnabled = false）。
 */

import {
  createEnvAdapter,
  createCheckItem,
  evaluateDefaultCleanupPlan,
  ENV_STATUS,
  REAL_DELETE_ENABLED,
} from './env-adapter-interface.js';

export const DB_PROTECTED_IDENTIFIERS = Object.freeze([
  'XiangNong_Lab',
  'XiangNong_Lab_Full',
  'XiangNong_Lab_Diff',
  'XiangNong_Lab_Time',
  'XN24_01',
]);

export const DB_RUN_MODES = Object.freeze([
  {
    id: 'simulation',
    label: '教学模拟',
    description: '使用内置教学沙盒运行完整剧情、SQL 演练与权限演示，零外部依赖，适合教室授课与课前预演。',
    available: true,
    recommended: true,
    isSimulation: true,
    badgeText: '已就绪',
    _internalLegacyMap: 'path-C',
  },
  {
    id: 'real',
    label: '真实数据库',
    description: '连接学校机房或本机 SQL Server 实训环境。系统自动保护既有练习库，绝不覆盖或删除原有数据。',
    available: false,
    recommended: false,
    isSimulation: false,
    badgeText: '未接入',
    _internalLegacyMap: 'path-A/B',
  },
]);

/**
 * 为数据库课程分配可读的实验库根名：
 * - 若干净实例尚无标准库，首选 XiangNong_Lab
 * - 若 XiangNong_Lab 已存在，按序分配 XiangNong_Lab_02、XiangNong_Lab_03...
 * - 绝不覆盖或修改已有数据库，也完全兼容历史 XN24_S* 空间
 */
export function allocateReadableDbSpaceName(existingNames = []) {
  const existing = new Set(
    (Array.isArray(existingNames) ? existingNames : []).map((n) => String(n || '').trim().toLowerCase())
  );
  if (!existing.has('xiangnong_lab')) {
    return {
      rootDb: 'XiangNong_Lab',
      databases: ['XiangNong_Lab', 'XiangNong_Lab_Full', 'XiangNong_Lab_Diff', 'XiangNong_Lab_Time'],
      isStandardPrimary: true,
    };
  }
  for (let idx = 2; idx <= 99; idx += 1) {
    const suffix = String(idx).padStart(2, '0');
    const rootDb = `XiangNong_Lab_${suffix}`;
    if (!existing.has(rootDb.toLowerCase())) {
      return {
        rootDb,
        databases: [rootDb, `${rootDb}_Full`, `${rootDb}_Diff`, `${rootDb}_Time`],
        isStandardPrimary: false,
      };
    }
  }
  const fallback = `XiangNong_Lab_${Date.now().toString().slice(-4)}`;
  return {
    rootDb: fallback,
    databases: [fallback, `${fallback}_Full`, `${fallback}_Diff`, `${fallback}_Time`],
    isStandardPrimary: false,
  };
}

export function isProtectedDbResourceName(name) {
  const normalized = String(name || '').trim();
  if (!normalized) return false;
  if (DB_PROTECTED_IDENTIFIERS.some((p) => p.toLowerCase() === normalized.toLowerCase())) {
    return true;
  }
  // 历史 XN24_S* 空间默认只读保护，禁止自动删除
  if (/^XN24_S\d+/i.test(normalized)) {
    return true;
  }
  return false;
}

export const dbEnvAdapter = createEnvAdapter({
  id: 'db-env-adapter',
  courseId: 'db-principles',
  displayName: '数据库实验环境',
  defaultRunMode: 'simulation',
  runModes: DB_RUN_MODES,
  protectedIdentifiers: DB_PROTECTED_IDENTIFIERS,
  uiMeta: {
    courseDisplayName: '数据库原理与应用',
    modeLabels: {
      simulation: '教学模拟',
      real: '真实数据库',
    },
    namePlaceholders: [
      '课前试讲',
      '软件2301班',
      '软件2302班',
      '第一次演示',
    ],
    defaultFileFilterLabel: '仅显示本次实验文件',
    showHistoricalFilesLabel: '显示历史实验文件',
    simDescription: '使用独立教学模拟空间，不触碰真实数据库与磁盘备份文件，适合课堂演示与课前试讲。',
    realDescription: '使用本机 SQL Server 真实数据库，自动分配独立实验库（XiangNong_Lab / XiangNong_Lab_02+），既有库永久受保护。',
    emptyStateHint: '点击「开始新实验」开启干净的实验空间，系统会自动保存当前进度。',
    resourceKindLabels: {
      database: '实验数据库',
      'backup-file': '备份文件（.bak / .trn）',
      'virtual-file': '模拟备份文件',
      snapshot: '模拟实验快照',
      workspace: '实验空间',
    },
  },
  honestNotice: '本轮运行于离线安全验证模式：真实数据库未接入（绝不连接或修改任何真实 SQL Server 库），教学模拟已就绪，可直接完成全部教学演示与课堂预演。',
  createWorkspaceDescriptor(context = {}) {
    const mode = context.mode === 'real' ? 'real' : 'simulation';
    if (mode === 'simulation') {
      const spaceId = context.spaceId || `sim_${context.experimentId || Date.now()}`;
      return {
        spaceId,
        displayLabel: '教学模拟沙盒（独立虚拟空间）',
        ownership: 'simulation',
        readOnly: false,
        protected: false,
        protectionReason: '',
        resources: [],
        technicalDetails: {
          adapterId: 'db-env-adapter',
          engineMode: 'simulation',
          virtualRootDb: 'XiangNong_Lab',
          spaceId,
        },
      };
    }

    const existingNames = Array.isArray(context.existingSpaces) ? context.existingSpaces : [];
    const allocated = context.rootDb
      ? {
          rootDb: context.rootDb,
          databases: context.databases || [
            context.rootDb,
            `${context.rootDb}_Full`,
            `${context.rootDb}_Diff`,
            `${context.rootDb}_Time`,
          ],
          isStandardPrimary: context.rootDb === 'XiangNong_Lab',
        }
      : allocateReadableDbSpaceName(existingNames);

    const isProtected = isProtectedDbResourceName(allocated.rootDb);
    return {
      spaceId: context.spaceId || allocated.rootDb,
      displayLabel: `真实数据库空间（${allocated.rootDb}）`,
      ownership: isProtected ? 'protected' : 'platform_created',
      readOnly: Boolean(context.readOnly),
      protected: isProtected,
      protectionReason: isProtected
        ? '标准教学库与历史空间默认受保护，绝不自动覆盖或删除。'
        : '',
      resources: allocated.databases.map((dbName) => ({
        id: `db:${dbName}`,
        kind: 'database',
        label: dbName,
        path: null,
        sizeBytes: null,
        protected: isProtectedDbResourceName(dbName),
        protectionReason: isProtectedDbResourceName(dbName)
          ? '受保护的既有数据库，禁止自动清理。'
          : '',
        refCount: 1,
        verifiedOwnership: !isProtectedDbResourceName(dbName),
        ownershipFactors: {
          serverRecord: !isProtectedDbResourceName(dbName),
          experimentTag: !isProtectedDbResourceName(dbName),
        },
        meta: { rootDb: allocated.rootDb },
      })),
      technicalDetails: {
        adapterId: 'db-env-adapter',
        engineMode: 'real',
        rootDb: allocated.rootDb,
        databases: allocated.databases,
        legacyCompatible: /^XN24_S\d+/i.test(allocated.rootDb),
      },
    };
  },
  evaluateCleanupPlan(experiments = [], opts = {}) {
    // 先由通用评估器计算基础分类，再叠加数据库专属保护规则（受保护五库 + XN24_S*）
    const basePlan = evaluateDefaultCleanupPlan(experiments, {
      ...opts,
      protectedIdentifiers: [...DB_PROTECTED_IDENTIFIERS, ...(opts.protectedIdentifiers || [])],
    });
    if (Array.isArray(basePlan?.categories?.real?.items)) {
      for (const item of basePlan.categories.real.items) {
        const dbName = String(item.label || item.id || '').replace(/^db:/i, '');
        if (isProtectedDbResourceName(dbName)) {
          item.protected = true;
          item.eligible = false;
          item.executable = false;
          item.blockReason = '受保护的核心教学库或历史空间（XiangNong_Lab / XN24_01 / XN24_S*），永久禁止清理。';
        }
      }
    }
    basePlan.realDeleteEnabled = REAL_DELETE_ENABLED;
    if (basePlan.categories?.real) {
      basePlan.categories.real.executable = false;
      basePlan.categories.real.locked = true;
    }
    return basePlan;
  },
  getConsoleDescriptor({ activeMode = 'simulation' } = {}) {
    return {
      adapterId: 'db-env-adapter',
      title: '数据库实验环境',
      activeMode,
      runModes: DB_RUN_MODES.map(({ _internalLegacyMap, ...pub }) => pub),
      honestNotice: '真实数据库未接入（本轮离线验证，不触碰实库）；当前可使用【教学模拟】流畅演示全部教学步骤。',
      actions: [
        {
          id: 'switch-simulation',
          label: '使用教学模拟',
          kind: 'primary',
          enabled: true,
          safe: true,
          description: '在内置教学沙盒中安全演练，不会影响任何真实数据。',
        },
        {
          id: 'recheck-env',
          label: '重新检测环境',
          kind: 'secondary',
          enabled: true,
          safe: true,
          description: '执行安全、只读、无破坏性的课前环境核验。',
        },
        {
          id: 'reset-simulation',
          label: '重置模拟实验环境',
          kind: 'danger-soft',
          enabled: true,
          safe: true,
          requiresConfirm: true,
          description: '仅恢复内置模拟沙盒初始状态，绝不触碰真实数据库与备份文件。',
        },
      ],
    };
  },
  async runChecks(context = {}) {
    const {
      assetsOk = true,
      missingAssetsCount = 0,
      audioCount = 0,
      localServiceOk = true,
      aiConfigured = false,
      episodeTitle = '',
    } = context;

    return [
      createCheckItem({
        id: 'local-service',
        title: '本机教学服务',
        category: 'service',
        status: localServiceOk ? ENV_STATUS.READY : ENV_STATUS.BLOCKED,
        affectsTeaching: !localServiceOk,
        summary: localServiceOk ? '本机教学服务运行正常' : '未检测到本机教学服务',
        detail: localServiceOk
          ? '课程资料、师生隔离接口与实验环境管理中心均由本机轻量服务稳定托管。'
          : '请重新运行目录中的启动脚本开启本机教学服务。',
        actionHint: localServiceOk ? '' : '双击启动脚本重启服务',
        canContinueRehearsal: localServiceOk,
      }),
      createCheckItem({
        id: 'course-assets',
        title: '课程画面与教学资源',
        category: 'assets',
        status: assetsOk ? ENV_STATUS.READY : ENV_STATUS.WARNING,
        affectsTeaching: !assetsOk,
        summary: assetsOk
          ? `${episodeTitle ? `《${episodeTitle}》` : '本课'}画面与剧情资源完整`
          : `检测到 ${missingAssetsCount} 项可选资源缺失，已启用本地回退`,
        detail: assetsOk
          ? '主视觉原画、角色立绘、剧情脚本与隔离后的学生资料包均已就位。'
          : '缺失资源会自动以文字与占位卡片兜底，不阻塞正常授课。',
        actionHint: assetsOk ? '' : '可直接继续授课或预演，课后联系课程维护人补齐资源',
        canContinueRehearsal: true,
      }),
      createCheckItem({
        id: 'audio-voice',
        title: '离线语音与字幕',
        category: 'media',
        status: ENV_STATUS.READY,
        affectsTeaching: false,
        summary: audioCount > 0
          ? `已就绪（检测到 ${audioCount} 条离线语音，支持字幕兜底）`
          : '离线字幕模式已就绪（无语音时自动显示清晰大字字幕）',
        detail: '离线环境下优先播放已有本地配音文件，缺失或静音时自动以字幕呈现，不依赖在线语音推理。',
        actionHint: '',
        canContinueRehearsal: true,
      }),
      createCheckItem({
        id: 'lab-database',
        title: '实验环境（真实数据库 / 教学模拟）',
        category: 'lab',
        status: ENV_STATUS.READY,
        affectsTeaching: false,
        summary: '教学模拟已就绪；真实数据库未接入（本轮离线验证）',
        detail: '当前未连接学校机房或本机真实数据库服务器（安全策略已锁定不触碰任何实库）。您可直接使用内置【教学模拟】完成全部课堂演示、SQL 演练与预演。',
        actionHint: '点击「使用教学模拟」即可直接开讲；如需机房实库授课，请在课前由机房管理员完成连接配置。',
        canContinueRehearsal: true,
      }),
      createCheckItem({
        id: 'ai-assistant',
        title: 'AI 课堂辅助服务',
        category: 'ai',
        status: aiConfigured ? ENV_STATUS.READY : ENV_STATUS.OFFLINE,
        affectsTeaching: false,
        summary: aiConfigured
          ? '本机服务端已检测到 AI 配置（离线模式随时可降级）'
          : '当前为离线演示模式（未配置在线 AI，不影响主流程授课）',
        detail: '出于安全规范，前端界面不保存也不读取任何明文密钥。离线时角色对白与教学提示均由本地脚本稳定驱动。',
        actionHint: '离线模式可直接完整授课，无需配置密钥。',
        canContinueRehearsal: true,
      }),
    ];
  },
});

export const dbPluginDefinition = {
  id: 'plugin-db-principles',
  name: '数据库原理与应用专业插件',
  version: '1.1.0',
  category: 'database',
  runtimeKind: 'hybrid-e24-and-story',
  devSample: false,
  envAdapter: dbEnvAdapter,
  capabilities: {
    hasInteractiveLab: true,
    hasHeroSwitch: true,
    hasRehearsal: true,
    hasStudentIsolation: true,
    hasEnvManagementCenter: true,
  },
};

export default dbEnvAdapter;
