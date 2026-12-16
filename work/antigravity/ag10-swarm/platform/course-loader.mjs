/**
 * 星火数科统一虚拟实习平台 · 通用课程加载器与师生隔离适配层（Node.js 零外部依赖）
 *
 * 职责：
 * 1. 从磁盘扫描并加载任意遵循统一课程包约定的课次（当前试点：数据库篇 E01–E24）。
 * 2. 严格执行学生视图 vs 教师视图资料隔离（学生视图彻底剥离 teacher-guide.md、teacherOnlyFiles 与参考解）。
 * 3. 读取美术资产注册表、两页开场数据、语音状态清单与协调进度，诚实汇总实现程度，不虚构未落盘内容。
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

export const STANDARD_JSON_FILES = Object.freeze([
  'lesson',
  'objectives',
  'timeline',
  'story',
  'dialogue',
  'mail',
  'im',
  'events',
  'interactions',
  'acceptance',
]);

export const STANDARD_DOC_FILES = Object.freeze([
  { key: 'studentHandbook', filename: 'student-handbook.md', isTeacherOnly: false, label: '学生安全手册' },
  { key: 'handbook', filename: 'handbook.md', isTeacherOnly: true, label: '完整课内手册（含教师注解）' },
  { key: 'teacherGuide', filename: 'teacher-guide.md', isTeacherOnly: true, label: '教师90分钟走课指南' },
  { key: 'teachingPlan', filename: 'teaching-plan.md', isTeacherOnly: true, label: '教学设计方案' },
  { key: 'teacherRunbook', filename: 'teacher-runbook.md', isTeacherOnly: true, label: '教师控场手册' },
  { key: 'animationStoryboard', filename: 'animation-storyboard.md', isTeacherOnly: false, label: '动画分镜脚本' },
  { key: 'handoff', filename: 'HANDOFF.md', isTeacherOnly: true, label: '研发交接记录' },
]);

export async function readJsonSafe(filePath) {
  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    const text = raw.replace(/^\uFEFF/, '');
    return { ok: true, data: JSON.parse(text), size: Buffer.byteLength(raw, 'utf8') };
  } catch (err) {
    if (err && err.code === 'ENOENT') return { ok: false, missing: true };
    return { ok: false, missing: false, error: err?.message || String(err) };
  }
}

export async function readTextSafe(filePath) {
  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    return { ok: true, text: raw.replace(/^\uFEFF/, ''), size: Buffer.byteLength(raw, 'utf8') };
  } catch (err) {
    if (err && err.code === 'ENOENT') return { ok: false, missing: true };
    return { ok: false, missing: false, error: err?.message || String(err) };
  }
}

export async function listDirFiles(dirPath, baseForRel) {
  try {
    const entries = await fsp.readdir(dirPath, { withFileTypes: true });
    const out = [];
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      const rel = path.relative(baseForRel, full).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        const children = await listDirFiles(full, baseForRel);
        out.push(...children);
      } else if (entry.isFile()) {
        const stat = await fsp.stat(full);
        out.push({ name: entry.name, path: rel, size: stat.size });
      }
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * 判断某文件是否属于教师专用（不得在学生视图暴露）
 */
export function isTeacherOnlyPath(relPath, teacherOnlyList = []) {
  const norm = String(relPath || '').replace(/\\/g, '/').toLowerCase();
  const base = path.posix.basename(norm);
  if (
    base === 'teacher-guide.md' ||
    base === 'teacher-runbook.md' ||
    base === 'teaching-plan.md' ||
    base === 'handoff.md' ||
    base.startsWith('08-') ||
    base.startsWith('99-') ||
    base.includes('教师') ||
    base.includes('参考答案') ||
    base.includes('teacher')
  ) {
    return true;
  }
  for (const t of teacherOnlyList || []) {
    const tn = String(t || '').replace(/\\/g, '/').toLowerCase();
    if (tn && (norm.endsWith(tn) || base === path.posix.basename(tn))) {
      return true;
    }
  }
  return false;
}

/**
 * 扫描全部 24 课索引
 */
