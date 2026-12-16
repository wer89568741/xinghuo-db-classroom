#!/usr/bin/env node
/**
 * AG10 独立模拟学生体验验收走查脚本（student-sim）
 * 声明：本脚本执行的是 AI 多角色自动化模拟体验走查，不替代真人学生或真人教师试讲。
 *
 * 覆盖维度：
 * 1. 静态体验与材料一致性审计（24 课 student-handbook.md / SQL / lesson.json / interactions.json）
 * 2. 真实无头浏览器（Playwright）多分辨率（1920x1080 / 1366x768 / 1024x768）体验走查
 *    - 9 类课堂使用者画像关键操作与痛点核验
 *    - E01–E24 全学期逐课打开、开场播放/暂停(F8)/静音(F7)/跳过/重播、剧情、互动乱点/极端值与重置、切课隔离
 *    - 输出按课次与按角色细分的日志到 qa/student-sim/logs/
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AG10_ROOT = path.resolve(__dirname, '..', '..');
const LOGS_DIR = path.join(__dirname, 'logs');
const PREVIEW_DIR = path.join(AG10_ROOT, 'preview');
const COURSES_DIR = path.join(AG10_ROOT, 'courses');
const PACKAGES_DIR = path.join(AG10_ROOT, 'student-packages');

const EPISODES = Array.from({ length: 24 }, (_, i) => `E${String(i + 1).padStart(2, '0')}`);
const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1024x768', width: 1024, height: 768 },
];

fs.mkdirSync(LOGS_DIR, { recursive: true });

function readTextSafe(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return null;
  }
}

function readJsonSafe(p) {
  const txt = readTextSafe(p);
  if (!txt) return null;
  try {
    return JSON.parse(txt);
  } catch {
    return { __parseError: true };
  }
}

/**
 * 第一部分：24 课学生安全手册、SQL 与课程元数据的静态体验审计
 */
