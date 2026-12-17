/**
 * E05《陆工的抽屉里有什么》动态沙盒实算模块（零 DOM 依赖，Node/浏览器双端兼容）
 * 能力：
 *  1. 配置字段类型、长度、精度、可空性、CHECK 约束与物理索引（configure_field）→ 实时重算单列与整行估算存储字节
 *  2. 输入任意边界数据（test_boundary_value）：
 *     - 超长字符 → 实时按 CHAR/VARCHAR/NVARCHAR 字节与字符上限反馈截断长度、丢失字符与存储字节
 *     - 小数精度 → 实时反馈 INT/DECIMAL(p,0) 截断损失与百箱业务差额，以及 FLOAT 浮点财务风险
 *     - 非法日期 → 真实历法（含闰年与各月天数）校验拦截 2026-02-30 等非法日期
 *     - 负库存 / CHECK → 区分“有 CHECK 精确拒绝”与“缺 CHECK 放行脏数据告警”
 *     - NULL → 校验 NOT NULL 约束拒绝
 *  3. 逻辑/物理 6 条变更分层与 ORD-1001 物理独立性验算（classify_changes）
 *  4. 交付完整数据字典验收（deliver_data_dictionary）
 */

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function getDecimalStorageBytes(precision = 10) {
  const p = Number(precision) || 10;
  if (p <= 9) return 5;
  if (p <= 19) return 9;
  if (p <= 28) return 13;
  return 17;
}

export function estimateFieldMaxBytes(spec) {
  const dt = String(spec.dataType || '').toUpperCase();
  const len = Number(spec.length || 0);
  switch (dt) {
    case 'CHAR': return Math.max(1, len);
    case 'VARCHAR': return Math.max(1, len) + 2;
    case 'NVARCHAR': return Math.max(1, len) * 2 + 2;
    case 'INT': return 4;
    case 'DECIMAL': return getDecimalStorageBytes(spec.precision);
    case 'FLOAT': return 8;
    case 'DATE': return 3;
    case 'DATETIME': return 8;
    default: return 0;
  }
}

function isValidIsoDate(str) {
  if (typeof str !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12) return false;
  const maxDays = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return d >= 1 && d <= maxDays;
}

function formatTypeSignature(spec) {
  const dt = String(spec.dataType || '').toUpperCase();
  if (dt === 'CHAR' || dt === 'VARCHAR' || dt === 'NVARCHAR') {
    return `${dt}(${spec.length || 0})`;
  }
  if (dt === 'DECIMAL') {
    return `DECIMAL(${spec.precision || 10},${spec.scale ?? 0})`;
  }
  return dt;
}

function evaluateCheckRule(val, checkRule) {
  if (!checkRule) return true;
  const r = String(checkRule).trim();
  if (r === '>= 0') return val >= 0;
  if (r === '> 0') return val > 0;
  return true;
}

