/**
 * AG11 全平台专业插件注册表（原生 ESM，零学科硬编码）
 * 任意学科课程通过注册插件（环境适配器、运行器类型、能力声明）接入公共平台，无需修改公共源码。
 */

export function createPluginRegistry() {
  /** @type {Map<string, object>} */
  const plugins = new Map();
  /** @type {Map<string, object>} */
  const tools = new Map();
  /** @type {Map<string, Function>} */
  const pluginLoaders = new Map();

  function registerPlugin(plugin) {
    if (!plugin || typeof plugin.id !== 'string' || !plugin.id.trim()) {
      throw new Error('[plugin-registry] plugin.id is required');
    }
    const normalized = {
      id: plugin.id.trim(),
      name: plugin.name || plugin.id,
      version: plugin.version || '1.0.0',
      category: plugin.category || 'general',
      runtimeKind: plugin.runtimeKind || 'unified-classroom',
      devSample: Boolean(plugin.devSample),
      envAdapter: plugin.envAdapter || null,
      mountTool: typeof plugin.mountTool === 'function' ? plugin.mountTool : null,
      createSandbox: typeof plugin.createSandbox === 'function' ? plugin.createSandbox : null,
      capabilities: {
        hasInteractiveLab: Boolean(plugin.capabilities?.hasInteractiveLab),
        hasHeroSwitch: Boolean(plugin.capabilities?.hasHeroSwitch),
        hasRehearsal: plugin.capabilities?.hasRehearsal !== false,
        hasStudentIsolation: plugin.capabilities?.hasStudentIsolation !== false,
      },
      meta: plugin.meta || {},
    };
    plugins.set(normalized.id, normalized);

    if (Array.isArray(plugin.tools)) {
      for (const t of plugin.tools) {
        if (t?.id) registerTool(normalized.id, t);
      }
    } else if (plugin.tools && typeof plugin.tools === 'object') {
      for (const [id, t] of Object.entries(plugin.tools)) {
        registerTool(normalized.id, { id, ...t });
      }
    }

    return normalized;
  }

  function registerTool(pluginId, toolSpec) {
    if (!toolSpec || typeof toolSpec.id !== 'string' || !toolSpec.id.trim()) {
      throw new Error('[plugin-registry] toolSpec.id is required');
    }
    const entry = {
      ...toolSpec,
      id: toolSpec.id.trim(),
      pluginId: String(pluginId || toolSpec.pluginId || 'general'),
      title: toolSpec.title || toolSpec.id,
      executionCategory: toolSpec.executionCategory || 'sandbox-compute',
    };
    tools.set(entry.id, entry);
    return entry;
  }

  function registerPluginLoader(pluginId, loaderFn) {
    if (pluginId && typeof loaderFn === 'function') {
      pluginLoaders.set(String(pluginId), loaderFn);
    }
  }

  async function ensurePluginLoaded(pluginId) {
    if (plugins.has(pluginId)) return plugins.get(pluginId);
    const loader = pluginLoaders.get(pluginId);
    if (!loader) return null;
    const loaded = await loader();
    if (loaded?.id) return registerPlugin(loaded);
    return plugins.get(pluginId) || null;
  }

  function getTool(toolId) {
    return tools.get(toolId) || null;
  }

  function listTools(pluginId = null) {
    const all = Array.from(tools.values());
    return pluginId ? all.filter((t) => t.pluginId === pluginId) : all;
  }

  function getPlugin(id) {
    return plugins.get(id) || null;
  }

  function hasPlugin(id) {
    return plugins.has(id);
  }

  function listPlugins({ includeDevSamples = false } = {}) {
    return Array.from(plugins.values()).filter((p) => includeDevSamples || !p.devSample);
  }

  function getEnvAdapter(pluginId) {
    return plugins.get(pluginId)?.envAdapter || null;
  }

  return {
    registerPlugin,
    registerTool,
    registerPluginLoader,
    ensurePluginLoaded,
    getTool,
    listTools,
    getPlugin,
    hasPlugin,
    listPlugins,
    getEnvAdapter,
  };
}

export const pluginRegistry = createPluginRegistry();
export default pluginRegistry;
