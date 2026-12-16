#!/usr/bin/env node
/**
 * 星火数科 · 湘农鲜达（AG10）全学期 24 课候选运行平台静态与数据服务
 * 零外部依赖，仅使用 Node.js 内置模块，默认端口 4310，100% 离线可运行。
 * 用法：node preview/serve.mjs [--port 4310] [--host 127.0.0.1]
 */

import http from 'node:http';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  discoverCourses,
  loadCourseBundle,
  loadPlatformMetadata,
  isTeacherOnlyPath,
  readTextSafe,
} from '../platform/course-loader.mjs';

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
  'openings',
  'pedagogy',
  'platform',
  'student-packages',
  'reports',
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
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
  let port = Number(process.env.PORT || 4310);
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
    port = 4310;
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
    sendJson(res, 500, { ok: false, error: err?.message || 'Static serve error' });
  }
}

export function createPreviewServer({ port = 4310, host = '127.0.0.1' } = {}) {
  return http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || `${host}:${port}`}`);
      const pathname = reqUrl.pathname;

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Method Not Allowed (Read-Only Offline Preview)' });
        return;
      }

      if (pathname === '/favicon.ico') {
        res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' });
        res.end();
        return;
      }

      if (pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          service: 'ag10-platform-preview',
          version: '2.0.0-ag10-candidate',
          port,
          offlineCapable: true,
          realSqlServerConnected: false,
        });
        return;
      }

      if (pathname === '/api/courses') {
        const payload = await discoverCourses(SWARM_ROOT);
        sendJson(res, 200, payload);
        return;
      }

      if (pathname === '/api/metadata' || pathname === '/api/standards') {
        const payload = await loadPlatformMetadata(SWARM_ROOT);
        sendJson(res, 200, payload);
        return;
      }

      const courseMatch = pathname.match(/^\/api\/course\/([^/]+)$/);
      if (courseMatch) {
        const view = reqUrl.searchParams.get('view') === 'student' ? 'student' : 'teacher';
        const result = await loadCourseBundle(SWARM_ROOT, courseMatch[1], view);
        sendJson(res, result.status, result.payload);
        return;
      }

      if (pathname === '/api/file') {
        const rel = reqUrl.searchParams.get('path') || '';
        const view = reqUrl.searchParams.get('view') === 'student' ? 'student' : 'teacher';
        const topSegment = rel.replace(/^\/+/, '').split('/')[0];
        if (!ALLOWED_DATA_PREFIXES.has(topSegment)) {
          sendJson(res, 403, { ok: false, error: 'Forbidden path prefix' });
          return;
        }
        if (view === 'student' && isTeacherOnlyPath(rel)) {
          sendJson(res, 403, { ok: false, error: '学生视图禁止访问教师专用文件' });
          return;
        }
        const resolved = safeResolveUnder(SWARM_ROOT, rel);
        if (!resolved) {
          sendJson(res, 403, { ok: false, error: 'Invalid path' });
          return;
        }
        const textRes = await readTextSafe(resolved);
        if (!textRes.ok) {
          sendJson(res, textRes.missing ? 404 : 500, { ok: false, error: textRes.error || 'File not found' });
          return;
        }
        sendJson(res, 200, { ok: true, path: rel, size: textRes.size, content: textRes.text });
        return;
      }

      // 暴露 platform/ 契约模块给前端直接 import
      if (pathname.startsWith('/platform/')) {
        const resolved = safeResolveUnder(SWARM_ROOT, pathname);
        if (!resolved) {
          sendJson(res, 403, { ok: false, error: 'Forbidden' });
          return;
        }
        await serveStaticFile(res, resolved);
        return;
      }

      // 白名单只读数据目录（含课程、原画、开场、动画、音频、报告等）
      if (pathname.startsWith('/data/')) {
        const rel = pathname.slice('/data/'.length);
        const topSegment = rel.replace(/^\/+/, '').split('/')[0];
        if (!ALLOWED_DATA_PREFIXES.has(topSegment)) {
          sendJson(res, 403, { ok: false, error: 'Forbidden data prefix' });
          return;
        }
        const resolved = safeResolveUnder(SWARM_ROOT, rel);
        if (!resolved) {
          sendJson(res, 403, { ok: false, error: 'Invalid data path' });
          return;
        }
        await serveStaticFile(res, resolved);
        return;
      }

      // preview/ 静态入口
      const relPreview = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const resolved = safeResolveUnder(PREVIEW_DIR, relPreview);
      if (!resolved) {
        sendJson(res, 403, { ok: false, error: 'Forbidden' });
        return;
      }
      await serveStaticFile(res, resolved);
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Internal Server Error' });
    }
  });
}

// 仅当直接运行本脚本时启动监听
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const { port, host } = parseArgs(process.argv.slice(2));
  const server = createPreviewServer({ port, host });
  server.listen(port, host, () => {
    const addr = server.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : port;
    console.log(`[AG10 Preview] 星火数科全学期 24 课候选平台已启动：http://${host}:${actualPort}/`);
    console.log(`[AG10 Preview] 工作根目录：${SWARM_ROOT}`);
    console.log('[AG10 Preview] 离线模式就绪，零外部依赖，未连接真实 SQL Server。按 Ctrl+C 停止。');
  });
}
