/**
 * E08《SQL Server 实例与对象诊断》动态诊断与只读模拟查询引擎（纯 ESM，零 DOM/外部依赖）
 * 覆盖 K060–K067：实例/库/架构/表/视图识别、连接检查、只读元数据查询、
 * “连到 master 导致对象名无效”错误复现与切库修复、五级双窗口排错归因与脱敏环境巡检单。
 * 运行类别：teaching-simulation（教学模拟；适用真实 SQL，隔离实库待验证）
 */

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const SYSTEM_DBS = new Set(['master', 'model', 'msdb', 'tempdb']);
const WRITE_SQL_RE = /^\s*(CREATE|DROP|ALTER|INSERT|UPDATE|DELETE|TRUNCATE|MERGE|GRANT|REVOKE|DENY|BACKUP|RESTORE)\b/i;

/** 五级优先级双窗口差异诊断器 */
export function diagnoseWindowPair(windowA, windowB) {
  const diffs = [];
  if ((windowA.tool || 'SSMS') !== (windowB.tool || 'SSMS')) {
    diffs.push(`工具环境不同：${windowA.tool} vs ${windowB.tool}`);
    return {
      code: 'SANDBOX_VS_REAL_ENGINE_CONFUSION',
      summary: '一端在浏览器离线沙盒内存副本操作，另一端在机房 SSMS 查询 SQL Server 实例，两者数据彻底隔离。',
      diffs,
    };
  }
  if (String(windowA.serverInstance || '').toUpperCase() !== String(windowB.serverInstance || '').toUpperCase()) {
    diffs.push(`实例名不同：${windowA.serverInstance} vs ${windowB.serverInstance}`);
    return {
      code: 'DIFFERENT_INSTANCE',
      summary: '即便数据库同名，分属不同 SQL Server 实例即完全独立，刷新当前实例无法看到另一实例的对象。',
      diffs,
    };
  }
  const aIsSys = SYSTEM_DBS.has(String(windowA.currentDatabase || '').toLowerCase());
  const bIsSys = SYSTEM_DBS.has(String(windowB.currentDatabase || '').toLowerCase());
  if (aIsSys || bIsSys) {
    diffs.push(`检测到系统数据库落点：A=${windowA.currentDatabase}, B=${windowB.currentDatabase}`);
    return {
      code: 'SYSTEM_DATABASE_POLLUTION',
      summary: '至少一个窗口停留在系统数据库（master/model/msdb/tempdb），严禁在系统库建业务表，请先切回用户练习库。',
      diffs,
    };
  }
  if (String(windowA.currentDatabase || '').toLowerCase() !== String(windowB.currentDatabase || '').toLowerCase()) {
    diffs.push(`目标库名不同：${windowA.currentDatabase} vs ${windowB.currentDatabase}`);
    return {
      code: 'DIFFERENT_DATABASE',
      summary: '同一实例下的两个不同用户数据库彼此隔离，请执行 USE 切换到约定的练习库。',
      diffs,
    };
  }
  if (String(windowA.defaultSchema || 'dbo').toLowerCase() !== String(windowB.defaultSchema || 'dbo').toLowerCase()) {
    diffs.push(`默认架构不同：${windowA.defaultSchema} vs ${windowB.defaultSchema}`);
    return {
      code: 'SCHEMA_MISMATCH',
      summary: '同实例同库下架构不一致，请通过 sys.tables 关联 sys.schemas 查清两段式对象名（如 staging.Product_Draft）。',
      diffs,
    };
  }
  return {
    code: 'ALIGNED_OK',
    summary: '工具、实例、用户库与默认架构四项完全对齐，两端可见相同对象。',
    diffs,
  };
}

