#!/usr/bin/env node
/**
 * 星火数科 · 湘农鲜达（AG09）全学期 24 课轻量级课程预览器静态与数据服务
 * 零外部依赖，仅使用 Node.js 内置模块，支持离线直接运行。
 * 用法：node preview/serve.mjs [--port 4290] [--host 127.0.0.1]
 */

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PREVIEW_DIR = __dirname;
const SWARM_ROOT = path.resolve(PREVIEW_DIR, '..');

const ALLOWED_DATA_PREFIXES = new Set([
  'courses',
  'standards',
  'story',
  'curriculum',
  'database',
  'art',
  'animation',
  'audio',
  'characters',
  'knowledge',
  'business',
  'coordination',
  'qa',
]);

const STANDARD_JSON_FILES = [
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
];

const STANDARD_DOC_FILES = [
  ['handbook', 'handbook.md'],
  ['teachingPlan', 'teaching-plan.md'],
  ['teacherRunbook', 'teacher-runbook.md'],
  ['animationStoryboard', 'animation-storyboard.md'],
  ['handoff', 'HANDOFF.md'],
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
};

function parseArgs(argv) {
  let port = Number(process.env.PORT || 4290);
  let host = process.env.HOST || '127.0.0.1';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      port = Number(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--port=')) {
      port = Number(arg.slice('--port='.length));
    } else if (arg === '--host' && argv[i + 1]) {
      host = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--host=')) {
      host = arg.slice('--host='.length);
    }
  }
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    port = 4290;
  }
  return { port, host };
}

function isInsideDir(baseDir, targetPath) {
  const rel = path.relative(baseDir, targetPath);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function safeResolveUnder(baseDir, relUrlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(relUrlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const cleaned = decoded.replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, cleaned);
  if (!isInsideDir(baseDir, resolved)) return null;
  return resolved;
}

async function readJsonSafe(filePath) {
  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    const text = raw.replace(/^\uFEFF/, '');
    return { ok: true, data: JSON.parse(text), size: Buffer.byteLength(raw, 'utf8') };
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { ok: false, missing: true };
    }
    return { ok: false, missing: false, error: err?.message || String(err) };
  }
}

async function readTextSafe(filePath) {
  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    return { ok: true, text: raw.replace(/^\uFEFF/, ''), size: Buffer.byteLength(raw, 'utf8') };
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { ok: false, missing: true };
    }
    return { ok: false, missing: false, error: err?.message || String(err) };
  }
}

async function listDirFiles(dirPath, baseForRel = SWARM_ROOT) {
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

async function discoverCourses() {
  const coursesDir = path.join(SWARM_ROOT, 'courses');
  const statusRes = await readJsonSafe(path.join(SWARM_ROOT, 'coordination', 'STATUS.json'));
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
      const st = await fsp.stat(epDir);
      exists = st.isDirectory();
    } catch {
      exists = false;
    }

    const availableJson = [];
    const availableDocs = [];
    const parseErrors = [];
    let lessonMeta = null;
    let objectivesCount = 0;
    let timelineMinutes = null;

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
      for (const [, filename] of STANDARD_DOC_FILES) {
        const fPath = path.join(epDir, filename);
        if (fs.existsSync(fPath)) {
          availableDocs.push(filename);
        }
      }
    }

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
    courses: results,
  };
}

async function loadCourseBundle(rawId) {
  const id = String(rawId || '').trim().toUpperCase();
  if (!/^E(0[1-9]|1[0-9]|2[0-4])$/.test(id)) {
    return { status: 400, payload: { ok: false, error: `无效课次编号: ${rawId}` } };
  }
  const epDir = path.join(SWARM_ROOT, 'courses', id);
  let exists = false;
  try {
    const st = await fsp.stat(epDir);
    exists = st.isDirectory();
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

    for (const [key, filename] of STANDARD_DOC_FILES) {
      const fPath = path.join(epDir, filename);
      const res = await readTextSafe(fPath);
      if (res.ok) {
        docs[key] = {
          filename,
          path: `courses/${id}/${filename}`,
          isTeacherOnly: key === 'teacherRunbook',
          content: res.text,
          size: res.size,
        };
        files.push(`courses/${id}/${filename}`);
      }
    }
  }

  const subdirs = {
    lab: exists ? await listDirFiles(path.join(epDir, 'lab')) : [],
    student: exists ? await listDirFiles(path.join(epDir, 'student')) : [],
    assets: exists ? await listDirFiles(path.join(epDir, 'assets')) : [],
    tests: exists ? await listDirFiles(path.join(epDir, 'tests')) : [],
  };

  return {
    status: 200,
    payload: {
      ok: true,
      id,
      exists,
      loaded: exists && Object.keys(data).length > 0,
      files,
      data,
      docs,
      subdirs,
      errors,
    },
  };
}

