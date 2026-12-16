#!/usr/bin/env node
/**
 * AG10 全学期真实浏览器端到端验收测试（Playwright + 本机 Edge/Chrome）
 *
 * 严格覆盖：
 *  1. 资源访问测试：本地预览服务静态资源与 /api/courses、24 课 JSON 可达性
 *  2. 三档分辨率布局测试：1920×1080、1366×768、1024×768（横向溢出、字号可读性、按钮可点击、弹窗、滚动区域、留存截图）
 *  3. E01–E24 全部 24 课真实交互流程：选课 → 两页开场（F8暂停/F7静音/翻页/重播/跳过）→ 剧情 → 本课专属互动（修改输入验证输出真实变化 + 触发错误反例 + 重置）→ 切换下一课验证零跨课状态污染
 *  4. Codex 5 项专项回归测试（E17 / E10 / E14 / E23 / E24），绝不降低标准
 *  5. 严格分层输出 reports/E2E_BROWSER_REPORT.md 与 reports/e2e-screenshots/
 *
 * 用法：
 *   node work/antigravity/ag10-swarm/tests/e2e-browser.mjs
 *   node work/antigravity/ag10-swarm/tests/e2e-browser.mjs --port 4310
 *   node work/antigravity/ag10-swarm/tests/e2e-browser.mjs --lesson E10,E14,E17,E23,E24
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SWARM_ROOT = path.resolve(__dirname, '..');
const SERVE_PATH = path.join(SWARM_ROOT, 'preview', 'serve.mjs');
const REPORTS_DIR = path.join(SWARM_ROOT, 'reports');
const SCREENSHOTS_DIR = path.join(REPORTS_DIR, 'e2e-screenshots');

const ALL_24_LESSONS = Array.from({ length: 24 }, (_, i) => `E${String(i + 1).padStart(2, '0')}`);
const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1024x768', width: 1024, height: 768 },
];
const KEY_SCREENSHOT_LESSONS = new Set(['E01', 'E10', 'E14', 'E17', 'E23', 'E24']);

function parseArgs(argv) {
  let port = 4310;
  let lessons = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port' && argv[i + 1]) port = Number(argv[++i]) || 4310;
    else if (argv[i].startsWith('--port=')) port = Number(argv[i].slice('--port='.length)) || 4310;
    else if (argv[i] === '--lesson' && argv[i + 1]) {
      lessons = argv[++i].split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    } else if (argv[i].startsWith('--lesson=')) {
      lessons = argv[i].slice('--lesson='.length).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    }
  }
  return { port, lessons: lessons || ALL_24_LESSONS };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function detectLocalBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function waitForServer(baseUrl, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(1500) });
      if (res.status >= 200 && res.status < 500) return true;
    } catch {
      // retry
    }
    await sleep(250);
  }
  return false;
}

async function checkEndpoint(baseUrl, urlPath, expectJson = false) {
  try {
    const res = await fetch(`${baseUrl}${urlPath}`, { signal: AbortSignal.timeout(5000) });
    const body = await res.text();
    if (res.status !== 200) return { urlPath, ok: false, status: res.status, error: `HTTP ${res.status}` };
    if (!body.trim()) return { urlPath, ok: false, status: res.status, error: '空响应' };
    if (expectJson) {
      JSON.parse(body);
    }
    return { urlPath, ok: true, status: res.status, bytes: Buffer.byteLength(body, 'utf8') };
  } catch (err) {
    return { urlPath, ok: false, status: 0, error: err.message };
  }
}

async function runResourceChecks(baseUrl, targetLessons) {
  const checks = [];
  for (const p of ['/', '/app.js', '/styles.css', '/widgets.js', '/widgets-compute.mjs', '/openings.js', '/openings-player.css']) {
    checks.push(await checkEndpoint(baseUrl, p, false));
  }
  checks.push(await checkEndpoint(baseUrl, '/api/health', true));
  checks.push(await checkEndpoint(baseUrl, '/api/courses', true));

  for (const id of targetLessons) {
    checks.push(await checkEndpoint(baseUrl, `/api/course/${id}?view=teacher`, true));
    checks.push(await checkEndpoint(baseUrl, `/api/course/${id}?view=student`, true));
  }

  // 师生隔离服务端拦截校验：学生视图访问教师指南必返回 403/404（绝非 200）
  try {
    const res = await fetch(`${baseUrl}/api/file?lesson=E10&path=teacher-guide.md&view=student`, { signal: AbortSignal.timeout(4000) });
    checks.push({
      urlPath: '/api/file?lesson=E10&path=teacher-guide.md&view=student (expect 403/404)',
      ok: res.status === 403 || res.status === 404,
      status: res.status,
      error: res.status === 200 ? '学生视图非法返回了 200 教师文件' : undefined,
    });
  } catch (err) {
    checks.push({ urlPath: '/api/file?lesson=E10&path=teacher-guide.md&view=student', ok: false, status: 0, error: err.message });
  }
  return checks;
}

async function auditLayoutAtViewport(page, vp) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.waitForTimeout(300);

  const metrics = await page.evaluate(() => {
    const docEl = document.documentElement;
    const overflowX = docEl.scrollWidth > docEl.clientWidth + 1;
    const scrollWidth = docEl.scrollWidth;
    const clientWidth = docEl.clientWidth;

    // 检查可见正文字号（排除极小角标/图标）
    const tinyTextNodes = [];
    const elements = document.querySelectorAll('main p, main li, main td, main th, main button, main label, nav button');
    for (const el of elements) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const text = (el.innerText || '').trim();
      if (!text) continue;
      const fsPx = parseFloat(style.fontSize);
      if (fsPx > 0 && fsPx < 11) {
        tinyTextNodes.push({ tag: el.tagName, fontSize: fsPx, sample: text.slice(0, 24) });
      }
    }

    // 检查关键顶部按钮与 Tab 是否可见且尺寸有效
    const keySelectors = ['#main-tabs .tab-btn', '#quick-lesson-select', '#btn-view-student', '#btn-view-teacher', '#btn-pause', '#btn-quiet'];
    const brokenControls = [];
    for (const sel of keySelectors) {
      const els = document.querySelectorAll(sel);
      if (els.length === 0) {
        brokenControls.push(`缺少元素 ${sel}`);
      } else {
        for (const el of els) {
          const rect = el.getBoundingClientRect();
          if (rect.width < 10 || rect.height < 10) {
            brokenControls.push(`元素尺寸异常 ${sel} (${Math.round(rect.width)}x${Math.round(rect.height)})`);
          }
        }
      }
    }

    // 检查文字截断/重叠风险（按钮高度为0或负坐标）
    const clippedButtons = [];
    for (const btn of document.querySelectorAll('header button, nav button')) {
      const r = btn.getBoundingClientRect();
      if (r.width > 0 && r.right > window.innerWidth + 2) {
        clippedButtons.push((btn.innerText || btn.id || 'button').trim().slice(0, 20));
      }
    }

    return {
      overflowX,
      scrollWidth,
      clientWidth,
      tinyTextCount: tinyTextNodes.length,
      tinyTextSamples: tinyTextNodes.slice(0, 5),
      brokenControls,
      clippedButtons,
    };
  });

  // 测试弹窗/折叠面板（30 秒前情速览 或 教师控场速查 或 跳课前情弹窗）
  let modalOk = false;
  const cheatsheetBtn = page.locator('#btn-teacher-cheatsheet');
  if (await cheatsheetBtn.count() > 0 && await cheatsheetBtn.isVisible()) {
    await cheatsheetBtn.click();
    await page.waitForTimeout(150);
    const openOk = await page.locator('#teacher-cheatsheet').evaluate((el) => !el.classList.contains('hidden'));
    modalOk = openOk;
    await cheatsheetBtn.click().catch(() => {});
    await page.waitForTimeout(100);
  } else {
    const skipBtn = page.locator('#btn-skip-recap');
    if (await skipBtn.count() > 0 && await skipBtn.isVisible()) {
      await skipBtn.click();
      await page.waitForTimeout(200);
      modalOk = await page.locator('#modal-root').evaluate((el) => el.innerText.trim().length > 0);
      await page.keyboard.press('Escape');
      const closeBtn = page.locator('#modal-root button').filter({ hasText: /关闭|×|取消|确认|知道/ }).first();
      if (await closeBtn.count() > 0 && await closeBtn.isVisible()) await closeBtn.click().catch(() => {});
      await page.waitForTimeout(150);
    }
  }

  const shotName = `overview-${vp.name}.png`;
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, shotName), fullPage: false });

  const pass = !metrics.overflowX && metrics.brokenControls.length === 0 && metrics.clippedButtons.length === 0 && metrics.tinyTextCount === 0;
  return { viewport: vp.name, pass, modalOk, screenshot: shotName, ...metrics };
}

async function selectLesson(page, lessonId) {
  await page.selectOption('#quick-lesson-select', lessonId);
  await page.waitForTimeout(250);
}

async function clickTab(page, tabName) {
  const btn = page.locator(`#main-tabs .tab-btn[data-tab="${tabName}"]`);
  if (await btn.count() > 0) {
    await btn.first().click();
    await page.waitForTimeout(250);
    return true;
  }
  return false;
}

async function testLessonFlow(page, lessonId, nextLessonId) {
  const res = {
    lessonId,
    opened: false,
    openingOk: false,
    openingDetails: [],
    storyOk: false,
    widgetRendered: false,
    widgetMutatedOutput: false,
    errorCaseTriggered: false,
    resetOk: false,
    isolationClean: false,
    errors: [],
    screenshot: null,
  };

  const pageErrorsBefore = [];
  const onPageError = (err) => pageErrorsBefore.push(err.message);
  page.on('pageerror', onPageError);

  try {
    // 1. 打开课程
    await selectLesson(page, lessonId);
    const selectedVal = await page.locator('#quick-lesson-select').inputValue();
    res.opened = selectedVal === lessonId;
    if (!res.opened) res.errors.push(`切换课次失败，当前为 ${selectedVal}`);

    // 2. 两页开场测试（F8暂停 / F7静音 / 翻页 / 重播 / 跳过）
    await clickTab(page, 'opening');
    const openingText1 = (await page.locator('#app-root').innerText()).trim();
    if (openingText1.length > 30) {
      res.openingDetails.push('第1页已渲染');
    } else {
      res.errors.push('开场第1页内容过短或空白');
    }

    // F8 暂停与恢复
    await page.keyboard.press('F8');
    await page.waitForTimeout(150);
    const pauseVisible = await page.locator('#pause-overlay').evaluate((el) => !el.classList.contains('hidden'));
    if (pauseVisible) {
      res.openingDetails.push('F8暂停生效');
      const resumeBtn = page.locator('#btn-resume-pause');
      if (await resumeBtn.isVisible()) await resumeBtn.click();
      else await page.keyboard.press('F8');
      await page.waitForTimeout(120);
    } else {
      res.errors.push('F8 暂停未弹出暂停遮罩');
    }

    // F7 静音切换并恢复
    await page.keyboard.press('F7');
    await page.waitForTimeout(100);
    const quietOn = await page.evaluate(() => {
      const btn = document.getElementById('btn-quiet');
      const badge = document.getElementById('badge-quiet-state');
      return Boolean(
        (btn && (btn.classList.contains('active-warn') || btn.classList.contains('active') || /安静中|已静音/.test(btn.textContent || ''))) ||
        (badge && !badge.classList.contains('hidden'))
      );
    });
    if (quietOn) {
      res.openingDetails.push('F7静音生效');
      await page.keyboard.press('F7');
      await page.waitForTimeout(80);
    } else {
      res.errors.push('F7 安静模式未生效');
    }

    // 翻页到第2页
    const nextPageBtn = page
      .locator('#app-root button[data-op-cmd="next"]')
      .or(page.locator('#app-root button').filter({ hasText: /下一页|第\s*2\s*页|第2页|继续|进入第|查看今日任务/ }))
      .first();
    if (await nextPageBtn.count() > 0 && await nextPageBtn.isVisible()) {
      await nextPageBtn.click();
      await page.waitForTimeout(200);
      const openingText2 = (await page.locator('#app-root').innerText()).trim();
      if (openingText2 !== openingText1) {
        res.openingDetails.push('翻至第2页成功');
      } else {
        res.errors.push('点击开场下一页后画面未变化');
      }
    } else {
      res.errors.push('开场缺少翻页到第2页按钮');
    }

    // 重播按钮检查（可选点击）
    const replayBtn = page.locator('#app-root button').filter({ hasText: /重播|回到第\s*1\s*页|重新播放/ }).first();
    if (await replayBtn.count() > 0 && await replayBtn.isVisible()) {
      await replayBtn.click();
      await page.waitForTimeout(120);
      res.openingDetails.push('重播可用');
    }

    // 跳过/进入剧情
    const skipOpeningBtn = page.locator('#app-root button').filter({ hasText: /跳过|进入剧情|进入课堂|开始本课/ }).first();
    if (await skipOpeningBtn.count() > 0 && await skipOpeningBtn.isVisible()) {
      await skipOpeningBtn.click();
      await page.waitForTimeout(200);
      res.openingDetails.push('跳过/进入剧情可用');
    }

    res.openingOk = openingText1.length > 30 && pauseVisible && quietOn && res.openingDetails.some((d) => d.includes('第2页'));

    // 3. 剧情页检查
    await clickTab(page, 'story');
    const storyText = (await page.locator('#app-root').innerText()).trim();
    res.storyOk = storyText.length > 40;
    if (!res.storyOk) res.errors.push('剧情页内容过短或未渲染');

    // 4. 课内专属互动检查（真实点击、修改输入、验证输出变化、触发错误反例、重置）
    await clickTab(page, 'widget');
    const widgetRoot = page.locator('#app-root');
    const beforeWidgetText = (await widgetRoot.innerText()).trim();
    res.widgetRendered = beforeWidgetText.length > 40 && !/暂未配置|敬请期待|TODO/i.test(beforeWidgetText);
    if (!res.widgetRendered) res.errors.push('互动组件未正常渲染或含占位提示');

    // 尝试修改输入（input / select / checkbox / textarea）并即时观测输出变化
    let interacted = false;
    let mutatedDuringActions = false;
    const checkMutated = async () => {
      const curTxt = (await widgetRoot.innerText()).trim();
      if (curTxt !== beforeWidgetText) mutatedDuringActions = true;
      return curTxt;
    };

    const numberInputs = widgetRoot.locator('input[type="number"], input[type="range"]');
    if (await numberInputs.count() > 0) {
      const inp = numberInputs.first();
      if (await inp.isVisible() && await inp.isEnabled()) {
        const cur = await inp.inputValue();
        const nextVal = String((Number(cur) || 0) + 10);
        await inp.fill(nextVal).catch(() => {});
        await inp.dispatchEvent('input').catch(() => {});
        await inp.dispatchEvent('change').catch(() => {});
        await page.waitForTimeout(100);
        interacted = true;
        await checkMutated();
      }
    }

    const selects = widgetRoot.locator('select');
    if (await selects.count() > 0) {
      const sel = selects.first();
      if (await sel.isVisible() && await sel.isEnabled()) {
        const optCount = await sel.locator('option').count();
        if (optCount > 1) {
          const curIdx = await sel.evaluate((el) => el.selectedIndex);
          const newIdx = (curIdx + 1) % optCount;
          await sel.selectOption({ index: newIdx }).catch(() => {});
          await page.waitForTimeout(100);
          interacted = true;
          await checkMutated();
        }
      }
    }

    const checkboxes = widgetRoot.locator('input[type="checkbox"], input[type="radio"]');
    if (await checkboxes.count() > 0) {
      const cb = checkboxes.first();
      if (await cb.isVisible() && await cb.isEnabled()) {
        await cb.click({ force: true }).catch(() => {});
        await page.waitForTimeout(100);
        interacted = true;
        await checkMutated();
      }
    }

    // 点击核心交互按钮（排除重置按钮）
    const actionBtns = widgetRoot.locator('button').filter({
      hasNotText: /重置|清空|恢复初始|刷新|跳课|关闭/,
    });
    const btnCount = await actionBtns.count();
    for (let i = 0; i < Math.min(btnCount, 4); i++) {
      const b = actionBtns.nth(i);
      if (await b.isVisible() && await b.isEnabled()) {
        await b.click().catch(() => {});
        await page.waitForTimeout(120);
        interacted = true;
        await checkMutated();
      }
    }

    const afterWidgetText = (await widgetRoot.innerText()).trim();
    res.widgetMutatedOutput = interacted && (mutatedDuringActions || afterWidgetText !== beforeWidgetText);
    if (!res.widgetMutatedOutput) {
      res.errors.push('点击/修改互动控件后输出区域文本未发生真实变化');
    }

    // 触发错误反例按钮或非法输入
    const errorBtn = widgetRoot.locator('button').filter({
      hasText: /错误|反例|越界|破坏|违规|冲突|故障|漏写|删库|异常|模拟失误|踩坑|不加条件|回滚/,
    }).first();
    if (await errorBtn.count() > 0 && await errorBtn.isVisible() && await errorBtn.isEnabled()) {
      await errorBtn.click().catch(() => {});
      await page.waitForTimeout(150);
      const errText = (await widgetRoot.innerText()).trim();
      res.errorCaseTriggered = /错误|报错|失败|拦截|警告|违背|冲突|异常|风险|不可|拒绝|无效|0 条|分母为 0|未通过/.test(errText);
    } else {
      // 尝试在文本/SQL框输入非法内容触发校验报错
      const textAreas = widgetRoot.locator('textarea, input[type="text"]');
      if (await textAreas.count() > 0 && await textAreas.first().isVisible()) {
        const origVal = await textAreas.first().inputValue();
        await textAreas.first().fill('INVALID_SQL_SYNTAX_TEST_ERROR').catch(() => {});
        const submitBtn = widgetRoot.locator('button').filter({ hasText: /执行|运行|校验|检查|提交|计算|验证/ }).first();
        if (await submitBtn.count() > 0 && await submitBtn.isVisible()) {
          await submitBtn.click().catch(() => {});
          await page.waitForTimeout(150);
          const errText = (await widgetRoot.innerText()).trim();
          res.errorCaseTriggered = /错误|报错|失败|拦截|警告|无效|缺少|未通过|语法|提示/.test(errText);
        }
        await textAreas.first().fill(origVal).catch(() => {});
      }
    }

    if (KEY_SCREENSHOT_LESSONS.has(lessonId)) {
      const shot = `lesson-${lessonId}-widget.png`;
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, shot), fullPage: false });
      res.screenshot = shot;
    }

    // 重置按钮
    const resetBtn = widgetRoot.locator('button').filter({ hasText: /重置|恢复初始|恢复默认|清空重来/ }).first();
    if (await resetBtn.count() > 0 && await resetBtn.isVisible() && await resetBtn.isEnabled()) {
      await resetBtn.click().catch(() => {});
      await page.waitForTimeout(150);
      res.resetOk = true;
    } else {
      res.errors.push('互动组件缺少“重置”按钮');
    }

    // 5. 切换另一节课验证零跨课状态污染
    await selectLesson(page, nextLessonId);
    await clickTab(page, 'widget');
    const nextText = (await widgetRoot.innerText()).trim();
    const curSel = await page.locator('#quick-lesson-select').inputValue();
    res.isolationClean = curSel === nextLessonId && nextText.length > 30 && nextText !== afterWidgetText;
    if (!res.isolationClean) {
      res.errors.push(`切换至 ${nextLessonId} 后疑似存在跨课状态污染或未重新挂载`);
    }
  } catch (err) {
    res.errors.push(`执行异常: ${err.message}`);
  } finally {
    page.off('pageerror', onPageError);
    if (pageErrorsBefore.length > 0) {
      res.errors.push(`页面未捕获 JS 异常: ${pageErrorsBefore.join(' | ')}`);
    }
  }

  return res;
}

// ---------------------------------------------------------------------------
// Codex 5 项专项回归测试（严禁放宽断言）
// ---------------------------------------------------------------------------

async function runCodexRegressions(page) {
  const results = [];

  // 1. E17: INNER JOIN 三社金额全 0 -> 验证分母为 0（绝非 1）且明确提示无符合条件记录
  {
    const item = { id: 'REG-E17', title: 'E17 INNER JOIN 三社金额全0 分母必为0且提示无记录', pass: false, detail: '' };
    try {
      await selectLesson(page, 'E17');
      await clickTab(page, 'widget');
      const root = page.locator('#app-root');

      // 切换到 INNER JOIN
      const innerBtn = root.locator('button, label').filter({ hasText: /INNER\s*JOIN/i }).first();
      if (await innerBtn.count() > 0) await innerBtn.click().catch(() => {});
      const joinSelect = root.locator('select').first();
      if (await joinSelect.count() > 0) {
        const opts = await joinSelect.locator('option').allInnerTexts();
        const idx = opts.findIndex((t) => /INNER/i.test(t));
        if (idx >= 0) await joinSelect.selectOption({ index: idx }).catch(() => {});
      }

      // 将三社金额均设为 0（支持 number/range 输入或预设“全0”按钮）
      const zeroPreset = root.locator('button').filter({ hasText: /全\s*0|全零|三社.*0/ }).first();
      if (await zeroPreset.count() > 0 && await zeroPreset.isVisible()) {
        await zeroPreset.click();
      } else {
        const numInputs = root.locator('input[type="number"], input[type="range"]');
        const cnt = await numInputs.count();
        for (let i = 0; i < cnt; i++) {
          await numInputs.nth(i).fill('0').catch(() => {});
          await numInputs.nth(i).dispatchEvent('input').catch(() => {});
          await numInputs.nth(i).dispatchEvent('change').catch(() => {});
        }
      }
      await page.waitForTimeout(200);
      const txt = await root.innerText();
      const hasZeroDenom = /分母[：:\s为]*0|\/\s*0\b|匹配行[数：:\s]*0|0\s*条|0\s*家/.test(txt);
      const hasFakeOneDenom = /分母[：:\s为]*1\b|\/\s*1\b/.test(txt);
      const hasEmptyTip = /无符合条件|没有符合条件|暂无匹配|空结果集|无法计算均值|分母为\s*0/.test(txt);
      item.pass = hasZeroDenom && !hasFakeOneDenom && hasEmptyTip;
      item.detail = `hasZeroDenom=${hasZeroDenom}, hasFakeOneDenom=${hasFakeOneDenom}, hasEmptyTip=${hasEmptyTip}`;
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'reg-E17-all-zero.png') });
    } catch (err) {
      item.detail = `异常: ${err.message}`;
    }
    results.push(item);
  }

  // 2. E10: 第三步仅校验三表不加字段 -> 绝不显示加字段成功、绝不记为完成
  {
    const item = { id: 'REG-E10', title: 'E10 第三步仅校验三表不加字段 绝不报加字段成功/绝不记完成', pass: false, detail: '' };
    try {
      await selectLesson(page, 'E10');
      await clickTab(page, 'widget');
      const root = page.locator('#app-root');

      // 尝试定位第3步或校验按钮
      const step3Btn = root.locator('button').filter({ hasText: /第\s*3\s*步|三表|校验|检查/ }).first();
      if (await step3Btn.count() > 0 && await step3Btn.isVisible()) {
        await step3Btn.click();
        await page.waitForTimeout(200);
      }
      const txt = await root.innerText();
      const fakeAddSuccess = /加字段成功|已成功添加字段|ALTER\s*TABLE\s*成功|字段添加完成/i.test(txt);
      const fakeStep3Done = /第\s*3\s*步.*已完成|步骤\s*3.*完成|3\s*\/\s*3\s*已完成/.test(txt);
      item.pass = !fakeAddSuccess && !fakeStep3Done;
      item.detail = `fakeAddSuccess=${fakeAddSuccess}, fakeStep3Done=${fakeStep3Done}`;
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'reg-E10-step3.png') });
    } catch (err) {
      item.detail = `异常: ${err.message}`;
    }
    results.push(item);
  }

  // 3. E14: 互动绝不出现“E13”错配提示
  {
    const item = { id: 'REG-E14', title: 'E14 互动界面与反馈绝不出现“E13”错配提示', pass: false, detail: '' };
    try {
      await selectLesson(page, 'E14');
      await clickTab(page, 'widget');
      const root = page.locator('#app-root');
      let combinedText = await root.innerText();
      const btns = root.locator('button');
      const cnt = await btns.count();
      for (let i = 0; i < Math.min(cnt, 5); i++) {
        if (await btns.nth(i).isVisible() && await btns.nth(i).isEnabled()) {
          await btns.nth(i).click().catch(() => {});
          await page.waitForTimeout(100);
          combinedText += '\n' + (await root.innerText());
        }
      }
      const hasE13Leak = /\bE13\b/.test(combinedText);
      item.pass = !hasE13Leak;
      item.detail = hasE13Leak ? '检测到“E13”错配文案残留' : '全程未检测到 E13 错配提示';
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'reg-E14-clean.png') });
    } catch (err) {
      item.detail = `异常: ${err.message}`;
    }
    results.push(item);
  }

  // 4. E23: 起点 4 笔订单、5 箱库存
  {
    const item = { id: 'REG-E23', title: 'E23 并发实验起点严格为 4 笔订单、5 箱库存', pass: false, detail: '' };
    try {
      await selectLesson(page, 'E23');
      await clickTab(page, 'widget');
      const root = page.locator('#app-root');
      const resetBtn = root.locator('button').filter({ hasText: /重置|恢复初始/ }).first();
      if (await resetBtn.count() > 0 && await resetBtn.isVisible()) {
        await resetBtn.click();
        await page.waitForTimeout(150);
      }
      const txt = await root.innerText();
      const has4Orders = /4\s*笔|订单[数：:\s]*4\b|初始.*4\s*条/.test(txt);
      const has5Stock = /5\s*箱|库存[：:\s]*5\b/.test(txt);
      item.pass = has4Orders && has5Stock;
      item.detail = `has4Orders=${has4Orders}, has5Stock=${has5Stock}`;
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'reg-E23-start.png') });
    } catch (err) {
      item.detail = `异常: ${err.message}`;
    }
    results.push(item);
  }

  // 5. E24: 四表 XiangNong_Lab 与陆工仅电话结尾约束
  {
    const item = { id: 'REG-E24', title: 'E24 四表 XiangNong_Lab（Product/Customer/Orders/OrderItem）与陆工仅电话结尾', pass: false, detail: '' };
    try {
      await selectLesson(page, 'E24');
      await clickTab(page, 'story');
      const storyTxt = await page.locator('#app-root').innerText();
      await clickTab(page, 'widget');
      const widgetTxt = await page.locator('#app-root').innerText();
      const allTxt = storyTxt + '\n' + widgetTxt;

      const hasFourTables =
        /Product/i.test(allTxt) &&
        /Customer/i.test(allTxt) &&
        /Orders/i.test(allTxt) &&
        /OrderItem/i.test(allTxt);
      const hasLabDb = /XiangNong_Lab/i.test(allTxt);
      const sanitizedWidgetTxt = widgetTxt.replace(/(?:绝不|不|严禁|禁止|非)[^\n。；，]{0,8}七表/g, '');
      const hasSevenTableRegression = /七表|7\s*张表.*复盘/.test(sanitizedWidgetTxt);
      const luPhoneRule = !/陆工.*现场|陆工.*走入|陆工.*推门/.test(storyTxt);

      item.pass = hasFourTables && hasLabDb && !hasSevenTableRegression && luPhoneRule;
      item.detail = `hasFourTables=${hasFourTables}, hasLabDb=${hasLabDb}, noSevenTableRegression=${!hasSevenTableRegression}, luPhoneRule=${luPhoneRule}`;
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'reg-E24-four-tables.png') });
    } catch (err) {
      item.detail = `异常: ${err.message}`;
    }
    results.push(item);
  }

  return results;
}

// ---------------------------------------------------------------------------
// 严格分层报告生成（reports/E2E_BROWSER_REPORT.md）
// ---------------------------------------------------------------------------

function buildE2eReport(data) {
  const lines = [];
  lines.push('# AG10 真实浏览器端到端验收报告（E2E_BROWSER_REPORT）');
  lines.push('');
  lines.push(`- **生成时间**：${data.generatedAt}`);
  lines.push(`- **执行命令**：\`node work/antigravity/ag10-swarm/tests/e2e-browser.mjs --port ${data.port}\``);
  lines.push(`- **浏览器内核**：${data.browserExecutable || 'Playwright Bundled Chromium'}`);
  lines.push(`- **预览服务地址**：${data.baseUrl}`);
  lines.push('');

  const resPass = data.resourceChecks.every((c) => c.ok);
  const vpPass = data.viewportResults.every((v) => v.pass);
  const lessonPassCount = data.lessonResults.filter(
    (r) => r.opened && r.openingOk && r.storyOk && r.widgetRendered && r.widgetMutatedOutput && r.resetOk && r.isolationClean && r.errors.length === 0
  ).length;
  const regPassCount = data.codexRegressions.filter((r) => r.pass).length;
  const browserAllPass = vpPass && lessonPassCount === data.lessonResults.length && regPassCount === data.codexRegressions.length && data.consoleErrors.length === 0;

  lines.push('## 一、严格分层验收口径（严禁混统）');
  lines.push('');
  lines.push('| 验收层级 | 状态 | 实测范围与结果 |');
  lines.push('|---|---|---|');
  lines.push(`| 1. 资源访问测试（本报告） | **${resPass ? 'PASS' : 'FAIL'}** | HTTP 200 & JSON 可解析：${data.resourceChecks.filter((c) => c.ok).length}/${data.resourceChecks.length} |`);
  lines.push('| 2. 结构校验 | 见静态校验报告 | 详见 `reports/VALIDATION_SUMMARY.md` |');
  lines.push('| 3. 逻辑计算测试 | 见静态校验报告 | 详见 `reports/VALIDATION_SUMMARY.md`（24 课 `verify-e##.mjs`） |');
  lines.push(`| 4. 浏览器操作测试（本报告） | **${browserAllPass ? 'PASS' : 'FAIL'}** | 三档分辨率 ${data.viewportResults.filter((v) => v.pass).length}/3；24 课全交互 ${lessonPassCount}/${data.lessonResults.length}；Codex 专项回归 ${regPassCount}/5；控制台报错 ${data.consoleErrors.length} |`);
  lines.push('| 5. 人工视觉复核 | **未做** | 本轮仅留存自动截图至 `reports/e2e-screenshots/`，未进行人工审片 |');
  lines.push('| 6. 真实 SQL Server 验证 | **未实测** | 严禁连接真实 SQL Server 与保护五库 |');
  lines.push('| 7. 真实机房验证 | **未实测** | 未在真实机房多机环境实测 |');
  lines.push('');

  lines.push('## 二、三档分辨率布局与可读性实测');
  lines.push('');
  lines.push('| 分辨率 | 结果 | 横向溢出 (scrollWidth/clientWidth) | 过小字号数 (<11px) | 异常控件数 | 越界按钮 | 弹窗测试 | 截图 |');
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const v of data.viewportResults) {
    lines.push(
      `| ${v.viewport} | **${v.pass ? 'PASS' : 'FAIL'}** | ${v.overflowX ? '溢出' : '正常'} (${v.scrollWidth}/${v.clientWidth}) | ${v.tinyTextCount} | ${v.brokenControls.length} | ${v.clippedButtons.length} | ${v.modalOk ? 'PASS' : 'WARN'} | \`e2e-screenshots/${v.screenshot}\` |`
    );
  }
  lines.push('');

  lines.push('## 三、Codex 5 项专项回归实测结果');
  lines.push('');
  lines.push('| 编号 | 验收项 | 状态 | 实测证据 |');
  lines.push('|---|---|---|---|');
  for (const r of data.codexRegressions) {
    lines.push(`| ${r.id} | ${r.title} | **${r.pass ? 'PASS' : 'FAIL'}** | ${r.detail} |`);
  }
  lines.push('');

  lines.push('## 四、E01–E24 逐课浏览器端到端实测矩阵');
  lines.push('');
  lines.push('| 课次 | 选课 | 两页开场(F8/F7/翻页) | 剧情 | 互动渲染 | 改输入产出变化 | 触发错误反例 | 重置 | 跨课零污染 | 缺陷说明 |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of data.lessonResults) {
    const ok = (b) => (b ? 'PASS' : 'FAIL');
    const errStr = r.errors.length > 0 ? r.errors.join('；') : '无';
    lines.push(
      `| ${r.lessonId} | ${ok(r.opened)} | ${ok(r.openingOk)} | ${ok(r.storyOk)} | ${ok(r.widgetRendered)} | ${ok(r.widgetMutatedOutput)} | ${r.errorCaseTriggered ? 'PASS' : 'WARN'} | ${ok(r.resetOk)} | ${ok(r.isolationClean)} | ${errStr} |`
    );
  }
  lines.push('');

  if (data.consoleErrors.length > 0) {
    lines.push('## 五、浏览器控制台 / 未捕获错误明细');
    lines.push('');
    for (const e of data.consoleErrors.slice(0, 40)) {
      lines.push(`- ${e}`);
    }
    lines.push('');
  }

  const failedResources = data.resourceChecks.filter((c) => !c.ok);
  if (failedResources.length > 0) {
    lines.push('## 六、资源访问失败明细');
    lines.push('');
    for (const f of failedResources) {
      lines.push(`- \`${f.urlPath}\` -> ${f.error}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// 主入口
// ---------------------------------------------------------------------------

async function main() {
  const { port, lessons: targetLessons } = parseArgs(process.argv.slice(2));
  const baseUrl = `http://127.0.0.1:${port}`;
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

  if (!fs.existsSync(SERVE_PATH)) {
    console.error(`[e2e-browser] 尚未检测到预览服务入口: ${SERVE_PATH}（等待 @platform-preview 落盘）`);
    process.exit(2);
  }

  const serverStderr = [];
  const child = spawn(process.execPath, [SERVE_PATH, '--port', String(port)], {
    cwd: SWARM_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (chunk) => serverStderr.push(chunk.toString('utf8')));

  let browser = null;
  const consoleErrors = [];
  let resourceChecks = [];
  let viewportResults = [];
  let lessonResults = [];
  let codexRegressions = [];
  let fatalError = null;
  const browserExecutable = detectLocalBrowser();

  try {
    const ready = await waitForServer(baseUrl, 10000);
    if (!ready) {
      throw new Error(`预览服务未能在 10s 内启动 (${baseUrl})。stderr=${serverStderr.join('').trim()}`);
    }

    // 1. 资源访问测试
    resourceChecks = await runResourceChecks(baseUrl, targetLessons);

    // 2. 启动真实浏览器
    browser = await chromium.launch({
      headless: true,
      ...(browserExecutable ? { executablePath: browserExecutable } : {}),
    });
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    page.setDefaultTimeout(3500);

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const loc = msg.location()?.url ? ` (${msg.location().url})` : '';
        consoleErrors.push(`[console.error] ${msg.text()}${loc}`);
      }
    });
    page.on('response', (resp) => {
      if (resp.status() >= 400) consoleErrors.push(`[http ${resp.status()}] ${resp.url()}`);
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(`[pageerror] ${err.message}`);
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 15000 });
    await page.waitForTimeout(500);

    // 3. 三档分辨率布局测试
    for (const vp of VIEWPORTS) {
      viewportResults.push(await auditLayoutAtViewport(page, vp));
    }

    // 恢复 1366x768 进行 24 课全量交互验收
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(200);

    // 4. 逐课验证 E01–E24
    for (let i = 0; i < targetLessons.length; i++) {
      const cur = targetLessons[i];
      const next = targetLessons[(i + 1) % targetLessons.length];
      const lr = await testLessonFlow(page, cur, next);
      lessonResults.push(lr);
      console.log(`  [E2E ${cur}] open=${lr.opened} opening=${lr.openingOk} story=${lr.storyOk} widget=${lr.widgetRendered} mutate=${lr.widgetMutatedOutput} errCase=${lr.errorCaseTriggered} reset=${lr.resetOk} iso=${lr.isolationClean}${lr.errors.length ? ' | ERR=' + lr.errors.join('; ') : ''}`);
    }

    // 5. Codex 5 项专项回归
    codexRegressions = await runCodexRegressions(page);
  } catch (err) {
    fatalError = err.message;
    consoleErrors.push(`[FATAL] ${err.message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (!child.killed) {
      child.kill('SIGTERM');
      await sleep(300);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
  }

  const reportData = {
    generatedAt: new Date().toISOString(),
    port,
    baseUrl,
    browserExecutable,
    fatalError,
    resourceChecks,
    viewportResults,
    lessonResults,
    codexRegressions,
    consoleErrors,
  };

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORTS_DIR, 'E2E_BROWSER_REPORT.md'), buildE2eReport(reportData), 'utf8');

  const resFail = resourceChecks.filter((c) => !c.ok).length;
  const vpFail = viewportResults.filter((v) => !v.pass).length;
  const lessonPass = lessonResults.filter(
    (r) => r.opened && r.openingOk && r.storyOk && r.widgetRendered && r.widgetMutatedOutput && r.resetOk && r.isolationClean && r.errors.length === 0
  ).length;
  const regPass = codexRegressions.filter((r) => r.pass).length;

  console.log(
    `[AG10 e2e-browser] 资源失败=${resFail} | 分辨率失败=${vpFail}/3 | 24课全交互=${lessonPass}/${lessonResults.length} | Codex回归=${regPass}/5 | 控制台错=${consoleErrors.length}`
  );
  if (fatalError) console.error(`  [FATAL] ${fatalError}`);

  const failed = Boolean(fatalError) || resFail > 0 || vpFail > 0 || lessonPass < lessonResults.length || regPass < codexRegressions.length || consoleErrors.length > 0;
  process.exit(failed ? 1 : 0);
}

main();
