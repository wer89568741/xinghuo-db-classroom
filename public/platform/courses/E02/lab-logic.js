/**
 * E02《到底听谁的 Excel》动态沙盒实算模块（零 DOM 依赖，Node/浏览器双端兼容）
 * 能力：
 *  1. 编辑 v1/v2/v3 任一表格单元格、删行/恢复行 → 实时重算冲突数、受影响业务单据、三版总额与差额分解
 *  2. 盲选整表覆盖反例（apply_version_blindly）→ 触发可复现的丢失更新/越权改价/误删错误
 *  3. 切换集中 DBMS 模式（switch_mode）→ 实时按岗位最小权限拦截越权改价与硬删订单
 *  4. 字段级可信源合并与五岗位权限校验（reconcile_and_configure）→ 输出可验证证据补丁
 */

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function calcTableTotal(rows) {
  return rows.reduce((sum, r) => sum + Number(r.qty || 0) * Number(r.unitPrice || 0), 0);
}

function indexByOrderId(rows) {
  const map = new Map();
  for (const r of rows) {
    map.set(r.orderId, r);
  }
  return map;
}

export function analyzeTables(versions) {
  const v1Rows = versions.v1?.rows || [];
  const v2Rows = versions.v2?.rows || [];
  const v3Rows = versions.v3?.rows || [];

  const v1Map = indexByOrderId(v1Rows);
  const v2Map = indexByOrderId(v2Rows);
  const v3Map = indexByOrderId(v3Rows);

  const conflicts = [];
  const affectedOrderSet = new Set();

  // 1. 检查并发覆盖（丢失更新）：v2 相对 v1 修改了某列，但 v3 保留了 v1 旧值（且 v3 修改了同行其它字段）
  for (const [orderId, r1] of v1Map.entries()) {
    const r2 = v2Map.get(orderId);
    const r3 = v3Map.get(orderId);

    if (!r3) {
      conflicts.push({
        id: `CONFLICT_MISSING_${orderId}`,
        type: 'UNLOGGED_HARD_DELETE',
        cellCoord: orderId === 'R02' ? 'A3:I3' : `ROW:${orderId}`,
        orderId,
        field: 'entireRow',
        severity: 'high',
        description: `v3 中整行删除了底表存在的订单 ${orderId}（${r1.customer} · ${r1.item}，¥${r1.qty * r1.unitPrice}），且无审计日志`,
        dbmsRule: 'K009 · 安全性控制与故障恢复日志',
      });
      affectedOrderSet.add(orderId);
      continue;
    }

    if (r2) {
      // 地址丢失更新检测
      if (r2.address !== r1.address && r3.address === r1.address) {
        conflicts.push({
          id: `CONFLICT_LOST_ADDR_${orderId}`,
          type: 'LOST_UPDATE',
          cellCoord: orderId === 'R01' ? 'G2' : `G:${orderId}`,
          orderId,
          field: 'address',
          severity: 'high',
          values: { v1: r1.address, v2: r2.address, v3: r3.address },
          description: `丢失更新：v2 将 ${orderId} 地址改为“${r2.address}”，但 v3 基于旧底表保存覆盖回“${r3.address}”`,
          dbmsRule: 'K009 · 事务与并发控制',
        });
        affectedOrderSet.add(orderId);
      }

      // 数量双向分歧检测
      if (Number(r2.qty) !== Number(r3.qty)) {
        conflicts.push({
          id: `CONFLICT_QTY_${orderId}`,
          type: 'QTY_DISCREPANCY',
          cellCoord: orderId === 'R01' ? 'E2' : `E:${orderId}`,
          orderId,
          field: 'qty',
          severity: 'medium',
          values: { v1: r1.qty, v2: r2.qty, v3: r3.qty },
          description: `数量分歧：${orderId} 在 v2 为 ${r2.qty} 箱、在 v3 为 ${r3.qty} 箱，整表互盖必丢一方修改`,
          dbmsRule: 'K009 · 事务并发控制 + 业务口径确认',
        });
        affectedOrderSet.add(orderId);
      }
    }

    // 仓库越权改价检测
    if (Number(r3.unitPrice) !== Number(r1.unitPrice)) {
      conflicts.push({
        id: `CONFLICT_PRICE_${orderId}`,
        type: 'UNAUTHORIZED_PRICE_EDIT',
        cellCoord: orderId === 'R01' ? 'H2' : `H:${orderId}`,
        orderId,
        field: 'unitPrice',
        severity: 'high',
        values: { v1: r1.unitPrice, v2: r2?.unitPrice, v3: r3.unitPrice },
        description: `越权改价：仓库表 v3 将 ${orderId} 单价由 ¥${r1.unitPrice} 改为 ¥${r3.unitPrice}，缺少列级权限拦截`,
        dbmsRule: 'K008 / K009 · 最小权限与安全性控制',
      });
      affectedOrderSet.add(orderId);
    }
  }

  // 2. 同表冗余不一致检测（同一合作社在同一张表出现多个不同电话）
  for (const [verId, ver] of Object.entries(versions)) {
    const coopPhones = new Map();
    for (const r of ver.rows || []) {
      if (!coopPhones.has(r.coop)) coopPhones.set(r.coop, new Map());
      const phoneMap = coopPhones.get(r.coop);
      if (!phoneMap.has(r.coopPhone)) phoneMap.set(r.coopPhone, []);
      phoneMap.get(r.coopPhone).push(r.orderId);
    }
    for (const [coop, phoneMap] of coopPhones.entries()) {
      if (phoneMap.size > 1) {
        const distinctPhones = Array.from(phoneMap.keys());
        const involvedOrders = Array.from(phoneMap.values()).flat();
        involvedOrders.forEach((oid) => affectedOrderSet.add(oid));
        conflicts.push({
          id: `CONFLICT_REDUNDANCY_${verId}_${coop}`,
          type: 'REDUNDANCY_INCONSISTENCY',
          cellCoord: verId === 'v2' ? 'C2 vs C3' : `${verId}:CoopPhone`,
          orderId: involvedOrders.join('/'),
          field: 'coopPhone',
          severity: 'high',
          values: { [verId]: distinctPhones.join(' vs ') },
          description: `数据冗余更新不一致：${verId} 中同一“${coop}”出现 ${distinctPhones.length} 套电话（${distinctPhones.join(' / ')}）`,
          dbmsRule: 'K004 / K009 · 集中存储与低冗余数据定义',
        });
      }
    }
  }

  const v1TotalYuan = calcTableTotal(v1Rows);
  const v2TotalYuan = calcTableTotal(v2Rows);
  const v3TotalYuan = calcTableTotal(v3Rows);
  const dropTotalYuan = v1TotalYuan - v3TotalYuan;

  // 差额分解（针对底表每笔订单）
  let qtyImpactYuan = 0;
  let priceImpactYuan = 0;
  let deletedRowImpactYuan = 0;
  for (const [orderId, r1] of v1Map.entries()) {
    const r3 = v3Map.get(orderId);
    if (!r3) {
      deletedRowImpactYuan += Number(r1.qty) * Number(r1.unitPrice);
    } else {
      qtyImpactYuan += (Number(r1.qty) - Number(r3.qty)) * Number(r1.unitPrice);
      priceImpactYuan += Number(r3.qty) * (Number(r1.unitPrice) - Number(r3.unitPrice));
    }
  }

  return {
    conflictCount: conflicts.length,
    conflicts,
    affectedOrders: Array.from(affectedOrderSet),
    affectedOrderCount: affectedOrderSet.size,
    totals: {
      v1TotalYuan,
      v2TotalYuan,
      v3TotalYuan,
      dropTotalYuan,
      breakdown: {
        qtyImpactYuan,
        priceImpactYuan,
        deletedRowImpactYuan,
        closedCheck: qtyImpactYuan + priceImpactYuan + deletedRowImpactYuan === dropTotalYuan,
      },
    },
  };
}