export async function discoverCourses(swarmRoot) {
  const coursesDir = path.join(swarmRoot, 'courses');
  const statusRes = await readJsonSafe(path.join(swarmRoot, 'coordination', 'STATUS.json'));
  const statusMap = new Map();
  if (statusRes.ok && statusRes.data) {
    const list =
      statusRes.data.courses ||
      statusRes.data.lessons ||
      statusRes.data.episodes ||
      (Array.isArray(statusRes.data) ? statusRes.data : []);
    if (Array.isArray(list)) {
      for (const item of list) {
        const id = item.id || item.episode || item.courseId || item.lessonId;
        if (id) statusMap.set(String(id).toUpperCase(), item);
      }
    } else if (list && typeof list === 'object') {
      for (const [key, val] of Object.entries(list)) {
        statusMap.set(key.toUpperCase(), val);
      }
    }
  }

  const results = [];
  for (let i = 1; i <= 24; i += 1) {
    const id = `E${String(i).padStart(2, '0')}`;
    const epDir = path.join(coursesDir, id);
    let exists = false;
    try {
      exists = (await fsp.stat(epDir)).isDirectory();
    } catch {
      exists = false;
    }

    const availableJson = [];
    const availableDocs = [];
    const parseErrors = [];
    let lessonMeta = null;
    let objectivesCount = 0;
    let timelineMinutes = null;
    let hasStudentHandbook = false;
    let hasTeacherGuide = false;

    if (exists) {
      for (const name of STANDARD_JSON_FILES) {
        const fPath = path.join(epDir, `${name}.json`);
        if (fs.existsSync(fPath)) {
          availableJson.push(`${name}.json`);
          if (name === 'lesson') {
            const parsed = await readJsonSafe(fPath);
            if (parsed.ok) lessonMeta = parsed.data;
            else if (!parsed.missing) parseErrors.push({ file: 'lesson.json', error: parsed.error });
          } else if (name === 'objectives') {
            const parsed = await readJsonSafe(fPath);
            if (parsed.ok) {
              const items = parsed.data?.objectives || parsed.data?.items || (Array.isArray(parsed.data) ? parsed.data : []);
              objectivesCount = Array.isArray(items) ? items.length : 0;
            }
          } else if (name === 'timeline') {
            const parsed = await readJsonSafe(fPath);
            if (parsed.ok) {
              const sections = parsed.data?.sections;
              if (Array.isArray(sections) && sections.length > 0) {
                timelineMinutes = sections.reduce((acc, sec) => {
                  const segs = Array.isArray(sec.segments) ? sec.segments : [];
                  if (segs.length > 0) {
                    return acc + segs.reduce((s, item) => s + Number(item.durationMinutes ?? item.minutes ?? 0), 0);
                  }
                  return acc + Number(sec.durationMinutes ?? 0);
                }, 0);
              } else if (Number.isFinite(Number(parsed.data?.totalMinutes))) {
                timelineMinutes = Number(parsed.data.totalMinutes);
              }
            }
          }
        }
      }

      for (const docSpec of STANDARD_DOC_FILES) {
        const fPath = path.join(epDir, docSpec.filename);
        if (fs.existsSync(fPath)) {
          availableDocs.push(docSpec.filename);
          if (docSpec.key === 'studentHandbook') hasStudentHandbook = true;
          if (docSpec.key === 'teacherGuide') hasTeacherGuide = true;
        }
      }
    }

    const labFiles = exists ? await listDirFiles(path.join(epDir, 'lab'), swarmRoot) : [];
    const coordStatus = statusMap.get(id) || null;
    results.push({
      id,
      no: i,
      exists,
      loaded: exists && availableJson.length > 0,
      jsonCount: availableJson.length,
      expectedJsonCount: STANDARD_JSON_FILES.length,
      availableJson,
      availableDocs,
      hasStudentHandbook,
      hasTeacherGuide,
      labFileCount: labFiles.length,
      objectivesCount,
      timelineMinutes,
      parseErrors,
      lesson: lessonMeta,
      coordinationStatus: coordStatus?.status || coordStatus?.state || null,
      relativeDir: `courses/${id}`,
    });
  }

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    total: 24,
    loadedCount: results.filter((r) => r.loaded).length,
    studentHandbookCount: results.filter((r) => r.hasStudentHandbook).length,
    teacherGuideCount: results.filter((r) => r.hasTeacherGuide).length,
    courses: results,
  };
}

/**
 * 加载单课完整数据，并支持按视图严格过滤（student | teacher）
 */
export async function loadCourseBundle(swarmRoot, rawId, viewMode = 'teacher') {
  const id = String(rawId || '').trim().toUpperCase();
  if (!/^E(0[1-9]|1[0-9]|2[0-4])$/.test(id)) {
    return { status: 400, payload: { ok: false, error: `无效课次编号: ${rawId}` } };
  }
  const epDir = path.join(swarmRoot, 'courses', id);
  let exists = false;
  try {
    exists = (await fsp.stat(epDir)).isDirectory();
  } catch {
    exists = false;
  }

  const data = {};
  const docs = {};
  const errors = [];
  const files = [];

  if (exists) {
    for (const key of STANDARD_JSON_FILES) {
      const fPath = path.join(epDir, `${key}.json`);
      const res = await readJsonSafe(fPath);
      if (res.ok) {
        data[key] = res.data;
        files.push(`courses/${id}/${key}.json`);
      } else if (!res.missing) {
        errors.push({ file: `${key}.json`, error: res.error });
      }
    }

    const teacherOnlyList = data.lesson?.teacherOnlyFiles || [];
    for (const docSpec of STANDARD_DOC_FILES) {
      const fPath = path.join(epDir, docSpec.filename);
      const res = await readTextSafe(fPath);
      if (res.ok) {
        const isTeacherOnly = docSpec.isTeacherOnly || isTeacherOnlyPath(docSpec.filename, teacherOnlyList);
        docs[docSpec.key] = {
          filename: docSpec.filename,
          label: docSpec.label,
          path: `courses/${id}/${docSpec.filename}`,
          isTeacherOnly,
          content: res.text,
          size: res.size,
        };
        files.push(`courses/${id}/${docSpec.filename}`);
      }
    }
  }

  const teacherOnlyList = data.lesson?.teacherOnlyFiles || [];
  const rawLabFiles = exists ? await listDirFiles(path.join(epDir, 'lab'), swarmRoot) : [];
  const labFiles = rawLabFiles.map((f) => ({
    ...f,
    isTeacherOnly: isTeacherOnlyPath(f.path, teacherOnlyList),
  }));

  const bundle = {
    ok: true,
    id,
    exists,
    loaded: exists && Object.keys(data).length > 0,
    files,
    data,
    docs,
    subdirs: {
      lab: labFiles,
      student: exists ? await listDirFiles(path.join(epDir, 'student'), swarmRoot) : [],
      assets: exists ? await listDirFiles(path.join(epDir, 'assets'), swarmRoot) : [],
    },
    errors,
  };

  return {
    status: 200,
    payload: filterBundleForView(bundle, viewMode),
  };
}

