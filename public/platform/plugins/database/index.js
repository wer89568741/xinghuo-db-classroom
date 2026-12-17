/**
 * 星火数科数据库篇 · AG14 数据库学科插件正式入口（public/platform/plugins/database/index.js）
 * 严格对齐 LESSON_CONTRACT_V1.md（ag14.lesson.v1）§4、§5.2 #6。
 *
 * 导出约定：
 *   export const DATABASE_PLUGIN = {
 *     id: 'database',
 *     name, version, category, runtimeKind, capabilities,
 *     tools,          // 12 个标准 Tool ID 注册表（db.ssms 等）
 *     toolCatalog,    // 元信息数组
 *     createSqlSandbox,
 *     mountTool(container, toolId, ctx) -> { toolId, runAction, getState, setPaused, destroy }
 *   }
 */

import {
  DB_TOOL_IDS,
  DB_TOOL_CATALOG,
  EXECUTION_CATEGORIES,
  EXECUTION_LABELS,
  EXECUTION_BADGES,
  PROTECTED_LEGACY_DBS,
  SYSTEM_DBS,
  LESSON_LIVE_SQL_APPLICABILITY,
  describeExecutionCategory,
  withExecutionEnvelope,
  isProtectedLegacyDb,
  isSystemDb,
  isProtectedOrSystemDb,
} from './modes.mjs';

import {
  loadSqlJs,
  createSqlSandbox,
  splitTsqlBatches,
  splitSqlStatements,
  transpileTsqlToSqlite,
} from './sql-sandbox.mjs';

import { mountSsmsWorkbench } from './ssms-workbench.mjs';

import {
  mountConflictSlipsWidget,
  mountErMapperWidget,
  mountTypeBoundaryWidget,
  mountRelAlgebraWidget,
  mountRelCalculusWidget,
  mountInstanceDiagWidget,
  mountFdNormWidget,
  mountCursorStepperWidget,
  mountTsqlLabWidget,
  mountDualSessionTxWidget,
  mountBackupRestorePermWidget,
} from './lab-widgets-ui.mjs';

export * from './modes.mjs';
export * from './sql-sandbox.mjs';
export * from './compute-engines.mjs';
export { mountSsmsWorkbench } from './ssms-workbench.mjs';

const TOOL_MOUNT_MAP = Object.freeze({
  [DB_TOOL_IDS.SSMS]: mountSsmsWorkbench,
  [DB_TOOL_IDS.CONFLICT_SLIPS]: mountConflictSlipsWidget,
  [DB_TOOL_IDS.ER_MAPPER]: mountErMapperWidget,
  [DB_TOOL_IDS.TYPE_BOUNDARY]: mountTypeBoundaryWidget,
  [DB_TOOL_IDS.REL_ALGEBRA]: mountRelAlgebraWidget,
  [DB_TOOL_IDS.REL_CALCULUS]: mountRelCalculusWidget,
  [DB_TOOL_IDS.INSTANCE_DIAG]: mountInstanceDiagWidget,
  [DB_TOOL_IDS.FD_NORM]: mountFdNormWidget,
  [DB_TOOL_IDS.CURSOR_STEPPER]: mountCursorStepperWidget,
  [DB_TOOL_IDS.TSQL_LAB]: mountTsqlLabWidget,
  [DB_TOOL_IDS.DUAL_SESSION_TX]: mountDualSessionTxWidget,
  [DB_TOOL_IDS.BACKUP_RESTORE_PERM]: mountBackupRestorePermWidget,
});

const TOOLS_DESCRIPTOR_MAP = Object.freeze(
  Object.fromEntries(
    DB_TOOL_CATALOG.map((meta) => [
      meta.id,
      {
        ...meta,
        mount: TOOL_MOUNT_MAP[meta.id],
      },
    ]),
  ),
);

/**
 * 统一挂载数据库学科任意专业互动工具（兼容浏览器 DOM 与无头测试）
 * @param {HTMLElement|null} container
 * @param {string} toolId - 标准 Tool ID（见 DB_TOOL_IDS）
 * @param {object} ctx - { episodeId, heroId, runMode, config, bus, paused, sqlSandbox, onResult, executeRemoteSql }
 */
export function mountTool(container, toolId, ctx = {}) {
  const normalizedId = String(toolId || '').trim();
  const mountFn = TOOL_MOUNT_MAP[normalizedId];
  if (!mountFn) {
    throw new Error(`[database-plugin] 未注册的工具 ID："${normalizedId}"。可用工具：${Object.keys(TOOL_MOUNT_MAP).join(', ')}`);
  }
  return mountFn(container, ctx);
}

export function listRegisteredTools() {
  return DB_TOOL_CATALOG.map((item) => ({ ...item }));
}

export function getToolDescriptor(toolId) {
  return TOOLS_DESCRIPTOR_MAP[String(toolId || '').trim()] || null;
}

export const DATABASE_PLUGIN = Object.freeze({
  id: 'database',
  legacyAliases: Object.freeze(['plugin-db-principles']),
  name: '星火数科 · 数据库原理与应用学科插件',
  version: '2.0.0-ag14',
  category: 'database',
  runtimeKind: 'unified-classroom',
  devSample: false,
  capabilities: Object.freeze({
    hasInteractiveLab: true,
    hasHeroSwitch: true,
    hasRehearsal: true,
    hasStudentIsolation: true,
    hasRealSqlSandbox: true,
    supportsControlledLiveSql: true,
  }),
  toolIds: DB_TOOL_IDS,
  tools: TOOLS_DESCRIPTOR_MAP,
  toolCatalog: DB_TOOL_CATALOG,
  liveSqlApplicability: LESSON_LIVE_SQL_APPLICABILITY,
  executionCategories: EXECUTION_CATEGORIES,
  executionLabels: EXECUTION_LABELS,
  executionBadges: EXECUTION_BADGES,
  protectedLegacyDbs: PROTECTED_LEGACY_DBS,
  systemDbs: SYSTEM_DBS,
  loadSqlJs,
  createSqlSandbox,
  mountTool,
  listRegisteredTools,
  getToolDescriptor,
  describeExecutionCategory,
  withExecutionEnvelope,
  isProtectedLegacyDb,
  isSystemDb,
  isProtectedOrSystemDb,
  splitTsqlBatches,
  splitSqlStatements,
  transpileTsqlToSqlite,
});

/**
 * 将数据库学科插件注册到 @arch-core 的 pluginRegistry
 */
export function registerDatabasePlugin(registry) {
  if (!registry || typeof registry.registerPlugin !== 'function') {
    throw new Error('[database-plugin] 无效的 pluginRegistry 实例');
  }
  registry.registerPlugin(DATABASE_PLUGIN);
  // 同时注册兼容别名 plugin-db-principles（指向同一实现，确保大厅旧引用无缝衔接）
  if (!registry.hasPlugin?.('plugin-db-principles')) {
    registry.registerPlugin({
      ...DATABASE_PLUGIN,
      id: 'plugin-db-principles',
      meta: { aliasOf: 'database' },
    });
  }
  return DATABASE_PLUGIN;
}

export default DATABASE_PLUGIN;
