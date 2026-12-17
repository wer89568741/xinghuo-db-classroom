/**
 * 第 24 课《陆工休假的一天》（备份恢复与安全管理）纯 ESM 动态计算与证据校验模块
 * 严格遵循 LESSON_CONTRACT_V1.md §3：
 * - 零 DOM 依赖，Node / 浏览器双端可运行；
 * - 直接复用 public/platform/plugins/database/compute-engines.mjs 与 modes.mjs；
 * - 严格保持 E24 四表口径（Product/Customer/Orders/OrderItem）、完整/差异/日志备份、
 *   STOPAT 时间点恢复、四库对比、08 六步最小权限与 REVERT、陆工仅结尾电话红线；
 * - 改变输入实时按真实规则重算，禁止固定成功。
 */

import {
  E24_FOUR_TABLES,
  validateBackupChain,
  verifyPermissionMatrix,
} from '../../plugins/database/compute-engines.mjs';
import {
  EXECUTION_CATEGORIES,
  EXECUTION_LABELS,
  isProtectedLegacyDb,
} from '../../plugins/database/modes.mjs';

const DEFAULT_PRODUCTS = Object.freeze([
  { id: 'P1', name: '黔阳冰糖橙', price: 59, initStock: 40, liStock: 38, wangStock: 38 },
  { id: 'P2', name: '湘西猕猴桃', price: 39, initStock: 60, liStock: 60, wangStock: 57 },
  { id: 'P3', name: '安化黑茶', price: 88, initStock: 20, liStock: 19, wangStock: 19 },
  { id: 'P4', name: '宁乡花猪肉', price: 68, initStock: 35, liStock: 35, wangStock: 34 },
]);

function computeFourDbSnapshot({ prices, wrongPrice, stopAt, order5Time, incidentTime, chainOk, hasDiff, hasLog }) {
  const basePrices = Array.isArray(prices) && prices.length === 4 ? prices.map(Number) : [59, 39, 88, 68];
  const badPrice = Number.isFinite(Number(wrongPrice)) ? Number(wrongPrice) : 1;

  const liAmount = 2 * basePrices[0] + 1 * basePrices[2]; // 2*59 + 1*88 = 206
  const wangAmount = 3 * basePrices[1] + 1 * basePrices[3]; // 3*39 + 1*68 = 185

  let timeState = { orders: 5, items: 8, stock: 148, prices: [...basePrices], hasLi: 1, hasWang: 1, wangAmount };
  if (!chainOk) {
    timeState = { orders: 0, items: 0, stock: 0, prices: [0, 0, 0, 0], hasLi: 0, hasWang: 0, wangAmount: 0 };
  } else if (hasLog && stopAt && stopAt >= incidentTime) {
    timeState = {
      orders: 5, items: 8, stock: 148,
      prices: [badPrice, badPrice, badPrice, badPrice],
      hasLi: 1, hasWang: 1, wangAmount,
    };
  } else if (hasLog && stopAt && stopAt < order5Time) {
    timeState = {
      orders: 4, items: 6, stock: 152,
      prices: [...basePrices],
      hasLi: 1, hasWang: 0, wangAmount: 0,
    };
  } else if (!hasLog) {
    timeState = hasDiff
      ? { orders: 4, items: 6, stock: 152, prices: [...basePrices], hasLi: 1, hasWang: 0, wangAmount: 0 }
      : { orders: 3, items: 4, stock: 155, prices: [...basePrices], hasLi: 0, hasWang: 0, wangAmount: 0 };
  }

  return {
    fourTables: [...E24_FOUR_TABLES],
    liOrderAmount: liAmount,
    wangOrderAmount: wangAmount,
    databases: [
      {
        suffix: '',
        label: '原库（误改价后保留现场）',
        orders: 5,
        items: 8,
        stock: 148,
        liOrder: 1,
        wangOrder: 1,
        prices: [badPrice, badPrice, badPrice, badPrice],
      },
      {
        suffix: '_Full',
        label: '完整还原库',
        orders: 3,
        items: 4,
        stock: 155,
        liOrder: 0,
        wangOrder: 0,
        prices: [...basePrices],
      },
      {
        suffix: '_Diff',
        label: '完整+差异还原库',
        orders: 4,
        items: 6,
        stock: 152,
        liOrder: 1,
        wangOrder: 0,
        prices: [...basePrices],
      },
      {
        suffix: '_Time',
        label: '时间点还原库 (STOPAT)',
        orders: timeState.orders,
        items: timeState.items,
        stock: timeState.stock,
        liOrder: timeState.hasLi,
        wangOrder: timeState.hasWang,
        prices: timeState.prices,
      },
    ],
  };
}