/**
 * 师生视图隔离过滤器：student 视图严禁返回教师专用文档、教师脚本与教师提示字段
 */
export function filterBundleForView(bundle, viewMode = 'teacher') {
  if (viewMode === 'teacher') return bundle;
  const filteredDocs = {};
  for (const [key, doc] of Object.entries(bundle.docs || {})) {
    if (!doc.isTeacherOnly) {
      filteredDocs[key] = doc;
    }
  }
  const filteredLab = (bundle.subdirs?.lab || []).filter((f) => !f.isTeacherOnly);

  // 深拷贝 data 并剥离教师专用字段（如 teacherOnlyFiles、teacherHints、referenceAnswer）
  const safeData = JSON.parse(JSON.stringify(bundle.data || {}));
  if (safeData.lesson) {
    delete safeData.lesson.teacherOnlyFiles;
    delete safeData.lesson.teacherNotes;
  }
  if (safeData.acceptance) {
    delete safeData.acceptance.teacherReferenceAnswer;
    delete safeData.acceptance.gradingRubricInternal;
  }

  return {
    ...bundle,
    viewMode: 'student',
    data: safeData,
    docs: filteredDocs,
    subdirs: {
      ...(bundle.subdirs || {}),
      lab: filteredLab,
    },
  };
}

/**
 * 加载公共标准、美术注册表、两页开场、语音状态与教学节奏
 */
export async function loadPlatformMetadata(swarmRoot) {
  const [
    commonIds,
    courseSchema,
    storyTimeline,
    castProfiles,
    jumpInRecaps,
    semesterMap,
    statusJson,
    artRegistry,
    openingsData,
    audioStatus,
    pacing90m,
  ] = await Promise.all([
    readJsonSafe(path.join(swarmRoot, 'standards', 'COMMON_IDS.json')),
    readJsonSafe(path.join(swarmRoot, 'standards', 'course-schema.json')),
    readJsonSafe(path.join(swarmRoot, 'story', 'timeline-master.json')),
    readJsonSafe(path.join(swarmRoot, 'story', 'cast-profiles.json')),
    readJsonSafe(path.join(swarmRoot, 'story', 'JUMP_IN_RECAPS_24.json')),
    readJsonSafe(path.join(swarmRoot, 'curriculum', 'semester-map.json')),
    readJsonSafe(path.join(swarmRoot, 'coordination', 'STATUS.json')),
    readJsonSafe(path.join(swarmRoot, 'art', 'ASSET_REGISTRY.json')),
    readJsonSafe(path.join(swarmRoot, 'openings', 'openings-data.json')),
    readJsonSafe(path.join(swarmRoot, 'audio', 'AUDIO_GENERATION_STATUS.json')),
    readJsonSafe(path.join(swarmRoot, 'pedagogy', 'PACING_90MIN_24.json')),
  ]);

  const artGenerated = await listDirFiles(path.join(swarmRoot, 'art', 'generated'), swarmRoot);
  const animationFiles = await listDirFiles(path.join(swarmRoot, 'animation'), swarmRoot);

  return {
    ok: true,
    commonIds: commonIds.ok ? commonIds.data : null,
    courseSchema: courseSchema.ok ? courseSchema.data : null,
    storyTimeline: storyTimeline.ok ? storyTimeline.data : null,
    castProfiles: castProfiles.ok ? castProfiles.data : null,
    jumpInRecaps: jumpInRecaps.ok ? jumpInRecaps.data : null,
    semesterMap: semesterMap.ok ? semesterMap.data : null,
    coordinationStatus: statusJson.ok ? statusJson.data : null,
    artRegistry: artRegistry.ok ? artRegistry.data : null,
    openingsData: openingsData.ok ? openingsData.data : null,
    audioStatus: audioStatus.ok ? audioStatus.data : null,
    pacing90m: pacing90m.ok ? pacing90m.data : null,
    manifests: {
      artGenerated,
      animationFiles,
    },
  };
}
