#!/usr/bin/env node
/**
 * AG09 轻量课程预览器（preview/serve.mjs）自动化冒烟测试（零外部依赖，Node.js >= 20）
 *
 * 用法：
 *   node work/antigravity/ag09-swarm/tests/smoke-preview.mjs
 *   node work/antigravity/ag09-swarm/tests/smoke-preview.mjs --port 4299
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SWARM_ROOT = path.resolve(__dirname, '..');
const SERVE_PATH = path.join(SWARM_ROOT, 'preview', 'serve.mjs');
const REPORTS_DIR = path.join(SWARM_ROOT, 'reports');

function parseArgs(argv) {
  let port = 4299;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port' && argv[i + 1]) {
      port = Number(argv[++i]) || 4299;
    } else if (argv[i].startsWith('--port=')) {
      port = Number(argv[i].slice('--port='.length)) || 4299;
    }
  }
  return { port };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(baseUrl, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1500) });
      if (res.status >= 200 && res.status < 500) return true;
    } catch {
      // 尚未就绪，稍候重试
    }
    await sleep(200);
  }
  return false;
}

async function checkEndpoint(baseUrl, urlPath, expectType = 'text') {
  const fullUrl = `${baseUrl}${urlPath}`;
  try {
    const res = await fetch(fullUrl, { signal: AbortSignal.timeout(4000) });
    const body = await res.text();
    if (res.status !== 200) {
      return { urlPath, ok: false, status: res.status, error: `期望 HTTP 200，实际 ${res.status}` };
    }
    if (!body.trim()) {
      return { urlPath, ok: false, status: res.status, error: '响应体为空' };
    }
    if (expectType === 'json') {
      try {
        const data = JSON.parse(body);
        return { urlPath, ok: true, status: res.status, data };
      } catch (err) {
        return { urlPath, ok: false, status: res.status, error: `JSON 解析失败: ${err.message}` };
      }
    }
    return { urlPath, ok: true, status: res.status, bytes: Buffer.byteLength(body, 'utf8') };
  } catch (err) {
    return { urlPath, ok: false, status: 0, error: `请求异常: ${err.message}` };
  }
}

async function main() {
  const { port } = parseArgs(process.argv.slice(2));
  const baseUrl = `http://127.0.0.1:${port}`;

  if (!fs.existsSync(SERVE_PATH)) {
    console.error(`[smoke-preview] 未找到预览器服务入口: ${SERVE_PATH}（等待 @dev-preview 交付）`);
    process.exit(2);
  }

  const serverStderr = [];
  const child = spawn(process.execPath, [SERVE_PATH, '--port', String(port)], {
    cwd: SWARM_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stderr.on('data', (chunk) => serverStderr.push(chunk.toString('utf8')));

  const checks = [];
  let fatalError = null;

  try {
    const ready = await waitForServer(baseUrl, 8000);
    if (!ready) {
      throw new Error(`预览器在 8s 内未能监听 ${baseUrl}。stderr=${serverStderr.join('').trim()}`);
    }

    // 1. 静态入口与核心资源
    checks.push(await checkEndpoint(baseUrl, '/', 'text'));
    checks.push(await checkEndpoint(baseUrl, '/app.js', 'text'));
    checks.push(await checkEndpoint(baseUrl, '/styles.css', 'text'));
    checks.push(await checkEndpoint(baseUrl, '/widgets.js', 'text'));

    // 2. /api/courses 接口检查
    const apiCheck = await checkEndpoint(baseUrl, '/api/courses', 'json');
    checks.push({
      urlPath: apiCheck.urlPath,
      ok: apiCheck.ok,
      status: apiCheck.status,
      error: apiCheck.error,
    });

    // 3. 对 API 发现的已落盘课程包逐一抽检 JSON 可访问且可解析
    if (apiCheck.ok && apiCheck.data) {
      const list = Array.isArray(apiCheck.data)
        ? apiCheck.data
        : Array.isArray(apiCheck.data.courses)
          ? apiCheck.data.courses
          : Array.isArray(apiCheck.data.lessons)
            ? apiCheck.data.lessons
            : [];

      const readyIds = [];
      for (const item of list) {
        if (typeof item === 'string' && /^E\d{2}$/i.test(item)) {
          readyIds.push(item.toUpperCase());
        } else if (item && typeof item === 'object') {
          const id = (item.id || item.lessonId || item.code || '').toUpperCase();
          const hasFiles = item.exists !== false && item.available !== false && item.status !== 'missing' && item.ready !== false;
          if (/^E\d{2}$/.test(id) && hasFiles) {
            readyIds.push(id);
          }
        }
      }

      for (const id of readyIds) {
        for (const file of ['lesson.json', 'timeline.json', 'story.json', 'interactions.json']) {
          const diskFile = path.join(SWARM_ROOT, 'courses', id, file);
          if (!fs.existsSync(diskFile)) continue;
          const r = await checkEndpoint(baseUrl, `/courses/${id}/${file}`, 'json');
          checks.push({ urlPath: r.urlPath, ok: r.ok, status: r.status, error: r.error });
        }
      }
    }
  } catch (err) {
    fatalError = err.message;
  } finally {
    if (!child.killed) {
      child.kill('SIGTERM');
      await sleep(300);
      if (child.exitCode === null) {
        child.kill('SIGKILL');
      }
    }
  }

  const passed = checks.filter((c) => c.ok).length;
  const failed = checks.filter((c) => !c.ok).length;
  const result = {
    generatedAt: new Date().toISOString(),
    port,
    status: fatalError || failed > 0 ? 'FAIL' : 'PASS',
    fatalError,
    passed,
    failed,
    checks,
    serverStderr: serverStderr.join('').trim() || null,
  };

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORTS_DIR, 'smoke-preview-report.json'), JSON.stringify(result, null, 2), 'utf8');

  console.log(`[smoke-preview] status=${result.status} | passed=${passed} failed=${failed}`);
  if (fatalError) console.error(`  [FATAL] ${fatalError}`);
  for (const c of checks.filter((x) => !x.ok)) {
    console.error(`  [FAIL] ${c.urlPath} -> ${c.error}`);
  }

  process.exit(result.status === 'PASS' ? 0 : 1);
}

main();
