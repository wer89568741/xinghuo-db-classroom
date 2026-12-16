/**
 * AG11 全平台课程注册表（原生 ESM，零学科硬编码）
 * 负责加载与管理开放课程、规划中未来课程与开发验收样例课程。
 */

import { pluginRegistry as defaultPluginRegistry } from './plugin-registry.js';

export function createCourseRegistry({ pluginRegistry = defaultPluginRegistry } = {}) {
  /** @type {Map<string, object>} */
  const courses = new Map();
  let lastPayload = null;

  function registerCourse(courseDef) {
    if (!courseDef || typeof courseDef.id !== 'string' || !courseDef.id.trim()) {
      throw new Error('[course-registry] courseDef.id is required');
    }
    const normalized = {
      id: courseDef.id.trim(),
      pluginId: courseDef.pluginId || courseDef.id.trim(),
      title: courseDef.title || courseDef.id,
      subtitle: courseDef.subtitle || '',
      companyWorld: courseDef.companyWorld || '',
      status: courseDef.status || 'open', // open | planned | dev-sample
      planned: Boolean(courseDef.planned || courseDef.status === 'planned'),
      devSample: Boolean(courseDef.devSample || courseDef.status === 'dev-sample'),
      recommendedEpisodeId: courseDef.recommendedEpisodeId || null,
      heroImage: courseDef.heroImage || null,
      episodeCount: Number.isFinite(courseDef.episodeCount)
        ? courseDef.episodeCount
        : Array.isArray(courseDef.episodes)
          ? courseDef.episodes.length
          : 0,
      episodes: Array.isArray(courseDef.episodes) ? courseDef.episodes : [],
      stages: Array.isArray(courseDef.stages) ? courseDef.stages : [],
      meta: courseDef.meta || {},
    };
    courses.set(normalized.id, normalized);
    return normalized;
  }

  function getCourse(courseId) {
    return courses.get(courseId) || null;
  }

  function getEpisode(courseId, epId) {
    const course = getCourse(courseId);
    if (!course) return null;
    return course.episodes.find((ep) => ep.id === epId) || null;
  }

  function listCourses({ includePlanned = true, includeDevSamples = false } = {}) {
    return Array.from(courses.values()).filter((c) => {
      if (c.devSample && !includeDevSamples) return false;
      if (c.planned && !includePlanned) return false;
      return true;
    });
  }

  async function loadFromServer({ apiBase = '/api/platform/courses', includeDevSamples = false, fetchImpl = typeof fetch !== 'undefined' ? fetch : null } = {}) {
    if (!fetchImpl) {
      throw new Error('[course-registry] fetch is not available');
    }
    const url = includeDevSamples ? `${apiBase}?includeDevSamples=1` : apiBase;
    const res = await fetchImpl(url, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`[course-registry] failed to load courses: HTTP ${res.status}`);
    }
    const data = await res.json();
    lastPayload = data;
    courses.clear();
    const list = [
      ...(Array.isArray(data.courses) ? data.courses : []),
      ...(Array.isArray(data.plannedCourses) ? data.plannedCourses : []),
      ...(Array.isArray(data.devSamples) ? data.devSamples : []),
    ];
    for (const item of list) {
      registerCourse(item);
    }
    return data;
  }

  function getPluginForCourse(courseId) {
    const course = getCourse(courseId);
    if (!course) return null;
    return pluginRegistry.getPlugin(course.pluginId);
  }

  return {
    registerCourse,
    getCourse,
    getEpisode,
    listCourses,
    loadFromServer,
    getPluginForCourse,
    getLastPayload: () => lastPayload,
  };
}

export const courseRegistry = createCourseRegistry();
export default courseRegistry;
