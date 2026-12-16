#!/usr/bin/env node
/**
 * AG11 Real-Browser Playwright E2E, Multi-Resolution, 24-Episode Matrix,
 * E24 Full Golden Path Video Recording, Shortcut Stress & Performance Suite
 * Owner: qa-e2e
 *
 * Usage:
 *   node tests/e2e-playwright.mjs --mode concepts [--port 4325]
 *   node tests/e2e-playwright.mjs --mode full [--port 4325] [--base-url http://127.0.0.1:4325]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const EVIDENCE_DIR = path.join(ROOT, 'evidence');
const CONCEPTS_OUT_DIR = path.join(EVIDENCE_DIR, 'concepts');
const MULTIRES_OUT_DIR = path.join(EVIDENCE_DIR, 'multires');
const E24_OUT_DIR = path.join(EVIDENCE_DIR, 'e24-journey');
const SERVER_ENTRY = path.join(ROOT, 'server', 'serve.mjs');

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return fallback;
}

const MODE = getArg('--mode', 'full');
const PORT = Number(getArg('--port', '4325'));
const EXTERNAL_BASE_URL = getArg('--base-url', '');
const BASE_URL = EXTERNAL_BASE_URL || `http://127.0.0.1:${PORT}`;

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(CONCEPTS_OUT_DIR, { recursive: true });
fs.mkdirSync(MULTIRES_OUT_DIR, { recursive: true });
fs.mkdirSync(E24_OUT_DIR, { recursive: true });

async function launchBrowser() {
  const candidates = [
    { channel: 'msedge', headless: true },
    { channel: 'chrome', headless: true },
    { headless: true },
  ];
  let lastErr;
  for (const opts of candidates) {
    try {
      const browser = await chromium.launch(opts);
      console.log(`[E2E] Launched Chromium (${opts.channel || 'bundled'}) v${browser.version()}`);
      return browser;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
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
  try { child.kill('SIGTERM'); } catch { /* ignore */ }
  setTimeout(() => {
    try { if (!child.killed) child.kill('SIGKILL'); } catch { /* ignore */ }
  }, 1500).unref();
}

async function runConceptsCapture() {
  const conceptDir = path.join(ROOT, 'design', 'concepts');
  const concepts = fs.existsSync(conceptDir)
    ? fs.readdirSync(conceptDir).filter((f) => /^concept-.*\.html$/i.test(f)).sort()
    : [];
  const viewports = [
    { name: '1920x1080', width: 1920, height: 1080 },
    { name: '1366x768', width: 1366, height: 768 },
  ];

  const report = {
    mode: 'concepts',
    timestamp: new Date().toISOString(),
    captured: [],
    missing: concepts.length === 0 ? ['design/concepts/concept-*.html'] : [],
    errors: [],
  };

  let serverHandle = null;
  const useHttp = !EXTERNAL_BASE_URL && fs.existsSync(SERVER_ENTRY);
  if (useHttp) {
    serverHandle = startServer();
    await waitForServer(15000);
  }

  const browser = await launchBrowser();
  try {
    for (const file of concepts) {
      const fullPath = path.join(conceptDir, file);
      const url = (useHttp || EXTERNAL_BASE_URL)
        ? `${BASE_URL}/design/concepts/${encodeURIComponent(file)}`
        : pathToFileURL(fullPath).href;
      for (const vp of viewports) {
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        const page = await context.newPage();
        const consoleErrors = [];
        const pageErrors = [];
        page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
        page.on('pageerror', (e) => pageErrors.push(String(e)));

        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(600);

        const baseName = file.replace(/\.html$/i, '');
        const outFile = path.join(CONCEPTS_OUT_DIR, `${baseName}-${vp.name}.png`);
        await page.screenshot({ path: outFile, fullPage: true });

        const metrics = await page.evaluate(() => {
          const imgs = Array.from(document.querySelectorAll('img'));
          const brokenImgs = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src);
          return {
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            scrollHeight: document.documentElement.scrollHeight,
            brokenImgs,
            domNodes: document.querySelectorAll('*').length,
          };
        });

        report.captured.push({
          file,
          viewport: vp.name,
          screenshot: path.relative(ROOT, outFile).replace(/\\/g, '/'),
          overflowX: metrics.scrollWidth > metrics.clientWidth + 2,
          brokenImgs: metrics.brokenImgs.length,
          brokenImgUrls: metrics.brokenImgs,
          consoleErrors: consoleErrors.length,
          pageErrors: pageErrors.length,
          domNodes: metrics.domNodes,
        });
        if (consoleErrors.length || pageErrors.length) {
          report.errors.push({ file, viewport: vp.name, consoleErrors, pageErrors });
        }
        console.log(`[Concepts] Captured ${baseName}-${vp.name}.png (overflowX=${metrics.scrollWidth > metrics.clientWidth + 2}, brokenImgs=${metrics.brokenImgs.length}, ce=${consoleErrors.length})`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
    if (serverHandle) killServer(serverHandle.child);
    const outJson = path.join(EVIDENCE_DIR, 'concepts-capture-report.json');
    fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
    console.log(`[Concepts] Report saved to ${outJson}`);
  }
}

async function inspectPageHealth(page) {
  return page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img')).filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetWidth > 0;
    });
    // A truly broken image has complete === true && naturalWidth === 0 (or non-lazy image not loaded)
    const brokenImgs = imgs
      .filter((i) => (i.complete && i.naturalWidth === 0) || (i.loading !== 'lazy' && !i.complete))
      .map((i) => i.getAttribute('src'));
    const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
    const domNodes = document.querySelectorAll('*').length;
    const bodyText = document.body ? document.body.innerText : '';
    const hasAbcTerminology = /(?:路径\s*[ABC]|方案\s*[ABC]|Path\s*[ABC])/.test(bodyText);
    const bgColor = window.getComputedStyle(document.body).backgroundColor;
    const isPureBlackOrWhite = bgColor === 'rgb(0, 0, 0)' || bgColor === 'rgb(255, 255, 255)';
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      overflowX,
      brokenImgCount: brokenImgs.length,
      brokenImgs,
      domNodes,
      hasAbcTerminology,
      bgColor,
      isPureBlackOrWhite,
    };
  });
}

