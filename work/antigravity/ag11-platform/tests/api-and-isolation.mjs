#!/usr/bin/env node
/**
 * AG11 API, Teacher/Student Isolation & Security Automated Test Suite
 * Owner: qa-e2e
 *
 * Usage:
 *   node tests/api-and-isolation.mjs [--port 4325] [--base-url http://127.0.0.1:4325]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const EVIDENCE_DIR = path.join(ROOT, 'evidence');
const SERVER_ENTRY = path.join(ROOT, 'server', 'serve.mjs');

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return fallback;
}

const PORT = Number(getArg('--port', '4325'));
const EXTERNAL_BASE_URL = getArg('--base-url', '');
const BASE_URL = EXTERNAL_BASE_URL || `http://127.0.0.1:${PORT}`;

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = {
  suite: 'api-and-isolation',
  timestamp: new Date().toISOString(),
  baseUrl: BASE_URL,
  summary: { total: 0, passed: 0, failed: 0, warnings: 0 },
  checks: [],
};

function record(id, name, passed, detail = '', severity = 'P1') {
  results.summary.total += 1;
  if (passed) {
    results.summary.passed += 1;
    console.log(`  [PASS] ${id} ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    results.summary.failed += 1;
    console.error(`  [FAIL][${severity}] ${id} ${name}${detail ? ` — ${detail}` : ''}`);
  }
  results.checks.push({ id, name, passed, severity: passed ? 'OK' : severity, detail });
}

async function fetchJson(urlPath) {
  const url = `${BASE_URL}${urlPath}`;
  const res = await fetch(url);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json response
  }
  return { status: res.status, ok: res.ok, text, json, headers: Object.fromEntries(res.headers.entries()) };
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function startServer() {
  if (!fs.existsSync(SERVER_ENTRY)) {
    throw new Error(`Server entry not found: ${SERVER_ENTRY}`);
  }
  const child = spawn(process.execPath, [SERVER_ENTRY, '--port', String(PORT)], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(PORT) },
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d.toString(); });
  child.stderr.on('data', (d) => { stderr += d.toString(); });
  return { child, getLogs: () => ({ stdout, stderr }) };
}

function killServer(child) {
  if (!child || child.killed) return;
  try {
    child.kill('SIGTERM');
  } catch {
    // ignore
  }
  setTimeout(() => {
    try {
      if (!child.killed) child.kill('SIGKILL');
    } catch {
      // ignore
    }
  }, 1500).unref();
}

const FORBIDDEN_STUDENT_PATTERNS = [
  /teacher-guide/i,
  /teaching-plan/i,
  /teacher-runbook/i,
  /(?<![a-z0-9_-])handbook\.md\b/i,
  /\bHANDOFF\.md\b/i,
  /(?:^|[\\/:"'])08-[^"'\s]*\.(?:sql|md|html|txt)/i,
  /(?:^|[\\/:"'])99-[^"'\s]*\.(?:sql|md|html|txt)/i,
];

function findForbiddenInStudentBundle(text, json) {
  const hits = [];
  for (const re of FORBIDDEN_STUDENT_PATTERNS) {
    const m = text.match(re);
    if (m) hits.push(m[0]);
  }
  const files = Array.isArray(json?.files) ? json.files : [];
  for (const f of files) {
    const name = String(f?.name || f?.path || f?.relPath || '').toLowerCase();
    const base = name.split('/').pop();
    if (base && (base.startsWith('08-') || base.startsWith('99-') || base === 'handbook.md' || base.includes('teacher'))) {
      hits.push(`file:${name}`);
    }
  }
  return hits;
}

const SECRET_PATTERNS = [
  { name: 'DashScope/OpenAI-style sk key', re: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { name: 'Google AIza key', re: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { name: 'Hardcoded DASHSCOPE_API_KEY assignment', re: /DASHSCOPE_API_KEY\s*[:=]\s*['"][^'"]{10,}['"]/g },
];

const REAL_SQL_PATTERNS = [
  { name: 'mssql/tedious/odbc import', re: /(?:from\s+['"](?:mssql|tedious|odbc|msnodesqlv8)['"]|require\s*\(\s*['"](?:mssql|tedious|odbc|msnodesqlv8)['"]\s*\))/g },
  { name: 'sqlcmd execution', re: /\bsqlcmd(?:\.exe)?\b/gi },
  { name: 'Direct SQL Server connection string', re: /(?:Server|Data Source)\s*=\s*[^;\n]+;[^\n]*(?:Initial Catalog|Database)\s*=\s*XiangNong_Lab/gi },
];

function walkFiles(dir, ignoreDirs = new Set(['tests', 'evidence', 'reports', 'node_modules', '.git'])) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, ignoreDirs));
    } else if (/\.(?:mjs|js|cjs|html|css|json|cmd|ps1|md)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

async function runTests() {
  let serverHandle = null;
  try {
    if (!EXTERNAL_BASE_URL) {
      console.log(`[API] Starting AG11 server on port ${PORT}...`);
      serverHandle = startServer();
      const ready = await waitForServer(15000);
      if (!ready) {
        const logs = serverHandle.getLogs();
        record('API-00', 'AG11 独立服务启动', false, `Server failed to start within 15s. stderr=${logs.stderr.slice(0, 300)}`, 'P0');
        return;
      }
    }

    // 1. Health check
    const health = await fetchJson('/api/health');
    record(
      'API-01',
      'GET /api/health 服务健康检查',
      health.status === 200 && health.json !== null,
      `status=${health.status}, body=${health.text.slice(0, 120)}`,
      'P0',
    );

    // 2. Default course list (must NOT include Python dev sample)
    const coursesDefault = await fetchJson('/api/platform/courses');
    const defaultPayload = coursesDefault.json || {};
    const courseList = Array.isArray(defaultPayload)
      ? defaultPayload
      : (defaultPayload.courses || defaultPayload.data || []);
    const plannedCourses = Array.isArray(defaultPayload.plannedCourses) ? defaultPayload.plannedCourses : [];
    const defaultDevSamples = Array.isArray(defaultPayload.devSamples) ? defaultPayload.devSamples : [];

    const hasDevSampleInDefault =
      defaultDevSamples.length > 0 ||
      courseList.some((c) => c.devSample === true || /python/i.test(`${c.id || ''} ${c.title || ''} ${c.name || ''}`)) ||
      plannedCourses.some((c) => c.devSample === true);
    record(
      'API-02',
      '默认正式课程列表隐藏 Python 开发样例',
      coursesDefault.status === 200 && Array.isArray(courseList) && courseList.length > 0 && !hasDevSampleInDefault,
      `courses=${courseList.length}, plannedCourses=${plannedCourses.length}, devSamples=${defaultDevSamples.length}, hasDevSampleInDefault=${hasDevSampleInDefault}`,
      'P0',
    );

    // Identify main database course
    const dbCourse = courseList.find(
      (c) => !c.planned && !c.devSample && (c.episodes?.length === 24 || /db|database|数据库/i.test(`${c.id || ''} ${c.title || ''} ${c.name || ''}`)),
    ) || courseList[0];
    const dbCourseId = dbCourse?.id || 'db-principles';
    const episodes = dbCourse?.episodes || [];

    record(
      'API-03',
      '数据库主课程包含完整 24 课索引',
      Boolean(dbCourse) && episodes.length === 24,
      `courseId=${dbCourseId}, episodes=${episodes.length}`,
      'P0',
    );

    // Check planned courses are clearly marked planned
    const allPlannedMarked = plannedCourses.every(
      (c) => c.planned === true || c.status === 'planned',
    );
    record(
      'API-04',
      '规划中未来课程明确标记 planned（严禁伪装已完成）',
      plannedCourses.length > 0 && allPlannedMarked,
      `plannedCourses=${plannedCourses.length}, allMarkedPlanned=${allPlannedMarked}`,
      'P1',
    );

    // 3. Dev sample opt-in (?includeDevSamples=1)
    const coursesWithDev = await fetchJson('/api/platform/courses?includeDevSamples=1');
    const devPayload = coursesWithDev.json || {};
    const devCourseList = [
      ...(Array.isArray(devPayload.devSamples) ? devPayload.devSamples : []),
      ...(Array.isArray(devPayload.courses) ? devPayload.courses : []),
    ];
    const pythonSample = devCourseList.find(
      (c) => c.devSample === true || /python/i.test(`${c.id || ''} ${c.title || ''} ${c.name || ''}`),
    );
    record(
      'API-05',
      '?includeDevSamples=1 返回 Python 开发样例且标记 devSample: true',
      coursesWithDev.status === 200 && Boolean(pythonSample) && pythonSample.devSample === true,
      pythonSample ? `id=${pythonSample.id}, devSample=${pythonSample.devSample}` : 'not found',
      'P1',
    );

    // 4. All 24 episodes bundle loading (teacher & student) + strict student isolation
    const epIds = Array.from({ length: 24 }, (_, i) => `E${String(i + 1).padStart(2, '0')}`);
    let teacherPass = 0;
    let studentPass = 0;
    const teacherFailures = [];
    const studentFailures = [];
    const studentLeaks = [];

    for (const epId of epIds) {
      const tRes = await fetchJson(`/api/courses/${encodeURIComponent(dbCourseId)}/episodes/${epId}/bundle?view=teacher`);
      if (tRes.status === 200 && tRes.json) {
        teacherPass += 1;
      } else {
        teacherFailures.push(`${epId}:${tRes.status}`);
      }

      const sRes = await fetchJson(`/api/courses/${encodeURIComponent(dbCourseId)}/episodes/${epId}/bundle?view=student`);
      if (sRes.status === 200 && sRes.json) {
        studentPass += 1;
        const leaks = findForbiddenInStudentBundle(sRes.text, sRes.json);
        if (leaks.length > 0) {
          studentLeaks.push(`${epId}:[${leaks.join(',')}]`);
        }
      } else {
        studentFailures.push(`${epId}:${sRes.status}`);
      }
    }

    record(
      'API-06',
      '24 课教师视图单课数据加载（24/24）',
      teacherPass === 24,
      `passed=${teacherPass}/24${teacherFailures.length ? `, failed=${teacherFailures.join(',')}` : ''}`,
      'P0',
    );

    record(
      'API-07',
      '24 课学生视图单课数据加载（24/24）与师生隔离',
      studentPass === 24 && studentLeaks.length === 0,
      `passed=${studentPass}/24, leaks=${studentLeaks.length ? studentLeaks.join('; ') : '0'}`,
      'P0',
    );

    // 5. Direct file endpoint 403 isolation checks for view=student
    const forbiddenPaths = [
      'teacher-guide.md',
      'teaching-plan.md',
      'teacher-runbook.md',
      'handbook.md',
      'HANDOFF.md',
      '08-verify.sql',
      '08-answer.sql',
      '99-reset.sql',
      'lab/08-verify.sql',
      'lab/99-reset.sql',
      'lab/ag06-script-map.md',
      'lab/counterexamples-and-recovery.md',
      'lab/four-table-reference.json',
      '../teacher-guide.md',
    ];
    const fileBypass = [];
    for (const p of forbiddenPaths) {
      const fRes = await fetchJson(
        `/api/courses/${encodeURIComponent(dbCourseId)}/episodes/E24/file?view=student&path=${encodeURIComponent(p)}`,
      );
      const isTraversal = p.includes('..');
      const allowedStatuses = isTraversal ? [400, 403] : [403];
      if (!allowedStatuses.includes(fRes.status)) {
        fileBypass.push(`${p}->${fRes.status}`);
      }
    }
    record(
      'API-08',
      '学生视图请求 08/99/teacher-guide/teaching-plan 文件接口严格返回 403',
      fileBypass.length === 0,
      fileBypass.length === 0 ? `all ${forbiddenPaths.length} probes returned 403` : `non-403: ${fileBypass.join(', ')}`,
      'P0',
    );

    // 6. Env-check honesty (must NOT fake real SQL Server connected)
    const envE24 = await fetchJson(`/api/courses/${encodeURIComponent(dbCourseId)}/episodes/E24/env-check`);
    const envText = envE24.text || '';
    const envJson = envE24.json || {};
    const fakedRealSql = (() => {
      // Detect any explicit claim that real SQL Server is connected/online
      const str = JSON.stringify(envJson);
      if (/"realDbConnected"\s*:\s*true/i.test(str)) return true;
      if (/"realSqlConnected"\s*:\s*true/i.test(str)) return true;
      if (/真实数据库[：:\s]*已连接|真实\s*SQL\s*Server[：:\s]*已连接/i.test(str)) return true;
      return false;
    })();
    const envKeyLeak = SECRET_PATTERNS.some((p) => p.re.test(envText));
    record(
      'API-09',
      '环境检测诚实报告且严禁伪造真实 SQL Server 连接成功',
      envE24.status === 200 && !fakedRealSql && !envKeyLeak,
      `status=${envE24.status}, fakedRealSql=${fakedRealSql}, keyLeak=${envKeyLeak}`,
      'P0',
    );

    // 7. Static security scan (0 plaintext keys, 0 real SQL Server connections)
    const sourceFiles = walkFiles(ROOT);
    const secretHits = [];
    const sqlHits = [];
    for (const file of sourceFiles) {
      const rel = path.relative(ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      for (const p of SECRET_PATTERNS) {
        p.re.lastIndex = 0;
        if (p.re.test(content)) secretHits.push(`${rel} (${p.name})`);
      }
      // Exclude docs/md from SQL pattern check so documentation warnings don't false-positive
      if (!/\.md$/i.test(file)) {
        for (const p of REAL_SQL_PATTERNS) {
          p.re.lastIndex = 0;
          if (p.re.test(content)) sqlHits.push(`${rel} (${p.name})`);
        }
      }
    }

    record(
      'SEC-01',
      '全仓库静态扫描：0 明文 API 密钥',
      secretHits.length === 0,
      secretHits.length === 0 ? `scanned ${sourceFiles.length} files, 0 hits` : `hits: ${secretHits.join('; ')}`,
      'P0',
    );

    record(
      'SEC-02',
      '全仓库静态扫描：0 真实 SQL Server 驱动或直连调用',
      sqlHits.length === 0,
      sqlHits.length === 0 ? `scanned ${sourceFiles.length} files, 0 hits` : `hits: ${sqlHits.join('; ')}`,
      'P0',
    );

    // 8. Verify /runtime/e24/index.html dynamic injection without modifying public/e24
    const e24Html = await fetchJson('/runtime/e24/index.html');
    const hasInjection = e24Html.status === 200 && e24Html.text.includes('ag11-e24-injected.js');
    record(
      'API-10',
      '/runtime/e24/index.html 动态注入 ag11-e24-injected.js',
      hasInjection,
      `status=${e24Html.status}, injected=${hasInjection}`,
      'P0',
    );
  } finally {
    if (serverHandle) {
      killServer(serverHandle.child);
      console.log(`[API] Stopped AG11 test server on port ${PORT}.`);
    }
    const outPath = path.join(EVIDENCE_DIR, 'api-and-isolation-report.json');
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2), 'utf8');
    console.log(`\n[API] Summary: ${results.summary.passed}/${results.summary.total} passed, ${results.summary.failed} failed.`);
    console.log(`[API] Report written to ${outPath}`);
    if (results.summary.failed > 0) {
      process.exitCode = 1;
    }
  }
}

runTests().catch((err) => {
  console.error('[API] Fatal error:', err);
  process.exitCode = 1;
});
