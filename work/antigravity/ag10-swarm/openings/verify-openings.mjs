import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const OPENINGS_DIR = path.join(ROOT, 'work/antigravity/ag10-swarm/openings');
const PREVIEW_DIR = path.join(ROOT, 'work/antigravity/ag10-swarm/preview');

const dataPath = path.join(OPENINGS_DIR, 'openings-data.json');
const jsDataPath = path.join(OPENINGS_DIR, 'openings-data.js');
const indexHtmlPath = path.join(OPENINGS_DIR, 'index.html');
const playerJsPath = path.join(PREVIEW_DIR, 'openings.js');
const playerCssPath = path.join(PREVIEW_DIR, 'openings-player.css');
const mapPath = path.join(ROOT, 'docs/星火数科_启动评审/课程与工单映射.json');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  [PASS]', name);
  } catch (err) {
    console.error('  [FAIL]', name, '-', err.message);
    process.exitCode = 1;
  }
}

console.log('=== AG10 24课电影感开场静态与契约校验 ===');

const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));

test('全部 5 个核心交付文件存在且非空', () => {
  for (const p of [dataPath, jsDataPath, indexHtmlPath, playerJsPath, playerCssPath]) {
    assert.ok(fs.existsSync(p), '缺失文件: ' + p);
    assert.ok(fs.statSync(p).size > 200, '文件过小: ' + p);
  }
});

test('覆盖 E01–E24 全部 24 课且与课程映射标题/性质一致', () => {
  assert.equal(data.episodes.length, 24);
  data.episodes.forEach((ep, idx) => {
    const expectedId = 'E' + String(idx + 1).padStart(2, '0');
    assert.equal(ep.id, expectedId);
    assert.equal(ep.session, idx + 1);
    const ms = map.sessions[idx];
    assert.equal(ep.courseTitle, ms.title, `${ep.id} 课程名与映射不一致`);
    assert.equal(ep.format, ms.format, `${ep.id} 理论/实验性质不一致`);
  });
});

test('至少 6–8 种差异化视觉镜头语法且 24 课每课专属动态载荷不重复', () => {
  const themeKeys = Object.keys(data.themes || {});
  assert.ok(themeKeys.length >= 6 && themeKeys.length <= 10, '主题数异常: ' + themeKeys.length);
  const usedThemes = new Set(data.episodes.map(e => e.themeId));
  assert.ok(usedThemes.size >= 6, '实际使用的视觉语法不足 6 种: ' + usedThemes.size);
  const widgetTypes = new Set(data.episodes.map(e => e.page1.widget && e.page1.widget.type));
  assert.equal(widgetTypes.size, 24, '存在重复的动态事件组件类型，当前唯一数: ' + widgetTypes.size);
});

test('每课第 2 页严格具备 3 条学习目标、业务任务、技术能力与提交成果', () => {
  for (const ep of data.episodes) {
    assert.equal(ep.page2.objectives.length, 3, `${ep.id} 学习目标数不为 3`);
    assert.ok(ep.page2.businessTask && ep.page2.businessTask.length >= 20, `${ep.id} 业务任务过短`);
    assert.ok(Array.isArray(ep.page2.skills) && ep.page2.skills.length >= 3, `${ep.id} 技术能力不足`);
    assert.ok(ep.page2.deliverable && ep.page2.deliverable.length >= 8, `${ep.id} 提交成果为空`);
    assert.ok(Array.isArray(ep.page2.kPoints) && ep.page2.kPoints.length >= 1, `${ep.id} 缺少 K 号`);
  }
});

test('E24 严格遵守 AG06 陆工缺席规范与口径对齐', () => {
  const e24 = data.episodes.find(e => e.id === 'E24');
  assert.equal(e24.page1.title, '陆工休假的一天');
  assert.equal(e24.page1.subtitle, '备份恢复与安全管理');
  assert.equal(e24.page2.headline, '今天要学会三件事，拿证据交班。');
  const charIds = e24.page1.characters.map(c => c.id);
  assert.ok(!charIds.includes('lu'), 'E24 开场角色列表中严禁出现陆工(lu)!');
  assert.equal(e24.page1.widget.type, 'empty-desk-note');
  assert.ok(e24.page1.widget.props.includes('有磕痕的保温杯'));
  assert.ok(data.ag06Compatibility && data.ag06Compatibility.standaloneSampleDir === 'work/ag06-opening/');
});