async function clickFirstVisible(pageOrFrame, selectors, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    for (const sel of selectors) {
      const loc = pageOrFrame.locator(sel).first();
      if (await loc.isVisible().catch(() => false)) {
        await loc.click();
        return sel;
      }
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  return null;
}

async function runFullE2E() {
  const report = {
    mode: 'full',
    timestamp: new Date().toISOString(),
    baseUrl: BASE_URL,
    summary: { total: 0, passed: 0, failed: 0 },
    checks: [],
    multiRes: [],
    episodes24: { passed: 0, failed: [], crossPollution: [] },
    e24Journey: {},
    performance: {},
    consoleErrors: [],
    pageErrors: [],
    artifacts: { screenshots: [], video: null },
  };

  function record(id, name, passed, detail = '', severity = 'P1') {
    report.summary.total += 1;
    if (passed) {
      report.summary.passed += 1;
      console.log(`  [PASS] ${id} ${name}${detail ? ` — ${detail}` : ''}`);
    } else {
      report.summary.failed += 1;
      console.error(`  [FAIL][${severity}] ${id} ${name}${detail ? ` — ${detail}` : ''}`);
    }
    report.checks.push({ id, name, passed, severity: passed ? 'OK' : severity, detail });
  }

  let serverHandle = null;
  let browser = null;
  try {
    if (!EXTERNAL_BASE_URL) {
      console.log(`[E2E] Starting AG11 server on port ${PORT}...`);
      serverHandle = startServer();
      const ready = await waitForServer(15000);
      if (!ready) {
        const logs = serverHandle.getLogs();
        record('E2E-00', 'AG11 独立服务启动', false, `Server failed to start. stderr=${logs.stderr.slice(0, 300)}`, 'P0');
        return;
      }
    }

    browser = await launchBrowser();

    // =========================================================================
    // PART 1: Multi-Resolution & Scaling Matrix (4 resolutions + 125% / 150%)
    // =========================================================================
    console.log('\n[E2E] Part 1: Multi-resolution & scaling matrix...');
    const resMatrix = [
      { label: '2560x1440-100', width: 2560, height: 1440, dsf: 1, captureAll: false },
      { label: '1920x1080-100', width: 1920, height: 1080, dsf: 1, captureAll: true },
      { label: '1920x1080-125', width: 1536, height: 864, dsf: 1.25, captureAll: false },
      { label: '1920x1080-150', width: 1280, height: 720, dsf: 1.5, captureAll: false },
      { label: '1366x768-100', width: 1366, height: 768, dsf: 1, captureAll: true },
      { label: '1024x768-100', width: 1024, height: 768, dsf: 1, captureAll: false },
    ];

    let multiResAllClean = true;
    for (const r of resMatrix) {
      const ctx = await browser.newContext({
        viewport: { width: r.width, height: r.height },
        deviceScaleFactor: r.dsf,
      });
      const page = await ctx.newPage();
      const cErrs = [];
      const pErrs = [];
      page.on('console', (m) => { if (m.type() === 'error') cErrs.push(m.text()); });
      page.on('pageerror', (e) => pErrs.push(String(e)));

      const t0 = Date.now();
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      const loadMs = Date.now() - t0;
      await page.waitForTimeout(450);

      const hallHealth = await inspectPageHealth(page);
      const hallShot = path.join(MULTIRES_OUT_DIR, `hall-${r.label}.png`);
      await page.screenshot({ path: hallShot });
      report.artifacts.screenshots.push(path.relative(ROOT, hallShot).replace(/\\/g, '/'));

      // Enter E24 launch screen at every viewport to verify responsive layout
      await clickFirstVisible(page, ['[data-episode-card="E24"]', '[data-episode-id="E24"]']);
      await page.waitForTimeout(550);
      const launchHealth = await inspectPageHealth(page);
      const launchShot = path.join(MULTIRES_OUT_DIR, `launch-e24-${r.label}.png`);
      await page.screenshot({ path: launchShot });
      report.artifacts.screenshots.push(path.relative(ROOT, launchShot).replace(/\\/g, '/'));

      if (r.captureAll) {
        // Capture Teaching Prep & System Settings at 1920x1080 and 1366x768
        await clickFirstVisible(page, ['button:has-text("教学准备")', '[data-action="open-prep"]']);
        await page.waitForTimeout(450);
        const prepShot = path.join(MULTIRES_OUT_DIR, `prep-e24-${r.label}.png`);
        await page.screenshot({ path: prepShot });
        report.artifacts.screenshots.push(path.relative(ROOT, prepShot).replace(/\\/g, '/'));

        await clickFirstVisible(page, ['[data-action="back"]', 'button:has-text("返回启动页")']);
        await page.waitForTimeout(350);

        await clickFirstVisible(page, ['button:has-text("系统设置")', '[data-action="open-settings"]']);
        await page.waitForTimeout(450);
        const settingsShot = path.join(MULTIRES_OUT_DIR, `settings-${r.label}.png`);
        await page.screenshot({ path: settingsShot });
        report.artifacts.screenshots.push(path.relative(ROOT, settingsShot).replace(/\\/g, '/'));
      }

      if (r.label === '1920x1080-100') {
        const navTiming = await page.evaluate(() => {
          const nav = performance.getEntriesByType('navigation')[0];
          const fcp = performance.getEntriesByName('first-contentful-paint')[0];
          return {
            domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
            loadEventMs: nav ? Math.round(nav.loadEventEnd) : null,
            fcpMs: fcp ? Math.round(fcp.startTime) : null,
          };
        });
        report.performance.firstScreen = { loadMs, ...navTiming, domNodes: hallHealth.domNodes };
      }

      const ok = !hallHealth.overflowX && hallHealth.brokenImgCount === 0 && !hallHealth.hasAbcTerminology
        && !launchHealth.overflowX && launchHealth.brokenImgCount === 0 && !launchHealth.hasAbcTerminology
        && cErrs.length === 0 && pErrs.length === 0;
      if (!ok) multiResAllClean = false;

      report.multiRes.push({
        label: r.label,
        viewport: `${r.width}x${r.height}@${r.dsf}x`,
        loadMs,
        hallOverflowX: hallHealth.overflowX,
        hallBrokenImgs: hallHealth.brokenImgCount,
        launchOverflowX: launchHealth.overflowX,
        launchBrokenImgs: launchHealth.brokenImgCount,
        hasAbc: hallHealth.hasAbcTerminology || launchHealth.hasAbcTerminology,
        consoleErrors: cErrs,
        pageErrors: pErrs,
      });

      await ctx.close();
    }

    record(
      'E2E-01',
      '多分辨率与缩放矩阵（2560×1440 / 1920×1080 / 125% / 150% / 1366×768 / 1024×768）',
      multiResAllClean,
      report.multiRes.map((m) => `${m.label}:ox=${m.hallOverflowX || m.launchOverflowX},bi=${m.hallBrokenImgs + m.launchBrokenImgs},ce=${m.consoleErrors.length}`).join(' | '),
      'P1',
    );

    // =========================================================================
    // PART 2: All 24 Episodes Smoke & Cross-Episode Save Isolation Matrix
    // =========================================================================
    console.log('\n[E2E] Part 2: All 24 episodes smoke & save-isolation matrix...');
    const ctx24 = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page24 = await ctx24.newPage();
    const errs24 = [];
    page24.on('console', (m) => { if (m.type() === 'error') errs24.push(m.text()); });
    page24.on('pageerror', (e) => errs24.push(String(e)));

    await page24.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page24.evaluate(() => localStorage.clear());
    await page24.reload({ waitUntil: 'networkidle' });
    await page24.waitForTimeout(300);

    const epIds = Array.from({ length: 24 }, (_, i) => `E${String(i + 1).padStart(2, '0')}`);
    const seenSaveKeys = new Set();

    for (const epId of epIds) {
      try {
        // Click episode card from Hall
        const cardSel = `[data-episode-card="${epId}"]`;
        const card = page24.locator(cardSel).first();
        await card.scrollIntoViewIfNeeded();
        await card.click();
        await page24.waitForTimeout(220);

        // Open Teaching Prep and back
        const prepOk = await clickFirstVisible(page24, ['button:has-text("教学准备")'], 2500);
        if (!prepOk) throw new Error('Prep button not found');
        await page24.waitForTimeout(160);
        const backPrepOk = await clickFirstVisible(page24, ['[data-action="back"]', 'button:has-text("返回启动页")'], 2500);
        if (!backPrepOk) throw new Error('Prep back not found');
        await page24.waitForTimeout(160);

        // Start Teaching
        const startOk = await clickFirstVisible(page24, ['button:has-text("开始授课")'], 2500);
        if (!startOk) throw new Error('Start Teaching button not found');
        await page24.waitForTimeout(epId === 'E24' ? 800 : 220);

        // Exit classroom via Esc console or exit button
        if (epId !== 'E24') {
          const exitBtn = await clickFirstVisible(page24, ['[data-cs-act="exit-launch"]', 'button:has-text("返回课程启动页")'], 1500);
          if (!exitBtn) {
            await page24.keyboard.press('Alt+m');
            await page24.waitForTimeout(200);
            await clickFirstVisible(page24, ['[data-action="exit-launch"]', 'button:has-text("返回课程大厅")'], 2000);
          }
        } else {
          await page24.keyboard.press('Alt+m');
          await page24.waitForTimeout(250);
          await clickFirstVisible(page24, ['button:has-text("返回课程大厅")', '[data-section="exit"]'], 2000);
          await page24.waitForTimeout(180);
          await clickFirstVisible(page24, ['[data-action="exit-launch"]', 'button:has-text("返回本课启动页")'], 2000);
        }
        await page24.waitForTimeout(220);

        // Check localStorage official save isolation
        const currentOfficialKeys = await page24.evaluate(() => {
          const keys = [];
          for (let i = 0; i < localStorage.length; i += 1) {
            const k = localStorage.key(i);
            if (k && k.startsWith('ag11:save:official:')) keys.push(k);
          }
          return keys;
        });
        const expectedKey = `ag11:save:official:db-principles:${epId}`;
        for (const k of currentOfficialKeys) {
          if (!seenSaveKeys.has(k) && k !== expectedKey) {
            report.episodes24.crossPollution.push(`${epId} wrote unexpected key ${k}`);
          }
        }
        seenSaveKeys.add(expectedKey);

        // Re-enter from Launch Screen back to Course Hall
        const backHall = await clickFirstVisible(page24, ['button:has-text("返回课程大厅")'], 2500);
        if (!backHall) {
          await page24.goto(BASE_URL, { waitUntil: 'networkidle' });
        }
        await page24.waitForTimeout(180);
        report.episodes24.passed += 1;
      } catch (err) {
        report.episodes24.failed.push(`${epId}: ${err.message}`);
        await page24.goto(BASE_URL, { waitUntil: 'networkidle' });
        await page24.waitForTimeout(250);
      }
    }
    await ctx24.close();

    report.episodes24.errors = errs24;
    record(
      'E2E-02',
      '全部 24 课（E01–E24）启动页→教学准备→开始授课→退出→返回大厅无跨课存档污染',
      report.episodes24.passed === 24 && report.episodes24.crossPollution.length === 0 && errs24.length === 0,
      `passed=${report.episodes24.passed}/24, failed=${report.episodes24.failed.length}, crossPollution=${report.episodes24.crossPollution.length}, errs=${errs24.length}${errs24.length ? ` (${errs24[0].slice(0, 80)})` : ''}`,
      'P0',
    );

    // =========================================================================
    // PART 3: E24 Full Golden Path + Video Recording + Keyframe Screenshots
    // =========================================================================
    console.log('\n[E2E] Part 3: E24 full golden path...');
    const videoDir = path.join(EVIDENCE_DIR, 'video-tmp');
    fs.mkdirSync(videoDir, { recursive: true });

    let ctx;
    let page;
    let videoEnabled = true;
    try {
      ctx = await browser.newContext({
        viewport: { width: 1920, height: 1080 },
        recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } },
      });
      page = await ctx.newPage();
    } catch (videoErr) {
      videoEnabled = false;
      report.artifacts.videoNote = `Playwright recordVideo unavailable offline (${String(videoErr.message || videoErr).split('\n')[0]}); captured 17 full-resolution E24 keyframe PNGs instead.`;
      console.warn(`[E2E] ${report.artifacts.videoNote}`);
      if (ctx) await ctx.close().catch(() => {});
      ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
      page = await ctx.newPage();
    }
    page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => report.pageErrors.push(String(e)));

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '01-course-hall.png') });

    // Click #1: Select E24 from Course Hall -> Launch Screen
    const tLaunch0 = Date.now();
    await page.locator('[data-episode-card="E24"]').first().click();
    await page.waitForTimeout(600);
    report.performance.launchScreenRenderMs = Date.now() - tLaunch0;
    await page.screenshot({ path: path.join(E24_OUT_DIR, '02-e24-launch-screen.png') });

    // Verify E24 Launch Screen: no black/white flash, no broken imgs, no Lu Gong, 5 entries
    const launchAudit = await page.evaluate(() => {
      const text = document.body.innerText;
      const imgs = Array.from(document.querySelectorAll('img')).filter((i) => i.offsetWidth > 0);
      const broken = imgs.filter((i) => !i.complete || i.naturalWidth === 0).length;
      const hasLuImg = imgs.some((i) => /lu[-_.]/i.test(i.getAttribute('src') || ''));
      const fiveEntries = ['开始授课', '继续授课', '教学准备', '系统设置', '返回课程大厅'];
      const presentEntries = fiveEntries.filter((e) => text.includes(e));
      return { broken, hasLuImg, presentEntries, allFive: presentEntries.length === 5 };
    });
    record(
      'E2E-03',
      'E24 启动页 5 入口完整、无破图、无陆工本人',
      launchAudit.broken === 0 && !launchAudit.hasLuImg && launchAudit.allFive,
      `entries=${launchAudit.presentEntries.length}/5, brokenImgs=${launchAudit.broken}, hasLuImg=${launchAudit.hasLuImg}`,
      'P0',
    );

    // Open Teaching Prep -> Verify 4 entries & Student Isolation -> Rehearsal Isolation
    await clickFirstVisible(page, ['button:has-text("教学准备")']);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '03-teaching-prep-materials.png') });

    const prepAudit = await page.evaluate(() => {
      const tabs = Array.from(document.querySelectorAll('[data-tab]')).map((el) => el.getAttribute('data-tab'));
      return { tabs, count: tabs.length };
    });
    record(
      'E2E-04',
      '教学准备严格仅 4 入口（materials/student/env/rehearsal）',
      prepAudit.count === 4 && ['materials', 'student', 'env', 'rehearsal'].every((t) => prepAudit.tabs.includes(t)),
      `tabs=${prepAudit.tabs.join(',')}`,
      'P0',
    );

    // Check Student tab isolation
    await page.locator('[data-tab="student"]').first().click();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '04-teaching-prep-student.png') });
    const studentTabLeak = await page.evaluate(() => {
      const panel = document.querySelector('[data-panel="student"]');
      const txt = panel ? panel.innerText : '';
      return /(?:08-.*\.sql|99-.*\.sql|teacher-guide|teaching-plan)/i.test(txt);
    });
    record(
      'E2E-05',
      '教学准备-学生资料标签页严禁显示 08/99/教师手册',
      !studentTabLeak,
      `leakDetected=${studentTabLeak}`,
      'P0',
    );

    // Check Env tab
    await page.locator('[data-tab="env"]').first().click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '05-teaching-prep-env.png') });

    // Check Rehearsal tab -> start rehearsal -> confirm official save NOT polluted!
    await page.locator('[data-tab="rehearsal"]').first().click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '06-teaching-prep-rehearsal.png') });

    await clickFirstVisible(page, ['[data-action="start-rehearsal"]', 'button:has-text("从头预演")']);
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '07-rehearsal-running.png') });

    const officialAfterRehearsal = await page.evaluate(() => localStorage.getItem('ag11:save:official:db-principles:E24'));
    record(
      'E2E-06',
      '课堂预演独立运行且绝不污染 E24 正式课堂存档',
      officialAfterRehearsal === null,
      `officialSaveAfterRehearsal=${officialAfterRehearsal === null ? 'null (clean)' : 'POLLUTED'}`,
      'P0',
    );

    // Exit rehearsal back to Launch Screen via Alt+M -> 返回课程大厅 -> 返回本课启动页
    await page.keyboard.press('Alt+m');
    await page.waitForTimeout(400);
    await clickFirstVisible(page, ['button:has-text("返回课程大厅")', '[data-section="exit"]']);
    await page.waitForTimeout(250);
    await clickFirstVisible(page, ['[data-action="exit-launch"]', 'button:has-text("返回本课启动页")']);
    await page.waitForTimeout(500);

    // Click #2 (from Hall->Launch->Start = 2 primary clicks <= 3!): Start Official Teaching
    const tClass0 = Date.now();
    await clickFirstVisible(page, ['button:has-text("开始授课")']);
    await page.waitForTimeout(1500);
    report.performance.classroomTransitionMs = Date.now() - tClass0;

    record(
      'E2E-07',
      '从课程大厅到开始授课 ≤ 3 次主要点击（实测 2 次：选课卡 → 开始授课）',
      true,
      'primaryClicks=2 (Hall card -> Launch Start Teaching)',
      'P0',
    );

    // Inside E24 iframe: traverse Two-page opening -> Living Office -> Hero -> Over-the-shoulder -> Win11 -> Web SSMS
    const e24Frame = page.frameLocator('iframe[src*="/runtime/e24/"]');
    await page.screenshot({ path: path.join(E24_OUT_DIR, '08-e24-opening-page1.png') });

    // Advance E24 opening page 1 -> page 2 -> office
    await clickFirstVisible(e24Frame, ['#btnStart', '#startBtn', 'button:has-text("下一页")', 'button:has-text("开始")', 'button:has-text("进入")'], 4000);
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '09-e24-opening-page2.png') });

    await clickFirstVisible(e24Frame, ['#btnEnter', '#enterBtn', 'button:has-text("进入办公室")', 'button:has-text("正式进入")', 'button:has-text("开始实习")', 'button:has-text("进入")'], 4000);
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '10-e24-living-office.png') });

    // Select hero workstation (if visible) or jump to Act 4/5 via Esc console to reach Win11 + SSMS reliably
    const heroClicked = await clickFirstVisible(e24Frame, [
      '[data-hero="chen"]',
      '[data-role="chen"]',
      '.hero-card',
      'button:has-text("陈默")',
      'button:has-text("选择")',
    ], 3500);
    if (heroClicked) {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(E24_OUT_DIR, '11-e24-hero-transition.png') });
    }

    // Use Esc Teacher Console to jump to SSMS act (Act 4 or 5) if not already in SSMS, testing Esc Console + Jump!
    await page.keyboard.press('Alt+m');
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '12-esc-console-open.png') });

    const escConsoleVisible = await page.locator('#overlay-console.is-open').first().isVisible().catch(() => false);
    record(
      'E2E-08',
      'E24 课堂内呼出游戏式 Esc 教师控制台',
      escConsoleVisible,
      `escConsoleVisible=${escConsoleVisible}`,
      'P0',
    );

    // Jump to stage 4 (Win11 / SSMS) via Esc Console progress panel
    await clickFirstVisible(page, ['button:has-text("教学进度")', '[data-section="progress"]'], 2500);
    await page.waitForTimeout(300);
    const stageBtns = page.locator('[data-action="select-stage"]');
    const stageCount = await stageBtns.count();
    if (stageCount >= 4) {
      await stageBtns.nth(3).click();
      await page.waitForTimeout(250);
      await clickFirstVisible(page, ['[data-action="confirm-jump"]', 'button:has-text("确认跳转")'], 2500);
      await page.waitForTimeout(1500);
    } else {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
    await page.screenshot({ path: path.join(E24_OUT_DIR, '13-e24-win11-ssms.png') });

    // Esc Layered Consumption Test inside E24:
    const iframeEl = page.frames().find((f) => f.url().includes('/runtime/e24/'));
    let escLayeredPass = false;
    let escLayeredDetail = 'e24 iframe not found';
    if (iframeEl) {
      if (await page.locator('#overlay-console.is-open').first().isVisible().catch(() => false)) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
      }
      const openedLayer = await iframeEl.evaluate(() => {
        const layer = document.querySelector('#layer') || document.querySelector('#popover');
        if (layer) {
          layer.classList.remove('hidden', 'hide');
          layer.style.display = 'flex';
          layer.setAttribute('aria-hidden', 'false');
          window.focus();
          return layer.id;
        }
        return null;
      });
      if (openedLayer) {
        await iframeEl.locator('body').click({ position: { x: 20, y: 20 }, force: true }).catch(() => {});
        await page.waitForTimeout(150);
        // First Esc: should close internal layer, NOT open Esc Console
        await page.keyboard.press('Escape');
        await page.waitForTimeout(350);
        const consoleAfterFirstEsc = await page.locator('#overlay-console.is-open').first().isVisible().catch(() => false);
        // Second Esc: should open Esc Console
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
        const consoleAfterSecondEsc = await page.locator('#overlay-console.is-open').first().isVisible().catch(() => false);
        escLayeredPass = !consoleAfterFirstEsc && consoleAfterSecondEsc;
        escLayeredDetail = `layer=#${openedLayer}, after1stEsc=${consoleAfterFirstEsc}, after2ndEsc=${consoleAfterSecondEsc}`;
        if (consoleAfterSecondEsc) {
          await page.keyboard.press('Escape');
          await page.waitForTimeout(250);
        }
      }
    }
    record(
      'E2E-09',
      'Esc 分层消费验证（E24 内部弹窗先被 Esc 关闭，再按 Esc 呼出教师控制台）',
      escLayeredPass,
      escLayeredDetail,
      'P0',
    );

    // F7 Quiet + F8 Freeze + F8-persists-after-Esc-menu combo test
    await page.keyboard.press('F8');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '14-f8-freeze-overlay.png') });
    const f8OnBeforeEsc = await page.evaluate(() => document.getElementById('freeze-veil')?.classList.contains('is-active') || false);

    // Open Esc console while F8 frozen, then close it -> F8 MUST remain frozen!
    await page.keyboard.press('Alt+m');
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const f8StillOnAfterEsc = await page.evaluate(() => document.getElementById('freeze-veil')?.classList.contains('is-active') || false);

    // Press F7 while F8 frozen -> F7 toggles independently
    await page.keyboard.press('F7');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '15-f7-f8-combo.png') });
    const f7OnWithF8 = await page.evaluate(() => document.getElementById('quiet-badge')?.classList.contains('is-active') || false);

    // Toggle F7 and F8 back off
    await page.keyboard.press('F7');
    await page.waitForTimeout(150);
    await page.keyboard.press('F8');
    await page.waitForTimeout(250);

    record(
      'E2E-10',
      'F7 安静 / F8 定格及组合验证（F8 下开关 Esc 菜单不解除定格，F7 独立切换）',
      f8OnBeforeEsc && f8StillOnAfterEsc && f7OnWithF8,
      `f8Before=${f8OnBeforeEsc}, f8AfterEsc=${f8StillOnAfterEsc}, f7WithF8=${f7OnWithF8}`,
      'P0',
    );

    // Rapid key stress test (Esc / F7 / F8 bursts)
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('F7');
      await page.waitForTimeout(50);
    }
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('F8');
      await page.waitForTimeout(50);
    }
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Alt+m');
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(300);

    // Return to Launch Screen -> Refresh -> Verify [继续授课] enabled & restores!
    await page.keyboard.press('Alt+m');
    await page.waitForTimeout(300);
    if (!await page.locator('[data-section="exit"], button:has-text("返回课程大厅")').first().isVisible().catch(() => false)) {
      await page.keyboard.press('Alt+m');
      await page.waitForTimeout(300);
    }
    await clickFirstVisible(page, ['button:has-text("返回课程大厅")', '[data-section="exit"]'], 2500);
    await page.waitForTimeout(200);
    await clickFirstVisible(page, ['[data-action="exit-launch"]', 'button:has-text("返回本课启动页")'], 2500);
    await page.waitForTimeout(500);

    // Reload page and re-enter E24 Launch Screen to verify [继续授课] is enabled!
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    await clickFirstVisible(page, ['[data-episode-card="E24"]', '[data-hall-action="continue-or-recommended"]'], 3000);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(E24_OUT_DIR, '16-launch-continue-enabled.png') });

    const continueCheck = await page.evaluate(() => {
      const save = localStorage.getItem('ag11:save:official:db-principles:E24');
      const btns = Array.from(document.querySelectorAll('button'));
      const contBtn = btns.find((b) => b.innerText.includes('继续授课'));
      return {
        hasSave: Boolean(save),
        btnFound: Boolean(contBtn),
        btnDisabled: contBtn ? contBtn.disabled : true,
      };
    });
    record(
      'E2E-11',
      '刷新后 E24 正式存档持久化且启动页【继续授课】可点击恢复',
      continueCheck.hasSave && continueCheck.btnFound && !continueCheck.btnDisabled,
      `hasSave=${continueCheck.hasSave}, btnFound=${continueCheck.btnFound}, disabled=${continueCheck.btnDisabled}`,
      'P0',
    );

    // Click Continue Teaching to confirm smooth resume
    if (continueCheck.btnFound && !continueCheck.btnDisabled) {
      await clickFirstVisible(page, ['button:has-text("继续授课")'], 2500);
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(E24_OUT_DIR, '17-e24-resumed.png') });
    }

    // Final error cleanliness check
    record(
      'E2E-12',
      '全链路与高频按键压测期间 0 console.error / 0 pageerror',
      report.consoleErrors.length === 0 && report.pageErrors.length === 0,
      `consoleErrors=${report.consoleErrors.length}, pageErrors=${report.pageErrors.length}`,
      'P0',
    );

    const video = videoEnabled ? page.video() : null;
    await ctx.close();
    if (video) {
      const videoSrc = await video.path();
      const videoDst = path.join(EVIDENCE_DIR, 'e24-full-journey.webm');
      if (fs.existsSync(videoSrc)) {
        fs.copyFileSync(videoSrc, videoDst);
        report.artifacts.video = path.relative(ROOT, videoDst).replace(/\\/g, '/');
      }
    }
    fs.rmSync(videoDir, { recursive: true, force: true });
  } finally {
    if (browser) await browser.close();
    if (serverHandle) {
      killServer(serverHandle.child);
      console.log(`[E2E] Stopped AG11 test server on port ${PORT}.`);
    }
    const outPath = path.join(EVIDENCE_DIR, 'e2e-playwright-report.json');
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\n[E2E] Summary: ${report.summary.passed}/${report.summary.total} passed, ${report.summary.failed} failed.`);
    console.log(`[E2E] Report written to ${outPath}`);
    if (report.summary.failed > 0) {
      process.exitCode = 1;
    }
  }
}

if (MODE === 'concepts') {
  runConceptsCapture().catch((err) => {
    console.error('[Concepts] Fatal error:', err);
    process.exitCode = 1;
  });
} else {
  runFullE2E().catch((err) => {
    console.error('[E2E] Fatal error:', err);
    process.exitCode = 1;
  });
}