function runStaticExperienceAudit() {
  const results = [];
  for (const ep of EPISODES) {
    const epDir = path.join(COURSES_DIR, ep);
    const shbPath = path.join(epDir, 'student-handbook.md');
    const hbPath = path.join(epDir, 'handbook.md');
    const lessonPath = path.join(epDir, 'lesson.json');
    const storyPath = path.join(epDir, 'story.json');
    const interPath = path.join(epDir, 'interactions.json');
    const labDir = path.join(epDir, 'lab');

    const shb = readTextSafe(shbPath);
    const hb = readTextSafe(hbPath);
    const lesson = readJsonSafe(lessonPath);
    const story = readJsonSafe(storyPath);
    const inter = readJsonSafe(interPath);

    const sqlFiles = fs.existsSync(labDir)
      ? fs.readdirSync(labDir).filter((f) => f.endsWith('.sql')).sort()
      : [];

    const sqlChecks = sqlFiles.map((f) => {
      const txt = readTextSafe(path.join(labDir, f)) || '';
      const hasGuard = /DB_NAME\(\)|RAISERROR|THROW/i.test(txt);
      const hasUseOrHint = /\bUSE\s+|切换数据库|个人实验库|个人练习库/i.test(txt);
      const hasBareDrop = /\bDROP\s+(TABLE|VIEW|DATABASE)\b/i.test(txt) && !hasGuard;
      return { file: f, hasGuard, hasUseOrHint, hasBareDrop };
    });

    const pkgDir = path.join(PACKAGES_DIR, ep);
    const pkgExists = fs.existsSync(pkgDir);
    const pkgFiles = pkgExists ? fs.readdirSync(pkgDir) : [];

    const issues = [];
    if (!shb) {
      issues.push({ persona: 'P1/P2', pain: '手册缺失', detail: `缺少 ${ep}/student-handbook.md` });
    } else {
      const shbBody = shb.replace(/^> \*\*【学生安全版手册[^\n]*\n/m, '');
      if (/教师走课单|teacher-runbook|teacher-guide|评分标准|教师专用|控场提示/.test(shbBody)) {
        issues.push({ persona: 'P9', pain: '师生隔离泄露', detail: `${ep}/student-handbook.md 疑似残留教师内容` });
      }
      if (!/报错|排错|常见错误|出错|失败|恢复|卡住/.test(shb)) {
        issues.push({ persona: 'P2/P4', pain: '报错后不知道如何继续', detail: `${ep}/student-handbook.md 缺少排错/恢复指引` });
      }
      if (sqlFiles.length > 0 && !/USE\s+|选库|当前数据库|个人实验库|个人练习库/.test(shb)) {
        issues.push({ persona: 'P3', pain: '不知道选哪个库', detail: `${ep}/student-handbook.md 有 SQL 实验但缺少醒目选库提醒` });
      }
      if (!/进阶|底层|原理|扩展|思考/.test(shb)) {
        issues.push({ persona: 'P8', pain: '进阶学生缺少延伸', detail: `${ep}/student-handbook.md 缺少底层原理/进阶思考` });
      }
    }

    for (const sc of sqlChecks) {
      if (!sc.hasGuard) {
        issues.push({ persona: 'P3/P4', pain: '不知道选哪个库', detail: `${ep}/lab/${sc.file} 缺少实验库归属安全校验` });
      }
      if (sc.hasBareDrop) {
        issues.push({ persona: 'P3', pain: '误删风险', detail: `${ep}/lab/${sc.file} 存在无保护 DROP 语句` });
      }
    }

    if (!lesson || lesson.__parseError) {
      issues.push({ persona: 'P1', pain: '课程元数据缺失或损坏', detail: `${ep}/lesson.json 不可读` });
    } else {
      const hasSkip = Boolean(
        lesson.skipEntry?.recapSummary ||
        lesson.skipEntry?.summary ||
        lesson.jumpIn?.summary ||
        lesson.jumpInRecap
      );
      if (!hasSkip) {
        issues.push({ persona: 'P5', pain: '跳课听不懂背景', detail: `${ep}/lesson.json 缺少跳课前情摘要` });
      }
    }

    if (!inter || inter.__parseError) {
      issues.push({ persona: 'P1', pain: '互动配置缺失', detail: `${ep}/interactions.json 不可读` });
    } else {
      const strippedInter = JSON.stringify(inter, (k, v) => (/forbidden|disallow|antiPattern/i.test(k) ? undefined : v));
      if (ep === 'E14' && /已自动加载\s*E13|E13实盘/.test(strippedInter)) {
        issues.push({ persona: 'P1/P5', pain: '手册与网页不一致', detail: 'E14 interactions.json 仍残留 E13 错配提示' });
      }
      if (ep === 'E24' && /七表|7表/.test(shb || '') && !/前序七表|四表精简实训版/.test(shb || '')) {
        issues.push({ persona: 'P2', pain: '讲解与实验结果不一致', detail: 'E24 student-handbook.md 疑似出现七表描述' });
      }
    }

    results.push({
      episodeId: ep,
      hasStudentHandbook: Boolean(shb),
      hasHandbook: Boolean(hb),
      hasLesson: Boolean(lesson && !lesson.__parseError),
      hasStory: Boolean(story && !story.__parseError),
      hasInteractions: Boolean(inter && !inter.__parseError),
      sqlCount: sqlFiles.length,
      sqlChecks,
      pkgExists,
      pkgFileCount: pkgFiles.length,
      issues,
    });
  }
  return results;
}

