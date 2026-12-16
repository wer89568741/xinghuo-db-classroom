/**
 * AG11/AG14-B 开发验收用 Python 最小样例课程适配器与课程数据（Node 与浏览器双端兼容）
 * 用途：严格证明全平台公共内核、实验环境管理中心、大厅、启动页、教学准备、Esc 菜单与课堂壳
 *      无需修改任何一行公共源码，即可接入非数据库专业课程。
 * 红线：明确标记 devSample: true，严禁混入默认正式开放课程列表，仅在 ?includeDevSamples=1 时可见。
 */

import { createEnvAdapter, createCheckItem, ENV_STATUS } from './env-adapter-interface.js';

export const PYTHON_RUN_MODES = Object.freeze([
  {
    id: 'simulation',
    label: '教学沙盒',
    description: '内置浏览器级 Python 语法演练沙盒，免安装零配置，适合开发验收与课堂演示。',
    available: true,
    recommended: true,
    isSimulation: true,
    badgeText: '已就绪',
  },
  {
    id: 'real',
    label: '本机解释器',
    description: '连接本机 Python 3 解释器执行实机脚本（开发验收样例暂未启用本机执行）。',
    available: false,
    recommended: false,
    isSimulation: false,
    badgeText: '未接入',
  },
]);

export const pythonSampleAdapter = createEnvAdapter({
  id: 'python-sample-adapter',
  courseId: 'python-dev-sample',
  displayName: 'Python 编程实验环境（开发验收样例）',
  defaultRunMode: 'simulation',
  runModes: PYTHON_RUN_MODES,
  protectedIdentifiers: ['system-python', 'base-venv'],
  uiMeta: {
    courseDisplayName: 'Python 程序设计（开发验收样例）',
    modeLabels: {
      simulation: '教学沙盒',
      python_sandbox: '教学沙盒',
      real: '本机解释器',
      local_python: '本机解释器',
    },
    namePlaceholders: [
      '课前试讲',
      '计科2301班',
      'CSV清洗演示',
      '第一次演练',
    ],
    defaultFileFilterLabel: '仅显示本次实验脚本',
    showHistoricalFilesLabel: '显示历史实验脚本',
    simDescription: '在独立 Python 教学沙盒中演练，不读写本机磁盘脚本。',
    realDescription: '使用本机 Python 解释器隔离工作目录（开发验收样例未启用本机执行）。',
    emptyStateHint: '点击「开始新实验」创建干净的 Python 样例实验记录。',
    resourceKindLabels: {
      workspace: 'Python 工作区',
      file: '脚本文件（.py / .csv）',
      snapshot: '沙盒状态快照',
    },
  },
  honestNotice: '此为多课程架构开发验收样例：本机 Python 解释器未接入，内置【教学沙盒】已就绪，用于验证零公共代码改动切换学科。',
  createWorkspaceDescriptor(context = {}) {
    const mode = context.mode === 'real' || context.mode === 'local_python' ? 'real' : 'simulation';
    const spaceId = context.spaceId || `py_${mode}_${context.experimentId || Date.now()}`;
    return {
      spaceId,
      displayLabel: mode === 'simulation' ? 'Python 教学沙盒（独立空间）' : `本机 Python 工作区（${spaceId}）`,
      ownership: mode === 'simulation' ? 'simulation' : 'platform_created',
      readOnly: mode !== 'simulation',
      protected: false,
      protectionReason: '',
      resources: [],
      technicalDetails: {
        adapterId: 'python-sample-adapter',
        runtime: mode === 'simulation' ? 'browser-sandbox' : 'local-python3',
        spaceId,
      },
    };
  },
  getConsoleDescriptor({ activeMode = 'simulation' } = {}) {
    return {
      adapterId: 'python-sample-adapter',
      title: 'Python 实验环境（开发验收样例）',
      activeMode,
      runModes: PYTHON_RUN_MODES,
      honestNotice: '当前运行于 Python 教学沙盒，验证非数据库课程复用同一套实验环境管理中心与 Esc 教师控制台。',
      actions: [
        {
          id: 'switch-simulation',
          label: '使用教学沙盒',
          kind: 'primary',
          enabled: true,
          safe: true,
          description: '在内置沙盒中演示脚本逻辑与输出结果。',
        },
        {
          id: 'recheck-env',
          label: '重新检测环境',
          kind: 'secondary',
          enabled: true,
          safe: true,
          description: '只读核验 Python 样例资源与沙盒状态。',
        },
      ],
    };
  },
  async runChecks(context = {}) {
    return [
      createCheckItem({
        id: 'py-service',
        title: '本机教学服务',
        category: 'service',
        status: ENV_STATUS.READY,
        affectsTeaching: false,
        summary: '本机教学服务已就绪',
        detail: '多课程路由与师生资源隔离接口工作正常。',
        canContinueRehearsal: true,
      }),
      createCheckItem({
        id: 'py-runtime',
        title: 'Python 运行环境（本机解释器 / 教学沙盒）',
        category: 'lab',
        status: ENV_STATUS.READY,
        affectsTeaching: false,
        summary: '教学沙盒已就绪；本机解释器未接入（开发验收模式）',
        detail: '当前使用内置教学沙盒完成 Python 样例演示，不调用外部本机命令。',
        actionHint: '可直接使用教学沙盒开始演示或预演。',
        canContinueRehearsal: true,
      }),
      createCheckItem({
        id: 'py-assets',
        title: '样例剧情与隔离资料',
        category: 'assets',
        status: ENV_STATUS.READY,
        affectsTeaching: false,
        summary: `${context.episodeTitle ? `《${context.episodeTitle}》` : 'Python 样例课'}资源完整`,
        detail: '教师讲义与学生任务单已按平台统一规范完成服务端隔离。',
        canContinueRehearsal: true,
      }),
    ];
  },
});