export function createLessonLabLogic(context = {}) {
  let destroyed = false;

  function getInitialState() {
    return {
      episodeId: 'E24',
      heroId: context.heroId || 'chen',
      luPresentInOffice: false,
      luEndingPhoneTriggered: false,
      recoveryModel: 'FULL',
      products: DEFAULT_PRODUCTS.map((p) => ({ ...p })),
      predictionChoiceId: null,
      fourDbVerified: false,
      errorReproduced: false,
      errorFixed: false,
      permVerified: false,
      businessImpactSubmitted: false,
      handoffAccepted: false,
      lastFourDb: null,
      lastPermResult: null,
    };
  }

  function compute(action, input = {}, prevState = getInitialState()) {
    if (destroyed) {
      return {
        ok: false,
        executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
        executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
        nextState: prevState,
        outputs: {},
        errors: [{ code: 'LOGIC_DESTROYED', message: '本课计算模块已卸载。' }],
        evidencePatch: {},
        businessMessage: '',
      };
    }

    const state = { ...getInitialState(), ...(prevState || {}) };
    const act = String(action || input?.action || 'verify_backup_and_four_db').trim();

    if (act === 'plugin_compute' || act === 'evaluate_plugin_result' || act === 'set_chain' || act === 'set_grants' || act === 'validate') {
      const sourceAction = String(input?.pluginAction || input?.sourceAction || input?.action || act).trim();
      const pluginRes = input?.pluginResult || input?.result || input || {};
      // 忽略挂件挂载时自动触发的初始 validate，只有用户实际执行 set_chain / set_grants / 校验才记为本轮操作证据
      if (sourceAction === 'validate' && !input?.userInitiated) {
        return {
          ok: Boolean(pluginRes.ok),
          executionCategory: pluginRes.executionCategory || EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
          executionLabel: pluginRes.executionLabel || EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
          nextState: state,
          outputs: { initialPreview: true, stopAt: pluginRes.stopAt || '' },
          errors: Array.isArray(pluginRes.errors) ? pluginRes.errors : [],
          evidencePatch: {},
          businessMessage: '',
        };
      }
      const ok = Boolean(pluginRes.ok);
      const hasErrors = Array.isArray(pluginRes.errors) && pluginRes.errors.length > 0;
      const permOk = pluginRes.permRes ? Boolean(pluginRes.permRes.ok) : true;
      const stopAt = String(pluginRes.stopAt || '').trim();
      const targetDesc = String(pluginRes.recoveredTarget || '');
      const validTimeRecovery = ok && !hasErrors && permOk && Boolean(stopAt) && /精准恢复点|价格正常/.test(targetDesc);
      const nextState = {
        ...state,
        errorReproduced: state.errorReproduced || !ok || hasErrors,
        errorFixed: state.errorFixed || (state.errorReproduced && validTimeRecovery),
        fourDbVerified: state.fourDbVerified || validTimeRecovery,
        permVerified: state.permVerified || (ok && permOk && Boolean(pluginRes.permRes)),
        lastFourDb: pluginRes.fourDb || state.lastFourDb,
        lastPermResult: pluginRes.permRes || state.lastPermResult,
      };
      const evidencePatch = {};
      if (validTimeRecovery) {
        evidencePatch.e24_four_db_compare = {
          verified: true,
          stopAt,
          recoveredTarget: targetDesc,
          fourDb: pluginRes.fourDb || null,
        };
        if (state.errorReproduced) {
          evidencePatch.e24_error_fix = {
            reproduced: true,
            fixed: true,
            stopAt,
          };
        }
      }
      if (ok && permOk && pluginRes.permRes) {
        evidencePatch.e24_perm_verified = {
          verified: true,
          codes: (pluginRes.permRes.steps || []).map((s) => s.code),
          revertVerified: pluginRes.permRes.revertVerified || null,
        };
      }
      return {
        ok: ok && !hasErrors,
        executionCategory: pluginRes.executionCategory || EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
        executionLabel: pluginRes.executionLabel || EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
        nextState,
        outputs: {
          stopAt,
          recoveredTarget: targetDesc,
          fourDb: pluginRes.fourDb || null,
          permRes: pluginRes.permRes || null,
        },
        errors: hasErrors ? pluginRes.errors : (ok ? [] : [{ code: 'E24_PLUGIN_CHECK_FAILED', message: '备份恢复链或最小权限未达标。' }]),
        evidencePatch,
        businessMessage: validTimeRecovery
          ? `插件实算通过：${targetDesc}；6 步最小权限与同连接 REVERT 核验通过。`
          : (pluginRes.errors?.[0]?.message || '请修正备份恢复顺序、STOPAT 时间或最小权限配置后复测。'),
      };
    }

    if (act === 'submit_prediction') {
      const choiceId = String(input.choiceId || '').trim();
      const valid = ['pred-only-full', 'pred-chain-needed'].includes(choiceId);
      if (!valid) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
          executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
          nextState: state,
          outputs: {},
          errors: [{ code: 'INVALID_PREDICTION_CHOICE', message: '请选择有效的课前预测选项。', hint: 'pred-only-full 或 pred-chain-needed' }],
          evidencePatch: {},
          businessMessage: '',
        };
      }
      const nextState = { ...state, predictionChoiceId: choiceId };
      return {
        ok: true,
        executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
        executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
        nextState,
        outputs: { choiceId, recommended: choiceId === 'pred-chain-needed' },
        errors: [],
        evidencePatch: {
          e24_prediction: { choiceId, recorded: true },
        },
        businessMessage: choiceId === 'pred-chain-needed'
          ? '许岚：方向正确，接下来用四库对比实测验证完整、差异与日志链。'
          : '苏瑾：先记下你的预测，等第 4 幕还原 _Full 后拿李四 O24051 对照答案。',
      };
    }

    if (act === 'verify_backup_and_four_db') {
      const targetDb = String(input.targetDb || '').trim();
      if (targetDb && isProtectedLegacyDb(targetDb) && input.allowWriteToProtected !== false) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
          executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
          nextState: { ...state, errorReproduced: true },
          outputs: { targetDb, blocked: true },
          errors: [{
            code: 'PROTECTED_LEGACY_DB_READONLY',
            message: `目标库 ${targetDb} 属于受保护既有库（只读），禁止写入或覆盖，请使用独立实验空间（如 XN24_S1）。`,
            hint: '改用独立隔离前缀（如 XN24_S1_Time）。',
          }],
          evidencePatch: {},
          businessMessage: '保护五库门禁已拦截非法覆盖请求。',
        };
      }

      const recoveryModel = String(input.recoveryModel || state.recoveryModel || 'FULL').toUpperCase();
      const chain = Array.isArray(input.chain) ? input.chain : [];
      const order5Time = String(input.order5Time || '2026-12-16 14:30:00');
      const incidentTime = String(input.incidentTime || '2026-12-16 14:32:00');
      const stopAt = input.stopAt ? String(input.stopAt).trim() : '';

      const errors = [];
      const hasLog = chain.some((s) => s?.type === 'LOG');
      const hasDiff = chain.some((s) => s?.type === 'DIFF');

      if (recoveryModel === 'SIMPLE' && hasLog) {
        errors.push({
          code: 'SIMPLE_RECOVERY_NO_LOG',
          message: '当前为简单恢复模式（SIMPLE），不支持事务日志备份与 STOPAT 时间点还原，请将恢复模式设为 FULL。',
          hint: '将 recoveryModel 设为 FULL 后再执行日志备份与时间点还原。',
        });
      }

      const chainRes = validateBackupChain(chain, { stopAt, order5Time, incidentTime });
      for (const err of chainRes.errors || []) {
        errors.push({
          code: err.code,
          message: err.message,
          hint: '检查顺序 FULL→DIFF→LOG、中间 NORECOVERY、末步 RECOVERY 及事故前 STOPAT。',
        });
      }

      if (errors.length === 0 && hasLog && stopAt && stopAt < order5Time) {
        errors.push({
          code: 'STOPAT_BEFORE_ORDER5',
          message: `STOPAT 时间（${stopAt}）早于王五 O24052 下单时间（${order5Time}），会丢失王五 185 元订单！`,
          hint: `请将 STOPAT 设在 ${order5Time} 与 ${incidentTime} 之间。`,
        });
      }

      const ok = errors.length === 0;
      const fourDb = computeFourDbSnapshot({
        prices: input.prices,
        wrongPrice: input.wrongPrice,
        stopAt,
        order5Time,
        incidentTime,
        chainOk: chainRes.ok && recoveryModel !== 'SIMPLE',
        hasDiff,
        hasLog,
      });

      const preciseTimeOk = ok && hasLog && Boolean(stopAt) && fourDb.databases[3].wangOrder === 1 && fourDb.databases[3].prices[0] === (Array.isArray(input.prices) ? Number(input.prices[0]) : 59);
      const nextState = {
        ...state,
        recoveryModel,
        fourDbVerified: state.fourDbVerified || preciseTimeOk,
        errorReproduced: state.errorReproduced || !ok,
        errorFixed: state.errorFixed || (state.errorReproduced && preciseTimeOk),
        lastFourDb: fourDb,
      };

      const evidencePatch = {};
      if (preciseTimeOk) {
        evidencePatch.e24_four_db_compare = {
          verified: true,
          stopAt,
          liOrderAmount: fourDb.liOrderAmount,
          wangOrderAmount: fourDb.wangOrderAmount,
          timeDb: fourDb.databases[3],
        };
        if (state.errorReproduced) {
          evidencePatch.e24_error_fix = {
            reproduced: true,
            fixed: true,
            stopAt,
          };
        }
      }

      return {
        ok,
        executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
        executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
        nextState,
        outputs: {
          recoveryModel,
          recoveredTarget: chainRes.recoveredTarget,
          fourDb,
          preciseTimeOk,
        },
        errors,
        evidencePatch,
        businessMessage: preciseTimeOk
          ? `四库对比通过：_Full 3/4/155、_Diff 4/6/152（李四 ${fourDb.liOrderAmount} 元）、_Time 5/8/148（保住王五 ${fourDb.wangOrderAmount} 元且四商品恢复原价）。`
          : (errors[0]?.message || '恢复链未达到时间点精准止损目标。'),
      };
    }

    if (act === 'verify_permissions') {
      const permRes = verifyPermissionMatrix(input.grants || input);
      const nextState = {
        ...state,
        permVerified: state.permVerified || permRes.ok,
        errorReproduced: state.errorReproduced || !permRes.ok,
        errorFixed: state.errorFixed || (state.errorReproduced && permRes.ok),
        lastPermResult: permRes,
      };
      const evidencePatch = {};
      if (permRes.ok) {
        evidencePatch.e24_perm_verified = {
          verified: true,
          codes: permRes.steps.map((s) => s.code),
          revertVerified: permRes.revertVerified,
        };
      }
      return {
        ok: permRes.ok,
        executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
        executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
        nextState,
        outputs: {
          steps: permRes.steps,
          revertVerified: permRes.revertVerified,
          summary: permRes.summary,
        },
        errors: (permRes.errors || []).map((e) => ({ ...e, hint: '仅对 kefu_role 授予 vw_DeliveryLookup 的 SELECT，回收后同身份复查 229 且同连接 REVERT。' })),
        evidencePatch,
        businessMessage: permRes.summary,
      };
    }

    if (act === 'submit_business_impact' || act === 'submit_business_explanation' || act === 'record_business_impact') {
      const text = String(input.explanation || input.text || input.impact || '').trim();
      const mentionsTime = /时间点|STOPAT|_Time|王五|185/i.test(text);
      const mentionsPerm = /权限|脱敏|229|视图|最小权限/i.test(text);
      const mentionsWarehouse = /仓库|核实|发货|车次|边界/.test(text);
      if (!mentionsTime || !mentionsPerm || !mentionsWarehouse) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
          executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
          nextState: state,
          outputs: { mentionsTime, mentionsPerm, mentionsWarehouse },
          errors: [{
            code: 'E24_IMPACT_INCOMPLETE',
            message: '业务影响说明缺少关键要点（须同时涵盖时间点恢复保王五订单、最小权限脱敏拦截、以及待仓库核实发货边界）。',
            hint: '补充说明 _Time 保王五 185 元、脱敏视图 229 拦截与待仓库核实分车发货边界。',
          }],
          evidencePatch: {},
          businessMessage: '苏瑾：交接说明还不够完整，请补齐恢复结论、权限边界和仓库待核实项。',
        };
      }
      return {
        ok: true,
        executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
        executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
        nextState: { ...state, businessImpactSubmitted: true },
        outputs: { accepted: true, mentionsTime, mentionsPerm, mentionsWarehouse },
        errors: [],
        evidencePatch: {
          e24_business_impact: { verified: true, summary: text.slice(0, 200) },
        },
        businessMessage: '苏瑾：业务影响与边界写得很清楚，可以进入最终交接签收。',
      };
    }

    if (act === 'submit_handoff' || act === 'submit_deliverable') {
      const optionId = String(input.optionId || '').trim();
      const summaryText = String(input.summary || input.text || input.content || '').trim();
      const validByOption = optionId ? optionId === 'reply-e24-boundary-ok' : false;
      const unsafeSummary = /覆盖(?:生产)?原库|导全表|Customer\s*全表|直接补发/.test(summaryText);
      const validBySummary = !optionId
        && summaryText.length >= 10
        && !unsafeSummary
        && /四库|时间点|STOPAT|权限|交接|仓库/i.test(summaryText)
        && state.fourDbVerified;
      if (!validByOption && !validBySummary) {
        return {
          ok: false,
          executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
          executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
          nextState: state,
          outputs: { optionId, rejected: true },
          errors: [{
            code: 'E24_HANDOFF_REJECTED',
            message: '交接方案不符合安全与边界规范，请勿覆盖原库、勿向客服导全表、勿无证据断言发货车次。',
            hint: '选择遵循四库对比、最小权限与待仓库核实边界的交接回信或填写完整交接说明。',
          }],
          evidencePatch: {},
          businessMessage: '许岚退回交接回信，请按实测证据与安全边界重新提交。',
        };
      }
      const nextState = {
        ...state,
        handoffAccepted: true,
        luPresentInOffice: false,
        luEndingPhoneTriggered: true,
      };
      return {
        ok: true,
        executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
        executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
        nextState,
        outputs: {
          handoffAccepted: true,
          luEndingPhone: {
            phoneOnly: true,
            presentInOffice: false,
            lines: [
              { speaker: 'lu', text: '数据库怎么了？' },
              { speaker: state.heroId, text: '没事，陆工。想问问您回来喝什么咖啡？' },
              { speaker: 'lu', text: '……保温杯里还有。' },
            ],
          },
        },
        errors: [],
        evidencePatch: {
          e24_deliverable: {
            accepted: true,
            optionId,
            luEndingPhoneTriggered: true,
          },
        },
        businessMessage: '苏瑾签收通过！办公室响起陆工的结尾电话：“……保温杯里还有。”',
      };
    }

    return {
      ok: false,
      executionCategory: EXECUTION_CATEGORIES.SANDBOX_COMPUTE,
      executionLabel: EXECUTION_LABELS[EXECUTION_CATEGORIES.SANDBOX_COMPUTE],
      nextState: state,
      outputs: {},
      errors: [{ code: 'UNKNOWN_ACTION', message: `未知 E24 动作：${act}` }],
      evidencePatch: {},
      businessMessage: '',
    };
  }

  function getJumpInLabState(actId, currentState = getInitialState()) {
    const base = { ...getInitialState(), ...(currentState || {}) };
    const idx = Number(String(actId || '').replace(/\D+/g, '')) || 1;
    return {
      ...base,
      luPresentInOffice: false,
      predictionChoiceId: idx >= 2 ? (base.predictionChoiceId || 'pred-chain-needed') : base.predictionChoiceId,
      fourDbVerified: idx >= 8 ? true : base.fourDbVerified,
      permVerified: idx >= 9 ? true : base.permVerified,
    };
  }

  function validateEvidence(stepId, state, evidence = {}) {
    const stepKeyMap = {
      prediction: 'e24_prediction',
      coreAction: 'e24_four_db_compare',
      reproducibleErrorAndFix: 'e24_error_fix',
      businessImpact: 'e24_business_impact',
      deliverable: 'e24_deliverable',
    };
    const key = stepKeyMap[stepId] || stepId;
    if (evidence && (evidence[key] || evidence[stepId])) {
      return { passed: true, reason: `已取得 ${key} 有效实测证据。` };
    }
    return { passed: false, reason: `缺少 ${stepId}（${key}）对应证据，请完成该步骤操作。` };
  }

  function evaluatePluginResult(evalPayload, prevState = getInitialState()) {
    return compute('plugin_compute', evalPayload || {}, prevState);
  }

  function destroy() {
    destroyed = true;
  }

  return {
    getInitialState,
    compute,
    evaluatePluginResult,
    getJumpInLabState,
    validateEvidence,
    destroy,
  };
}
