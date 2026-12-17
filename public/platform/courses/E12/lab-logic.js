/**
 * E12《全场一元，老板知道吗》DML 独立副本与显式事务实时沙盒引擎（纯 ESM，零 DOM 依赖）
 * - 吸收 src/lesson/workshop.ts db-e12.1 精华：P1=2、P2=3、P3=4 价格向量、先查后改校验与误改现场保留
 * - 真实解析并执行 BEGIN/ROLLBACK/COMMIT、SELECT、UPDATE、INSERT、DELETE（支持 WHERE = / >= / > / <= / < / <>）
 * - 真实校验 PRIMARY KEY (ProductID) 与 CHECK (Price >= 0)，改变输入必按真实规则动态重算
 */

const INITIAL_PRODUCTS = [
  { ProductID: 'P1', ProductName: '黔阳冰糖橙', Price: 2 },
  { ProductID: 'P2', ProductName: '湘西猕猴桃', Price: 3 },
  { ProductID: 'P3', ProductName: '炎陵黄桃', Price: 4 },
];

function cloneProducts(rows) {
  return rows.map((r) => ({ ...r }));
}

function priceVector(rows) {
  return rows.map((r) => r.Price);
}

function evaluateWhere(row, whereClause) {
  if (!whereClause || !whereClause.trim()) return true;
  const trimmed = whereClause.trim();
  const strEq = /^([A-Za-z_][A-Za-z0-9_]*)\s*(=|!=|<>)\s*'([^']*)'$/i.exec(trimmed);
  if (strEq) {
    const [, colRaw, op, val] = strEq;
    const colKey = Object.keys(row).find((k) => k.toLowerCase() === colRaw.toLowerCase());
    if (!colKey) return false;
    return op === '=' ? String(row[colKey]) === val : String(row[colKey]) !== val;
  }
  const numCmp = /^([A-Za-z_][A-Za-z0-9_]*)\s*(=|!=|<>|>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)$/i.exec(trimmed);
  if (numCmp) {
    const [, colRaw, op, numStr] = numCmp;
    const colKey = Object.keys(row).find((k) => k.toLowerCase() === colRaw.toLowerCase());
    if (!colKey) return false;
    const left = Number(row[colKey]);
    const right = Number(numStr);
    if (op === '=') return left === right;
    if (op === '!=' || op === '<>') return left !== right;
    if (op === '>=') return left >= right;
    if (op === '<=') return left <= right;
    if (op === '>') return left > right;
    if (op === '<') return left < right;
  }
  throw new Error(`暂不支持的 WHERE 条件表达式：${trimmed}`);
}

function parseDmlSql(sqlText) {
  const cleaned = String(sqlText || '')
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/;$/, '');

  if (/^BEGIN(?:\s+TRAN(?:SACTION)?)?$/i.test(cleaned)) return { verb: 'BEGIN' };
  if (/^ROLLBACK(?:\s+TRAN(?:SACTION)?)?$/i.test(cleaned)) return { verb: 'ROLLBACK' };
  if (/^COMMIT(?:\s+TRAN(?:SACTION)?)?$/i.test(cleaned)) return { verb: 'COMMIT' };

  const sel = /^SELECT\s+(.+?)\s+FROM\s+Product(?:\s+WHERE\s+(.+))?$/i.exec(cleaned);
  if (sel) {
    return { verb: 'SELECT', columns: sel[1].trim(), where: sel[2]?.trim() || null };
  }

  const upd = /^UPDATE\s+Product\s+SET\s+Price\s*=\s*(-?\d+(?:\.\d+)?)(?:\s+WHERE\s+(.+))?$/i.exec(cleaned);
  if (upd) {
    return { verb: 'UPDATE', newPrice: Number(upd[1]), where: upd[2]?.trim() || null };
  }

  const ins = /^INSERT\s+INTO\s+Product\s*\(\s*ProductID\s*,\s*ProductName\s*,\s*Price\s*\)\s*VALUES\s*\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/i.exec(cleaned);
  if (ins) {
    return { verb: 'INSERT', productId: ins[1], productName: ins[2], price: Number(ins[3]) };
  }

  const del = /^DELETE\s+FROM\s+Product(?:\s+WHERE\s+(.+))?$/i.exec(cleaned);
  if (del) {
    return { verb: 'DELETE', where: del[1]?.trim() || null };
  }

  return { verb: 'UNSUPPORTED', raw: cleaned };
}