export const PYTHON_SAMPLE_COURSE = Object.freeze({
  id: 'python-dev-sample',
  pluginId: 'plugin-python-sample',
  title: 'Python 程序设计（开发验收样例）',
  subtitle: '星火数科 · 自动化脚本实习生（多课架构验证）',
  companyWorld: '星火数科 · 效率工程组',
  status: 'dev-sample',
  planned: false,
  devSample: true,
  devSampleNotice: '仅供开发者验证“零公共源码改动接入新专业”的多课架构验收样例，非正式上线课程。',
  recommendedEpisodeId: 'PY01',
  heroImage: '/assets/ag10/e02_excel_chaos_desk.png',
  episodeCount: 2,
  stages: [
    { id: 'py-stage-1', label: '入门脚本与数据清洗' },
  ],
  episodes: [
    {
      id: 'PY01',
      lessonNo: 1,
      week: 1,
      stageId: 'py-stage-1',
      stageLabel: '入门脚本与数据清洗',
      title: '凌晨的对账表格',
      topic: '变量、列表与 CSV 批量清洗',
      subtitle: '用 20 行 Python 替代手工复制 30 份门店日报',
      heroImage: '/assets/ag10/e02_excel_chaos_desk.png',
      launchHero: '/assets/ag10/e02_excel_chaos_desk.png',
      runtimeType: 'unified-story',
      runtimeKind: 'unified-story',
      cast: [
        { id: 'chen', name: '林小北', role: '实习开发', portrait: '/assets/e24/assets/portrait-chen.jpg' },
        { id: 'tang', name: '周宁', role: '效率工程导师', portrait: '/assets/e24/assets/portrait-tang.jpg' },
      ],
      opening: {
        page1: {
          badge: '开发验收样例 · 第 1 课',
          title: '凌晨的对账表格',
          subtitle: '变量、列表与 CSV 批量清洗',
          sceneSummary: '周一清晨，运营团队发来 30 份命名混乱的门店销售 CSV，手工复制粘贴极易漏行错列。',
          hookQuestion: '怎样用一段清晰的 Python 循环脚本，在 3 秒内自动校验并合并全部日报？',
        },
        page2: {
          title: '本节实践目标',
          coreBusinessProblem: '识别脏数据空行与异常价格，输出统一汇总清单与异常审计提示。',
          objectiveBullets: [
            '理解列表与字典在结构化数据清洗中的作用',
            '编写带异常过滤条件的基础循环脚本',
            '对比手工表格合并与脚本自动化的可复现性差异',
          ],
          readyCta: '进入 Python 教学沙盒',
        },
      },
      acts: [
        {
          actId: 'PY01_A1',
          title: '接手 30 份杂乱日报',
          task: '观察原始 CSV 字段缺陷，列出需要清洗的三类脏数据',
          summary: '导师发来脱敏门店日报样例，指出空值、重复行与非数字价格三类隐患。',
          dialogue: [
            { speaker: '周宁', role: '效率工程导师', text: '别急着打开表格一个个复制，先看清这三类脏数据长什么样。' },
            { speaker: '林小北', role: '实习开发', text: '明白！先写清洗规则，再用一段脚本批量检查。' },
          ],
        },
        {
          actId: 'PY01_A2',
          title: '编写首版清洗脚本',
          task: '在教学沙盒中核对过滤条件并预览清洗结果',
          summary: '通过列表推导与异常捕获过滤非法记录，生成干净的日报汇总。',
          dialogue: [
            { speaker: '林小北', role: '实习开发', text: '跑通了！30 份文件自动跳过 4 条异常记录并给出行号清单。' },
            { speaker: '周宁', role: '效率工程导师', text: '很好，记得把异常记录单独输出，方便运营复核。' },
          ],
        },
      ],
    },
    {
      id: 'PY02',
      lessonNo: 2,
      week: 2,
      stageId: 'py-stage-1',
      stageLabel: '入门脚本与数据清洗',
      title: '给函数装上护栏',
      topic: '函数封装、参数校验与单元测试',
      subtitle: '把一次性脚本升级为团队可复用的工具函数',
      heroImage: '/assets/ag10/e14_seven_table_blueprint.png',
      launchHero: '/assets/ag10/e14_seven_table_blueprint.png',
      runtimeType: 'unified-story',
      runtimeKind: 'unified-story',
      cast: [
        { id: 'chen', name: '林小北', role: '实习开发', portrait: '/assets/e24/assets/portrait-chen.jpg' },
        { id: 'tang', name: '周宁', role: '效率工程导师', portrait: '/assets/e24/assets/portrait-tang.jpg' },
      ],
      opening: {
        page1: {
          badge: '开发验收样例 · 第 2 课',
          title: '给函数装上护栏',
          subtitle: '函数封装、参数校验与单元测试',
          sceneSummary: '上周的清洗脚本被隔壁小组借去复用，却因为传入负数单价引发了错误汇总。',
          hookQuestion: '怎样通过函数边界校验与最小断言测试，让脚本交接给同事也稳如磐石？',
        },
        page2: {
          title: '本节实践目标',
          coreBusinessProblem: '将清洗逻辑拆分为纯函数，并补充边界条件断言测试。',
          objectiveBullets: [
            '掌握函数单一职责拆分原则',
            '为非法输入编写明确的参数校验与提示',
            '使用断言验证正常与边界测试用例',
          ],
          readyCta: '进入 Python 教学沙盒',
        },
      },
      acts: [
        {
          actId: 'PY02_A1',
          title: '排查负数单价事故',
          task: '复现边界输入导致的统计偏差',
          summary: '定位缺少参数校验的代码片段，明确函数输入契约。',
          dialogue: [
            { speaker: '周宁', role: '效率工程导师', text: '能跑通只是第一步，交接给同事不出错才算工程代码。' },
          ],
        },
        {
          actId: 'PY02_A2',
          title: '封装纯函数与断言自测',
          task: '完成 3 组边界用例核验',
          summary: '拆分 parse_row 与 aggregate_sales，全部断言通过。',
          dialogue: [
            { speaker: '林小北', role: '实习开发', text: '加上参数护栏和 3 组边界测试后，再也不怕传错数据了。' },
          ],
        },
      ],
    },
  ],
  sampleFiles: {
    teacher: {
      'teacher-guide.md': '# Python 样例教师指导（仅教师可见）\n\n- 本文件用于验证多课程服务端师生隔离。\n- 教学重点：强调清洗规则与异常留痕，不直接给学生展示完整参考答案。\n- 常见误区：直接吞掉异常而不记录行号。\n',
      'teaching-plan.md': '# Python 样例教案（仅教师可见）\n\n## 课时安排\n1. 15 分钟：业务痛点导入\n2. 45 分钟：沙盒演练与边界讨论\n3. 30 分钟：代码复盘与交接规范\n',
    },
    student: {
      'student-handbook.md': '# Python 样例学生操作手册\n\n## 任务目标\n1. 阅读脱敏日报样例，识别三类异常记录。\n2. 在教学沙盒中补全过滤条件，输出汇总结果与异常行号。\n',
      'lab/01-sample-clean.py': '# 学生练习模板（不含教师参考解）\ndef clean_rows(rows):\n    """请补全过滤空行与非法单价的逻辑"""\n    result = []\n    for row in rows:\n        if not row:\n            continue\n        result.append(row)\n    return result\n',
    },
  },
});

export const pythonPluginDefinition = {
  id: 'plugin-python-sample',
  name: 'Python 程序设计样例插件（开发验收）',
  version: '1.1.0',
  category: 'programming',
  runtimeKind: 'unified-story',
  devSample: true,
  envAdapter: pythonSampleAdapter,
  capabilities: {
    hasInteractiveLab: true,
    hasHeroSwitch: false,
    hasRehearsal: true,
    hasStudentIsolation: true,
    hasEnvManagementCenter: true,
  },
};

export default pythonSampleAdapter;
