/**
 * AG14 非数据库扩展验证插件（数字逻辑与硬件信号实验台）
 * 证明平台核心、统一课堂运行壳与插件注册表零数据库硬编码。
 */

import { createEnvAdapter, createCheckItem, ENV_STATUS } from '../../adapters/env-adapter-interface.js';
import { createLessonLabLogic } from './lab-logic.js';

export const DUMMY_EXT_COURSE = Object.freeze({
  id: 'dummy-ext-test',
  pluginId: 'dummy-ext-test',
  title: '数字逻辑与硬件信号（扩展性验证插件）',
  subtitle: '非数据库学科插件 · 验证平台核心零学科硬编码',
  companyWorld: '星火硬件实验室 · 组合逻辑组',
  status: 'dev-sample',
  planned: false,
  devSample: true,
  statusLabel: '扩展性验收插件 · 非数据库学科',
  recommendedEpisodeId: 'D01',
  heroImage: '/assets/hall-campus-hero.jpg',
  episodeCount: 1,
  stages: [{ id: 'hw-stage1', label: '硬件验证 · 组合逻辑' }],
  episodes: [
    {
      id: 'D01',
      lessonNo: 1,
      week: 1,
      tickets: ['HW-01'],
      stageId: 'hw-stage1',
      stageLabel: '硬件验证 · 组合逻辑',
      storyTitle: '报警电路误触发排查',
      title: '报警电路误触发排查',
      topic: '数字逻辑门与半加器信号验证',
      subtitle: '非数据库学科扩展性验证样例：组合逻辑真值表实算与错接排障',
      room: '硬件实验台',
      format: '理实一体',
      durationMinutes: 90,
      heroImage: '/assets/hall-campus-hero.jpg',
      launchHero: '/assets/hall-campus-hero.jpg',
      runtimeType: 'unified-classroom',
      runtimeKind: 'unified-classroom',
      cast: [
        { id: 'lin', name: '林知夏', role: '硬件测试实习生', isHero: true, portrait: '/assets/e24/portrait-chen.jpg', avatar: '/assets/e24/avatar-chen.jpg' },
        { id: 'shen', name: '沈宁', role: '硬件测试实习生', isHero: true, portrait: '/assets/e24/portrait-tang.jpg', avatar: '/assets/e24/avatar-tang.jpg' },
        { id: 'chief_wu', name: '吴明德', role: '硬件测试主管', isHero: false, portrait: '/assets/e24/portrait-xu.jpg', avatar: '/assets/e24/avatar-xu.jpg' },
      ],
      actCount: 3,
      openingBadge: '扩展课 D01',
    },
  ],
});

export const dummyExtEnvAdapter = createEnvAdapter({
  id: 'dummy-ext-env-adapter',
  courseId: 'dummy-ext-test',
  displayName: '硬件逻辑沙盒环境',
  defaultRunMode: 'simulation',
  runModes: [
    {
      id: 'simulation',
      label: '组合逻辑沙盒',
      description: '纯浏览器实时布尔运算沙盒，用于验证非数据库学科插件扩展性。',
      available: true,
      recommended: true,
      isSimulation: true,
      badgeText: '已就绪',
    },
  ],
  honestNotice: '本插件为非数据库学科扩展性验收样例，全程使用纯布尔逻辑沙盒实算。',
  async runChecks() {
    return [
      createCheckItem({
        id: 'dummy-logic-engine',
        title: '组合逻辑实算引擎',
        status: ENV_STATUS.READY,
        summary: '布尔逻辑门真值表引擎已就绪（零数据库依赖）',
        detail: '已独立注册至平台插件表，无需修改任何核心代码。',
      }),
    ];
  },
});