export function createLessonLabLogic(context = {}) {
  const cfg = context.manifest?.lab?.config || {};
  const instances = deepClone(cfg.instances || {});
  const diagnosticCases = deepClone(cfg.diagnosticCases || []);

  function getDbNode(instanceName, dbName) {
    const inst = instances[instanceName];
    if (!inst) return { inst: null, db: null };
    const dbKey = Object.keys(inst.databases || {}).find((k) => k.toLowerCase() === String(dbName || '').toLowerCase());
    return { inst, db: dbKey ? inst.databases[dbKey] : null, resolvedDbName: dbKey || dbName };
  }

  return {
    getInitialState() {
      return {
        currentContext: {
          tool: 'SSMS',
          instance: 'LAB-HOST\\XN_DEV_01',
          database: 'master', // 模拟新建查询默认停在 master，便于直接复现连错库错误
          schema: 'dbo',
          authMode: 'Windows Authentication',
          loginMasked: 'LAB-HOST\\intern_a',
          spid: 55,
        },
        connectionChecked: false,
        objectsLocated: false,
        wrongContextTriggered: false,
        contextFixed: false,
        diagnosedCaseIds: [],
        inspectionReportSubmitted: false,
      };
    },

    compute(action, input = {}, state = {}) {
      const nextState = deepClone({ ...this.getInitialState(), ...state });
      const ctx = nextState.currentContext;

      // 0. 对接公共插件 db.instance-diag（mountInstanceDiagWidget）真实诊断回调
      if (action === 'plugin_compute' || action === 'evaluate_plugin_result') {
        const rawObj = input?.pluginResult || input?.result || input;
        const pluginRes = rawObj?.pluginResult || rawObj?.result || rawObj;
        if (!pluginRes || typeof pluginRes !== 'object') {
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {},
            errors: [{ code: 'INVALID_PLUGIN_RESULT', message: '未收到有效的实例与上下文诊断结果。', hint: '请在实例与对象诊断器中核对实例与当前库上下文。' }],
            evidencePatch: {},
            businessMessage: '未收到有效诊断结果。',
            chatTriggerEvent: null,
          };
        }

        const issues = Array.isArray(pluginRes.issues) ? pluginRes.issues : [];
        const blocking = issues.filter((i) => i.severity !== 'INFO');
        if (pluginRes.instanceName) ctx.instance = pluginRes.instanceName;
        if (pluginRes.currentDb) ctx.database = pluginRes.currentDb;
        nextState.connectionChecked = true;

        // 反例：处于错误上下文（如 master 写操作 / 保护库写入 / 库不存在 / 服务未启动）-> 严禁写入通过证据
        if (!pluginRes.ok || blocking.length > 0) {
          nextState.wrongContextTriggered = true;
          const code = blocking[0]?.code || 'INVALID_OBJECT_NAME_WRONG_DB';
          nextState.lastPluginErrorCode = code;
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {
              instanceName: pluginRes.instanceName,
              currentDb: pluginRes.currentDb,
              queryAction: pluginRes.queryAction,
              issues,
            },
            errors: blocking.map((b) => ({ code: b.code, message: b.message, hint: b.fix || '请切换到独立用户练习库并选择只读查询。' })),
            evidencePatch: {},
            businessMessage: `已复现错误上下文拦截（${code}）：${blocking[0]?.message || pluginRes.summary}`,
            chatTriggerEvent: 'e08:wrong-db-reproduced',
          };
        }

        // 正例：连通且切回非系统/非保护用户练习库 -> 写入核心诊断与切库修复证据
        const dbLower = String(pluginRes.currentDb || '').toLowerCase();
        const isSafeUserDb = Boolean(pluginRes.currentDb) && !SYSTEM_DBS.has(dbLower) && !dbLower.startsWith('xiangnong_lab') && dbLower !== 'xn24_01';
        if (pluginRes.ok && pluginRes.connected && isSafeUserDb) {
          nextState.objectsLocated = true;
          const evidencePatch = {
            e08_core_diag: {
              instance: pluginRes.instanceName,
              database: pluginRes.currentDb,
              queryAction: pluginRes.queryAction,
              verificationNotice: '适用真实 SQL，隔离实库待验证',
            },
          };
          let chatTriggerEvent = null;
          if (nextState.wrongContextTriggered) {
            nextState.contextFixed = true;
            evidencePatch.e08_context_error_fix = {
              triggeredError: nextState.lastPluginErrorCode || 'WRONG_CONTEXT_SYSTEM_DB',
              fixedInstance: pluginRes.instanceName,
              fixedDatabase: pluginRes.currentDb,
              queryAction: pluginRes.queryAction,
              verified: true,
            };
            chatTriggerEvent = 'e08:context-fixed';
          }
          return {
            ok: true,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {
              instanceName: pluginRes.instanceName,
              currentDb: pluginRes.currentDb,
              queryAction: pluginRes.queryAction,
              realSqlStatusLabel: '适用真实 SQL，隔离实库待验证',
            },
            errors: [],
            evidencePatch,
            businessMessage: `环境上下文诊断通过：${pluginRes.instanceName} / ${pluginRes.currentDb}（适用真实 SQL，隔离实库待验证）。`,
            chatTriggerEvent,
          };
        }

        return {
          ok: true,
          executionCategory: 'teaching-simulation',
          executionLabel: '教学模拟',
          nextState,
          outputs: pluginRes,
          errors: [],
          evidencePatch: {},
          businessMessage: pluginRes.summary || '上下文诊断已更新，请切换到用户练习库完成对象核验。',
          chatTriggerEvent: null,
        };
      }

      // 1. 切换连接上下文（实例 / 数据库 / 架构）
      if (action === 'connect_context') {
        const targetInstance = input.instance || ctx.instance;
        const targetDb = input.database || ctx.database;
        const targetSchema = input.schema || ctx.schema;

        if (!instances[targetInstance]) {
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {},
            errors: [
              {
                code: 'INSTANCE_NOT_FOUND',
                message: `无法连接到 SQL Server 实例：${targetInstance}（可用模拟实例：${Object.keys(instances).join(', ')}）。`,
                hint: '请打开 SQL Server 配置管理器核查实例名、数据库引擎服务、SQL Server Browser 与 TCP/IP 协议状态。',
              },
            ],
            evidencePatch: {},
            businessMessage: `实例连接失败：找不到 ${targetInstance}。`,
            chatTriggerEvent: null,
          };
        }

        const { db, resolvedDbName } = getDbNode(targetInstance, targetDb);
        if (!db) {
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {},
            errors: [
              {
                code: 'DATABASE_NOT_FOUND',
                message: `实例 ${targetInstance} 中不存在数据库：${targetDb}。`,
                hint: '请先执行 SELECT name FROM sys.databases; 核对当前实例下的真实数据库列表。',
              },
            ],
            evidencePatch: {},
            businessMessage: `切库失败：${targetInstance} 下无数据库 ${targetDb}。`,
            chatTriggerEvent: null,
          };
        }

        ctx.instance = targetInstance;
        ctx.database = resolvedDbName;
        ctx.schema = targetSchema;
        if (input.authMode) ctx.authMode = input.authMode;
        nextState.connectionChecked = true;

        const isSysDb = SYSTEM_DBS.has(resolvedDbName.toLowerCase());
        return {
          ok: true,
          executionCategory: 'teaching-simulation',
          executionLabel: '教学模拟',
          nextState,
          outputs: {
            currentContext: deepClone(ctx),
            edition: instances[targetInstance].edition,
            services: instances[targetInstance].services,
            isSystemDatabase: isSysDb,
            warning: isSysDb ? `当前窗口位于系统数据库 ${resolvedDbName}，严禁在此建业务表！` : null,
          },
          errors: [],
          evidencePatch: {},
          businessMessage: `已连接至 ${ctx.instance} / ${ctx.database}（默认架构 ${ctx.schema}）${isSysDb ? ' [系统库警告]' : ''}。`,
          chatTriggerEvent: null,
        };
      }

      // 2. 对象资源管理器定位（识别实例、库、架构、表、视图）
      if (action === 'inspect_objects') {
        const instName = input.instance || ctx.instance;
        const dbName = input.database || ctx.database;
        const { inst, db, resolvedDbName } = getDbNode(instName, dbName);
        if (!inst || !db) {
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {},
            errors: [{ code: 'CONTEXT_INVALID', message: `无法定位对象：${instName} / ${dbName} 不存在。`, hint: '请先选择有效实例与数据库。' }],
            evidencePatch: {},
            businessMessage: '对象定位失败，请核对实例与库名。',
            chatTriggerEvent: null,
          };
        }

        const schemas = [];
        const tables = [];
        const views = [];
        for (const [sName, sObj] of Object.entries(db.schemas || {})) {
          schemas.push(sName);
          for (const tName of Object.keys(sObj.tables || {})) {
            tables.push({ schema: sName, name: tName, twoPartName: `${sName}.${tName}`, rowCount: sObj.tables[tName].length });
          }
          for (const vName of Object.keys(sObj.views || {})) {
            views.push({ schema: sName, name: vName, twoPartName: `${sName}.${vName}`, rowCount: sObj.views[vName].length });
          }
        }

        nextState.connectionChecked = true;
        if (tables.length > 0 || views.length > 0) {
          nextState.objectsLocated = true;
        }

        const evidencePatch = {};
        if (nextState.connectionChecked && nextState.objectsLocated) {
          evidencePatch.e08_core_diag = {
            instance: instName,
            database: resolvedDbName,
            schemas,
            tables: tables.map((t) => t.twoPartName),
            views: views.map((v) => v.twoPartName),
            verificationNotice: '适用真实 SQL，隔离实库待验证',
          };
        }

        return {
          ok: true,
          executionCategory: 'teaching-simulation',
          executionLabel: '教学模拟',
          nextState,
          outputs: {
            instance: instName,
            edition: inst.edition,
            database: resolvedDbName,
            databaseCategory: db.category,
            allDatabases: Object.keys(inst.databases),
            schemas,
            tables,
            views,
          },
          errors: [],
          evidencePatch,
          businessMessage: `对象定位完成（${instName} / ${resolvedDbName}）：架构 ${schemas.length} 个，表 ${tables.length} 张，视图 ${views.length} 个。`,
          chatTriggerEvent: null,
        };
      }

      // 3. 受控只读查询执行（支持 USE 切库、元数据查询、表/视图只读查询、复现 master 对象名无效错误）
      if (action === 'run_readonly_query') {
        const rawSql = String(input.sql || '').trim();
        if (!rawSql) {
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {},
            errors: [{ code: 'EMPTY_SQL', message: '查询语句不能为空。', hint: '请运行只读环境核对查询或 SELECT * FROM dbo.Product;' }],
            evidencePatch: {},
            businessMessage: '请输入只读诊断查询语句。',
            chatTriggerEvent: null,
          };
        }

        // 拦截写操作（E08 为纯只读环境诊断课）
        if (WRITE_SQL_RE.test(rawSql)) {
          const isSys = SYSTEM_DBS.has(ctx.database.toLowerCase());
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: { currentDatabase: ctx.database },
            errors: [
              {
                code: isSys ? 'SYSTEM_DATABASE_POLLUTION' : 'READONLY_LESSON_BLOCKED',
                message: isSys
                  ? `严禁在系统数据库 ${ctx.database} 中执行建表/写操作！`
                  : 'E08 仅允许执行只读环境诊断查询（SELECT / USE），写操作将在 E09 建库建表课中受控演练。',
                hint: '请先执行只读核对语句：SELECT @@SERVERNAME, DB_NAME(), SUSER_SNAME(), SCHEMA_NAME();',
              },
            ],
            evidencePatch: {},
            businessMessage: isSys ? `已拦截向系统库 ${ctx.database} 的写操作！` : 'E08 为只读诊断课，已拦截写操作。',
            chatTriggerEvent: null,
          };
        }

        // 支持 USE <DatabaseName> 切库指令（支持 USE xxx; SELECT ... 组合）
        let remainingSql = rawSql;
        const useMatch = remainingSql.match(/^\s*USE\s+\[?([A-Za-z0-9_]+)\]?\s*;?\s*/i);
        if (useMatch) {
          const targetDb = useMatch[1];
          const switchRes = this.compute('connect_context', { instance: ctx.instance, database: targetDb }, nextState);
          if (!switchRes.ok) return switchRes;
          Object.assign(nextState, switchRes.nextState);
          remainingSql = remainingSql.slice(useMatch[0].length).trim();
          if (!remainingSql) {
            return {
              ...switchRes,
              outputs: { ...switchRes.outputs, switchedByUse: true },
              businessMessage: `已通过 USE 切换数据库上下文至 ${nextState.currentContext.database}。`,
            };
          }
        }

        const activeCtx = nextState.currentContext;
        const { inst, db } = getDbNode(activeCtx.instance, activeCtx.database);

        // 3a. 四项身份元数据查询
        if (/@@SERVERNAME|DB_NAME\s*\(\)|SUSER_SNAME\s*\(\)|SCHEMA_NAME\s*\(\)/i.test(remainingSql)) {
          nextState.connectionChecked = true;
          const row = {
            ServerAndInstance: activeCtx.instance,
            SqlServerEdition: inst.edition,
            CurrentDatabase: activeCtx.database,
            LoginName: activeCtx.loginMasked,
            DefaultSchema: activeCtx.schema,
            SessionId: activeCtx.spid,
          };
          return {
            ok: true,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {
              columns: Object.keys(row),
              rows: [row],
              rowCount: 1,
              isSystemDatabase: SYSTEM_DBS.has(activeCtx.database.toLowerCase()),
            },
            errors: [],
            evidencePatch: {},
            businessMessage: `四项身份核对完成：实例=${row.ServerAndInstance}，当前库=${row.CurrentDatabase}，默认架构=${row.DefaultSchema}。`,
            chatTriggerEvent: null,
          };
        }

        // 3b. sys.databases 目录查询
        if (/FROM\s+sys\.databases/i.test(remainingSql)) {
          nextState.connectionChecked = true;
          const rows = Object.entries(inst.databases).map(([name, info], idx) => ({
            database_id: idx + 1,
            DatabaseName: name,
            DatabaseCategory: info.category === 'system' ? '系统数据库（严禁建业务表）' : '用户数据库',
            StateDesc: 'ONLINE',
          }));
          return {
            ok: true,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: { columns: ['database_id', 'DatabaseName', 'DatabaseCategory', 'StateDesc'], rows, rowCount: rows.length },
            errors: [],
            evidencePatch: {},
            businessMessage: `已在实例 ${activeCtx.instance} 查出 ${rows.length} 个数据库（含四大系统库）。`,
            chatTriggerEvent: null,
          };
        }

        // 3c. sys.tables / sys.views 对象目录查询
        if (/FROM\s+sys\.(tables|views)/i.test(remainingSql)) {
          const isViews = /sys\.views/i.test(remainingSql);
          const rows = [];
          for (const [sName, sObj] of Object.entries(db.schemas || {})) {
            const bag = isViews ? sObj.views : sObj.tables;
            for (const oName of Object.keys(bag || {})) {
              rows.push({ SchemaName: sName, ObjectName: oName, TwoPartName: `${sName}.${oName}`, ObjectType: isViews ? 'VIEW' : 'USER_TABLE' });
            }
          }
          if (rows.length > 0) nextState.objectsLocated = true;
          return {
            ok: true,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: { columns: ['SchemaName', 'ObjectName', 'TwoPartName', 'ObjectType'], rows, rowCount: rows.length },
            errors: [],
            evidencePatch: {},
            businessMessage: `当前库 ${activeCtx.database} 中找到 ${rows.length} 个${isViews ? '视图' : '用户表'}对象。`,
            chatTriggerEvent: null,
          };
        }

        // 3d. 只读表/视图查询：SELECT ... FROM [schema.]object
        const fromMatch = remainingSql.match(/FROM\s+(?:\[?([A-Za-z0-9_]+)\]?\.)?\[?([A-Za-z0-9_]+)\]?/i);
        if (fromMatch) {
          const schemaName = fromMatch[1] || activeCtx.schema || 'dbo';
          const objName = fromMatch[2];
          const sObj = db.schemas?.[schemaName];
          const rows = sObj?.tables?.[objName] || sObj?.views?.[objName];

          if (!rows) {
            const isWrongSysDb = SYSTEM_DBS.has(activeCtx.database.toLowerCase());
            const isWrongInstance = activeCtx.instance !== 'LAB-HOST\\XN_DEV_01';
            nextState.wrongContextTriggered = true;
            const code = isWrongSysDb || isWrongInstance ? 'INVALID_OBJECT_NAME_WRONG_DB' : 'INVALID_OBJECT_NAME_SCHEMA';
            return {
              ok: false,
              executionCategory: 'teaching-simulation',
              executionLabel: '教学模拟',
              nextState,
              outputs: {
                currentInstance: activeCtx.instance,
                currentDatabase: activeCtx.database,
                attemptedObject: `${schemaName}.${objName}`,
              },
              errors: [
                {
                  code,
                  message: `Msg 208, Level 16: 对象名 '${schemaName}.${objName}' 无效（当前上下文：实例 ${activeCtx.instance} / 数据库 ${activeCtx.database}）。`,
                  hint: isWrongSysDb
                    ? `当前窗口误停在系统库 ${activeCtx.database}！请执行 USE XiangNong_Try; 或切换到用户练习库 XiangNong_Try 后重试。`
                    : isWrongInstance
                      ? `当前连接到 ${activeCtx.instance}，该实例的 ${activeCtx.database} 为空；请切换到实例 LAB-HOST\\XN_DEV_01。`
                      : `当前库 ${activeCtx.database} 的 ${schemaName} 架构下无此对象，请用 sys.tables 关联 sys.schemas 核对两段式对象名。`,
                },
              ],
              evidencePatch: {},
              businessMessage: `复现错误上下文报错（${code}）：在 ${activeCtx.instance} / ${activeCtx.database} 中找不到 ${schemaName}.${objName}。`,
              chatTriggerEvent: 'e08:wrong-db-reproduced',
            };
          }

          nextState.objectsLocated = true;
          const evidencePatch = {};
          let chatTriggerEvent = null;

          if (nextState.connectionChecked) {
            evidencePatch.e08_core_diag = {
              instance: activeCtx.instance,
              database: activeCtx.database,
              queriedObject: `${schemaName}.${objName}`,
              rowCount: rows.length,
              verificationNotice: '适用真实 SQL，隔离实库待验证',
            };
          }
          if (nextState.wrongContextTriggered && activeCtx.database === 'XiangNong_Try' && activeCtx.instance === 'LAB-HOST\\XN_DEV_01') {
            nextState.contextFixed = true;
            evidencePatch.e08_context_error_fix = {
              triggeredError: 'INVALID_OBJECT_NAME_WRONG_DB',
              fixedInstance: activeCtx.instance,
              fixedDatabase: activeCtx.database,
              queriedObject: `${schemaName}.${objName}`,
              rowCount: rows.length,
              verified: true,
            };
            chatTriggerEvent = 'e08:context-fixed';
          }

          return {
            ok: true,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {
              columns: rows.length > 0 ? Object.keys(rows[0]) : [],
              rows: deepClone(rows),
              rowCount: rows.length,
              currentInstance: activeCtx.instance,
              currentDatabase: activeCtx.database,
              queriedObject: `${schemaName}.${objName}`,
            },
            errors: [],
            evidencePatch,
            businessMessage: `只读查询成功（${activeCtx.instance} / ${activeCtx.database}）：${schemaName}.${objName} 返回 ${rows.length} 行。`,
            chatTriggerEvent,
          };
        }

        return {
          ok: false,
          executionCategory: 'teaching-simulation',
          executionLabel: '教学模拟',
          nextState,
          outputs: {},
          errors: [{ code: 'UNSUPPORTED_SIM_SQL', message: '教学模拟只读查询台未识别该语句，请使用四项元数据查询、USE 切库或 SELECT * FROM dbo.Product;。', hint: '示例：SELECT @@SERVERNAME, DB_NAME(); 或 USE XiangNong_Try; SELECT * FROM dbo.Product;' }],
          evidencePatch: {},
          businessMessage: '未识别该查询语句，请使用受支持的只读诊断语句。',
          chatTriggerEvent: null,
        };
      }

      // 4. 双窗口快照诊断（支持预设案例或自定义双窗口输入）
      if (action === 'diagnose_pair') {
        let winA = input.windowA;
        let winB = input.windowB;
        let caseId = input.caseId || 'CUSTOM_PAIR';

        if (input.caseId && (!winA || !winB)) {
          const found = diagnosticCases.find((c) => c.caseId === input.caseId);
          if (!found) {
            return {
              ok: false,
              executionCategory: 'teaching-simulation',
              executionLabel: '教学模拟',
              nextState,
              outputs: {},
              errors: [{ code: 'CASE_NOT_FOUND', message: `未找到诊断案例：${input.caseId}`, hint: '请传入有效 caseId 或自定义 windowA/windowB。' }],
              evidencePatch: {},
              businessMessage: '诊断案例不存在。',
              chatTriggerEvent: null,
            };
          }
          winA = found.windowA;
          winB = found.windowB;
          caseId = found.caseId;
        }

        const result = diagnoseWindowPair(winA, winB);
        if (!nextState.diagnosedCaseIds.includes(caseId)) {
          nextState.diagnosedCaseIds.push(caseId);
        }
        return {
          ok: true,
          executionCategory: 'teaching-simulation',
          executionLabel: '教学模拟',
          nextState,
          outputs: {
            caseId,
            rootCauseCode: result.code,
            summary: result.summary,
            diffs: result.diffs,
          },
          errors: [],
          evidencePatch: {},
          businessMessage: `双窗口诊断完成（${caseId}）：归因码 ${result.code} — ${result.summary}`,
          chatTriggerEvent: null,
        };
      }

      // 5. 交付脱敏环境巡检单
      if (action === 'submit_inspection_report') {
        if (!nextState.connectionChecked || !nextState.objectsLocated || !nextState.contextFixed) {
          return {
            ok: false,
            executionCategory: 'teaching-simulation',
            executionLabel: '教学模拟',
            nextState,
            outputs: {},
            errors: [
              {
                code: 'REPORT_INCOMPLETE',
                message: '尚不能交付环境巡检单：请先完成连接检查、对象定位，以及 master 错误上下文复现与切回正确库修正。',
                hint: '在 master 中运行 SELECT * FROM dbo.Product; 复现报错后，执行 USE XiangNong_Try; 并重查成功。',
              },
            ],
            evidencePatch: {},
            businessMessage: '请完成全部诊断与切库修正步骤后再交付巡检单。',
            chatTriggerEvent: null,
          };
        }
        nextState.inspectionReportSubmitted = true;
        return {
          ok: true,
          executionCategory: 'teaching-simulation',
          executionLabel: '教学模拟',
          nextState,
          outputs: {
            submitted: true,
            sanitizedContext: {
              instance: nextState.currentContext.instance,
              database: nextState.currentContext.database,
              schema: nextState.currentContext.schema,
              loginMasked: nextState.currentContext.loginMasked,
            },
            realSqlStatusLabel: '适用真实 SQL，隔离实库待验证',
            diagnosedCaseCount: nextState.diagnosedCaseIds.length,
          },
          errors: [],
          evidencePatch: {
            e08_deliverable_report: {
              submitted: true,
              realSqlStatusLabel: '适用真实 SQL，隔离实库待验证',
              sanitized: true,
            },
          },
          businessMessage: 'E08 脱敏环境巡检单已通过核验并交付苏瑾（适用真实 SQL，隔离实库待验证）！',
          chatTriggerEvent: null,
        };
      }

      return {
        ok: false,
        executionCategory: 'teaching-simulation',
        executionLabel: '教学模拟',
        nextState,
        outputs: {},
        errors: [{ code: 'UNKNOWN_ACTION', message: `未知动作：${action}`, hint: '支持 connect_context / inspect_objects / run_readonly_query / diagnose_pair / submit_inspection_report。' }],
        evidencePatch: {},
        businessMessage: `不支持的动作：${action}`,
        chatTriggerEvent: null,
      };
    },

    evaluatePluginResult(toolId, action, pluginResult, state = {}) {
      return this.compute('plugin_compute', { toolId, action, result: pluginResult }, state);
    },

    getJumpInLabState(actId, currentState = {}) {
      const base = deepClone({ ...this.getInitialState(), ...currentState });
      if (actId === 'act-3') {
        base.connectionChecked = true;
        base.wrongContextTriggered = true;
      } else if (actId === 'act-4') {
        base.currentContext.instance = 'LAB-HOST\\XN_DEV_01';
        base.currentContext.database = 'XiangNong_Try';
        base.connectionChecked = true;
        base.objectsLocated = true;
        base.wrongContextTriggered = true;
        base.contextFixed = true;
      }
      return base;
    },

    validateEvidence(stepId, state = {}, evidence = {}) {
      if (stepId === 'e08_core_diag' || stepId === 'coreAction') {
        const ok = Boolean((state.connectionChecked && state.objectsLocated) || evidence.e08_core_diag);
        return { passed: ok, reason: ok ? '已完成连接与对象定位' : '尚未完成对象定位' };
      }
      if (stepId === 'e08_context_error_fix' || stepId === 'reproducibleErrorAndFix') {
        const ok = Boolean(state.contextFixed || evidence.e08_context_error_fix);
        return { passed: ok, reason: ok ? '已复现并修正错误上下文' : '尚未完成切库修正' };
      }
      if (stepId === 'prediction') {
        const ok = Boolean(evidence.e08_prediction);
        return { passed: ok, reason: ok ? '已完成初始预测' : '尚未完成初始预测' };
      }
      if (stepId === 'businessImpact') {
        const ok = Boolean(evidence.e08_business_impact);
        return { passed: ok, reason: ok ? '已完成业务影响解释' : '尚未填写业务影响解释' };
      }
      if (stepId === 'deliverable') {
        const ok = Boolean(evidence.e08_deliverable_report);
        return { passed: ok, reason: ok ? '已完成交接交付' : '尚未提交交接' };
      }
      return { passed: Boolean(evidence[stepId]), reason: evidence[stepId] ? '证据已就绪' : '缺少步骤证据' };
    },

    destroy() {},
  };
}

export default createLessonLabLogic;