export function createLessonLabLogic(context = {}) {
  let destroyed = false;

  function makeInitialState() {
    return {
      products: cloneProducts(INITIAL_PRODUCTS),
      txStack: [],
      serial: 0,
      lastPreview: null,
      preservedMistake: null,
      checks: {
        mistakeObserved: false,
        rollbackVerified: false,
        previewBeforeUpdate: false,
        fixedUpdateVerified: false,
        insertVerified: false,
        deleteVerified: false,
        deliverableSubmitted: false,
      },
    };
  }

  function buildEvidencePatch(checks, state) {
    const patch = {};
    if (checks.mistakeObserved && checks.rollbackVerified) {
      patch.e12_error_and_fix = {
        passed: true,
        summary: '已复现无 WHERE / 条件过宽误改（影响 3 行 → 1,1,1）并经显式事务 ROLLBACK 精确恢复 (2,3,4)。',
      };
    }
    if (checks.previewBeforeUpdate && checks.fixedUpdateVerified && checks.insertVerified && checks.deleteVerified) {
      patch.e12_core_dml = {
        passed: true,
        summary: '已完成先查后改定向 UPDATE(1,3,4)、显式列名 INSERT P4(3→4行) 与先查后删定向 DELETE P4(4→3行)。',
        finalPrices: priceVector(state.products),
      };
    }
    if (checks.mistakeObserved && checks.fixedUpdateVerified) {
      patch.e12_business_impact = {
        passed: true,
        summary: '已用影响行数(3 vs 1)与前后回查向量(2,3,4)→(1,1,1)→(2,3,4)→(1,3,4)说明误改资损与防呆依据。',
      };
    }
    if (checks.deliverableSubmitted) {
      patch.e12_deliverable = {
        passed: true,
        summary: '已向许岚提交四要素复盘回执并将防呆清单写入值班手册。',
      };
    }
    return patch;
  }

  return {
    getInitialState() {
      return makeInitialState();
    },

    compute(action, input = {}, state = makeInitialState()) {
      if (destroyed) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'LOGIC_DESTROYED', message: '实验逻辑实例已卸载。', hint: '请重新加载本课。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      const nextState = {
        products: cloneProducts(state.products || INITIAL_PRODUCTS),
        txStack: (state.txStack || []).map((snap) => cloneProducts(snap)),
        serial: Number(state.serial || 0),
        lastPreview: state.lastPreview ? { ...state.lastPreview } : null,
        preservedMistake: state.preservedMistake ? { ...state.preservedMistake } : null,
        checks: { ...makeInitialState().checks, ...(state.checks || {}) },
      };

      if (action === 'plugin_compute' || action === 'evaluate_plugin_result' || action === 'execute') {
        return this.evaluatePluginResult(input.toolId || 'db.ssms', input.action || action, input.result || input, state);
      }

      if (action === 'reset_copy') {
        nextState.products = cloneProducts(INITIAL_PRODUCTS);
        nextState.txStack = [];
        nextState.lastPreview = null;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {
            rowCount: nextState.products.length,
            prices: priceVector(nextState.products),
            products: cloneProducts(nextState.products),
          },
          errors: [],
          evidencePatch: {},
          businessMessage: '独立副本已复位至干净起点：P1=2、P2=3、P3=4（3 行）。',
          chatTriggerEvent: null,
        };
      }

      if (action === 'submit_four_elements') {
        const hasScope = Boolean(input.isolatedCopyOnly);
        const hasHonestMistake = Boolean(input.acknowledgedThreeRows);
        const hasEvidence = Boolean(input.attachedBeforeAfterEvidence);
        const hasHandbook = Boolean(input.updatedDutyHandbook);
        const ok = hasScope && hasHonestMistake && hasEvidence && hasHandbook;
        if (!ok) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { hasScope, hasHonestMistake, hasEvidence, hasHandbook },
            errors: [
              {
                code: 'INCOMPLETE_FOUR_ELEMENTS',
                message: '给许岚的事故复盘回执缺少必要要素（需齐备：独立副本范围、诚实说明 3 行误改、前后回查证据、更新值班手册）。',
                hint: '请补齐全部四要素后再提交。',
              },
            ],
            evidencePatch: {},
            businessMessage: '许岚退回了回执：请补齐四要素证据链。',
            chatTriggerEvent: null,
          };
        }
        nextState.checks.deliverableSubmitted = true;
        return {
          ok: true,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: { accepted: true, finalPrices: priceVector(nextState.products) },
          errors: [],
          evidencePatch: buildEvidencePatch(nextState.checks, nextState),
          businessMessage: '四要素复盘回执已通过许岚验收，《改价前先查》已正式写入值班手册！',
          chatTriggerEvent: null,
        };
      }

      if (action === 'run_sql') {
        const parsed = parseDmlSql(input.sql);
        nextState.serial += 1;
        const beforePrices = priceVector(nextState.products);

        if (parsed.verb === 'BEGIN') {
          nextState.txStack.push(cloneProducts(nextState.products));
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { verb: 'BEGIN', txDepth: nextState.txStack.length, prices: beforePrices },
            errors: [],
            evidencePatch: buildEvidencePatch(nextState.checks, nextState),
            businessMessage: `显式事务已开启（事务层数 ${nextState.txStack.length}），已保存当前快照 (${beforePrices.join(',')})。`,
            chatTriggerEvent: null,
          };
        }

        if (parsed.verb === 'ROLLBACK') {
          if (nextState.txStack.length === 0) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { verb: 'ROLLBACK', txDepth: 0 },
              errors: [{ code: 'NO_ACTIVE_TX', message: '当前没有未提交的显式事务可供回滚。', hint: '高风险写操作前请先执行 BEGIN TRANSACTION;。' }],
              evidencePatch: {},
              businessMessage: '回滚失败：未开启显式事务。',
              chatTriggerEvent: null,
            };
          }
          const restored = nextState.txStack.pop();
          nextState.products = restored;
          const afterPrices = priceVector(nextState.products);
          if (nextState.checks.mistakeObserved && afterPrices.join(',') === '2,3,4') {
            nextState.checks.rollbackVerified = true;
          }
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              verb: 'ROLLBACK',
              txDepth: nextState.txStack.length,
              beforePrices,
              afterPrices,
              rowCount: nextState.products.length,
            },
            errors: [],
            evidencePatch: buildEvidencePatch(nextState.checks, nextState),
            businessMessage: `ROLLBACK 成功：已原子撤销误改，全表精确恢复为 (${afterPrices.join(',')})（${nextState.products.length} 行）。`,
            chatTriggerEvent: null,
          };
        }

        if (parsed.verb === 'COMMIT') {
          if (nextState.txStack.length === 0) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { verb: 'COMMIT', txDepth: 0 },
              errors: [{ code: 'NO_ACTIVE_TX', message: '当前没有活动事务可提交。', hint: '请先开启事务再提交。' }],
              evidencePatch: {},
              businessMessage: '',
              chatTriggerEvent: null,
            };
          }
          nextState.txStack.pop();
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: { verb: 'COMMIT', txDepth: nextState.txStack.length, prices: beforePrices },
            errors: [],
            evidencePatch: buildEvidencePatch(nextState.checks, nextState),
            businessMessage: `COMMIT 成功：当前修改 (${beforePrices.join(',')}) 已确认落盘至独立副本。`,
            chatTriggerEvent: null,
          };
        }

        if (parsed.verb === 'SELECT') {
          let matched;
          try {
            matched = nextState.products.filter((r) => evaluateWhere(r, parsed.where));
          } catch (err) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: {},
              errors: [{ code: 'WHERE_PARSE_ERROR', message: err.message, hint: "例如 WHERE ProductID = 'P1'" }],
              evidencePatch: {},
              businessMessage: '',
              chatTriggerEvent: null,
            };
          }
          nextState.lastPreview = {
            serial: nextState.serial,
            where: parsed.where,
            matchedCount: matched.length,
            matchedIds: matched.map((r) => r.ProductID),
          };
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              verb: 'SELECT',
              matchedCount: matched.length,
              rows: cloneProducts(matched),
              prices: beforePrices,
            },
            errors: [],
            evidencePatch: buildEvidencePatch(nextState.checks, nextState),
            businessMessage: `预览查询完成：命中 ${matched.length} 行（${matched.map((r) => `${r.ProductID}=${r.Price}`).join('，') || '无匹配'}）。`,
            chatTriggerEvent: null,
          };
        }

        if (parsed.verb === 'UPDATE') {
          if (parsed.newPrice < 0) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { verb: 'UPDATE', affectedRows: 0, beforePrices, afterPrices: beforePrices },
              errors: [
                {
                  code: 'CK_Product_Price_NonNeg',
                  message: `更新被拒绝：价格 ${parsed.newPrice} 违反 CHECK (Price >= 0) 约束，影响 0 行。`,
                  hint: '商品价格不能为负数，请输入 >= 0 的数值。',
                },
              ],
              evidencePatch: {},
              businessMessage: '非法负价格更新已被 CHECK 约束拦截。',
              chatTriggerEvent: null,
            };
          }
          let targets;
          try {
            targets = nextState.products.filter((r) => evaluateWhere(r, parsed.where));
          } catch (err) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: {},
              errors: [{ code: 'WHERE_PARSE_ERROR', message: err.message, hint: "例如 WHERE ProductID = 'P1'" }],
              evidencePatch: {},
              businessMessage: '',
              chatTriggerEvent: null,
            };
          }
          for (const row of targets) {
            row.Price = parsed.newPrice;
          }
          const affectedRows = targets.length;
          const afterPrices = priceVector(nextState.products);

          // 漏写 WHERE 或条件过宽导致改到多行：真实改写表数据（复现事故），同时返回可机检的误改告警码
          const isOverbroad = !parsed.where || affectedRows > 1;
          if (isOverbroad) {
            nextState.checks.mistakeObserved = true;
            nextState.preservedMistake = {
              sql: input.sql,
              affectedRows,
              beforePrices,
              afterPrices,
            };
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: {
                verb: 'UPDATE',
                sqlExecuted: true,
                affectedRows,
                beforePrices,
                afterPrices,
                products: cloneProducts(nextState.products),
              },
              errors: [
                {
                  code: 'OVERBROAD_UPDATE_MISTAKE',
                  message: `高危误改已发生！语句语法合法无报错，但实际影响 ${affectedRows} 行，价格从 (${beforePrices.join(',')}) 变为 (${afterPrices.join(',')})！`,
                  hint: '请立即执行 ROLLBACK TRANSACTION;（若在事务内）或重置副本，然后先用 SELECT 预览确认仅命中 1 行再定向 UPDATE。',
                },
              ],
              evidencePatch: buildEvidencePatch(nextState.checks, nextState),
              businessMessage: `触发“全场一元”类误改：影响 ${affectedRows} 行，当前价格 (${afterPrices.join(',')})！`,
              chatTriggerEvent: 'e12:overbroad-mistake',
            };
          }

          // 单行定向更新：核查是否遵循了“先查后改”
          const previewMatched =
            nextState.lastPreview &&
            nextState.lastPreview.matchedCount === 1 &&
            nextState.lastPreview.matchedIds[0] === targets[0]?.ProductID;
          if (previewMatched && targets[0]?.ProductID === 'P1' && afterPrices.join(',') === '1,3,4') {
            nextState.checks.previewBeforeUpdate = true;
            nextState.checks.fixedUpdateVerified = true;
          }
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              verb: 'UPDATE',
              affectedRows,
              beforePrices,
              afterPrices,
              previewMatchedBeforeUpdate: Boolean(previewMatched),
              products: cloneProducts(nextState.products),
            },
            errors: [],
            evidencePatch: buildEvidencePatch(nextState.checks, nextState),
            businessMessage: `定向更新完成：影响 ${affectedRows} 行，全表价格向量为 (${afterPrices.join(',')})。`,
            chatTriggerEvent: null,
          };
        }

        if (parsed.verb === 'INSERT') {
          if (nextState.products.some((p) => p.ProductID === parsed.productId)) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { verb: 'INSERT', affectedRows: 0, rowCount: nextState.products.length },
              errors: [
                {
                  code: 'PK_Product_Duplicate',
                  message: `插入被拒绝：商品编号 ${parsed.productId} 已存在，违反 PRIMARY KEY 唯一性约束（影响 0 行）。`,
                  hint: '请使用新的商品编号（如 P4）进行显式列名 INSERT。',
                },
              ],
              evidencePatch: {},
              businessMessage: `重复主键 ${parsed.productId} 已被数据库拦截。`,
              chatTriggerEvent: null,
            };
          }
          if (parsed.price < 0) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: { verb: 'INSERT', affectedRows: 0, rowCount: nextState.products.length },
              errors: [
                {
                  code: 'CK_Product_Price_NonNeg',
                  message: `插入被拒绝：价格 ${parsed.price} 违反 CHECK (Price >= 0) 约束（影响 0 行）。`,
                  hint: '请输入非负价格。',
                },
              ],
              evidencePatch: {},
              businessMessage: `非法负价格 ${parsed.price} 已被 CHECK 约束拦截。`,
              chatTriggerEvent: null,
            };
          }
          nextState.products.push({
            ProductID: parsed.productId,
            ProductName: parsed.productName,
            Price: parsed.price,
          });
          if (parsed.productId === 'P4') {
            nextState.checks.insertVerified = true;
          }
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              verb: 'INSERT',
              affectedRows: 1,
              rowCount: nextState.products.length,
              products: cloneProducts(nextState.products),
            },
            errors: [],
            evidencePatch: buildEvidencePatch(nextState.checks, nextState),
            businessMessage: `显式列名 INSERT 成功：新增 ${parsed.productId}（${parsed.productName}，${parsed.price} 元），当前共 ${nextState.products.length} 行。`,
            chatTriggerEvent: null,
          };
        }

        if (parsed.verb === 'DELETE') {
          let toDelete;
          try {
            toDelete = nextState.products.filter((r) => evaluateWhere(r, parsed.where));
          } catch (err) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: {},
              errors: [{ code: 'WHERE_PARSE_ERROR', message: err.message, hint: "例如 WHERE ProductID = 'P4'" }],
              evidencePatch: {},
              businessMessage: '',
              chatTriggerEvent: null,
            };
          }
          const deleteIds = new Set(toDelete.map((r) => r.ProductID));
          nextState.products = nextState.products.filter((r) => !deleteIds.has(r.ProductID));
          const affectedRows = toDelete.length;

          if (!parsed.where) {
            return {
              ok: false,
              executionCategory: 'sandbox-compute',
              executionLabel: '沙盒实算',
              nextState,
              outputs: {
                verb: 'DELETE',
                sqlExecuted: true,
                affectedRows,
                rowCount: nextState.products.length,
              },
              errors: [
                {
                  code: 'OVERBROAD_DELETE_MISTAKE',
                  message: `高危事故：无 WHERE 的 DELETE 清空了整张 Product 表（影响 ${affectedRows} 行，剩余 0 行）！`,
                  hint: '请立即执行 ROLLBACK TRANSACTION; 救回数据，清理测试行务必按主键先查后删。',
                },
              ],
              evidencePatch: {},
              businessMessage: `无 WHERE DELETE 清空了全部 ${affectedRows} 行！`,
              chatTriggerEvent: null,
            };
          }

          if (affectedRows === 1 && deleteIds.has('P4')) {
            nextState.checks.deleteVerified = true;
          }
          const cycleDone = nextState.checks.insertVerified && nextState.checks.deleteVerified;
          return {
            ok: true,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState,
            outputs: {
              verb: 'DELETE',
              affectedRows,
              rowCount: nextState.products.length,
              prices: priceVector(nextState.products),
              products: cloneProducts(nextState.products),
            },
            errors: [],
            evidencePatch: buildEvidencePatch(nextState.checks, nextState),
            businessMessage: `定向 DELETE 完成：删除 ${affectedRows} 行，表内剩余 ${nextState.products.length} 行（${priceVector(nextState.products).join(',')}）。`,
            chatTriggerEvent: cycleDone ? 'e12:dml-cycle-done' : null,
          };
        }

        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState,
          outputs: {},
          errors: [
            {
              code: 'SQL_SYNTAX_UNSUPPORTED',
              message: `当前沙盒不支持该语句：${parsed.raw || '(空语句)'}`,
              hint: '支持 BEGIN/ROLLBACK/COMMIT、SELECT/UPDATE/INSERT/DELETE Product。',
            },
          ],
          evidencePatch: {},
          businessMessage: '语句解析失败，未改动表数据。',
          chatTriggerEvent: null,
        };
      }

      return {
        ok: false,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState,
        outputs: {},
        errors: [{ code: 'UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 run_sql / reset_copy / submit_four_elements' }],
        evidencePatch: {},
        businessMessage: '',
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(arg1, arg2, arg3, arg4) {
      const isObjSig = arg1 && typeof arg1 === 'object';
      const toolId = isObjSig ? (arg1.toolId || 'db.ssms') : arg1;
      const action = isObjSig ? (arg1.pluginAction || arg1.action || 'execute') : arg2;
      const payload = isObjSig ? arg1 : (arg3 || {});
      const state = (isObjSig ? arg2 : arg4) || makeInitialState();

      if (destroyed) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'LOGIC_DESTROYED', message: '实验逻辑实例已卸载。', hint: '请重新加载本课。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      const nextState = {
        products: cloneProducts(state?.products || INITIAL_PRODUCTS),
        txStack: (state?.txStack || []).map((snap) => cloneProducts(snap)),
        serial: Number(state?.serial || 0),
        lastPreview: state?.lastPreview ? { ...state.lastPreview } : null,
        preservedMistake: state?.preservedMistake ? { ...state.preservedMistake } : null,
        checks: { ...makeInitialState().checks, ...(state?.checks || {}) },
      };

      const res = payload?.pluginResult || (payload?.result && typeof payload.result === 'object' ? payload.result : payload);
      const sql = String(payload?.sql || res?.sql || '');
      const errors = Array.isArray(res?.errors) ? res.errors : (Array.isArray(payload?.errors) ? payload.errors : []);
      const results = Array.isArray(res?.results) ? res.results : (Array.isArray(res?.resultSets) ? res.resultSets : (Array.isArray(payload?.results) ? payload.results : []));
      const rowsAffected = Number(res?.rowsAffected || 0);

      // 严禁无关 SELECT 120+35 等语句写入任何证据
      if (res?.ok === true) {
        // 检查无 WHERE 误改或条件过宽误改（3 行受影响或查出 [1,1,1]）
        if (/UPDATE\s+Product\s+SET\s+Price\s*=\s*1\b/i.test(sql) && rowsAffected >= 3) {
          nextState.checks.mistakeObserved = true;
        }
        if (/ROLLBACK/i.test(sql) && nextState.checks.mistakeObserved) {
          nextState.checks.rollbackVerified = true;
        }
        if (/UPDATE\s+Product\s+SET\s+Price\s*=\s*1\s+WHERE\s+ProductID\s*=\s*'P1'/i.test(sql) && rowsAffected === 1) {
          if (nextState.checks.previewBeforeUpdate) {
            nextState.checks.fixedUpdateVerified = true;
          }
        }
        if (/INSERT\s+INTO\s+Product\b[\s\S]*'P4'/i.test(sql) && rowsAffected === 1) {
          nextState.checks.insertVerified = true;
        }
        if (/DELETE\s+FROM\s+Product\s+WHERE\s+ProductID\s*=\s*'P4'/i.test(sql) && rowsAffected === 1) {
          nextState.checks.deleteVerified = true;
        }

        // 结合真实查询结果集进行二次核验
        for (const rs of results) {
          const cols = (rs.columns || []).map((c) => String(c).toLowerCase());
          const rows = Array.isArray(rs.rows) ? rs.rows : [];
          const idIdx = cols.indexOf('productid');
          const priceIdx = cols.indexOf('price');
          if (idIdx >= 0 && priceIdx >= 0) {
            const byId = new Map(rows.map((r) => [String(r[idIdx]), Number(r[priceIdx])]));
            if (rows.length === 1 && byId.get('P1') === 2) {
              nextState.checks.previewBeforeUpdate = true;
            }
            if (rows.length === 3 && byId.get('P1') === 1 && byId.get('P2') === 1 && byId.get('P3') === 1) {
              nextState.checks.mistakeObserved = true;
            }
            if (rows.length === 3 && byId.get('P1') === 2 && byId.get('P2') === 3 && byId.get('P3') === 4 && nextState.checks.mistakeObserved) {
              nextState.checks.rollbackVerified = true;
            }
            if (rows.length === 3 && byId.get('P1') === 1 && byId.get('P2') === 3 && byId.get('P3') === 4) {
              if (nextState.checks.previewBeforeUpdate) {
                nextState.checks.fixedUpdateVerified = true;
              }
              if (nextState.checks.insertVerified && !byId.has('P4')) {
                nextState.checks.deleteVerified = true;
              }
            }
            if (rows.length === 4 && byId.has('P4')) {
              nextState.checks.insertVerified = true;
            }
          }
        }
      }

      const evidencePatch = buildEvidencePatch(nextState.checks, nextState);
      return {
        ok: Boolean(res?.ok),
        executionCategory: res?.executionCategory || 'sandbox-compute',
        executionLabel: res?.executionLabel || '沙盒实算',
        nextState,
        outputs: {
          toolId,
          action,
          rowsAffected,
          resultCount: results.length,
          checks: { ...nextState.checks },
        },
        errors,
        evidencePatch,
        businessMessage: Object.keys(evidencePatch).length > 0
          ? `已根据真实 SQL 沙盒结果更新 E12 验收证据（${Object.keys(evidencePatch).join(', ')}）。`
          : '',
        chatTriggerEvent: nextState.checks.mistakeObserved && rowsAffected >= 3 ? 'e12:overbroad-mistake' : null,
      };
    },

    getJumpInLabState(actId, currentState = makeInitialState()) {
      const next = {
        ...makeInitialState(),
        ...currentState,
        products: cloneProducts(INITIAL_PRODUCTS),
        checks: { ...makeInitialState().checks, ...(currentState?.checks || {}) },
      };
      if (actId === 'act-3') {
        next.products[0].Price = 1;
        next.checks.mistakeObserved = true;
        next.checks.rollbackVerified = true;
        next.checks.previewBeforeUpdate = true;
        next.checks.fixedUpdateVerified = true;
      } else if (actId === 'act-4') {
        next.products[0].Price = 1;
        next.checks.mistakeObserved = true;
        next.checks.rollbackVerified = true;
        next.checks.previewBeforeUpdate = true;
        next.checks.fixedUpdateVerified = true;
        next.checks.insertVerified = true;
        next.checks.deleteVerified = true;
      }
      return next;
    },

    validateEvidence(stepId, state, evidence = {}) {
      const aliasMap = {
        prediction: 'e12_prediction',
        coreAction: 'e12_core_dml',
        reproducibleErrorAndFix: 'e12_error_and_fix',
        businessImpact: 'e12_business_impact',
        deliverable: 'e12_deliverable',
      };
      const key = aliasMap[stepId] || stepId;
      if (evidence?.[key]?.passed || evidence?.[key]?.payload?.passed) {
        return { passed: true, reason: evidence[key].payload?.summary || evidence[key].summary || '已达标' };
      }
      if ((key === 'e12_prediction' || key === 'e12_business_impact') && evidence?.[key]) {
        return { passed: true, reason: '已记录并核验' };
      }
      const c = state?.checks || {};
      if (key === 'e12_error_and_fix') {
        const passed = Boolean(c.mistakeObserved && c.rollbackVerified);
        return { passed, reason: passed ? '误改复现与事务回滚已通过' : '请在事务内复现无 WHERE 误改并执行 ROLLBACK' };
      }
      if (key === 'e12_core_dml') {
        const passed = Boolean(c.previewBeforeUpdate && c.fixedUpdateVerified && c.insertVerified && c.deleteVerified);
        return { passed, reason: passed ? '增删改查闭环全部通过' : '请完成先查后改(1,3,4)、INSERT P4 与 DELETE P4' };
      }
      if (key === 'e12_business_impact') {
        const passed = Boolean(c.mistakeObserved && c.fixedUpdateVerified);
        return { passed, reason: passed ? '已具备前后对照证据' : '请完成误改与定向修复对照' };
      }
      if (key === 'e12_deliverable') {
        return { passed: Boolean(c.deliverableSubmitted), reason: c.deliverableSubmitted ? '四要素回执已通过' : '请提交四要素复盘回执' };
      }
      return { passed: false, reason: '缺少该步骤验收证据' };
    },

    destroy() {
      destroyed = true;
    },
  };
}

export default createLessonLabLogic;