test('100% 离线零外部网络资源且零 TODO/占位符', () => {
  const files = [dataPath, indexHtmlPath, playerJsPath, playerCssPath];
  const extRe = /https?:\/\/|fonts\.googleapis|cdn\.jsdelivr|unpkg\.com/i;
  const todoRe = /\bTODO\b|\bFIXME\b|待补充|占位符/;
  for (const f of files) {
    const txt = fs.readFileSync(f, 'utf8');
    assert.ok(!extRe.test(txt), '发现外部网络引用: ' + f);
    assert.ok(!todoRe.test(txt), '发现 TODO/占位符: ' + f);
  }
});

test('openings.js 暴露完整 window.AG10Openings 10 个核心 API 签名', () => {
  const src = fs.readFileSync(playerJsPath, 'utf8');
  for (const fn of ['mount(', 'play(', 'pause(', 'resume(', 'setQuiet(', 'nextPage(', 'prevPage(', 'replay(', 'skip(', 'destroy(']) {
    assert.ok(src.includes(fn), '缺少 API 方法: ' + fn);
  }
});

console.log(`静态校验通过: ${passed} 项`);

// 尝试运行真实无头浏览器端到端自测（如本机有 playwright）
async function runBrowserCheck() {
  let playwright = null;
  const candidates = [
    'playwright',
    path.join(ROOT, 'node_modules/playwright/index.mjs'),
    path.join(ROOT, 'node_modules/playwright/index.js')
  ];
  for (const c of candidates) {
    try {
      playwright = await import(c.startsWith('playwright') ? c : pathToFileURL(c).href);
      break;
    } catch (_) {}
  }
  if (!playwright) {
    console.log('未检测到 playwright 模块，跳过浏览器自测（交由 qa-e2e 执行）');
    return;
  }

  console.log('\n=== 真实无头浏览器离线播放与三档分辨率实测 ===');
  const { chromium } = playwright.default || playwright;
  let browser;
  for (const ch of ['msedge', 'chrome', undefined]) {
    try {
      browser = await chromium.launch({ headless: true, channel: ch });
      break;
    } catch (_) {}
  }
  if (!browser) {
    console.log('未能启动本机 Edge/Chrome，跳过浏览器自测');
    return;
  }

  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });

    await page.goto(pathToFileURL(indexHtmlPath).href, { waitUntil: 'load' });
    await page.waitForSelector('.ag10-op-root');

    // 验证 API 完整流程：play -> pause(F8) -> resume -> setQuiet(F7) -> nextPage -> prevPage -> replay -> skip
    const apiResult = await page.evaluate(async () => {
      const api = window.AG10Openings;
      const wait = ms => new Promise(r => setTimeout(r, ms));

      const s0 = api.getState();
      await wait(250);
      const s1 = api.getState();

      api.pause();
      const sp1 = api.getState();
      await wait(250);
      const sp2 = api.getState();

      api.resume();
      await wait(200);
      const sr = api.getState();

      api.setQuiet(true);
      const sq = api.getState();
      api.setQuiet(false);

      api.nextPage();
      const sP2 = api.getState();
      const objCount = document.querySelectorAll('.ag10-op-obj-card').length;

      api.prevPage();
      const sP1Back = api.getState();

      api.replay();
      const sRep = api.getState();

      api.skip();
      const sSkip = api.getState();

      return { s0, s1, sp1, sp2, sr, sq, sP2, objCount, sP1Back, sRep, sSkip };
    });

    assert.ok(apiResult.s1.time > apiResult.s0.time, '播放时钟未推进');
    assert.equal(apiResult.sp1.paused, true, 'F8 pause 状态未生效');
    assert.equal(apiResult.sp2.time, apiResult.sp1.time, 'F8 暂停期间时钟未完全定格!');
    assert.equal(apiResult.sr.paused, false, 'F8 resume 未恢复');
    assert.ok(apiResult.sr.time > apiResult.sp2.time, '恢复后时钟未继续推进');
    assert.equal(apiResult.sq.quiet, true, 'F7 安静模式未生效');
    assert.equal(apiResult.sP2.page, 2, 'nextPage 未切至第 2 页');
    assert.equal(apiResult.objCount, 3, '第 2 页学习目标数不为 3');
    assert.equal(apiResult.sP1Back.page, 1, 'prevPage 未返回第 1 页');
    assert.ok(apiResult.sRep.time < 0.2, 'replay 未重置时钟');
    assert.equal(apiResult.sSkip.holding, true, 'skip 未跳至稳态');
    console.log('  [PASS] window.AG10Openings 全量 API 与 F8 逐毫秒定格 / F7 安静模式实测通过');

    // 验证 E24 页面与三档分辨率无横向溢出
    await page.click('[data-ep="E24"]');
    await page.waitForTimeout(150);
    const e24Check = await page.evaluate(() => ({
      title: document.querySelector('.ag10-op-title')?.textContent?.trim(),
      hasLuChar: Boolean(document.querySelector('[data-char-id="lu"]')),
      hasStickyNote: Boolean(document.querySelector('.ag10-op-sticky-note'))
    }));
    assert.equal(e24Check.title, '陆工休假的一天');
    assert.equal(e24Check.hasLuChar, false, 'E24 绝不能出现陆工角色卡');
    assert.equal(e24Check.hasStickyNote, true, 'E24 缺少手写交接便签');
    console.log('  [PASS] E24 实播校验通过（《陆工休假的一天》、无陆工、含空工位便签）');

    for (const [w, h] of [[1920, 1080], [1366, 768], [1024, 768]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(120);
      const ov1 = await page.evaluate(() => ({
        docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        rootOverflow: document.querySelector('.ag10-op-root').scrollWidth > document.querySelector('.ag10-op-root').clientWidth
      }));
      assert.equal(ov1.docOverflow, false, `${w}x${h} 第1页文档横向溢出`);
      assert.equal(ov1.rootOverflow, false, `${w}x${h} 第1页组件横向溢出`);

      await page.evaluate(() => window.AG10Openings.nextPage());
      await page.waitForTimeout(120);
      const ov2 = await page.evaluate(() => ({
        docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        rootOverflow: document.querySelector('.ag10-op-root').scrollWidth > document.querySelector('.ag10-op-root').clientWidth
      }));
      assert.equal(ov2.docOverflow, false, `${w}x${h} 第2页文档横向溢出`);
      assert.equal(ov2.rootOverflow, false, `${w}x${h} 第2页组件横向溢出`);

      await page.evaluate(() => window.AG10Openings.prevPage());
      console.log(`  [PASS] 分辨率 ${w}×${h} 第 1/2 页零横向溢出`);
    }

    assert.equal(errors.length, 0, '控制台存在报错: ' + errors.join('; '));

    // QA-E2E-001 专项回归：宿主在 onSkip / onComplete 回调中同步调用 destroy() 绝不抛异常
    const destroyInCb = await page.evaluate(async () => {
      const api = window.AG10Openings;
      const host = document.getElementById('openingHost');
      let skipCalled = false;
      let completeCalled = false;
      await api.mount(host, 'E01', {
        data: window.AG10_OPENINGS_DATA,
        onSkip() { skipCalled = true; api.destroy(); }
      });
      api.skip();
      const afterSkip = api.getState();

      await api.mount(host, 'E24', {
        data: window.AG10_OPENINGS_DATA,
        initialPage: 2,
        onComplete() { completeCalled = true; api.destroy(); }
      });
      api.nextPage();
      const afterComplete = api.getState();
      return { skipCalled, completeCalled, afterSkip, afterComplete };
    });
    assert.equal(destroyInCb.skipCalled, true, 'onSkip 未触发');
    assert.equal(destroyInCb.afterSkip.mounted, false, 'onSkip 内 destroy 未生效');
    assert.equal(destroyInCb.completeCalled, true, 'onComplete 未触发');
    assert.equal(destroyInCb.afterComplete.mounted, false, 'onComplete 内 destroy 未生效');
    assert.equal(errors.length, 0, 'QA-E2E-001 回调销毁回归期间存在异常: ' + errors.join('; '));
    console.log('  [PASS] QA-E2E-001 回归通过（onSkip / onComplete 同步 destroy 零异常）');
    console.log('  [PASS] 控制台零错误、零未捕获异常');
  } finally {
    await browser.close();
  }
}

await runBrowserCheck();