export function mountCircuitLabTool(container, ctx = {}) {
  const logic = ctx.labLogic || createLessonLabLogic();
  let state = ctx.initialState || logic.getInitialState();
  let paused = Boolean(ctx.paused);
  let destroyed = false;

  const gates = ['XOR', 'OR', 'AND', 'NAND', 'NOR'];

  function render(lastResult = null) {
    if (destroyed) return;
    const rows = lastResult?.outputs?.rows || state.lastRows || [];
    const statusHtml = lastResult
      ? `<div class="ag14-lab-banner ${lastResult.ok ? 'is-ok' : 'is-err'}">
          <strong>[${lastResult.executionLabel}]</strong> ${lastResult.businessMessage || ''}
          ${lastResult.errors?.length ? `<div class="ag14-lab-err">${lastResult.errors.map((e) => `${e.code}: ${e.message}（提示：${e.hint}）`).join('<br>')}</div>` : ''}
        </div>`
      : '<div class="ag14-lab-banner">请先选择 Sum 与 Carry 逻辑门并点击「实算四组真值表」。</div>';

    container.innerHTML = `
      <div class="ag14-dummy-lab" data-tool-id="dummy.circuit-lab">
        <div class="ag14-lab-header">
          <div><strong>⚡ 组合逻辑门与半加器实验台</strong> <span class="ag-badge ag-badge-teal">沙盒实算 · 非数据库插件</span></div>
        </div>
        <div class="ag14-lab-controls" style="display:flex;gap:12px;flex-wrap:wrap;margin:12px 0;align-items:center;">
          <label>Sum 门：
            <select data-gate="sum">
              ${gates.map((g) => `<option value="${g}" ${state.sumGate === g ? 'selected' : ''}>${g}</option>`).join('')}
            </select>
          </label>
          <label>Carry 门：
            <select data-gate="carry">
              ${gates.map((g) => `<option value="${g}" ${state.carryGate === g ? 'selected' : ''}>${g}</option>`).join('')}
            </select>
          </label>
          <button type="button" class="ag-btn ag-btn-primary ag-btn-sm" data-act="eval-truth" ${paused ? 'disabled' : ''}>实算四组真值表</button>
        </div>
        ${statusHtml}
        ${rows.length ? `
          <table class="ag14-data-table" style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13px;">
            <thead><tr><th>A</th><th>B</th><th>实际 Sum</th><th>实际 Carry</th><th>期望 (Sum,Carry)</th><th>核验</th></tr></thead>
            <tbody>
              ${rows.map((r) => `
                <tr style="background:${r.match ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.16)'};">
                  <td>${r.a}</td><td>${r.b}</td><td>${r.actualSum}</td><td>${r.actualCarry}</td>
                  <td>(${r.expectedSum}, ${r.expectedCarry})</td>
                  <td>${r.match ? '✅ 通过' : '❌ 冲突'}</td>
                </tr>`).join('')}
            </tbody>
          </table>` : ''}
      </div>
    `;

    container.querySelector('[data-gate="sum"]')?.addEventListener('change', (e) => {
      state = { ...state, sumGate: e.target.value };
    });
    container.querySelector('[data-gate="carry"]')?.addEventListener('change', (e) => {
      state = { ...state, carryGate: e.target.value };
    });
    container.querySelector('[data-act="eval-truth"]')?.addEventListener('click', () => {
      if (paused) return;
      const result = logic.compute('evaluate_truth_table', { sumGate: state.sumGate, carryGate: state.carryGate }, state);
      state = result.nextState;
      render(result);
      ctx.onComputeResult?.(result);
    });
  }

  render();

  return {
    getState: () => ({ ...state }),
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      render();
    },
    destroy() {
      destroyed = true;
      container.innerHTML = '';
    },
  };
}

export const DUMMY_EXT_PLUGIN = {
  id: 'dummy-ext-test',
  name: '数字逻辑与硬件信号扩展插件（非数据库测试）',
  version: '1.0.0',
  category: 'hardware-logic',
  runtimeKind: 'unified-classroom',
  devSample: true,
  envAdapter: dummyExtEnvAdapter,
  tools: [
    {
      id: 'dummy.circuit-lab',
      title: '组合逻辑门与半加器实验台',
      executionCategory: 'sandbox-compute',
      mount: mountCircuitLabTool,
    },
  ],
  mountTool(container, toolId, ctx) {
    if (toolId === 'dummy.circuit-lab') {
      return mountCircuitLabTool(container, ctx);
    }
    throw new Error(`[dummy-ext-test] unknown toolId: ${toolId}`);
  },
  capabilities: {
    hasInteractiveLab: true,
    hasHeroSwitch: true,
    hasRehearsal: true,
    hasStudentIsolation: true,
  },
};

export default DUMMY_EXT_PLUGIN;