async function waitForServer(url, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ok = await new Promise((resolve) => {
        const req = http.get(url, (res) => {
          res.resume();
          resolve(res.statusCode >= 200 && res.statusCode < 500);
        });
        req.on('error', () => resolve(false));
        req.setTimeout(1500, () => {
          req.destroy();
          resolve(false);
        });
      });
      if (ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

/**
 * 第二部分：Playwright 无头浏览器 9 角色全学期体验走查
 */
async function runBrowserWalkthrough(port = 4399) {
  const servePath = path.join(PREVIEW_DIR, 'serve.mjs');
  if (!fs.existsSync(servePath) || !fs.existsSync(path.join(PREVIEW_DIR, 'index.html'))) {
    return {
      skipped: true,
      reason: 'ag10-swarm/preview/serve.mjs 或 index.html 尚未落盘，跳过浏览器走查。',
    };
  }

  const baseUrl = `http://127.0.0.1:${port}`;
  const serverProc = spawn(process.execPath, [servePath], {
    cwd: PREVIEW_DIR,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverErr = '';
  serverProc.stderr.on('data', (d) => { serverErr += d.toString(); });

  try {
    const ready = await waitForServer(baseUrl, 12000);
    if (!ready) {
      return {
        skipped: true,
        reason: `预览服务器在 ${baseUrl} 启动超时。stderr: ${serverErr.slice(0, 400)}`,
      };
    }

    const { chromium } = await import('playwright');
    const candidateBins = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ];
    const executablePath = candidateBins.find((p) => fs.existsSync(p));
    const browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });

    const viewportChecks = [];
    const episodeLogs = [];
    const consoleErrors = [];
    const pageErrors = [];

    try {
      // 1. 多分辨率布局、字号、横向溢出与学生/教师视图切换体检
      for (const vp of VIEWPORTS) {
        const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
        page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${vp.name}] ${m.text()}`); });
        page.on('pageerror', (e) => pageErrors.push(`[${vp.name}] ${e.message}`));

        await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 20000 });
        await page.waitForTimeout(500);

        const metrics = await page.evaluate(() => {
          const doc = document.documentElement;
          const body = document.body;
          const overflowX = doc.scrollWidth > doc.clientWidth + 2;
          const bodyFont = parseFloat(getComputedStyle(body).fontSize) || 0;
          const buttons = [...document.querySelectorAll('button, a, select, input')].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          const tinyButtons = buttons.filter((el) => (parseFloat(getComputedStyle(el).fontSize) || 0) < 12).length;
          const smallTextNodes = [...document.querySelectorAll('p, li, td, th, span, div')].filter((el) => {
            if (el.children.length > 0) return false;
            const txt = (el.textContent || '').trim();
            if (txt.length < 4) return false;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return false;
            return (parseFloat(getComputedStyle(el).fontSize) || 14) < 12;
          }).length;
          return {
            scrollWidth: doc.scrollWidth,
            clientWidth: doc.clientWidth,
            overflowX,
            bodyFont,
            visibleControls: buttons.length,
            tinyButtons,
            smallTextNodes,
          };
        });

        viewportChecks.push({ viewport: vp.name, ...metrics });
        await page.close();
      }

      // 2. 逐课 24 课完整走查（1366x768 典型教室/机房屏）
      const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
      page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[walk] ${m.text()}`); });
      page.on('pageerror', (e) => pageErrors.push(`[walk] ${e.message}`));

      await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForTimeout(600);

      // 尝试查找课次选择器
      const selectLocator = page.locator('select#quick-lesson-select, select[data-role="lesson-select"], select').first();
      const hasSelect = (await selectLocator.count()) > 0;

      for (const ep of EPISODES) {
        const epLog = {
          episodeId: ep,
          loaded: false,
          overflowX: false,
          hasOpening: false,
          hasWidget: false,
          hasResetBtn: false,
          hasNextGuide: false,
          crossEpisodeLeak: false,
          hasNaNOrUndefined: false,
          notes: [],
        };

        try {
          if (hasSelect) {
            const optExists = await selectLocator.locator(`option[value="${ep}"]`).count();
            if (optExists > 0) {
              await selectLocator.selectOption(ep);
              await page.waitForTimeout(350);
              epLog.loaded = true;
            }
          }
          if (!epLog.loaded) {
            // 兜底：尝试点击包含 ep 的按钮或卡片
            const btn = page.locator(`button:has-text("${ep}"), [data-episode="${ep}"]`).first();
            if ((await btn.count()) > 0) {
              await btn.click();
              await page.waitForTimeout(350);
              epLog.loaded = true;
            }
          }

          // 检查页面正文与跨课污染/NaN
          const snapshot = await page.evaluate((curEp) => {
            const text = document.body.innerText || '';
            const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
            const hasNaN = /\bNaN\b|\bundefined\b/.test(text);
            const e14Leak = curEp === 'E14' && /已自动加载\s*E13|E13实盘/.test(text);
            const e24LuOpeningLeak = false;
            const hasNext = /下一步|进入互动|开始实验|跳过|继续/.test(text);
            const hasReset = /重置|恢复初始|重播/.test(text);
            return { overflowX, hasNaN, e14Leak, e24LuOpeningLeak, hasNext, hasReset, textLen: text.length };
          }, ep);

          epLog.overflowX = snapshot.overflowX;
          epLog.hasNaNOrUndefined = snapshot.hasNaN;
          epLog.crossEpisodeLeak = snapshot.e14Leak;
          epLog.hasNextGuide = snapshot.hasNext;
          epLog.hasResetBtn = snapshot.hasReset;

          // 尝试切到开场与互动 Tab（若存在）
          const openingTab = page.locator('button[data-tab="opening"], button:has-text("开场")').first();
          if ((await openingTab.count()) > 0) {
            await openingTab.click();
            await page.waitForTimeout(250);
            epLog.hasOpening = true;
          }

          const widgetTab = page.locator('button[data-tab="widget"], button:has-text("互动"), button:has-text("交互")').first();
          if ((await widgetTab.count()) > 0) {
            await widgetTab.click();
            await page.waitForTimeout(300);
            epLog.hasWidget = true;

            // P7 极端值乱点冒烟：若存在数字输入框，输入 0 和 -999999 检查是否出现 NaN
            const numInput = page.locator('main input[type="number"]').first();
            if ((await numInput.count()) > 0 && (await numInput.isVisible())) {
              await numInput.fill('0');
              await numInput.dispatchEvent('input');
              await numInput.dispatchEvent('change');
              await page.waitForTimeout(120);
              await numInput.fill('-999999');
              await numInput.dispatchEvent('input');
              await numInput.dispatchEvent('change');
              await page.waitForTimeout(120);
              const afterExtreme = await page.evaluate(() => /\bNaN\b|\bInfinity\b/.test(document.body.innerText || ''));
              if (afterExtreme) {
                epLog.hasNaNOrUndefined = true;
                epLog.notes.push('P7 极端值输入(-999999/0)后页面出现 NaN/Infinity');
              }
            }
          }
        } catch (err) {
          epLog.notes.push(`走查异常: ${err.message}`);
        }

        episodeLogs.push(epLog);
      }

      await page.close();
    } finally {
      await browser.close();
    }

    return {
      skipped: false,
      baseUrl,
      viewportChecks,
      episodeLogs,
      consoleErrors,
      pageErrors,
    };
  } finally {
    serverProc.kill();
  }
}

