/**
 * AG11 数据库课程环境适配器（Node 与浏览器双端兼容）
 * 严格约束：
 *   1. 教师侧彻底取消 A/B/C 路径术语，统一使用“真实数据库 / 模拟数据库”；仅内部保留历史映射。
 *   2. 严禁直连或修改任何真实 SQL Server 实例或业务/练习库。
 *   3. 严禁读取或返回任何真实 API Key 原文（仅检测配置开关状态）。
 *   4. 诚实返回“真实数据库未接入（本轮离线验证）/ 模拟数据库已就绪”，严禁伪造实连成功。
 */

import { createEnvAdapter, createCheckItem, ENV_STATUS } from './env-adapter-interface.js';

export const DB_RUN_MODES = Object.freeze([
  {
    id: 'simulation',
    label: '模拟数据库',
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
    description: '连接学校机房或本机 SQL Server 实训环境。当前离线验证模式未建立真实数据库连接，不会触碰任何实库。',
    available: false,
    recommended: false,
    isSimulation: false,
    badgeText: '未接入',
    _internalLegacyMap: 'path-A/B',
  },
]);

export const dbEnvAdapter = createEnvAdapter({
  id: 'db-env-adapter',
  courseId: 'db-principles',
  displayName: '数据库实验环境',
  defaultRunMode: 'simulation',
  runModes: DB_RUN_MODES,
  honestNotice: '本轮运行于离线安全验证模式：真实数据库未接入（绝不连接或修改任何真实 SQL Server 库），模拟数据库已就绪，可直接完成全部教学演示与课堂预演。',
  getConsoleDescriptor({ activeMode = 'simulation' } = {}) {
    return {
      adapterId: 'db-env-adapter',
      title: '数据库实验环境',
      activeMode,
      runModes: DB_RUN_MODES.map(({ _internalLegacyMap, ...pub }) => pub),
      honestNotice: '真实数据库未接入（本轮离线验证，不触碰实库）；当前可使用【模拟数据库】流畅演示全部教学步骤。',
      actions: [
        {
          id: 'switch-simulation',
          label: '使用模拟数据库',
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

    const checks = [
      createCheckItem({
        id: 'local-service',
        title: '本机教学服务',
        category: 'service',
        status: localServiceOk ? ENV_STATUS.READY : ENV_STATUS.BLOCKED,
        affectsTeaching: !localServiceOk,
        summary: localServiceOk ? '本机教学服务运行正常' : '未检测到本机教学服务',
        detail: localServiceOk
          ? '课程资料、师生隔离接口与课堂运行壳均由本机轻量服务稳定托管。'
          : '请重新运行目录中的「启动预览.cmd」启动本机教学服务。',
        actionHint: localServiceOk ? '' : '双击「启动预览.cmd」重启服务',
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
        title: '实验环境（真实数据库 / 模拟数据库）',
        category: 'lab',
        status: ENV_STATUS.READY,
        affectsTeaching: false,
        summary: '模拟数据库已就绪；真实数据库未接入（本轮离线验证）',
        detail: '当前未连接学校机房或本机真实数据库服务器（安全策略已锁定不触碰任何实库）。您可直接使用内置【模拟数据库】完成全部课堂演示、SQL 演练与预演。',
        actionHint: '点击「使用模拟环境」即可直接开讲；如需机房实库授课，请在课前由机房管理员完成连接配置。',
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

    return checks;
  },
});

export const dbPluginDefinition = {
  id: 'plugin-db-principles',
  name: '数据库原理与应用专业插件',
  version: '1.0.0',
  category: 'database',
  runtimeKind: 'hybrid-e24-and-story',
  devSample: false,
  envAdapter: dbEnvAdapter,
  capabilities: {
    hasInteractiveLab: true,
    hasHeroSwitch: true,
    hasRehearsal: true,
    hasStudentIsolation: true,
  },
};

export default dbEnvAdapter;
