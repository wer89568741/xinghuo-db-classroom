/**
 * E01《入职与工具准备 · 差一分钟》单课动态计算与规则校验引擎
 * 纯 ESM，零 DOM 依赖，Node.js 与浏览器双端可运行。
 * 遵循 AG14 LESSON_CONTRACT_V1 契约：
 * - 改变输入必须按规则真实重算，严禁固定成功
 * - 严格区分“沙盒实算”与“教学模拟”，绝不伪造真实 SQL Server 实测
 * - 切课调用 destroy() 彻底释放状态
 */

const SLIP_TOKENS = Object.freeze({
  coop_qty: { id: 'coop_qty', slip: 'coop', label: '合作社接单数量：5 箱', category: 'quantity' },
  coop_recipient: { id: 'coop_recipient', slip: 'coop', label: '收货人仅写“陈老师”（无客户编号）', category: 'identity' },
  coop_missing_order_id: { id: 'coop_missing_order_id', slip: 'coop', label: '合作社纸条缺失共同订单号', category: 'order_id' },
  wh_qty: { id: 'wh_qty', slip: 'warehouse', label: '仓库实发数量：3 箱', category: 'quantity' },
  wh_remark_truck: { id: 'wh_remark_truck', slip: 'warehouse', label: '仓库备注“本车已发完”（≠整单发完）', category: 'batch' },
  wh_recipient: { id: 'wh_recipient', slip: 'warehouse', label: '仓库收货人仅写“陈老师”（同名风险）', category: 'identity' },
  wh_missing_order_id: { id: 'wh_missing_order_id', slip: 'warehouse', label: '仓库登记缺失对应订单号', category: 'order_id' },
  wh_missing_signoff: { id: 'wh_missing_signoff', slip: 'warehouse', label: '缺少收货人实际签收凭据', category: 'signoff' },
});

const EXCEL_STATES = Object.freeze([
  {
    version: 0,
    timestamp: '09:10',
    actor: 'system',
    label: '原始副本（共享文件夹）',
    rows: [
      { rowNo: 1, productId: 'P1', productName: '冰糖橙', orderedBoxes: 5 },
      { rowNo: 2, productId: 'P1', productName: '冰糖橙', orderedBoxes: 2 },
    ],
    inconsistentProductIds: [],
    lostUpdate: null,
    observation: '同一商品 P1 在两行重复手填品名，合计 7 箱，尚未发生并发覆盖。',
  },
  {
    version: 1,
    timestamp: '09:15',
    actor: 'chen',
    label: '陈一航先保存（改第 1 行品名为“黔阳冰糖橙”）',
    rows: [
      { rowNo: 1, productId: 'P1', productName: '黔阳冰糖橙', orderedBoxes: 5 },
      { rowNo: 2, productId: 'P1', productName: '冰糖橙', orderedBoxes: 2 },
    ],
    inconsistentProductIds: ['P1'],
    lostUpdate: null,
    observation: '同一商品号 P1 出现“黔阳冰糖橙”和“冰糖橙”两个名字（修改不一致）。',
  },
  {
    version: 2,
    timestamp: '09:18',
    actor: 'tang',
    label: '唐悦基于 09:10 旧副本改第 2 行数量为 4 箱并覆盖保存',
    rows: [
      { rowNo: 1, productId: 'P1', productName: '冰糖橙', orderedBoxes: 5 },
      { rowNo: 2, productId: 'P1', productName: '冰糖橙', orderedBoxes: 4 },
    ],
    inconsistentProductIds: [],
    lostUpdate: {
      rowNo: 1,
      column: 'productName',
      beforeValue: '黔阳冰糖橙',
      afterValue: '冰糖橙',
    },
    observation: '第 2 行数量变为 4 箱（合计 9 箱），但第 1 行陈一航补录的“黔阳”被静默覆盖丢失且无报错。',
  },
]);

const SSMS_GROUND_TRUTH = Object.freeze({
  CONN_OK_01: { isSafe: true, expectedReason: 'safe_practice_db', label: '正例：已切至个人练习库且脱敏完整' },
  CONN_ERR_01: { isSafe: false, expectedReason: 'version_not_dbname', label: '反例 1：把 @@VERSION 版本号当成当前库名（当前仍在 master）' },
  CONN_ERR_02: { isSafe: false, expectedReason: 'master_forbidden', label: '反例 2：默认停留在 master 系统库直接准备建表' },
  CONN_ERR_03: { isSafe: false, expectedReason: 'engine_missing_or_stopped', label: '反例 3：只装了 SSMS 客户端，未装或未启动 SQL Server 引擎' },
  CONN_ERR_04: { isSafe: false, expectedReason: 'credential_leak', label: '反例 4：截图暴露真实账号密码，违反脱敏底线' },
});

const REQUIRED_IMPACT_POINTS = Object.freeze([
  'no_blind_reship',
  'batch_semantics',
  'lost_update_dbms',
  'master_safety',
]);