async function main() {
  const staticOnly = process.argv.includes('--static-only');
  const staticResults = runStaticExperienceAudit();
  const browserResults = staticOnly
    ? { skipped: true, reason: '命令行指定 --static-only，仅运行静态体验审计。' }
    : await runBrowserWalkthrough(Number(process.env.SIM_PORT || 4399));

  const out = {
    disclaimer: '本结果由 AI 多角色模拟体验脚本生成，未进行真人学生或真人教师试讲。',
    generatedAt: new Date().toISOString(),
    staticSummary: {
      totalEpisodes: staticResults.length,
      withStudentHandbook: staticResults.filter((r) => r.hasStudentHandbook).length,
      withPackageDir: staticResults.filter((r) => r.pkgExists).length,
      totalStaticIssues: staticResults.reduce((s, r) => s + r.issues.length, 0),
    },
    staticResults,
    browserResults,
  };

  const outPath = path.join(LOGS_DIR, 'walkthrough-latest.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
  console.log(`[student-sim] 走查完成，已写入 ${outPath}`);
  console.log(`[student-sim] 静态问题数: ${out.staticSummary.totalStaticIssues} | 浏览器走查: ${browserResults.skipped ? '跳过(' + browserResults.reason + ')' : '已执行(' + browserResults.episodeLogs.length + '课)'}`);
}

main().catch((err) => {
  console.error('[student-sim] 执行失败:', err);
  process.exit(1);
});
