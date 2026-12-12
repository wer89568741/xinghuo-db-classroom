'use strict';

// 只依赖 Playwright 和本机 Chrome。直接打开本地页面，不启动 HTTP 服务。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const entry = path.resolve(__dirname, '../index.html');
const chrome = process.env.CHROME_PATH || [
  process.env.ProgramFiles,
  process.env['ProgramFiles(x86)'],
  process.env.LOCALAPPDATA,
].filter(Boolean).map(dir => path.join(dir, 'Google/Chrome/Application/chrome.exe'))
  .find(file => fs.existsSync(file));

async function checkLesson(browser, viewport) {
  const size = `${viewport.width}×${viewport.height}`;
  const context = await browser.newContext({
    viewport, offline: true, acceptDownloads: true, reducedMotion: 'reduce',
  });
  context.setDefaultTimeout(8000);
  const remote = [];
  const errors = [];
  context.on('request', req => {
    if (/^(https?|wss?):/i.test(req.url())) remote.push(req.url());
  });
  await context.route(/^https?:/i, route => route.abort('internetdisconnected'));
  const page = await context.newPage();
  page.on('websocket', ws => remote.push(ws.url()));
  page.on('pageerror', error => errors.push(error.message));
  const sql = page.locator('#sql');

  async function layout(stage) {
    const [content, available] = await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return [document.documentElement.scrollWidth, document.documentElement.clientWidth];
    });
    assert.ok(content <= available + 1, `${size} ${stage} 横向溢出 ${content} > ${available}`);
  }

  async function run(raw, checked, query) {
    if (query) await sql.fill(query);
    await page.locator('#run').click();
    // 连续执行时，上轮的 done 状态可能尚未清除。同时检查本轮的两个值。
    await page.waitForFunction(([a, b]) => {
      const value = id => document.getElementById(id)?.textContent.trim();
      return document.querySelector('#lab[data-state="done"]') !== null
        && value('rawValue') === a && value('checkedValue') === b;
    }, [String(raw), String(checked)]).catch(async error => {
      const actual = await page.locator('#rawValue, #checkedValue').allTextContents();
      throw new Error(`${size} ${await sql.inputValue()} 期望 ${raw}/${checked}，实际 ${actual.join('/')}`, { cause: error });
    });
    await layout(`结果 ${raw}/${checked}`);
  }

  try {
    await page.goto(pathToFileURL(entry).href);
    await page.locator('#enter').waitFor();
    await layout('办公室');
    await page.locator('#enter').click();
    await sql.waitFor();
    await layout('工位');
    await run(-5, 5);
    await run(0, 0, "UPDATE Product SET Stock = 0 WHERE ProductID = 'P1';");
    const negative = "UPDATE Product SET Stock = -3 WHERE ProductID = 'P1';";
    await run(-3, 5, negative);

    await page.locator('#order').click();
    const original = await sql.inputValue();
    await run(5, 4);
    await run(5, 5, "INSERT INTO Orders (OrderID, CustomerID) VALUES (5, 'C1');");
    await page.locator('#reset').click();
    assert.equal(await sql.inputValue(), original, '订单实验未恢复初始 SQL');
    await run(5, 4);
    await page.locator('#stock').click();
    assert.equal(await sql.inputValue(), negative, '重置订单实验时库存 SQL 被覆盖');
    await run(-3, 5);

    await page.locator('#review').click();
    await page.locator('#export').waitFor();
    await layout('复盘');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#export').click(),
    ]);
    let bytes = 0;
    for await (const chunk of await download.createReadStream()) bytes += chunk.length;
    assert.ok(bytes > 0, '导出文件为空');
    await page.keyboard.press('Escape');
    await page.locator('#back').click();
    await page.locator('#enter').waitFor();
    await layout('返回办公室');
    assert.deepEqual(errors, [], '页面异常');
    assert.deepEqual(remote, [], '页面尝试联网');
    console.log(`PASS ${size} 离线运行、约束对照、独立重置、复盘与导出（${bytes} 字节）、布局`);
  } finally {
    await context.close();
  }
}

(async () => {
  assert.ok(fs.existsSync(entry), `找不到页面 ${entry}`);
  assert.ok(chrome && fs.existsSync(chrome), '找不到 Chrome，请将 CHROME_PATH 设为 chrome.exe 的完整路径');
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    await checkLesson(browser, { width: 1366, height: 768 });
    await checkLesson(browser, { width: 390, height: 844 });
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