const DEFAULT_ROLE_POLICIES = {
  zhou: { label: '产品运营（老周）', allowedFields: ['address', 'coopPhone', 'unitPrice'], canDeleteRow: false },
  warehouse: { label: '仓库值班员（老赵）', allowedFields: ['qty', 'status'], canDeleteRow: false },
  lu: { label: 'DBA（陆工）', allowedFields: ['schema_ddl', 'role_grants', 'backup_restore'], canDeleteRow: true },
  xu: { label: '研发主管（许岚）', allowedFields: ['read_audit', 'approve_change'], canDeleteRow: false },
  intern: { label: '实习生', allowedFields: ['read_sandbox'], canDeleteRow: false },
};

export function createLessonLabLogic(context = {}) {
  const initialVersionsFromManifest = context.manifest?.lab?.config?.initialVersions || {
    v1: {
      label: 'v1_原始台账 (09:10)',
      authorRole: 'lu',
      time: '09:10',
      rows: [
        { orderId: 'R01', coop: '桥头合作社', coopPhone: '模拟专线-0101', item: '黔阳冰糖橙', customer: '陈老师', address: '麓山南路18号', qty: 5, unitPrice: 58, status: '合作社已接单' },
        { orderId: 'R02', coop: '桥头合作社', coopPhone: '模拟专线-0101', item: '黔阳冰糖橙礼盒', customer: '林老师', address: '橘子洲街道9号', qty: 2, unitPrice: 52, status: '待下午确认' },
      ],
    },
    v2: {
      label: 'v2_合作社改地址 (09:15)',
      authorRole: 'zhou',
      time: '09:15',
      rows: [
        { orderId: 'R01', coop: '桥头合作社', coopPhone: '模拟专线-0101', item: '黔阳冰糖橙', customer: '陈老师', address: '梅溪湖路66号', qty: 5, unitPrice: 58, status: '合作社确认新地址' },
        { orderId: 'R02', coop: '桥头合作社', coopPhone: '模拟专线-0999', item: '黔阳冰糖橙礼盒', customer: '林老师', address: '橘子洲街道9号', qty: 2, unitPrice: 52, status: '更新合作社新专线但未同步R01' },
      ],
    },
    v3: {
      label: 'v3_仓库改数量_最终版 (09:18)',
      authorRole: 'warehouse',
      time: '09:18',
      rows: [
        { orderId: 'R01', coop: '桥头合作社', coopPhone: '模拟专线-0101', item: '黔阳冰糖橙', customer: '陈老师', address: '麓山南路18号', qty: 3, unitPrice: 50, status: '本车已发完' },
      ],
    },
  };

  function getInitialState() {
    const versions = deepClone(initialVersionsFromManifest);
    const analysis = analyzeTables(versions);
    return {
      managementMode: 'file_sharing',
      versions,
      analysis,
      blockedViolations: [],
      reconciledRecord: null,
      rolePermissions: null,
      editHistory: [],
      errorReproduced: false,
      reconciledOk: false,
    };
  }

  function compute(action, input = {}, prevState = null) {
    const state = prevState ? deepClone(prevState) : getInitialState();

    if (action === 'reset') {
      const fresh = getInitialState();
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: fresh,
        outputs: { analysis: fresh.analysis, managementMode: fresh.managementMode },
        errors: [],
        evidencePatch: {},
        businessMessage: '已重置三份台账至 09:10/09:15/09:18 初始冲突快照。',
        chatTriggerEvent: null,
      };
    }

    if (action === 'edit_cell') {
      const { versionId = 'v3', orderId = 'R01', field, value, actorRole = 'warehouse' } = input;
      const ver = state.versions[versionId];
      if (!ver) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { analysis: state.analysis },
          errors: [{ code: 'E02_UNKNOWN_VERSION', message: `未知台账版本: ${versionId}`, hint: '请选择 v1、v2 或 v3。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      // 集中 DBMS 模式下执行最小权限实时拦截
      if (state.managementMode === 'centralized_dbms') {
        const policy = DEFAULT_ROLE_POLICIES[actorRole] || DEFAULT_ROLE_POLICIES.intern;
        if (!policy.allowedFields.includes(field)) {
          const violation = {
            actorRole,
            field,
            attemptedValue: value,
            code: field === 'unitPrice' ? 'E02_PERMISSION_DENIED_PRICE' : 'E02_PERMISSION_DENIED_FIELD',
            reason: `DBMS 最小权限拦截：${policy.label}无权修改字段 ${field}`,
          };
          state.blockedViolations.push(violation);
          state.errorReproduced = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { analysis: state.analysis, blockedViolation: violation, blockedCount: state.blockedViolations.length },
            errors: [{ code: violation.code, message: violation.reason, hint: '仓库仅可修改 qty/status，单价与客户资料须由运营按审批流程维护。' }],
            evidencePatch: {
              e02_dbms_intercept: violation,
            },
            businessMessage: `集中 DBMS 成功拦截 ${policy.label} 越权修改 ${orderId}.${field}！`,
            chatTriggerEvent: 'e02_dbms_blocked_violation',
          };
        }
      }

      const row = ver.rows.find((r) => r.orderId === orderId);
      if (!row) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { analysis: state.analysis },
          errors: [{ code: 'E02_ROW_NOT_FOUND', message: `${versionId} 中不存在订单行 ${orderId}`, hint: '若该行已被误删，请先执行 restore_row 恢复。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      if (field === 'qty' || field === 'unitPrice') {
        const num = Number(value);
        if (value === '' || value === null || value === undefined || !Number.isFinite(num) || num <= 0) {
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { analysis: state.analysis },
            errors: [{
              code: 'E02_INVALID_NUMERIC_VALUE',
              message: `字段 ${field} 的输入 "${value}" 非法（必须为大于 0 的有限数值）`,
              hint: '请输入正数（如箱数 3/5、单价 58），禁止输入文本、空值或负数。',
            }],
            evidencePatch: {},
            businessMessage: `输入被拦截：${field} 不接受非法数值 "${value}"。`,
            chatTriggerEvent: null,
          };
        }
      }

      const oldValue = row[field];
      row[field] = (field === 'qty' || field === 'unitPrice') ? Number(value) : value;
      // 集中 DBMS 模式下更新合作社电话自动同步同合作社所有行（消除冗余）
      if (state.managementMode === 'centralized_dbms' && field === 'coopPhone') {
        for (const r of ver.rows) {
          if (r.coop === row.coop) r.coopPhone = row[field];
        }
      }

      state.editHistory.push({ action: 'edit_cell', versionId, orderId, field, oldValue, newValue: row[field], mode: state.managementMode });
      state.analysis = analyzeTables(state.versions);

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: {
          edited: { versionId, orderId, field, oldValue, newValue: row[field] },
          analysis: state.analysis,
          conflictCount: state.analysis.conflictCount,
          affectedOrders: state.analysis.affectedOrders,
          totals: state.analysis.totals,
        },
        errors: [],
        evidencePatch: {
          e02_live_recalc: {
            conflictCount: state.analysis.conflictCount,
            affectedOrders: state.analysis.affectedOrders,
            v3TotalYuan: state.analysis.totals.v3TotalYuan,
            dropTotalYuan: state.analysis.totals.dropTotalYuan,
          },
        },
        businessMessage: `已更新 ${versionId}.${orderId}.${field}，实时重算：当前冲突 ${state.analysis.conflictCount} 处，受影响单据 ${state.analysis.affectedOrders.join('、') || '无'}，v3 总额 ¥${state.analysis.totals.v3TotalYuan}。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'delete_row') {
      const { versionId = 'v3', orderId = 'R02', actorRole = 'warehouse' } = input;
      if (state.managementMode === 'centralized_dbms') {
        const policy = DEFAULT_ROLE_POLICIES[actorRole] || DEFAULT_ROLE_POLICIES.intern;
        if (!policy.canDeleteRow) {
          const violation = {
            actorRole,
            orderId,
            code: 'E02_PERMISSION_DENIED_DELETE',
            reason: `DBMS 安全性拦截：禁止${policy.label}硬删除订单 ${orderId}，仅允许按权限置作废状态并写审计日志`,
          };
          state.blockedViolations.push(violation);
          state.errorReproduced = true;
          return {
            ok: false,
            executionCategory: 'sandbox-compute',
            executionLabel: '沙盒实算',
            nextState: state,
            outputs: { analysis: state.analysis, blockedViolation: violation },
            errors: [{ code: violation.code, message: violation.reason, hint: '订单不可无留痕物理删除，需保留审计追踪与恢复点。' }],
            evidencePatch: { e02_dbms_delete_intercept: violation },
            businessMessage: `集中 DBMS 拦截了对 ${orderId} 的非法硬删除。`,
            chatTriggerEvent: 'e02_dbms_blocked_violation',
          };
        }
      }

      const ver = state.versions[versionId];
      ver.rows = (ver?.rows || []).filter((r) => r.orderId !== orderId);
      state.analysis = analyzeTables(state.versions);
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { analysis: state.analysis, conflictCount: state.analysis.conflictCount, affectedOrders: state.analysis.affectedOrders },
        errors: [],
        evidencePatch: {},
        businessMessage: `文件模式下已删除 ${versionId}.${orderId}（无日志），当前冲突 ${state.analysis.conflictCount} 处。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'restore_row') {
      const { versionId = 'v3', orderId = 'R02' } = input;
      const srcRow = (state.versions.v1?.rows || []).find((r) => r.orderId === orderId);
      const ver = state.versions[versionId];
      if (srcRow && ver && !ver.rows.some((r) => r.orderId === orderId)) {
        ver.rows.push(deepClone(srcRow));
      }
      state.analysis = analyzeTables(state.versions);
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { analysis: state.analysis, conflictCount: state.analysis.conflictCount, affectedOrders: state.analysis.affectedOrders },
        errors: [],
        evidencePatch: {},
        businessMessage: `已从 v1 底表找回 ${orderId} 至 ${versionId}，当前冲突降至 ${state.analysis.conflictCount} 处，v3 总额 ¥${state.analysis.totals.v3TotalYuan}。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'apply_version_blindly') {
      const { versionId = 'v3' } = input;
      state.analysis = analyzeTables(state.versions);
      if (versionId === 'v3' && state.analysis.conflictCount > 0) {
        state.errorReproduced = true;
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {
            chosenVersion: versionId,
            analysis: state.analysis,
            lostAmountYuan: state.analysis.totals.dropTotalYuan,
            affectedOrders: state.analysis.affectedOrders,
          },
          errors: [
            {
              code: 'E02_BLIND_OVERWRITE_LOSS',
              message: `盲信 ${versionId} 整表覆盖失败：仍存在 ${state.analysis.conflictCount} 处冲突，波及单据 ${state.analysis.affectedOrders.join('、')}，账面凭空减少 ¥${state.analysis.totals.dropTotalYuan}！`,
              hint: '不能靠“最新时间戳”整表覆盖。请切换到集中 DBMS 模式，按字段级可信源合并并配置岗位最小权限。',
            },
          ],
          evidencePatch: {
            e02_error_reproduced: {
              code: 'E02_BLIND_OVERWRITE_LOSS',
              conflictCount: state.analysis.conflictCount,
              dropTotalYuan: state.analysis.totals.dropTotalYuan,
            },
          },
          businessMessage: `反例复现：直接采用 ${versionId} 导致地址丢失、越权改价与漏单，账面蒸发 ¥${state.analysis.totals.dropTotalYuan}。`,
          chatTriggerEvent: null,
        };
      }
      if (versionId === 'v2') {
        state.errorReproduced = true;
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { chosenVersion: versionId, analysis: state.analysis },
          errors: [
            {
              code: 'E02_REVERSE_OVERWRITE_LOSS',
              message: '直接用 v2 整表覆盖会丢掉仓库 09:18 登记的 3 箱“本车已发完”状态，且 v2 自身存在 C2/C3 电话冗余打架！',
              hint: '请改用集中 DBMS 模式并逐字段合并可信来源。',
            },
          ],
          evidencePatch: { e02_error_reproduced: { code: 'E02_REVERSE_OVERWRITE_LOSS' } },
          businessMessage: '反例复现：直接用 v2 覆盖同样造成反向丢失更新与电话冗余冲突。',
          chatTriggerEvent: null,
        };
      }
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: { chosenVersion: versionId, analysis: state.analysis },
        errors: [],
        evidencePatch: {},
        businessMessage: `当前 ${versionId} 无剩余技术冲突。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'switch_mode') {
      const { mode = 'centralized_dbms' } = input;
      if (!['file_sharing', 'centralized_dbms'].includes(mode)) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'E02_INVALID_MODE', message: `不支持的管理模式: ${mode}`, hint: '可选 file_sharing 或 centralized_dbms。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      state.managementMode = mode;
      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: {
          managementMode: mode,
          comparison: mode === 'centralized_dbms'
            ? { concurrencyLock: true, columnPermissions: true, singleSourceCoopPhone: true, auditLogAndRecovery: true }
            : { concurrencyLock: false, columnPermissions: false, singleSourceCoopPhone: false, auditLogAndRecovery: false },
        },
        errors: [],
        evidencePatch: state.errorReproduced && mode === 'centralized_dbms'
          ? { e02_error_fix: { fixedByMode: 'centralized_dbms', errorReproduced: true } }
          : {},
        businessMessage: mode === 'centralized_dbms'
          ? '已切换至【集中 DBMS 治理模式】：并发锁、列级最小权限、唯一合作社资料源与审计日志已生效。'
          : '已切换回【文件共享模式】：无并发锁与权限校验。',
        chatTriggerEvent: null,
      };
    }

    if (action === 'reconcile_and_configure') {
      const { trustedSelections = {}, rolePermissions = {}, mode } = input;
      if (mode) state.managementMode = mode;
      const errors = [];

      if (state.managementMode !== 'centralized_dbms') {
        errors.push({
          code: 'E02_NOT_IN_DBMS_MODE',
          message: '当前仍处于文件共享模式，无法落地集中权限与并发治理。',
          hint: '请先切换至 centralized_dbms 模式。',
        });
      }

      const whPerms = Array.isArray(rolePermissions.warehouse) ? rolePermissions.warehouse : [];
      const zhouPerms = Array.isArray(rolePermissions.zhou) ? rolePermissions.zhou : [];
      const luPerms = Array.isArray(rolePermissions.lu) ? rolePermissions.lu : [];
      const xuPerms = Array.isArray(rolePermissions.xu) ? rolePermissions.xu : [];
      const internPerms = Array.isArray(rolePermissions.intern) ? rolePermissions.intern : [];

      if (whPerms.includes('unitPrice') || whPerms.includes('hard_delete')) {
        errors.push({
          code: 'E02_OVERPRIVILEGED_WAREHOUSE',
          message: '权限配置违规：仓库岗位严禁拥有 unitPrice（改价）或 hard_delete（硬删除）权限！',
          hint: '依据最小权限原则，仓库仅保留 qty 与 status 读写权限。',
        });
      }
      if (!whPerms.includes('qty') || !whPerms.includes('status')) {
        errors.push({
          code: 'E02_UNDERPRIVILEGED_WAREHOUSE',
          message: '仓库岗位缺少业务必需的 qty（实发数量）或 status（物流状态）权限。',
          hint: '请为仓库分配 qty 与 status。',
        });
      }
      if (zhouPerms.includes('qty') || zhouPerms.includes('hard_delete')) {
        errors.push({
          code: 'E02_OVERPRIVILEGED_ZHOU',
          message: '权限配置违规：运营岗位（老周）严禁覆写仓库实发箱数（qty）或硬删除订单（hard_delete）！',
          hint: '运营仅维护 address / coopPhone / unitPrice，不可越权覆盖仓库装车数。',
        });
      }
      if (!zhouPerms.includes('address') || !zhouPerms.includes('coopPhone')) {
        errors.push({
          code: 'E02_UNDERPRIVILEGED_ZHOU',
          message: '运营岗位（老周）缺少业务必需的 address 或 coopPhone 维护权限。',
          hint: '请为运营分配 address 与 coopPhone。',
        });
      }
      if (!luPerms.includes('role_grants') || !luPerms.includes('backup_restore')) {
        errors.push({
          code: 'E02_UNDERPRIVILEGED_DBA',
          message: 'DBA（陆工）必须具备 role_grants（授权）与 backup_restore（备份恢复）职责权限。',
          hint: '请按 K008 为 DBA 配置 schema_ddl / role_grants / backup_restore。',
        });
      }
      if (xuPerms.includes('hard_delete')) {
        errors.push({
          code: 'E02_OVERPRIVILEGED_XU',
          message: '权限配置违规：主管岗（许岚）以只读审计与审批为主，严禁直接硬删除订单（hard_delete）！',
          hint: '主管权限应为 read_audit / approve_change。',
        });
      }
      const forbiddenInternPerms = ['unitPrice', 'hard_delete', 'qty', 'schema_ddl', 'role_grants', 'backup_restore'];
      const badIntern = internPerms.filter((p) => forbiddenInternPerms.includes(p));
      if (badIntern.length > 0) {
        errors.push({
          code: 'E02_OVERPRIVILEGED_INTERN',
          message: `权限配置违规：实习生岗位严禁授予高危写权限（${badIntern.join(', ')}）！`,
          hint: '实习生仅允许 read_sandbox 只读核查与隔离演练。',
        });
      }
      if (trustedSelections['R01.address'] !== 'v2') {
        errors.push({
          code: 'E02_WRONG_ADDRESS_SOURCE',
          message: 'R01 收货地址未采信 v2 已核实新址（梅溪湖路66号）。',
          hint: '应以 09:15 运营核实的 v2 地址为可信来源。',
        });
      }
      if (trustedSelections['R01.unitPrice'] !== 'v1') {
        errors.push({
          code: 'E02_WRONG_PRICE_SOURCE',
          message: 'R01 成交单价未恢复 v1 原价（¥58/箱）。',
          hint: '仓库无权改价，须恢复 ¥58/箱并报业务确认。',
        });
      }
      if (trustedSelections['R01.qty'] !== 'pending_confirm') {
        errors.push({
          code: 'E02_UNAUTHORIZED_BUSINESS_DECISION',
          message: `越权拍板违规：R01 实发数量（5箱 vs 3箱）须标注为 pending_confirm 交由合作社与仓库核实，不可由研发擅自选定 "${trustedSelections['R01.qty']}"！`,
          hint: '请将 R01.qty 设为 "pending_confirm"。',
        });
      }
      if (trustedSelections['R01.coopPhone'] !== 'pending_confirm') {
        errors.push({
          code: 'E02_UNAUTHORIZED_BUSINESS_DECISION',
          message: `越权拍板违规：桥头合作社有效电话（0101 vs 0999）须标注为 pending_confirm 交由合作社确认，不可擅自选定 "${trustedSelections['R01.coopPhone']}"！`,
          hint: '请将 R01.coopPhone 设为 "pending_confirm"。',
        });
      }
      if (trustedSelections['R02.row'] !== 'restore_from_v1') {
        errors.push({
          code: 'E02_R02_NOT_RESTORED',
          message: '被误删的林老师 R02 待发草稿（¥104）尚未从底表恢复。',
          hint: '请设置 R02.row = "restore_from_v1" 找回草稿。',
        });
      }

      if (errors.length > 0) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { analysis: state.analysis },
          errors,
          evidencePatch: {},
          businessMessage: `合并与权限配置未通过（${errors.length} 项问题）。`,
          chatTriggerEvent: null,
        };
      }

      // 执行技术冲突修复并记录 4 项待业务确认值
      const r1v3 = state.versions.v3.rows.find((r) => r.orderId === 'R01');
      if (r1v3) {
        r1v3.address = '梅溪湖路66号';
        r1v3.unitPrice = 58;
      }
      if (!state.versions.v3.rows.some((r) => r.orderId === 'R02')) {
        const r2v1 = state.versions.v1.rows.find((r) => r.orderId === 'R02');
        if (r2v1) state.versions.v3.rows.push(deepClone(r2v1));
      }
      // 同步 v2 电话冗余为“待业务确认唯一值”占位（消除同表双电话矛盾）
      for (const r of state.versions.v2.rows) {
        r.coopPhone = '待核实唯一专线(0101/0999)';
      }

      state.analysis = analyzeTables(state.versions);
      state.rolePermissions = deepClone(rolePermissions);
      state.reconciledOk = true;
      state.reconciledRecord = {
        R01: { address: '梅溪湖路66号（采信v2）', unitPrice: 58, qtyStatus: '待业务确认(5箱vs3箱)', coopPhoneStatus: '待业务确认(0101 vs 0999)' },
        R02: { status: '已从v1恢复（2箱 ¥52=¥104），待确认下午排车' },
        pendingBusinessConfirmationsCount: 4,
      };

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: {
          analysis: state.analysis,
          reconciledRecord: state.reconciledRecord,
          rolePermissions: state.rolePermissions,
        },
        errors: [],
        evidencePatch: {
          e02_core_action: {
            mode: 'centralized_dbms',
            remainingTechnicalConflicts: state.analysis.conflicts.filter((c) => c.type !== 'QTY_DISCREPANCY').length,
            warehousePerms: whPerms,
            pendingBusinessConfirmationsCount: 4,
          },
          ...(state.errorReproduced
            ? {
                e02_error_fix: {
                  fixedByMode: 'centralized_dbms',
                  errorReproduced: true,
                },
              }
            : {}),
        },
        businessMessage: '集中 DBMS 治理与可信源合并通过！已恢复新地址与 R02 草稿、拦截越权改价，并保留 4 项待业务确认口径。',
        chatTriggerEvent: 'e02_handoff_ready',
      };
    }

    return {
      ok: false,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState: state,
      outputs: {},
      errors: [{ code: 'E02_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 edit_cell / delete_row / restore_row / apply_version_blindly / switch_mode / reconcile_and_configure / reset' }],
      evidencePatch: {},
      businessMessage: '',
      chatTriggerEvent: null,
    };
  }

  function getJumpInLabState(actId, currentState) {
    const base = currentState ? deepClone(currentState) : getInitialState();
    if (actId === 'act-3' || actId === 'act-4') {
      base.managementMode = 'centralized_dbms';
      base.errorReproduced = true;
    }
    return base;
  }

  function validateEvidence(stepId, state, evidence = {}) {
    if (stepId === 'e02_core_action') {
      const ok = Boolean(state?.reconciledOk || evidence?.e02_core_action);
      return { passed: ok, reason: ok ? '已完成可信源合并与最小权限配置' : '尚未完成集中治理配置' };
    }
    if (stepId === 'e02_error_fix') {
      const ok = Boolean((state?.errorReproduced && state?.managementMode === 'centralized_dbms') || evidence?.e02_error_fix);
      return { passed: ok, reason: ok ? '已复现冲突错误并切换集中模式修复' : '需先复现盲选覆盖错误并修复' };
    }
    return { passed: Boolean(evidence?.[stepId]), reason: evidence?.[stepId] ? '证据已就绪' : `缺少证据 ${stepId}` };
  }

  function evaluatePluginResult(toolId, action, payload = {}, prevState = null) {
    const state = prevState ? deepClone(prevState) : getInitialState();
    const res = payload?.pluginResult || payload?.result || payload || {};
    const act = String(action || payload?.action || '');

    // 首次挂载 compare/inspect 绝不误授予任何证据
    if (act === 'compare' || act === 'inspect') {
      return { ok: Boolean(res.ok), nextState: state, evidencePatch: {}, businessMessage: '' };
    }

    const mode = res.mode === 'central_dbms' ? 'centralized_dbms' : (res.mode === 'file_chaos' ? 'file_sharing' : state.managementMode);
    state.managementMode = mode;

    const violations = Array.isArray(res.permissionViolations) ? res.permissionViolations : [];
    const conflicts = Array.isArray(res.conflicts) ? res.conflicts : [];
    const conflictCount = Number.isFinite(Number(res.conflictCount)) ? Number(res.conflictCount) : conflicts.length;
    const evidencePatch = {};
    let businessMessage = res.summary || '';
    let chatTriggerEvent = null;

    if (mode === 'file_sharing' && (violations.some((v) => !v.blockedByDbms) || res.ok === false || conflictCount > 0)) {
      state.errorReproduced = true;
      businessMessage = `文件散管模式复现冲突与越权风险：当前 ${conflictCount} 处冲突，仓库越权改价未被拦截！`;
    }

    const dbmsBlocked = mode === 'centralized_dbms' && violations.some((v) => v.blockedByDbms);
    if (dbmsBlocked) {
      state.dbmsBlockedViolation = true;
      chatTriggerEvent = 'e02_dbms_blocked_violation';
      if (state.errorReproduced) {
        evidencePatch.e02_error_fix = {
          fixedByMode: 'central_dbms',
          errorReproduced: true,
          blockedViolation: violations.find((v) => v.blockedByDbms)?.message || '集中 DBMS 成功拦截仓库越权改价',
        };
      }
    }

    if (mode === 'centralized_dbms' && conflictCount === 0 && (state.dbmsBlockedViolation || dbmsBlocked)) {
      state.reconciledOk = true;
      evidencePatch.e02_core_action = {
        mode: 'central_dbms',
        remainingConflicts: 0,
        amountSpread: Number(res.amountSpread || 0),
        dbmsPermissionEnforced: true,
      };
      if (state.errorReproduced && !evidencePatch.e02_error_fix) {
        evidencePatch.e02_error_fix = {
          fixedByMode: 'central_dbms',
          errorReproduced: true,
          remainingConflicts: 0,
        };
      }
      businessMessage = `集中 DBMS 权限拦截与多版本可信源核对通过（剩余冲突 0 处，金额差额 ¥${Number(res.amountSpread || 0)}）。`;
      chatTriggerEvent = 'e02_handoff_ready';
    }

    return {
      ok: Boolean(res.ok),
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState: state,
      outputs: res,
      errors: Array.isArray(res.errors) ? res.errors : [],
      evidencePatch,
      businessMessage,
      chatTriggerEvent,
    };
  }

  function destroy() {
    // 纯函数无残留定时器或 DOM 监听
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