const SECRET_RE = /sk-[a-zA-Z0-9_-]{16,}/;

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function normalizeHero(heroId) {
  if (heroId === 'tang') {
    return {
      heroId: 'tang',
      heroName: '唐悦',
      seat: 'B',
      partnerId: 'chen',
      partnerName: '陈一航',
      partnerSeat: 'A',
    };
  }
  return {
    heroId: 'chen',
    heroName: '陈一航',
    seat: 'A',
    partnerId: 'tang',
    partnerName: '唐悦',
    partnerSeat: 'B',
  };
}

function checkQuestionDimensions(questions = []) {
  const joined = questions.map((q) => String(q || '').trim());
  const nonEmpty = joined.filter((q) => q.length >= 4);
  const fullText = nonEmpty.join('\n');

  const hasOrderOrIdentity = /订单号|单号|同一单|同一张|同一位|同名|收货人|客户编号/.test(fullText);
  const hasBatchSemantics = /本车|分车|第二车|批次|整单|发完/.test(fullText);
  const hasSignoffProof = /签收|实收|收到几箱|凭据|凭证|拆单/.test(fullText);

  const missingDimensions = [];
  if (!hasOrderOrIdentity) missingDimensions.push('是否同一订单号与同一位“陈老师”');
  if (!hasBatchSemantics) missingDimensions.push('“本车已发完”是否为分车发货首车');
  if (!hasSignoffProof) missingDimensions.push('收货人实际签收数量与签收凭据');

  return {
    nonEmptyCount: nonEmpty.length,
    coveredCount: 3 - missingDimensions.length,
    hasOrderOrIdentity,
    hasBatchSemantics,
    hasSignoffProof,
    missingDimensions,
  };
}

