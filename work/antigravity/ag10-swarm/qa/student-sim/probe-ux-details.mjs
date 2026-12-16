import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';

async function wait(url) {
  for (let i = 0; i < 40; i++) {
    const ok = await new Promise((r) => http.get(url, (res) => { res.resume(); r(true); }).on('error', () => r(false)));
    if (ok) return;
    await new Promise((r) => setTimeout(r, 200));
  }
}

const srv = spawn(process.execPath, [path.resolve('work/antigravity/ag10-swarm/preview/serve.mjs'), '--port', '4397'], { stdio: 'ignore' });
try {
  await wait('http://127.0.0.1:4397');
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const urls404 = [];
  page.on('response', (res) => { if (res.status() === 404) urls404.push(res.url()); });
  await page.goto('http://127.0.0.1:4397', { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);

  // 1. E14 30秒前情速览真实文本
  await page.locator('#quick-lesson-select').selectOption('E14');
  await page.locator('button[data-tab="opening"]').click();
  await page.waitForTimeout(250);
  await page.locator('#btn-toggle-recap').click();
  await page.waitForTimeout(150);
  console.log('E14 recap text:', JSON.stringify(await page.locator('#inline-recap-panel').innerText()));

  // 2. E10 互动：仅点校验三表不加列
  await page.locator('#quick-lesson-select').selectOption('E10');
  await page.locator('button[data-tab="widget"]').click();
  await page.waitForTimeout(300);
  const checkBtn = page.locator('#app-root button:has-text("校验"), #app-root button:has-text("核查")').first();
  if ((await checkBtn.count()) > 0) {
    await checkBtn.click();
    await page.waitForTimeout(200);
  }
  const e10Txt = await page.locator('#app-root').innerText();
  console.log('E10 after check_tables falseSuccess?:', /加列成功|新增.*Origin.*成功|Origin.*已添加/.test(e10Txt));
  console.log('E10 snippet:', e10Txt.slice(0, 320).replace(/\n+/g, ' | '));

  // 3. E17 互动：三社成交全改 0
  await page.locator('#quick-lesson-select').selectOption('E17');
  await page.locator('button[data-tab="widget"]').click();
  await page.waitForTimeout(300);
  const nums = page.locator('#app-root input[type="number"]');
  const nc = await nums.count();
  for (let i = 0; i < Math.min(nc, 3); i++) {
    await nums.nth(i).fill('0');
    await nums.nth(i).dispatchEvent('input');
    await nums.nth(i).dispatchEvent('change');
  }
  await page.waitForTimeout(250);
  const e17Txt = await page.locator('#app-root').innerText();
  console.log('E17 all-zero has 0/0 or 无符合条件记录?:', /0\/0|无符合条件记录/.test(e17Txt));
  console.log('E17 snippet:', e17Txt.slice(0, 360).replace(/\n+/g, ' | '));

  // 4. E23 互动
  await page.locator('#quick-lesson-select').selectOption('E23');
  await page.locator('button[data-tab="widget"]').click();
  await page.waitForTimeout(300);
  const e23Txt = await page.locator('#app-root').innerText();
  console.log('E23 mentions 4 & 5?:', /4/.test(e23Txt) && /5/.test(e23Txt));
  console.log('E23 snippet:', e23Txt.slice(0, 260).replace(/\n+/g, ' | '));

  // 5. 教师视图下材料与脚本检查 teacher-guide.md
  await page.locator('#btn-view-teacher').click();
  await page.locator('button[data-tab="materials"]').click();
  await page.waitForTimeout(250);
  const matTeacherTxt = await page.locator('#app-root').innerText();
  console.log('Teacher materials has teacher-guide?:', /教师.*指南|teacher-guide|走课/.test(matTeacherTxt));

  console.log('404 URLs:', urls404);
  await browser.close();
} finally {
  srv.kill();
}
