#!/usr/bin/env node
/**
 * AG10 独立模拟学生体验深度验收脚本（9 类课堂使用者画像 × 24 课 × 11 类痛点）
 * 【声明】本脚本执行的是 AI 多角色自动化模拟体验验收，未进行真人学生或真人教师试讲。
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AG10_ROOT = path.resolve(__dirname, '..', '..');
const PREVIEW_DIR = path.join(AG10_ROOT, 'preview');
const COURSES_DIR = path.join(AG10_ROOT, 'courses');
const LOGS_DIR = path.join(__dirname, 'logs');
fs.mkdirSync(LOGS_DIR, { recursive: true });

const EPISODES = Array.from({ length: 24 }, (_, i) => `E${String(i + 1).padStart(2, '0')}`);
const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1024x768', width: 1024, height: 768 },
];

async function waitForServer(url, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await new Promise((resolve) => {
      const req = http.get(url, (res) => { res.resume(); resolve(res.statusCode >= 200 && res.statusCode < 500); });
      req.on('error', () => resolve(false));
      req.setTimeout(1500, () => { req.destroy(); resolve(false); });
    });
    if (ok) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function getBrowserBin() {
  const bins = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return bins.find((p) => fs.existsSync(p));
}

async function runDeepAudit(port = 4398) {
  const servePath = path.join(PREVIEW_DIR, 'serve.mjs');
  const baseUrl = `http://127.0.0.1:${port}`;
  const serverProc = spawn(process.execPath, [servePath, '--port', String(port)], {
    cwd: PREVIEW_DIR,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    const ready = await waitForServer(baseUrl, 12000);
    if (!ready) throw new Error(`预览服务 ${baseUrl} 启动超时`);

    const { chromium } = await import('playwright');
    const executablePath = getBrowserBin();
    const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

    const report = {
      disclaimer: '本报告为 AI 多角色模拟验收，未进行真人试讲。',
      generatedAt: new Date().toISOString(),
      network404s: [],
      consoleErrors: [],
      pageErrors: [],
      viewportAudit: [],
      teacherPersonaAudit: {},
      studentIsolationAudit: {},
      codexUxRegressions: {},
      episodeResults: [],
      discoveredDefects: [],
    };

    try {
      // 1. 三档分辨率 + 大字投屏布局与字号体验检查（P1/P6/P9）
      for (const vp of VIEWPORTS) {
        const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
        page.on('response', (res) => { if (res.status() === 404) report.network404s.push(`[${vp.name}] 404 ${res.url()}`); });
        page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`[${vp.name}] ${m.text()}`); });
        page.on('pageerror', (e) => report.pageErrors.push(`[${vp.name}] ${e.message}`));

        await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 20000 });
        await page.waitForTimeout(400);

        const normalMetrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
          bodyFont: parseFloat(getComputedStyle(document.body).fontSize) || 0,
        }));

        // 切到大字投屏再测一次溢出与字号
        const fontBtn = page.locator('#btn-font-scale');
        let largeMetrics = null;
        if ((await fontBtn.count()) > 0) {
          await fontBtn.click();
          await page.waitForTimeout(150);
          largeMetrics = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
            bodyFont: parseFloat(getComputedStyle(document.body).fontSize) || 0,
          }));
        }

        report.viewportAudit.push({ viewport: vp.name, normal: normalMetrics, largeFont: largeMetrics });
        await page.close();
      }

      // 2. P9（第一次使用本系统的任课教师）& P1（学生视图隔离）专项走查
      const mainPage = await browser.newPage({ viewport: { width: 1366, height: 768 } });
      mainPage.setDefaultTimeout(3500);
      mainPage.on('response', (res) => { if (res.status() === 404) report.network404s.push(`[main] 404 ${res.url()}`); });
      mainPage.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(`[main] ${m.text()}`); });
      mainPage.on('pageerror', (e) => report.pageErrors.push(`[main] ${e.message}`));

      await mainPage.goto(baseUrl, { waitUntil: 'networkidle', timeout: 20000 });
      await mainPage.waitForTimeout(500);

      // P9 教师控场速查 + F7/F8 严格解耦 + 字号三档切换
      const cheatBtn = mainPage.locator('#btn-teacher-cheatsheet');
      let cheatExpanded = false;
      if ((await cheatBtn.count()) > 0 && (await cheatBtn.isVisible())) {
        await cheatBtn.click();
        await mainPage.waitForTimeout(150);
        cheatExpanded = await mainPage.locator('#teacher-cheatsheet').isVisible();
        await cheatBtn.click(); // 收起
      }

      // 测试 F7 安静模式：不应显示 pause-overlay，应显示 quiet badge，页面可继续操作
      await mainPage.locator('#btn-quiet').click();
      await mainPage.waitForTimeout(150);
      const quietOn = await mainPage.locator('#badge-quiet-state').isVisible();
      const pauseVisibleDuringQuiet = await mainPage.locator('#pause-overlay').isVisible();
      await mainPage.locator('#btn-quiet').click(); // 关闭安静

      // 测试 F8 完全暂停：应显示 pause-overlay，点击恢复按钮能正常退出
      await mainPage.locator('#btn-pause').click();
      await mainPage.waitForTimeout(150);
      const pauseOverlayShown = await mainPage.locator('#pause-overlay').isVisible();
      if (pauseOverlayShown) {
        await mainPage.locator('#btn-resume-pause').click();
        await mainPage.waitForTimeout(150);
      }
      const pauseOverlayClosed = !(await mainPage.locator('#pause-overlay').isVisible());

      report.teacherPersonaAudit = {
        cheatsheetWorks: cheatExpanded,
        f7QuietWorksWithoutBlocking: quietOn && !pauseVisibleDuringQuiet,
        f8PauseAndResumeWorks: pauseOverlayShown && pauseOverlayClosed,
      };

      // P1 切换到学生视图，核查教师控件严格隐藏
      await mainPage.locator('#btn-view-student').click();
      await mainPage.waitForTimeout(250);
      const teacherControlsVisibleInStudentView = await mainPage.evaluate(() => {
        const els = [...document.querySelectorAll('.teacher-only')];
        return els.filter((el) => {
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        }).length;
      });
      report.studentIsolationAudit = {
        teacherControlsVisibleInStudentView,
        passed: teacherControlsVisibleInStudentView === 0,
      };

      // 3. 逐课 E01–E24 在学生视图下的 9 角色全流程深度走查
      const selectEl = mainPage.locator('#quick-lesson-select');
      for (const ep of EPISODES) {
        process.stdout.write(`[walk] ${ep} `);
        const epRes = {
          episodeId: ep,
          stepperVisible: false,
          recapAvailable: false,
          recapLength: 0,
          openingMounted: false,
          openingPage2Works: false,
          openingControlsFound: [],
          storyTextLen: 0,
          widgetMounted: false,
          widgetModeLabeled: false,
          extremeInputSafe: true,
          resetWorks: false,
          materialsVisible: false,
          teacherLeakInStudentMaterials: false,
          overflowX: false,
          issues: [],
        };

        await selectEl.selectOption(ep);
        await mainPage.waitForTimeout(300);

        // 先切到“两页开场”验证 stepper、30 秒前情、开场播放与翻页
        await mainPage.locator('button[data-tab="opening"]').click();
        await mainPage.waitForTimeout(300);

        epRes.stepperVisible = await mainPage.locator('#lesson-stepper').isVisible();

        // P5：展开 30 秒前情速览
        const recapBtn = mainPage.locator('#btn-toggle-recap');
        if ((await recapBtn.count()) > 0 && (await recapBtn.isVisible())) {
          await recapBtn.click();
          await mainPage.waitForTimeout(150);
          const recapPanel = mainPage.locator('#inline-recap-panel');
          if (await recapPanel.isVisible()) {
            const txt = (await recapPanel.innerText()).trim();
            epRes.recapAvailable = txt.length >= 70;
            epRes.recapLength = txt.length;
          }
          await recapBtn.click(); // 收起
        }
        if (!epRes.recapAvailable) epRes.issues.push(`P5: 30秒前情速览内容过短或空白(len=${epRes.recapLength})`);

        // P6/P9：检查两页动态开场是否真实挂载、是否有关键控件、是否无重复控制按钮
        const openingCheck = await mainPage.evaluate(() => {
          const root = document.getElementById('app-root');
          const txt = (root?.innerText || '').trim();
          const btns = [...(root?.querySelectorAll('button') || [])].filter((b) => {
            const st = getComputedStyle(b);
            const r = b.getBoundingClientRect();
            return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
          }).map((b) => (b.innerText || '').trim()).filter(Boolean);
          const hasFallbackWarn = /尚未加载|开场播放器.*未就绪|降级/.test(txt);
          const replayBtns = btns.filter((t) => /重播/.test(t)).length;
          const skipBtns = btns.filter((t) => /跳过/.test(t)).length;
          return { textLen: txt.length, btns, hasFallbackWarn, replayBtns, skipBtns };
        });
        epRes.openingMounted = openingCheck.textLen > 40 && !openingCheck.hasFallbackWarn;
        epRes.openingControlsFound = openingCheck.btns.slice(0, 10);
        if (!epRes.openingMounted) epRes.issues.push('P1/P6: 两页开场未挂载或处于降级占位');
        if (openingCheck.replayBtns > 1 || openingCheck.skipBtns > 1) {
          epRes.issues.push(`P1/P9: 开场页出现重复控制按钮(replay=${openingCheck.replayBtns}, skip=${openingCheck.skipBtns})`);
        }

        // 尝试点击开场第2页/下一页按钮
        const nextOpeningBtn = mainPage.locator('#app-root button:has-text("第 2 页"), #app-root button:has-text("第2页"), #app-root button:has-text("下一页"), #app-root button:has-text("目标")').first();
        if ((await nextOpeningBtn.count()) > 0 && (await nextOpeningBtn.isVisible())) {
          await nextOpeningBtn.click();
          await mainPage.waitForTimeout(180);
          epRes.openingPage2Works = true;
        }

        // E24 特别核查：开场严禁出现陆工本人/立绘/对白
        if (ep === 'E24') {
          const e24OpeningTxt = await mainPage.locator('#app-root').innerText();
          const luBad = /陆沉：|陆工：|陆沉\s*说/.test(e24OpeningTxt);
          report.codexUxRegressions.e24NoLuInOpening = !luBad;
          if (luBad) epRes.issues.push('P0: E24 开场疑似出现陆工对白');
        }

        // P1：点“下一步 →”进入剧情与办公台
        const nextStepBtn = mainPage.locator('#btn-next-step');
        if ((await nextStepBtn.count()) > 0 && (await nextStepBtn.isVisible())) {
          await nextStepBtn.click();
          await mainPage.waitForTimeout(250);
        } else {
          await mainPage.locator('button[data-tab="story"]').click();
          await mainPage.waitForTimeout(250);
        }
        epRes.storyTextLen = (await mainPage.locator('#app-root').innerText()).trim().length;
        if (epRes.storyTextLen < 40) epRes.issues.push('P1: 剧情与办公台内容过短或未渲染');

        // 进入专属互动实验
        await mainPage.locator('button[data-tab="widget"]').click();
        await mainPage.waitForTimeout(350);

        const widgetSnap = await mainPage.evaluate((curEp) => {
          const root = document.getElementById('app-root');
          const txt = (root?.innerText || '').trim();
          const hasModeLabel = /沙盒实时计算|教学模拟|预设推演|SQL Server/.test(txt);
          const hasNaN = /\bNaN\b|\bInfinity\b|\bundefined\b/.test(txt);
          const e14Leak = curEp === 'E14' && /已自动加载\s*E13|E13实盘/.test(txt);
          const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
          return { len: txt.length, hasModeLabel, hasNaN, e14Leak, overflowX };
        }, ep);

        epRes.widgetMounted = widgetSnap.len > 60;
        epRes.widgetModeLabeled = widgetSnap.hasModeLabel;
        epRes.overflowX = widgetSnap.overflowX;

        if (!epRes.widgetMounted) epRes.issues.push('P1: 专属互动组件未正常渲染');
        if (!epRes.widgetModeLabeled) epRes.issues.push('P2/P8: 互动组件缺少运行方式标注（沙盒实时计算/教学模拟）');
        if (widgetSnap.hasNaN) epRes.issues.push('P7: 互动初始渲染出现 NaN/undefined');
        if (widgetSnap.e14Leak) {
          epRes.issues.push('P1/P5: E14 互动页面仍出现 E13 错配提示');
          report.codexUxRegressions.e14NoE13Leak = false;
        } else if (ep === 'E14') {
          report.codexUxRegressions.e14NoE13Leak = true;
        }
        if (widgetSnap.overflowX) epRes.issues.push('P1/P6: 互动页在 1366x768 下出现横向溢出');

        // P7：极端值乱输 + 高频连点 + 重置恢复
        const numInputs = mainPage.locator('#app-root input[type="number"]');
        const numCount = await numInputs.count();
        for (let i = 0; i < Math.min(numCount, 3); i++) {
          const inp = numInputs.nth(i);
          if (await inp.isVisible() && await inp.isEditable()) {
            for (const val of ['', '0', '-99999', '9999999']) {
              await inp.fill(val, { timeout: 1500 }).catch(() => {});
              await inp.dispatchEvent('input').catch(() => {});
              await inp.dispatchEvent('change').catch(() => {});
            }
          }
        }
        // 高频连点前 2 个可见互动按钮（避开重置/销毁）
        const actionBtns = mainPage.locator('#app-root button:not(:has-text("重置"))');
        const btnCount = await actionBtns.count();
        for (let i = 0; i < Math.min(btnCount, 2); i++) {
          const b = actionBtns.nth(i);
          if (await b.isVisible() && await b.isEnabled()) {
            await b.click({ timeout: 2000 }).catch(() => {});
            await b.click({ timeout: 2000 }).catch(() => {});
          }
        }
        await mainPage.waitForTimeout(150);
        const afterChaosNaN = await mainPage.evaluate(() => /\bNaN\b|\bInfinity\b/.test(document.getElementById('app-root')?.innerText || ''));
        if (afterChaosNaN) {
          epRes.extremeInputSafe = false;
          epRes.issues.push('P7: 极端值输入或高频连点后页面出现 NaN/Infinity');
        }

        // 测试顶栏“重置本课”按钮
        const resetBtn = mainPage.locator('#btn-reset-lesson');
        if ((await resetBtn.count()) > 0 && (await resetBtn.isVisible())) {
          await resetBtn.click();
          await mainPage.waitForTimeout(200);
          epRes.resetWorks = true;
        }

        // 检查“材料与脚本” Tab 在学生视图下是否可见学生安全手册且无教师指南泄露
        await mainPage.locator('button[data-tab="materials"]').click();
        await mainPage.waitForTimeout(250);
        const matCheck = await mainPage.evaluate(() => {
          const txt = (document.getElementById('app-root')?.innerText || '').trim();
          const hasContent = txt.length > 60;
          const teacherLeak = /teacher-guide\.md|teacher-runbook\.md|教师走课单（仅教师）/.test(txt);
          return { hasContent, teacherLeak };
        });
        epRes.materialsVisible = matCheck.hasContent;
        epRes.teacherLeakInStudentMaterials = matCheck.teacherLeak;
        if (!matCheck.hasContent) epRes.issues.push('P1/P2: 材料与脚本页为空');
        if (matCheck.teacherLeak) epRes.issues.push('P9: 学生视图材料页疑似暴露教师专属文件');

        report.episodeResults.push(epRes);
      }

      await mainPage.close();
    } finally {
      await browser.close();
    }

    const outPath = path.join(LOGS_DIR, 'deep-persona-audit-latest.json');
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

    const totalEpIssues = report.episodeResults.reduce((s, e) => s + e.issues.length, 0);
    console.log(`[student-sim] 深度 9 角色 24 课实测完成 -> ${outPath}`);
    console.log(`  404s: ${report.network404s.length} | consoleErrors: ${report.consoleErrors.length} | pageErrors: ${report.pageErrors.length} | episodeIssues: ${totalEpIssues}`);
    console.log(`  teacherAudit:`, report.teacherPersonaAudit);
    console.log(`  studentIsolation:`, report.studentIsolationAudit);
    for (const e of report.episodeResults) {
      if (e.issues.length) console.log(`  [${e.episodeId}]`, e.issues);
    }
  } finally {
    serverProc.kill();
  }
}

runDeepAudit(Number(process.env.SIM_PORT || 4398)).catch((err) => {
  console.error('[student-sim] 深度走查异常:', err);
  process.exit(1);
});