async function loadStandardsAndShared() {
  const commonIds = await readJsonSafe(path.join(SWARM_ROOT, 'standards', 'COMMON_IDS.json'));
  const courseSchema = await readJsonSafe(path.join(SWARM_ROOT, 'standards', 'course-schema.json'));
  const storyTimeline = await readJsonSafe(path.join(SWARM_ROOT, 'story', 'timeline-master.json'));
  const castProfiles = await readJsonSafe(path.join(SWARM_ROOT, 'story', 'cast-profiles.json'));
  const semesterMap = await readJsonSafe(path.join(SWARM_ROOT, 'curriculum', 'semester-map.json'));
  const statusJson = await readJsonSafe(path.join(SWARM_ROOT, 'coordination', 'STATUS.json'));
  const artGenerated = await listDirFiles(path.join(SWARM_ROOT, 'art', 'generated'));
  const artAll = await listDirFiles(path.join(SWARM_ROOT, 'art'));
  const standardsFiles = await listDirFiles(path.join(SWARM_ROOT, 'standards'));
  const storyFiles = await listDirFiles(path.join(SWARM_ROOT, 'story'));
  const curriculumFiles = await listDirFiles(path.join(SWARM_ROOT, 'curriculum'));

  return {
    ok: true,
    commonIds: commonIds.ok ? commonIds.data : null,
    courseSchema: courseSchema.ok ? courseSchema.data : null,
    storyTimeline: storyTimeline.ok ? storyTimeline.data : null,
    castProfiles: castProfiles.ok ? castProfiles.data : null,
    semesterMap: semesterMap.ok ? semesterMap.data : null,
    coordinationStatus: statusJson.ok ? statusJson.data : null,
    manifests: {
      standards: standardsFiles,
      story: storyFiles,
      curriculum: curriculumFiles,
      artGenerated,
      artAll,
    },
  };
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function serveStaticFile(res, filePath) {
  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) {
      sendJson(res, 404, { ok: false, error: 'Not Found' });
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const content = await fsp.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': content.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(content);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      sendJson(res, 404, { ok: false, error: 'File Not Found' });
      return;
    }
    sendJson(res, 500, { ok: false, error: err?.message || 'Internal Server Error' });
  }
}

export function createPreviewServer() {
  return http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = reqUrl.pathname;

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
        return;
      }

      if (pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          service: 'ag09-semester-preview',
          nodeVersion: process.version,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (pathname === '/api/courses') {
        const result = await discoverCourses();
        sendJson(res, 200, result);
        return;
      }

      const courseMatch = pathname.match(/^\/api\/courses?\/(E\d{2})$/i);
      if (courseMatch) {
        const { status, payload } = await loadCourseBundle(courseMatch[1]);
        sendJson(res, status, payload);
        return;
      }

      if (pathname === '/api/standards') {
        const result = await loadStandardsAndShared();
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/file') {
        const rel = reqUrl.searchParams.get('path') || '';
        const firstSeg = rel.replace(/^\/+/, '').split('/')[0];
        if (!ALLOWED_DATA_PREFIXES.has(firstSeg)) {
          sendJson(res, 403, { ok: false, error: 'Forbidden path scope' });
          return;
        }
        const resolved = safeResolveUnder(SWARM_ROOT, rel);
        if (!resolved) {
          sendJson(res, 403, { ok: false, error: 'Invalid path' });
          return;
        }
        await serveStaticFile(res, resolved);
        return;
      }

      if (pathname === '/' || pathname === '/index.html' || pathname === '/preview' || pathname === '/preview/') {
        await serveStaticFile(res, path.join(PREVIEW_DIR, 'index.html'));
        return;
      }

      if (pathname.startsWith('/preview/')) {
        const sub = pathname.slice('/preview/'.length);
        const resolved = safeResolveUnder(PREVIEW_DIR, sub);
        if (!resolved) {
          sendJson(res, 403, { ok: false, error: 'Forbidden' });
          return;
        }
        await serveStaticFile(res, resolved);
        return;
      }

      const firstSegment = pathname.replace(/^\/+/, '').split('/')[0];
      if (ALLOWED_DATA_PREFIXES.has(firstSegment)) {
        const resolved = safeResolveUnder(SWARM_ROOT, pathname);
        if (!resolved) {
          sendJson(res, 403, { ok: false, error: 'Forbidden' });
          return;
        }
        await serveStaticFile(res, resolved);
        return;
      }

      const previewFile = safeResolveUnder(PREVIEW_DIR, pathname);
      if (previewFile && fs.existsSync(previewFile)) {
        await serveStaticFile(res, previewFile);
        return;
      }

      sendJson(res, 404, { ok: false, error: `Not Found: ${pathname}` });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Internal Server Error' });
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const { port, host } = parseArgs(process.argv.slice(2));
  const server = createPreviewServer();

  server.listen(port, host, () => {
    const addr = server.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : port;
    console.log(`[AG09 Preview] Server ready at http://${host}:${actualPort}/`);
    console.log(`[AG09 Preview] API endpoint: http://${host}:${actualPort}/api/courses`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