export function createLessonLabLogic(context = {}) {
  const initialHero = normalizeHero(context.heroId || 'chen');
  let active = true;

  function getInitialState() {
    return {
      episodeId: 'E01',
      heroId: initialHero.heroId,
      partnerId: initialHero.partnerId,
      predictionChoice: null,
      mistakeHistory: [],
      proactiveCatch: false,
      markedTokens: [],
      slipDecision: null,
      slipVerified: false,
      excelStep: 0,
      excelDiffVerified: false,
      ssmsVerdicts: {},
      ssmsVerified: false,
      impactPoints: [],
      impactVerified: false,
      handoverSubmitted: false,
      handoverDraft: null,
    };
  }

  function compute(action, input = {}, prevState = getInitialState()) {
    if (!active) {
      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: prevState,
        outputs: {},
        errors: [{ code: 'ERR_E01_DESTROYED', message: 'E01 实验实例已卸载，请重新进入课堂。', hint: '重新加载本课即可恢复。' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    }

    const state = cloneState(prevState || getInitialState());
    const hero = normalizeHero(state.heroId);

    switch (action) {
      case 'select_hero': {
        const nextHero = normalizeHero(input.heroId);
        state.heroId = nextHero.heroId;
        state.partnerId = nextHero.partnerId;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { ...nextHero },
          errors: [],
          evidencePatch: {},
          businessMessage: `已切换为 ${nextHero.heroName}（${nextHero.seat} 工位），邻座搭档为 ${nextHero.partnerName}（${nextHero.partnerSeat} 工位）。`,
          chatTriggerEvent: 'evt_hero_selected',
        };
      }

      case 'submit_prediction': {
        const choiceId = String(input.choiceId || '').trim();
        if (!['reship_now', 'close_complete', 'hold_and_verify'].includes(choiceId)) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { choiceId },
            errors: [{
              code: 'ERR_E01_INVALID_PREDICTION',
              message: '请先在三个处理方案中选择一项进行预测。',
              hint: '可选值：reship_now / close_complete / hold_and_verify。',
            }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        state.predictionChoice = choiceId;

        if (choiceId === 'reship_now') {
          state.mistakeHistory.push({ step: 'prediction', code: 'ERR_E01_UNVERIFIED_RESHIP', choiceId });
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: {
              choiceId,
              canReshipImmediately: false,
              riskType: 'duplicate_shipment',
            },
            errors: [{
              code: 'ERR_E01_UNVERIFIED_RESHIP',
              message: '老周追问：两张纸单没有共同订单号，要是另外 2 箱已经在下一车上了，现在补发就会发重造成生鲜果损！',
              hint: '请重新核对两张纸单缺失的共同订单号与仓库备注“本车已发完”，改选“暂缓处理，先核对”。',
            }],
            evidencePatch: {},
            businessMessage: '预测触发反例：未核实单号与批次直接按 5-3=2 补发，存在发重 2 箱生鲜的高风险。',
            chatTriggerEvent: 'evt_e01_mistake_reship',
          };
        }

        if (choiceId === 'close_complete') {
          state.mistakeHistory.push({ step: 'prediction', code: 'ERR_E01_PREMATURE_CLOSE', choiceId });
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: {
              choiceId,
              canCloseImmediately: false,
              riskType: 'under_shipment',
            },
            errors: [{
              code: 'ERR_E01_PREMATURE_CLOSE',
              message: `${hero.partnerName}追问：仓库写的是“本车已发完”，不是“整单已发完”——直接结单可能漏发 2 箱引发客户投诉！`,
              hint: '请区分“本车发完”与“整单发完”，先圈出证据缺口并改选“暂缓处理，先核对”。',
            }],
            evidencePatch: {},
            businessMessage: '预测触发反例：把“本车已发完”当成“整单已发完”草率结单，存在漏发客诉风险。',
            chatTriggerEvent: 'evt_e01_mistake_close',
          };
        }

        const isProactive = state.mistakeHistory.length === 0;
        state.proactiveCatch = isProactive;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {
            choiceId,
            proactiveCatch: isProactive,
            canReshipImmediately: false,
            canCloseImmediately: false,
          },
          errors: [],
          evidencePatch: {
            e01_prediction_done: {
              choiceId,
              proactiveCatch: isProactive,
              priorMistakes: state.mistakeHistory.length,
            },
          },
          businessMessage: isProactive
            ? '全班主动识破纸单证据缺口：拒绝凭 5-3=2 心算直接补发，先核对订单号、分车批次与签收凭据。'
            : '已根据业务追问修正预测判断，转为“暂缓处理，先核对关键证据”。',
          chatTriggerEvent: 'evt_e01_prediction_passed',
        };
      }

      case 'verify_slips':
      case 'mark_evidence':
      case 'evaluate_slips': {
        const rawTokens = Array.isArray(input.markedTokens) ? input.markedTokens : [];
        const validTokens = [...new Set(rawTokens.filter((t) => Boolean(SLIP_TOKENS[t])))];
        const decision = String(input.decision || state.slipDecision || '').trim();
        const coopBoxes = Number.isFinite(Number(input.coopBoxes)) ? Number(input.coopBoxes) : 5;
        const warehouseBoxes = Number.isFinite(Number(input.warehouseBoxes)) ? Number(input.warehouseBoxes) : 3;
        const apparentGap = coopBoxes - warehouseBoxes;

        const hasOrderIdGap = validTokens.includes('coop_missing_order_id') || validTokens.includes('wh_missing_order_id');
        const hasBatchGap = validTokens.includes('wh_remark_truck');
        const hasIdentityOrSignoffGap =
          validTokens.includes('coop_recipient') ||
          validTokens.includes('wh_recipient') ||
          validTokens.includes('wh_missing_signoff');
        const hasQtyMarked = validTokens.includes('coop_qty') || validTokens.includes('wh_qty');

        const coveredCategories = [];
        if (hasOrderIdGap) coveredCategories.push('共同订单号缺失');
        if (hasBatchGap) coveredCategories.push('“本车已发完”批次语义');
        if (hasIdentityOrSignoffGap) coveredCategories.push('同名收货人/签收凭据缺失');
        if (hasQtyMarked) coveredCategories.push('纸单数量差额事实');

        const missingCritical = [];
        if (!hasOrderIdGap) missingCritical.push('未圈选两张纸单缺失的“共同订单号”');
        if (!hasBatchGap) missingCritical.push('未圈选仓库备注“本车已发完”的歧义风险');
        if (!hasIdentityOrSignoffGap) missingCritical.push('未圈选同名“陈老师”或缺失签收凭据风险');

        const coveragePercent = Math.round((coveredCategories.length / 4) * 100);
        const riskLevel =
          decision === 'reship_now' || decision === 'close_complete'
            ? 'high'
            : missingCritical.length > 0
              ? 'medium'
              : 'controlled';

        state.markedTokens = validTokens;
        state.slipDecision = decision || null;

        const outputs = {
          coopBoxes,
          warehouseBoxes,
          apparentGap,
          markedCount: validTokens.length,
          markedTokens: validTokens,
          coveredCategories,
          missingCritical,
          coveragePercent,
          decision: decision || 'unset',
          canApproveShipment: false,
          riskLevel,
        };

        if (decision === 'reship_now') {
          state.slipVerified = false;
          state.mistakeHistory.push({ step: 'slips', code: 'ERR_E01_UNVERIFIED_RESHIP', markedCount: validTokens.length });
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs,
            errors: [{
              code: 'ERR_E01_UNVERIFIED_RESHIP',
              message: `当前两单表观差额为 ${apparentGap} 箱，但缺失共同订单号与分车批次凭据，禁止直接批准补发！`,
              hint: '请圈出缺失订单号、“本车已发完”及收货人/签收缺口，并将处理决定改为“hold_and_verify（暂缓核对）”。',
            }],
            evidencePatch: {},
            businessMessage: `误判拦截：表观差额 ${apparentGap} 箱不能作为直接补发依据。`,
            chatTriggerEvent: 'evt_e01_mistake_reship',
          };
        }

        if (decision === 'close_complete') {
          state.slipVerified = false;
          state.mistakeHistory.push({ step: 'slips', code: 'ERR_E01_PREMATURE_CLOSE', markedCount: validTokens.length });
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs,
            errors: [{
              code: 'ERR_E01_PREMATURE_CLOSE',
              message: '仓库备注“本车已发完”不等于“整单已发完”，直接结单存在漏发风险！',
              hint: '请圈出“本车已发完”并改选“hold_and_verify（暂缓核对）”。',
            }],
            evidencePatch: {},
            businessMessage: '误判拦截：不能仅凭“本车已发完”草率结单。',
            chatTriggerEvent: 'evt_e01_mistake_close',
          };
        }

        if (missingCritical.length > 0 || validTokens.length < 3) {
          state.slipVerified = false;
          state.mistakeHistory.push({ step: 'slips', code: 'ERR_E01_INCOMPLETE_EVIDENCE', missingCritical });
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs,
            errors: [{
              code: 'ERR_E01_INCOMPLETE_EVIDENCE',
              message: `证据圈选不完整（当前覆盖率 ${coveragePercent}%）：${missingCritical.join('；')}。`,
              hint: '请至少圈出：共同订单号缺失、“本车已发完”备注、以及收货人同名/签收凭据缺失三类核心证据。',
            }],
            evidencePatch: {},
            businessMessage: `已圈选 ${validTokens.length} 处证据（覆盖率 ${coveragePercent}%），还缺少关键缺口标记。`,
            chatTriggerEvent: null,
          };
        }

        if (decision !== 'hold_and_verify') {
          state.slipVerified = false;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs,
            errors: [{
              code: 'ERR_E01_DECISION_REQUIRED',
              message: '证据已圈齐，请明确选择“暂缓处理，先核对（hold_and_verify）”以锁存核查结论。',
              hint: '将 decision 设为 "hold_and_verify" 后提交。',
            }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        state.slipVerified = true;
        const evidencePatch = {
          e01_slips_verified: {
            markedTokens: validTokens,
            apparentGap,
            coveragePercent,
            decision,
            riskLevel: 'controlled',
          },
        };
        if (state.mistakeHistory.length > 0) {
          evidencePatch.e01_error_fixed = {
            reproducedErrors: state.mistakeHistory.map((m) => m.code),
            fixedDecision: decision,
            fixedTokensCount: validTokens.length,
          };
        }

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs,
          errors: [],
          evidencePatch,
          businessMessage: `两张冲突纸单核查通过（表观差额 ${apparentGap} 箱，证据覆盖率 ${coveragePercent}%）：已锁定“暂缓处理，先向合作社与仓库核实三问”。`,
          chatTriggerEvent: 'evt_e01_slips_verified',
        };
      }

      case 'step_excel_overwrite': {
        const step = Number(input.step ?? state.excelStep ?? 0);
        if (![0, 1, 2].includes(step)) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { step },
            errors: [{
              code: 'ERR_E01_INVALID_EXCEL_STEP',
              message: '台账覆盖演示仅包含 0（原始副本）、1（小陈改名）、2（小唐覆盖）三个状态。',
              hint: '请传入 step = 0 | 1 | 2。',
            }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        state.excelStep = step;
        const snapshot = EXCEL_STATES[step];
        const totalBoxes = snapshot.rows.reduce((sum, r) => sum + r.orderedBoxes, 0);

        const outputs = {
          ...snapshot,
          totalBoxes,
        };

        if (input.identifiedLostRow !== undefined || input.identifiedLostColumn !== undefined) {
          const rowOk = Number(input.identifiedLostRow) === 1;
          const colOk = String(input.identifiedLostColumn || '').trim() === 'productName';
          if (step < 2 || !rowOk || !colOk) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState: state,
              outputs,
              errors: [{
                code: 'ERR_E01_WRONG_DIFF_CELL',
                message: step < 2
                  ? '请先推进到状态 2（小唐覆盖保存）后再定位丢失更新单元格。'
                  : '定位不准确：被静默覆盖丢失的不是该单元格。请对比状态 1 与状态 2 的第 1 行商品名称。',
                hint: '正确丢失单元格为第 1 行 productName（“黔阳冰糖橙”退回“冰糖橙”）。',
              }],
              evidencePatch: {},
              businessMessage: '尚未准确定位台账覆盖中丢失的单元格，请重新对照状态 1 与状态 2。',
              chatTriggerEvent: null,
            };
          }
          state.excelDiffVerified = true;
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { ...outputs, diffVerified: true },
            errors: [],
            evidencePatch: {
              e01_excel_overwrite_verified: {
                lostRow: 1,
                lostColumn: 'productName',
                beforeValue: '黔阳冰糖橙',
                afterValue: '冰糖橙',
              },
            },
            businessMessage: '准确定位丢失更新：第 1 行 P1 品名“黔阳冰糖橙”被旧副本静默覆盖回“冰糖橙”，印证 DBMS 统一存储与并发控制的必要性。',
            chatTriggerEvent: 'evt_e01_excel_verified',
          };
        }

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs,
          errors: [],
          evidencePatch: {},
          businessMessage: snapshot.observation,
          chatTriggerEvent: null,
        };
      }

      case 'check_ssms_samples': {
        const verdicts = input.verdicts && typeof input.verdicts === 'object' ? input.verdicts : {};
        const sampleIds = Object.keys(SSMS_GROUND_TRUTH);
        const results = [];
        const wrongSamples = [];

        for (const id of sampleIds) {
          const truth = SSMS_GROUND_TRUTH[id];
          const userAnswer = verdicts[id];
          if (!userAnswer || typeof userAnswer.isSafe !== 'boolean') {
            wrongSamples.push({ sampleId: id, issue: '尚未作答' });
            results.push({ sampleId: id, correct: false, status: 'unanswered' });
            continue;
          }
          const isSafeMatch = userAnswer.isSafe === truth.isSafe;
          const reasonMatch = truth.isSafe
            ? true
            : !userAnswer.reasonCode || userAnswer.reasonCode === truth.expectedReason;
          const correct = isSafeMatch && reasonMatch;
          if (!correct) {
            wrongSamples.push({
              sampleId: id,
              issue: !isSafeMatch
                ? (truth.isSafe ? '该正例已切入个人练习库且脱敏完整，应判为安全' : `${truth.label}，不可判为安全！`)
                : `原因定位有误，正确原因应为 ${truth.expectedReason}`,
            });
          }
          results.push({ sampleId: id, correct, expectedSafe: truth.isSafe, actualSafe: userAnswer.isSafe });
        }

        state.ssmsVerdicts = verdicts;
        const correctCount = results.filter((r) => r.correct).length;
        const allCorrect = wrongSamples.length === 0;
        state.ssmsVerified = allCorrect;

        if (!allCorrect) {
          state.mistakeHistory.push({ step: 'ssms', code: 'ERR_E01_SSMS_MISCLASSIFICATION', wrongCount: wrongSamples.length });
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState: state,
            outputs: {
              totalSamples: sampleIds.length,
              correctCount,
              wrongSamples,
              results,
              verificationScope: '教室脱敏样本辨认（教学模拟，尚待机房 E08 实测）',
            },
            errors: [{
              code: 'ERR_E01_SSMS_MISCLASSIFICATION',
              message: `首次连接样本辨认答对 ${correctCount}/${sampleIds.length} 组，仍有 ${wrongSamples.length} 组误判。`,
              hint: '记住陆工口诀：@@VERSION 只看版本号，DB_NAME() 才是当前库名，严禁停留在 master 建表，截图严禁露密码。',
            }],
            evidencePatch: {},
            businessMessage: `SSMS 脱敏样本辨认未全对（${correctCount}/${sampleIds.length}），请复查标错卡片。`,
            chatTriggerEvent: null,
          };
        }

        return {
          ok: true,
          executionCategory: 'teaching-simulation',
          executionLabel: '教学模拟',
          nextState: state,
          outputs: {
            totalSamples: sampleIds.length,
            correctCount,
            wrongSamples: [],
            results,
            verificationScope: '教室脱敏样本辨认（教学模拟，尚待机房 E08 实测）',
          },
          errors: [],
          evidencePatch: {
            e01_ssms_samples_verified: {
              correctCount,
              totalSamples: sampleIds.length,
              verificationScope: 'teaching-simulation',
            },
          },
          businessMessage: '全部 5 组 SSMS 首次连接脱敏正反例辨认正确（教室教学模拟，真实机房连通留待 E08 实测）。',
          chatTriggerEvent: 'evt_e01_ssms_verified',
        };
      }

      case 'explain_business_impact': {
        const selectedPoints = Array.isArray(input.selectedPoints) ? [...new Set(input.selectedPoints)] : [];
        const validPoints = selectedPoints.filter((p) => REQUIRED_IMPACT_POINTS.includes(p));
        const summaryText = String(input.summaryText || '').trim();

        if (SECRET_RE.test(summaryText)) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: {},
            errors: [{
              code: 'ERR_E01_SECRET_DETECTED',
              message: '检测到疑似明文密钥，严禁写入课堂业务说明。',
              hint: '请移除任何敏感凭据或密钥字符。',
            }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        state.impactPoints = validPoints;
        if (validPoints.length < 2) {
          state.impactVerified = false;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { validPoints, requiredCount: 2 },
            errors: [{
              code: 'ERR_E01_IMPACT_INCOMPLETE',
              message: `当前仅覆盖 ${validPoints.length} 条业务影响要点，至少需结合 2 条证据解释业务后果。`,
              hint: '请关联“拒绝凭 5-3=2 盲目补发”“本车≠整单语义”“Excel 覆盖引出 DBMS 四职责”“严禁 master 建表”中的至少两项。',
            }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        state.impactVerified = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {
            validPoints,
            summaryText,
            coverageRatio: `${validPoints.length}/${REQUIRED_IMPACT_POINTS.length}`,
          },
          errors: [],
          evidencePatch: {
            e01_business_impact_explained: {
              validPoints,
              summaryLength: summaryText.length,
            },
          },
          businessMessage: `业务影响解释通过（已覆盖 ${validPoints.length}/${REQUIRED_IMPACT_POINTS.length} 项核心工程依据）。`,
          chatTriggerEvent: null,
        };
      }

      case 'submit_handover_reply': {
        const knownFact = String(input.knownFact || '').trim();
        const unverifiedAssumption = String(input.unverifiedAssumption || '').trim();
        const missingField = String(input.missingField || '').trim();
        const questions = Array.isArray(input.questions) ? input.questions : [];
        const decision = String(input.decision || state.slipDecision || '').trim();
        const envStatus = String(input.envStatus || 'pending_lab_verification').trim();

        const allText = [knownFact, unverifiedAssumption, missingField, ...questions].join('\n');
        if (SECRET_RE.test(allText)) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: {},
            errors: [{
              code: 'ERR_E01_SECRET_DETECTED',
              message: '回信中检测到疑似明文密钥，违反信息安全脱敏红线！',
              hint: '请清除密钥文本后再提交回信。',
            }],
            evidencePatch: {},
            businessMessage: '',
            chatTriggerEvent: null,
          };
        }

        if (envStatus === 'claimed_live_verified') {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { envStatus },
            errors: [{
              code: 'ERR_E01_HONESTY_VIOLATION',
              message: 'E01 为教室理论与脱敏辨认课，未在机房实测真实 SQL Server 前不得虚报“已实测通过”！',
              hint: '请将环境状态如实标注为 pending_lab_verification（尚待机房验证）或 simulated_only（教学模拟）。',
            }],
            evidencePatch: {},
            businessMessage: '交接拦截：请保持验证口径诚实，教室课不得虚报 SQL Server 实测。',
            chatTriggerEvent: null,
          };
        }

        if (decision !== 'hold_and_verify') {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { decision },
            errors: [{
              code: 'ERR_E01_INVALID_HANDOVER_DECISION',
              message: '许岚退回草稿：在未核实共同订单号与分车批次前，回信结论不得建议立即补发或直接结单。',
              hint: '请将结论改为“暂缓处理，先核对（hold_and_verify）”。',
            }],
            evidencePatch: {},
            businessMessage: '许岚退回了回信草稿：请先核对证据再给业务结论。',
            chatTriggerEvent: null,
          };
        }

        const missingSections = [];
        if (knownFact.length < 4) missingSections.push('已知事实（需至少 4 字）');
        if (unverifiedAssumption.length < 4) missingSections.push('未证实假设（需至少 4 字）');
        if (missingField.length < 2) missingSections.push('待补记关键字段');

        const qCheck = checkQuestionDimensions(questions);
        if (missingSections.length > 0 || qCheck.nonEmptyCount < 3 || qCheck.missingDimensions.length > 0) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: {
              missingSections,
              questionCheck: qCheck,
            },
            errors: [{
              code: 'ERR_E01_HANDOVER_INCOMPLETE',
              message: `回信草稿尚不完整：${[
                ...missingSections,
                ...(qCheck.nonEmptyCount < 3 ? [`核实问题不足 3 条（当前 ${qCheck.nonEmptyCount} 条）`] : []),
                ...qCheck.missingDimensions.map((d) => `缺少核实维度「${d}」`),
              ].join('；')}。`,
              hint: '请补齐事实/假设/待补字段，并确保 3 个问题覆盖“订单号与同名顾客”“本车/分车批次”“签收数量与凭据”。',
            }],
            evidencePatch: {},
            businessMessage: '许岚提示：三问回信还缺少必要核实维度，补齐后可归档进蓝文件夹。',
            chatTriggerEvent: null,
          };
        }

        const handoverRecord = {
          to: 'xu',
          cc: ['lu', 'zhou'],
          senderHeroId: hero.heroId,
          senderHeroName: hero.heroName,
          partnerName: hero.partnerName,
          decision,
          knownFact,
          unverifiedAssumption,
          missingField,
          questions: questions.map((q) => String(q).trim()),
          envStatus,
          verificationNotice: '本课为教室教学模拟与脱敏样本辨认，真实 SQL Server 连接留待机房 E08 实测验证。',
        };

        state.handoverSubmitted = true;
        state.handoverDraft = handoverRecord;

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {
            accepted: true,
            questionCoverage: '3/3',
            handoverRecord,
          },
          errors: [],
          evidencePatch: {
            e01_handover_sent: handoverRecord,
          },
          businessMessage: `许岚已收下 ${hero.heroName} 与 ${hero.partnerName} 的三问回信并归档进蓝文件夹，老周将按这三条问题回电桥头合作社与仓库老赵。`,
          chatTriggerEvent: 'evt_e01_handover_accepted',
        };
      }

      case 'plugin_compute':
      case 'evaluate_plugin_result':
      case 'edit_cell':
      case 'set_mode':
      case 'test_role_action':
      case 'replace_sources': {
        const pluginRes = input?.result && typeof input.result === 'object' ? input.result : input;
        const conflicts = Array.isArray(pluginRes?.conflicts) ? pluginRes.conflicts : [];
        const violations = Array.isArray(pluginRes?.permissionViolations) ? pluginRes.permissionViolations : [];
        const mode = String(pluginRes?.mode || input?.mode || 'file_chaos');
        const amountSpread = Number.isFinite(Number(pluginRes?.amountSpread)) ? Number(pluginRes.amountSpread) : null;
        const unblockedViolations = violations.filter((v) => !v?.blockedByDbms);
        const blockedViolations = violations.filter((v) => Boolean(v?.blockedByDbms));

        if (unblockedViolations.length > 0) {
          state.slipVerified = false;
          state.mistakeHistory.push({
            step: 'slips_plugin',
            code: 'ERR_E01_UNBLOCKED_ROLE_VIOLATION',
            count: unblockedViolations.length,
          });
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: {
              mode,
              conflictCount: conflicts.length,
              amountSpread,
              unblockedViolationsCount: unblockedViolations.length,
              blockedViolationsCount: blockedViolations.length,
            },
            errors: [{
              code: 'ERR_E01_UNBLOCKED_ROLE_VIOLATION',
              message: `文件散管模式下发生 ${unblockedViolations.length} 项越权修改未被拦截，且两张纸单尚存 ${conflicts.length} 处冲突，禁止直接放行发货！`,
              hint: '请保留原始 5箱 vs 3箱 冲突纸单不擅自篡改，切换至“集中 DBMS 权限模式”并验证越权拦截。',
            }],
            evidencePatch: {},
            businessMessage: '文件散管模式反例复现：越权修改与纸单冲突未被拦截，禁止直接补发。',
            chatTriggerEvent: 'evt_e01_mistake_reship',
          };
        }

        if (mode !== 'central_dbms') {
          state.slipVerified = false;
          if (conflicts.length > 0) {
            state.mistakeHistory.push({
              step: 'slips_plugin',
              code: 'ERR_E01_SLIP_CONFLICT_UNRESOLVED',
              conflictCount: conflicts.length,
            });
          }
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: {
              mode,
              conflictCount: conflicts.length,
              amountSpread,
            },
            errors: [{
              code: 'ERR_E01_MODE_NOT_CONTROLLED',
              message: `当前处于文件散管模式且存在 ${conflicts.length} 处冲突，尚未切入集中 DBMS 受控模式验证权限拦截。`,
              hint: '请保留原始纸单记录，切换为“集中 DBMS 权限模式”完成受控核查与越权拦截。',
            }],
            evidencePatch: {},
            businessMessage: '请保留原始 5箱 vs 3箱 冲突纸单，切入集中 DBMS 权限模式完成受控核查。',
            chatTriggerEvent: conflicts.length > 0 ? 'evt_e01_mistake_reship' : null,
          };
        }

        // E01 核心教学原则：保留原始 5箱 vs 3箱 冲突纸单不擅自篡改，在集中 DBMS 受控模式核查并拦截越权后，
        // 锁定“暂缓补发，列三问核实”证据（亦兼容冲突清零后的校验）。
        state.slipDecision = 'hold_and_verify';
        state.slipVerified = true;
        const preservedDetail = conflicts.length > 0
          ? `保留原始冲突纸单未篡改（检出 ${conflicts.length} 处冲突${amountSpread !== null ? `，金额差额 ${amountSpread} 元` : ''}），已在集中 DBMS 模式完成核查并锁定“暂缓补发、列三问核实”。`
          : '已在集中 DBMS 模式完成单据冲突核查与权限拦截，锁定“暂缓补发、列三问核实”。';
        const evidencePatch = {
          e01_slips_verified: {
            source: 'db.conflict-slips',
            mode,
            preservedOriginalConflict: conflicts.length > 0,
            conflictCount: conflicts.length,
            amountSpread,
            blockedViolationsCount: blockedViolations.length,
            decision: 'hold_and_verify',
            coveragePercent: 100,
            detail: preservedDetail,
            summary: preservedDetail,
          },
        };
        if (state.mistakeHistory.length > 0 || blockedViolations.length > 0) {
          const fixDetail = `已复现散管越权/冲突反例并在集中 DBMS 模式拦截 ${blockedViolations.length} 项越权操作，保留原始 5箱 vs 3箱 纸单记录待三问核实。`;
          evidencePatch.e01_error_fixed = {
            reproducedErrors: state.mistakeHistory.map((m) => m.code),
            blockedViolationsCount: blockedViolations.length,
            preservedOriginalConflict: conflicts.length > 0,
            fixedMode: mode,
            detail: fixDetail,
            summary: fixDetail,
          };
        }

        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {
            mode,
            conflictCount: conflicts.length,
            amountSpread,
            preservedOriginalConflict: conflicts.length > 0,
            blockedViolationsCount: blockedViolations.length,
            decision: 'hold_and_verify',
          },
          errors: [],
          evidencePatch,
          businessMessage: preservedDetail,
          chatTriggerEvent: 'evt_e01_slips_verified',
        };
      }

      default:
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{
            code: 'ERR_E01_UNKNOWN_ACTION',
            message: `未知操作：${action}`,
            hint: '支持的操作：select_hero / submit_prediction / verify_slips / step_excel_overwrite / check_ssms_samples / explain_business_impact / submit_handover_reply。',
          }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
    }
  }

  function getJumpInLabState(actId, currentState = getInitialState()) {
    const state = cloneState(currentState || getInitialState());
    if (actId === 'act-2') {
      return state;
    }
    if (actId === 'act-3') {
      state.predictionChoice = state.predictionChoice || 'hold_and_verify';
      state.markedTokens = state.markedTokens.length >= 3
        ? state.markedTokens
        : ['coop_qty', 'wh_qty', 'coop_missing_order_id', 'wh_remark_truck', 'wh_missing_signoff'];
      state.slipDecision = 'hold_and_verify';
      state.slipVerified = true;
      return state;
    }
    if (actId === 'act-4') {
      const patched = getJumpInLabState('act-3', state);
      patched.excelStep = 2;
      patched.excelDiffVerified = true;
      patched.ssmsVerified = true;
      patched.impactPoints = ['no_blind_reship', 'batch_semantics', 'lost_update_dbms'];
      patched.impactVerified = true;
      return patched;
    }
    return state;
  }

  function unwrapEv(evidence, key) {
    const entry = evidence?.[key];
    if (!entry || typeof entry !== 'object') return null;
    if (entry.passed === false || entry.autoPatchedOnJumpIn === true) return null;
    return 'payload' in entry && entry.payload && typeof entry.payload === 'object' ? entry.payload : entry;
  }

  function evaluatePluginResult(payload, currentState = getInitialState()) {
    return compute('plugin_compute', payload, currentState);
  }

  function validateEvidence(stepId, state = {}, evidence = {}) {
    switch (stepId) {
      case 'prediction':
      case 'e01_prediction_done': {
        const ev = unwrapEv(evidence, 'e01_prediction_done');
        return ev && Boolean(ev.choiceId)
          ? { passed: true, reason: '已完成纸单初步预测记录。' }
          : { passed: false, reason: '尚未完成纸单初步预测。' };
      }
      case 'coreAction':
      case 'e01_slips_verified': {
        const ev = unwrapEv(evidence, 'e01_slips_verified');
        return ev?.decision === 'hold_and_verify' && (ev?.coveragePercent || 0) >= 75
          ? { passed: true, reason: '已完成两张冲突纸单核查并锁定暂缓核对结论。' }
          : { passed: false, reason: '纸单证据核查尚未覆盖共同订单号、分车批次与签收/同名缺口或未切入受控核查。' };
      }
      case 'reproducibleErrorAndFix':
      case 'e01_error_fixed': {
        const ev = unwrapEv(evidence, 'e01_error_fixed');
        return Boolean(ev) || (state.mistakeHistory?.length > 0 && state.slipVerified)
          ? { passed: true, reason: '已复现误判/越权反例并完成受控核查修正通过。' }
          : { passed: false, reason: '尚未完成错误复现与修正闭环。' };
      }
      case 'businessImpact':
      case 'e01_business_impact_explained': {
        const ev = unwrapEv(evidence, 'e01_business_impact_explained');
        const hasPoints = (ev?.validPoints?.length || 0) >= 2;
        const textLen = String(ev?.text || ev?.note || ev?.explanation || ev?.summary || ev?.summaryText || '').trim().length;
        return hasPoints || textLen >= 10
          ? { passed: true, reason: '已结合纸单与台账覆盖证据阐明业务风险与 DBMS 职责。' }
          : { passed: false, reason: '尚未提交充分的业务影响解释（至少 2 条核心要点或 10 字以上业务说明）。' };
      }
      case 'deliverable':
      case 'e01_handover_sent': {
        const ev = unwrapEv(evidence, 'e01_handover_sent');
        return Boolean(ev && (ev.decision === 'hold_and_verify' || ev.summaryNote || ev.title))
          ? { passed: true, reason: '已向主管许岚发送完整三问回信与诚实环境登记。' }
          : { passed: false, reason: '尚未向许岚提交完整的三问回信工作交接。' };
      }
      default:
        return { passed: false, reason: `未知验收步骤：${stepId}` };
    }
  }

  function destroy() {
    active = false;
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

export default createLessonLabLogic;
