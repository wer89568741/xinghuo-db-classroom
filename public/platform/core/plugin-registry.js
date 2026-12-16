/**
 * AG11 全平台专业插件注册表（原生 ESM，零学科硬编码）
 * 任意学科课程通过注册插件（环境适配器、运行器类型、能力声明）接入公共平台，无需修改公共源码。
 */

export function createPluginRegistry() {
  /** @type {Map<string, object>} */
  const plugins = new Map();

  function registerPlugin(plugin) {
    if (!plugin || typeof plugin.id !== 'string' || !plugin.id.trim()) {
      throw new Error('[plugin-registry] plugin.id is required');
    }
    const normalized = {
      id: plugin.id.trim(),
      name: plugin.name || plugin.id,
      version: plugin.version || '1.0.0',
      category: plugin.category || 'general',
      runtimeKind: plugin.runtimeKind || 'unified-story',
      devSample: Boolean(plugin.devSample),
      envAdapter: plugin.envAdapter || null,
      capabilities: {
        hasInteractiveLab: Boolean(plugin.capabilities?.hasInteractiveLab),
        hasHeroSwitch: Boolean(plugin.capabilities?.hasHeroSwitch),
        hasRehearsal: plugin.capabilities?.hasRehearsal !== false,
        hasStudentIsolation: plugin.capabilities?.hasStudentIsolation !== false,
      },
      meta: plugin.meta || {},
    };
    plugins.set(normalized.id, normalized);
    return normalized;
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
    getPlugin,
    hasPlugin,
    listPlugins,
    getEnvAdapter,
  };
}

export const pluginRegistry = createPluginRegistry();
export default pluginRegistry;