export function evaluateBoundaryValue(fieldName, spec, value) {
  const dt = String(spec.dataType || '').toUpperCase();
  const sig = formatTypeSignature(spec);

  // 1. NULL 检查
  if (value === null || value === undefined || value === '') {
    if (!spec.nullable) {
      return {
        ok: false,
        status: 'REJECTED',
        code: 'E05_NULL_CONSTRAINT_VIOLATION',
        storedValue: null,
        storedBytes: 0,
        message: `拒绝写入：字段 ${fieldName}（${sig} NOT NULL）不允许为空值 NULL！`,
        hint: '必填核心业务字段应保持 NOT NULL，并在应用层与入库前补齐有效值。',
      };
    }
    return {
      ok: true,
      status: 'STORED_NULL',
      code: null,
      storedValue: null,
      storedBytes: 0,
      message: `字段 ${fieldName} 允许 NULL，已存为空值（0 数据字节，仅占 NULL 位图 1 bit）。`,
      hint: '',
    };
  }

  // 2. 字符型检查（CHAR / VARCHAR / NVARCHAR）
  if (dt === 'CHAR' || dt === 'VARCHAR' || dt === 'NVARCHAR') {
    const str = String(value);
    const maxLen = Number(spec.length || 0);
    const charLen = Array.from(str).length;
    const utf8Bytes = new TextEncoder().encode(str).length;
    const usedMeasure = dt === 'NVARCHAR' ? charLen : utf8Bytes;

    if (usedMeasure > maxLen) {
      const preview = dt === 'NVARCHAR'
        ? Array.from(str).slice(0, maxLen).join('')
        : str.slice(0, Math.max(1, Math.floor(maxLen / 3)));
      return {
        ok: false,
        status: 'TRUNCATED_OR_REJECTED',
        code: 'E05_STRING_TRUNCATION',
        storedValue: preview,
        storedBytes: dt === 'NVARCHAR' ? maxLen * 2 + 2 : maxLen + 2,
        inputCharLength: charLen,
        inputUtf8Bytes: utf8Bytes,
        maxLength: maxLen,
        lostChars: Math.max(1, charLen - Array.from(preview).length),
        message: `超长截断/拒绝：输入“${str}”（${charLen} 字符 / ${utf8Bytes} UTF-8 字节）超出 ${sig} 上限（${maxLen}），会被截断为“${preview}”或直接报错拒绝！`,
        hint: '中文农产品名称建议配置为 NVARCHAR(50)（按字符计长且原生支持 Unicode）。',
      };
    }

    const storedBytes = dt === 'CHAR'
      ? maxLen
      : (dt === 'NVARCHAR' ? charLen * 2 + 2 : utf8Bytes + 2);
    return {
      ok: true,
      status: 'STORED',
      code: null,
      storedValue: str,
      storedBytes,
      inputCharLength: charLen,
      inputUtf8Bytes: utf8Bytes,
      message: `安全存储：“${str}”写入 ${sig} 成功，实占 ${storedBytes} 字节（最大估算 ${estimateFieldMaxBytes(spec)} 字节）。`,
      hint: '',
    };
  }

  // 3. 数值型检查（INT / DECIMAL / FLOAT）
  if (dt === 'INT' || dt === 'DECIMAL' || dt === 'FLOAT') {
    const num = Number(value);
    if (!Number.isFinite(num)) {
      return {
        ok: false,
        status: 'REJECTED',
        code: 'E05_TYPE_MISMATCH_NUMERIC',
        storedValue: null,
        storedBytes: 0,
        message: `类型不匹配：无法将 "${value}" 转换为数值类型 ${sig}！`,
        hint: '请输入合法数值。',
      };
    }

    // 精度截断与浮点风险检查
    const hasFraction = Math.abs(num - Math.trunc(num)) > 1e-12;
    if (dt === 'INT' && hasFraction) {
      const truncated = Math.trunc(num);
      const loss = Number((num - truncated).toFixed(4));
      return {
        ok: false,
        status: 'PRECISION_LOST',
        code: 'E05_DECIMAL_PRECISION_LOSS',
        storedValue: truncated,
        storedBytes: 4,
        precisionLoss: loss,
        impactPer100UnitsYuan: Number((loss * 100).toFixed(2)),
        message: `小数精度截断：${value} 写入 ${fieldName}(INT) 会被截断为 ${truncated}，每箱丢失 ¥${loss}（100 箱即账面少算 ¥${(loss * 100).toFixed(2)}）！`,
        hint: '金额与成交单价必须改用 DECIMAL(10,2) 精确保存角分。',
      };
    }

    if (dt === 'DECIMAL') {
      const scale = Number(spec.scale ?? 0);
      const precision = Number(spec.precision || 10);
      const factor = 10 ** scale;
      const rounded = Math.round(num * factor) / factor;
      const maxAbs = 10 ** (precision - scale);
      if (Math.abs(num) >= maxAbs) {
        return {
          ok: false,
          status: 'REJECTED',
          code: 'E05_NUMERIC_OVERFLOW',
          storedValue: null,
          storedBytes: 0,
          message: `数值溢出：${value} 超出 ${sig} 最大可表示范围（< ${maxAbs}）！`,
          hint: '请增大 precision 精度位数（如 DECIMAL(10,2)）。',
        };
      }
      if (Math.abs(num - rounded) > 1e-12) {
        const loss = Number(Math.abs(num - rounded).toFixed(4));
        return {
          ok: false,
          status: 'PRECISION_LOST',
          code: 'E05_DECIMAL_PRECISION_LOSS',
          storedValue: rounded.toFixed(scale),
          storedBytes: getDecimalStorageBytes(precision),
          precisionLoss: loss,
          impactPer100UnitsYuan: Number((loss * 100).toFixed(2)),
          message: `小数位数不足：${value} 写入 ${sig} 被舍入为 ${rounded.toFixed(scale)}，产生精度误差 ${loss}！`,
          hint: '请将 scale 至少设为 2（如 DECIMAL(10,2)）。',
        };
      }
    }

    if (dt === 'FLOAT' && fieldName.toLowerCase().includes('price')) {
      return {
        ok: false,
        status: 'PRECISION_RISK',
        code: 'E05_FLOAT_CURRENCY_RISK',
        storedValue: num,
        storedBytes: 8,
        message: `浮点财务风险：${fieldName} 使用 FLOAT(8字节) 存在 IEEE-754 二进制近似误差（如 0.1+0.2=0.30000000000000004），严禁用于金额与成交单价！`,
        hint: '请改用精确十进制 DECIMAL(10,2)。',
      };
    }

    // CHECK 约束检查（如负库存）
    if (spec.checkRule) {
      if (!evaluateCheckRule(num, spec.checkRule)) {
        return {
          ok: false,
          status: 'REJECTED',
          code: 'E05_CHECK_CONSTRAINT_VIOLATION',
          storedValue: null,
          storedBytes: 0,
          message: `CHECK 约束拦截：${fieldName}=${num} 违反约束 (${fieldName} ${spec.checkRule})，非法数据已被拒绝写入！`,
          hint: '这就是用户定义完整性与约束规则的价值：在入库前拦住负库存或非正单价。',
        };
      }
    } else if (num < 0 && fieldName.toLowerCase().includes('stock')) {
      return {
        ok: false,
        status: 'STORED_UNSAFE',
        code: 'E05_UNSAFE_NEGATIVE_STORED',
        storedValue: num,
        storedBytes: estimateFieldMaxBytes(spec),
        message: `高危脏数据写入警告：由于 ${fieldName} 未配置 CHECK (>= 0) 约束，负库存 ${num} 竟被直接写进了表里！`,
        hint: '请立即为 Stock 配置 nullable=false 与 checkRule=">= 0" 后再复测！',
      };
    }

    const storedBytes = dt === 'DECIMAL' ? getDecimalStorageBytes(spec.precision) : (dt === 'FLOAT' ? 8 : 4);
    return {
      ok: true,
      status: 'STORED_EXACT',
      code: null,
      storedValue: dt === 'DECIMAL' ? num.toFixed(Number(spec.scale ?? 0)) : num,
      storedBytes,
      message: `精确存储：${value} 写入 ${sig} 成功，实占 ${storedBytes} 字节，全部约束校验通过。`,
      hint: '',
    };
  }

  // 4. 日期型检查（DATE / DATETIME）
  if (dt === 'DATE' || dt === 'DATETIME') {
    const str = String(value).trim();
    const datePart = str.split(' ')[0];
    if (!isValidIsoDate(datePart)) {
      return {
        ok: false,
        status: 'REJECTED',
        code: 'E05_INVALID_DATE_VALUE',
        storedValue: null,
        storedBytes: 0,
        message: `非法日期拒绝：输入 "${str}" 不是真实有效的公历日期，${sig} 类型校验已拒绝写入！`,
        hint: '强日期类型 DATE(3字节) 自动拦截 2026-02-30 这类脏日期，远优于用 VARCHAR 存日期字符串。',
      };
    }
    const storedBytes = dt === 'DATE' ? 3 : 8;
    return {
      ok: true,
      status: 'STORED',
      code: null,
      storedValue: str,
      storedBytes,
      message: `合法日期存储：“${str}”写入 ${sig} 成功，仅占 ${storedBytes} 字节。`,
      hint: '',
    };
  }

  return {
    ok: false,
    status: 'REJECTED',
    code: 'E05_UNSUPPORTED_TYPE',
    storedValue: null,
    storedBytes: 0,
    message: `不支持的数据类型: ${dt}`,
    hint: '可选 CHAR / VARCHAR / NVARCHAR / INT / DECIMAL / FLOAT / DATE / DATETIME。',
  };
}

const EXPECTED_CHANGE_LAYERS = {
  'CHG-01': 'logical',
  'CHG-02': 'logical',
  'CHG-03': 'logical',
  'CHG-04': 'physical',
  'CHG-05': 'physical',
  'CHG-06': 'physical',
};

export function createLessonLabLogic(context = {}) {
  const initialFields = context.manifest?.lab?.config?.initialFields || {
    ProductName: { table: 'Product', label: '商品名称', dataType: 'NVARCHAR', length: 6, nullable: false, checkRule: null, indexType: 'NONE' },
    UnitPrice: { table: 'OrderItem', label: '历史成交单价(元)', dataType: 'INT', precision: 10, scale: 0, nullable: false, checkRule: '> 0', indexType: 'NONE' },
    Stock: { table: 'Product', label: '当前库存(箱)', dataType: 'INT', nullable: true, checkRule: null, indexType: 'NONE' },
    OrderDate: { table: 'Orders', label: '下单日期', dataType: 'DATE', nullable: false, checkRule: null, indexType: 'HASH' },
    DeliverySlot: { table: 'Orders', label: '配送时段备注(CHG-01)', dataType: 'NVARCHAR', length: 20, nullable: true, checkRule: null, indexType: 'NONE' },
  };

  function calcTotalRowBytes(fields) {
    return Object.values(fields).reduce((sum, spec) => sum + estimateFieldMaxBytes(spec), 0);
  }

  function getInitialState() {
    const fields = deepClone(initialFields);
    return {
      fields,
      totalEstimatedRowBytes: calcTotalRowBytes(fields),
      boundaryHistory: [],
      errorReproducedCodes: [],
      erroredFields: [],
      fixedErroredFields: [],
      changeClassification: {},
      dictionaryReady: false,
      deliveredDictionary: null,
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
        outputs: { fields: fresh.fields, totalEstimatedRowBytes: fresh.totalEstimatedRowBytes },
        errors: [],
        evidencePatch: {},
        businessMessage: '已重置字段定义与边界测试历史至初始状态。',
        chatTriggerEvent: null,
      };
    }

    if (action === 'configure_field') {
      const { fieldName, spec } = input;
      if (!state.fields[fieldName]) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'E05_UNKNOWN_FIELD', message: `未知字段: ${fieldName}`, hint: `支持字段: ${Object.keys(state.fields).join(', ')}` }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }
      state.fields[fieldName] = { ...state.fields[fieldName], ...spec };
      state.totalEstimatedRowBytes = calcTotalRowBytes(state.fields);
      const updated = state.fields[fieldName];

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: {
          fieldName,
          signature: formatTypeSignature(updated),
          maxFieldBytes: estimateFieldMaxBytes(updated),
          totalEstimatedRowBytes: state.totalEstimatedRowBytes,
          fieldSpec: updated,
        },
        errors: [],
        evidencePatch: state.errorReproducedCodes.length > 0 && fieldName === 'UnitPrice' && updated.dataType === 'DECIMAL' && Number(updated.scale) >= 2
          ? { e05_error_fix: { reproducedCodes: state.errorReproducedCodes, fixedField: fieldName, signature: formatTypeSignature(updated) } }
          : {},
        businessMessage: `已更新 ${fieldName} 为 ${formatTypeSignature(updated)}（单列上限 ${estimateFieldMaxBytes(updated)} 字节，表行估算 ${state.totalEstimatedRowBytes} 字节）。`,
        chatTriggerEvent: null,
      };
    }

    if (action === 'test_boundary_value') {
      const { fieldName, value } = input;
      const spec = state.fields[fieldName];
      if (!spec) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {},
          errors: [{ code: 'E05_UNKNOWN_FIELD', message: `未知字段: ${fieldName}`, hint: '请选择数据字典中的有效字段。' }],
          evidencePatch: {},
          businessMessage: '',
          chatTriggerEvent: null,
        };
      }

      const evalRes = evaluateBoundaryValue(fieldName, spec, value);
      state.boundaryHistory.push({
        fieldName,
        signature: formatTypeSignature(spec),
        value,
        status: evalRes.status,
        code: evalRes.code,
        storedBytes: evalRes.storedBytes,
      });

      if (!evalRes.ok) {
        if (evalRes.code && !state.errorReproducedCodes.includes(evalRes.code)) {
          state.errorReproducedCodes.push(evalRes.code);
        }
        if (!Array.isArray(state.erroredFields)) state.erroredFields = [];
        if (!state.erroredFields.includes(fieldName)) {
          state.erroredFields.push(fieldName);
        }
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: {
            fieldName,
            signature: formatTypeSignature(spec),
            result: evalRes,
            boundaryTestedCount: state.boundaryHistory.length,
          },
          errors: [{ code: evalRes.code, message: evalRes.message, hint: evalRes.hint }],
          evidencePatch: {
            e05_boundary_reproduced: state.errorReproducedCodes,
          },
          businessMessage: evalRes.message,
          chatTriggerEvent: 'e05_boundary_caught',
        };
      }

      // 仅当本次通过检验的是先前报错的同一字段（已修复）时才授予 e05_error_fix，杜绝串字段误判（E05-LOGIC-01）
      const wasErroredField = Array.isArray(state.erroredFields) && state.erroredFields.includes(fieldName);
      if (wasErroredField) {
        if (!Array.isArray(state.fixedErroredFields)) state.fixedErroredFields = [];
        if (!state.fixedErroredFields.includes(fieldName)) state.fixedErroredFields.push(fieldName);
      }

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: {
          fieldName,
          signature: formatTypeSignature(spec),
          result: evalRes,
          boundaryTestedCount: state.boundaryHistory.length,
        },
        errors: [],
        evidencePatch: wasErroredField
          ? { e05_error_fix: { reproducedCodes: state.errorReproducedCodes, verifiedPassedField: fieldName, signature: formatTypeSignature(spec) } }
          : {},
        businessMessage: evalRes.message,
        chatTriggerEvent: null,
      };
    }

    if (action === 'deliver_data_dictionary') {
      const { changeClassification = {}, rejectChg02 = false, coopGapNoteObjectiveOnly = false } = input;
      const errors = [];

      // 1. 核验核心字段类型、长度、约束与物理索引
      const pn = state.fields.ProductName;
      if (!pn || pn.dataType !== 'NVARCHAR' || Number(pn.length) < 20 || pn.nullable !== false) {
        errors.push({
          code: 'E05_DICT_PRODUCTNAME_UNSAFE',
          message: `ProductName 当前为 ${pn ? formatTypeSignature(pn) : '缺失'}，至少应为 NVARCHAR(20+) NOT NULL 以防止中文商品名截断。`,
          hint: '建议配置 ProductName 为 NVARCHAR(50) NOT NULL。',
        });
      }

      const up = state.fields.UnitPrice;
      if (!up || up.dataType !== 'DECIMAL' || Number(up.scale) < 2 || up.nullable !== false || up.checkRule !== '> 0') {
        errors.push({
          code: 'E05_DICT_UNITPRICE_UNSAFE',
          message: `UnitPrice 当前为 ${up ? formatTypeSignature(up) : '缺失'}，成交单价必须为 DECIMAL(p,2+) NOT NULL CHECK (> 0) 以防丢角分或浮点漂移。`,
          hint: '建议配置 UnitPrice 为 DECIMAL(10,2) NOT NULL CHECK (> 0)。',
        });
      }

      const st = state.fields.Stock;
      if (!st || st.dataType !== 'INT' || st.nullable !== false || st.checkRule !== '>= 0') {
        errors.push({
          code: 'E05_DICT_STOCK_UNSAFE',
          message: 'Stock 必须为 INT NOT NULL 且配置 CHECK (>= 0)，否则会放行负库存或空库存！',
          hint: '请为 Stock 配置 nullable=false, checkRule=">= 0"。',
        });
      }

      const od = state.fields.OrderDate;
      if (!od || (od.dataType !== 'DATE' && od.dataType !== 'DATETIME') || od.nullable !== false) {
        errors.push({
          code: 'E05_DICT_ORDERDATE_UNSAFE',
          message: 'OrderDate 必须为强日期类型（DATE/DATETIME）且 NOT NULL。',
          hint: '请配置 OrderDate 为 DATE NOT NULL。',
        });
      }
      if (!od || od.indexType !== 'BTREE_NONCLUSTERED') {
        errors.push({
          code: 'E05_DICT_ORDERDATE_INDEX_WRONG',
          message: `OrderDate 当前物理存取方式为 ${od?.indexType || 'NONE'}：按日期范围查订单不支持哈希存取（HASH），应选用 B+ 树非聚集索引（BTREE_NONCLUSTERED）！`,
          hint: '请将 OrderDate.indexType 设为 BTREE_NONCLUSTERED。',
        });
      }

      // 2. 核验 CHG-01～CHG-06 逻辑与物理分层
      for (const [cid, expectedLayer] of Object.entries(EXPECTED_CHANGE_LAYERS)) {
        if (changeClassification[cid] !== expectedLayer) {
          errors.push({
            code: 'E05_CHANGE_LAYER_MISMATCH',
            message: `变更 ${cid} 分层错误（应为 ${expectedLayer === 'logical' ? '逻辑设计变更' : '物理设计变更'}）。`,
            hint: 'CHG-01/02/03 改字段与语义属逻辑设计；CHG-04/05/06 改磁盘与索引属物理设计。',
          });
        }
      }
      if (!rejectChg02) {
        errors.push({
          code: 'E05_CHG02_NOT_REJECTED',
          message: '未否决高危变更 CHG-02！删除 OrderItem.UnitPrice 会使历史订单 ORD-1001 在次日涨价后从 240 元被篡改为 275 元（+35 元假账）。',
          hint: '请设置 rejectChg02=true 保留历史成交单价。',
        });
      }
      if (!coopGapNoteObjectiveOnly) {
        errors.push({
          code: 'E05_COOP_GAP_SPECULATION',
          message: '三社签约名单（3 家）与旧运营报表（2 家）的差异必须保持客观待查登记，严禁在 E05 无据臆断 COOP_C 原因！',
          hint: '请确认 coopGapNoteObjectiveOnly=true，移交 E06 用关系代数核实。',
        });
      }

      if (errors.length > 0) {
        return {
          ok: false,
          executionCategory: 'sandbox-compute',
          executionLabel: '沙盒实算',
          nextState: state,
          outputs: { dictionaryReady: false, errorCount: errors.length },
          errors,
          evidencePatch: {},
          businessMessage: `数据字典交付校验未通过（${errors.length} 项待修正）。`,
          chatTriggerEvent: null,
        };
      }

      // 生成完整数据字典交付物
      const dataDictionary = Object.entries(state.fields).map(([name, spec]) => ({
        table: spec.table,
        column: name,
        label: spec.label,
        typeSignature: formatTypeSignature(spec),
        nullable: spec.nullable ? 'NULL' : 'NOT NULL',
        checkRule: spec.checkRule || '无',
        physicalIndex: spec.indexType || 'NONE',
        maxBytes: estimateFieldMaxBytes(spec),
      }));

      state.changeClassification = deepClone(changeClassification);
      state.dictionaryReady = true;
      state.deliveredDictionary = dataDictionary;

      return {
        ok: true,
        executionCategory: 'sandbox-compute',
        executionLabel: '沙盒实算',
        nextState: state,
        outputs: {
          dictionaryReady: true,
          dataDictionary,
          totalEstimatedRowBytes: state.totalEstimatedRowBytes,
          boundaryTestedCount: state.boundaryHistory.length,
          ord1001OriginalTotal: 240,
          ord1001DistortedIfChg02: 275,
          ord1001Delta: 35,
          coopGapSummary: { signed: 3, oldReport: 2, missing: 'COOP_C', reasonKnownAtE05: false },
        },
        errors: [],
        evidencePatch: {
          e05_core_action: {
            columnCount: dataDictionary.length,
            totalEstimatedRowBytes: state.totalEstimatedRowBytes,
            orderDateIndex: state.fields.OrderDate.indexType,
            chg02Rejected: true,
            coopGapObjectiveOnly: true,
          },
        },
        businessMessage: `完整数据字典（${dataDictionary.length} 项核心字段，单行上限 ${state.totalEstimatedRowBytes} 字节）与值班手册变更说明页验收通过！`,
        chatTriggerEvent: 'e05_dictionary_delivered',
      };
    }

    return {
      ok: false,
      executionCategory: 'sandbox-compute',
      executionLabel: '沙盒实算',
      nextState: state,
      outputs: {},
      errors: [{ code: 'E05_UNKNOWN_ACTION', message: `未知动作: ${action}`, hint: '支持 configure_field / test_boundary_value / deliver_data_dictionary / reset' }],
      evidencePatch: {},
      businessMessage: '',
      chatTriggerEvent: null,
    };
  }

  function getJumpInLabState(actId, currentState) {
    const base = currentState ? deepClone(currentState) : getInitialState();
    if (actId === 'act-3' || actId === 'act-4') {
      base.errorReproducedCodes = ['E05_STRING_TRUNCATION', 'E05_DECIMAL_PRECISION_LOSS', 'E05_INVALID_DATE_VALUE', 'E05_UNSAFE_NEGATIVE_STORED', 'E05_NULL_CONSTRAINT_VIOLATION'];
      base.fields.ProductName.length = 50;
      base.fields.UnitPrice = { ...base.fields.UnitPrice, dataType: 'DECIMAL', precision: 10, scale: 2, nullable: false, checkRule: '> 0' };
      base.fields.Stock = { ...base.fields.Stock, dataType: 'INT', nullable: false, checkRule: '>= 0' };
      base.fields.OrderDate = { ...base.fields.OrderDate, dataType: 'DATE', nullable: false, indexType: 'BTREE_NONCLUSTERED' };
      base.totalEstimatedRowBytes = calcTotalRowBytes(base.fields);
    }
    return base;
  }

  function validateEvidence(stepId, state, evidence = {}) {
    if (stepId === 'e05_error_fix') {
      const ok = Boolean(evidence?.e05_error_fix || (state?.fixedErroredFields?.length > 0));
      return { passed: ok, reason: ok ? '已复现边界错误并修正同字段定义通过复测' : '需先复现边界数据截断/拒绝错误并修复对应字段' };
    }
    if (stepId === 'e05_core_action') {
      const ok = Boolean(state?.dictionaryReady || evidence?.e05_core_action);
      return { passed: ok, reason: ok ? '完整数据字典已交付通过' : '尚未交付校验通过的数据字典' };
    }
    return { passed: Boolean(evidence?.[stepId]), reason: evidence?.[stepId] ? '证据已就绪' : `缺少证据 ${stepId}` };
  }

  function evaluatePluginResult(toolId, action, payload = {}, prevState = null) {
    const state = prevState ? deepClone(prevState) : getInitialState();
    const res = payload?.pluginResult || payload?.result || payload || {};
    const act = String(action || payload?.action || '');

    // 首次挂载 test/inspect 绝不误授予任何证据
    if (act === 'test' || act === 'inspect') {
      return { ok: res.ok !== false, nextState: state, evidencePatch: {}, businessMessage: '' };
    }

    if (!Array.isArray(state.erroredFields)) state.erroredFields = [];
    if (!Array.isArray(state.fixedErroredFields)) state.fixedErroredFields = [];
    const evidencePatch = {};
    let businessMessage = '';
    let chatTriggerEvent = null;

    // 分支 A：数据字典生成回调（含 ddl 与 markdown 且无 typeSignature）
    const isDictResult = Boolean(res.ddl && res.markdown && !res.typeSignature);
    if (isDictResult) {
      const hasDdl = /CREATE TABLE\s+/i.test(String(res.ddl || ''));
      const hasMd = String(res.markdown || '').trim().length > 10;
      if (res.ok !== false && hasDdl && hasMd) {
        state.dictionaryReady = true;
        state.deliveredDictionary = res.columns || [];
        evidencePatch.e05_core_action = {
          tableName: res.tableName || 'Product',
          columnCount: Number(res.columnCount || (Array.isArray(res.columns) ? res.columns.length : 0)),
          hasDdl: true,
          ddlPreview: String(res.ddl || '').slice(0, 160),
        };
        businessMessage = `已生成包含建表 DDL 与完整字段说明的数据字典（表 ${res.tableName || 'Product'}）。`;
        chatTriggerEvent = 'e05_dictionary_delivered';
      }
    } else if (res.typeSignature) {
      // 分支 B：字段边界测试回调（update_spec）
      const colName = payload?.input?.column?.name
        || res.input?.column?.name
        || res.column?.name
        || payload?.widgetState?.column?.name
        || res.typeSignature;
      if (res.ok === false) {
        const errCode = res.errors?.[0]?.code || 'E05_BOUNDARY_ERR';
        if (!state.errorReproducedCodes.includes(errCode)) state.errorReproducedCodes.push(errCode);
        if (!state.erroredFields.includes(colName)) state.erroredFields.push(colName);
        businessMessage = res.errors?.[0]?.message || `字段 ${colName} 边界检验触发拦截。`;
        chatTriggerEvent = 'e05_boundary_caught';
      } else if (res.ok === true) {
        // 仅当本次通过检验的是先前报错的同一字段（已修复）时才授予 e05_error_fix
        if (state.erroredFields.includes(colName)) {
          if (!state.fixedErroredFields.includes(colName)) state.fixedErroredFields.push(colName);
          evidencePatch.e05_error_fix = {
            fixedField: colName,
            typeSignature: res.typeSignature,
            storedValue: res.storedValue,
            storageBytes: res.storageBytes,
            reproducedCodes: state.errorReproducedCodes,
          };
          businessMessage = `字段 ${colName}（${res.typeSignature}）修复后边界复测通过，精确存入 ${res.storedValue}（${res.storageBytes} 字节）。`;
        }
      }
    }

    return {
      ok: res.ok !== false,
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

  function destroy() {}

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
