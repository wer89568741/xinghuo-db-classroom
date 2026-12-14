// 互动课件截图自查：用系统 Chrome 打开成品，按场景 / 参数 / 步数截图，并做几项自动检查。
// 用法（在项目根目录）：node work/courseware/shots.cjs work/courseware/事务并发与隔离级别.html work/courseware/shots
// 说明：本机没有装 Playwright 自带的 Chromium，Python Playwright 也不可用，所以这里用项目 node_modules 里的 playwright + channel=chrome。
// 端口 4179 上有课堂服务在跑，本脚本只读 file://，不碰它。
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const FILE = path.resolve(process.argv[2] || '事务并发与隔离级别.html');
const OUT = path.resolve(process.argv[3] || 'shots');
const CHANNEL = process.env.CLASSROOM_BROWSER || 'chrome';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: CHANNEL, args: ['--no-sandbox'] });
  const errors = [], done = [], checks = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route('**/*', (r) => (/^(file:|data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort()));
  await page.goto('file://' + FILE);
  await page.waitForTimeout(800);

  const shot = async (name, before) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, name) });
    done.push({ file: name, before });
  };
  const toStep = async (n) => {            // 用翻页笔的 PageDown 走到第 n 步
    const cur = await page.evaluate(() => state.step);
    for (let i = cur; i < n; i++) { await page.keyboard.press('PageDown'); await page.waitForTimeout(140); }
  };
  const scene = async (i) => { await page.locator('#scene-seg button').nth(i).click(); await page.waitForTimeout(350); };
  const param = async (i) => { await page.locator('.bd-pin').nth(i).click(); await page.waitForTimeout(350); };
  const model = () => page.evaluate(() => {
    const m = model(state);
    return { scene: m.id, step: m.cur, last: m.last, r1: m.r1 && m.r1.value, r2: m.r2 && m.r2.value, focus: m.focus,
             chips: m.chips.map((c) => c.name + '=' + c.value + (c.status ? '(' + c.status + ')' : '')) };
  });
  // 标题栏单独查（标题被挤掉、读数出界、提示压读数、提示压标题），audit 和全量扫描共用
  const titlebarCheck = () => {
    const barEl = document.querySelector('.bd-titlebar'), bar = barEl.getBoundingClientRect();
    const title = document.getElementById('title').getBoundingClientRect();
    const hint = document.getElementById('hint').getBoundingClientRect();
    const rd = document.getElementById('readings').getBoundingClientRect();
    const bad = [];
    if (title.width < 100) bad.push('标题被挤掉');
    if (rd.right > bar.right + 1) bad.push('读数超出标题栏');
    if (barEl.scrollWidth > barEl.clientWidth + 1) bad.push('标题栏内容溢出');
    if (hint.right > rd.left + 1 && hint.left < rd.right - 1) bad.push('提示压读数');
    if (hint.left < title.right - 1 && hint.right > title.left + 1) bad.push('提示压标题');
    return bad;
  };
  // 自动检查：文字出界、文字互相压住、标签压字、整页滚动条、标题栏
  const audit = async (label) => {
    const r = await page.evaluate(() => {
      const stage = document.querySelector('.bd-stage').getBoundingClientRect();
      const out = { clipped: [], overlap: [], scroll: document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1 };
      const texts = [...document.querySelectorAll('#scene text')].filter((t) => t.getBoundingClientRect().width > 0 && !t.closest('.bd-cover'));
      texts.forEach((t) => {
        const b = t.getBoundingClientRect();
        if (b.left < stage.left - 1 || b.right > stage.right + 1 || b.top < stage.top - 1 || b.bottom > stage.bottom + 1) out.clipped.push(t.textContent);
      });
      // 文字互相压住（同一格里的语句和结果标签最容易被压）
      for (let i = 0; i < texts.length; i++) {
        const a = texts[i].getBoundingClientRect();
        for (let j = i + 1; j < texts.length; j++) {
          const b = texts[j].getBoundingClientRect();
          if (a.right > b.left + 6 && a.left < b.right - 6 && a.bottom > b.top + 10 && a.top < b.bottom - 10) out.overlap.push(texts[i].textContent + ' ⇄ ' + texts[j].textContent);
        }
      }
      // 标签底色压住别的字（标签自己的字不算）
      const boxes = [...document.querySelectorAll('#scene .bd-state-box')];
      boxes.forEach((bx) => {
        const b = bx.getBoundingClientRect();
        texts.forEach((t) => {
          if (t.parentNode === bx.parentNode) return;
          const q = t.getBoundingClientRect();
          if (q.right > b.left + 1 && q.left < b.right - 1 && q.bottom > b.top + 8 && q.top < b.bottom - 8) out.overlap.push(t.textContent + ' ⇄ 标签底色');
        });
      });
      // 标签底色互相压住（上下相邻两行的标签最容易碰到）
      for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i].getBoundingClientRect();
        for (let j = i + 1; j < boxes.length; j++) {
          const b = boxes[j].getBoundingClientRect();
          if (a.right > b.left + 1 && a.left < b.right - 1 && a.bottom > b.top + 1 && a.top < b.bottom - 1) out.overlap.push('标签底色 ⇄ 标签底色');
        }
      }
      out.overlap = [...new Set(out.overlap)];
      return out;
    });
    r.clipped.push(...(await page.evaluate(titlebarCheck)));
    checks.push({ label, ...r });
  };
  // 全量扫描：每个场景、每个参数、每一步都查一遍标题栏
  const scan = async (label) => {
    const bad = [];
    for (let sc = 0; sc < 3; sc++) {
      await scene(sc);
      const last = await page.evaluate(() => model(state).last);
      const stops = await page.locator('.bd-pin').count();
      for (let p = 0; p < stops; p++) {
        await param(p);
        for (let st = 0; st <= last; st++) {
          await page.evaluate((k) => steps.go(k), st);
          const r = await page.evaluate(titlebarCheck);
          if (r.length) bad.push('场景' + (sc + 1) + ' 参数' + p + ' 第' + st + '步：' + r.join('、'));
        }
      }
    }
    checks.push({ label, clipped: bad, overlap: [], scroll: false });
  };

  // —— 场景一：丢失更新 ——
  await shot('01-首屏-丢失更新-先读后改-第0步.png', '打开页面：场景一、先读后改、第 0 步');
  await audit('场景一 第 0 步');
  await toStep(3); await shot('02-丢失更新-先读后改-第3步.png', '下一步 ×3：A 写库存'); await audit('场景一 第 3 步');
  await toStep(4); await shot('03-丢失更新-先读后改-第4步.png', '下一步：B 等待');
  await toStep(6); await shot('04-丢失更新-先读后改-最后一步-结论遮住.png', '下一步 ×2：B 提交，结论默认遮住');
  await page.locator('#scene .bd-coverable').click(); await shot('05-丢失更新-先读后改-结论揭开.png', '点结论揭开');
  console.log('场景一 先读后改 最后一步：', JSON.stringify(await model()));
  await param(1); await toStep(6); await shot('06-丢失更新-原子更新-最后一步.png', '点刻度「原子更新」，回到最后一步');
  console.log('场景一 原子更新 最后一步：', JSON.stringify(await model()));
  await audit('场景一 原子更新 最后一步');
  await param(2); await toStep(6); await shot('07-丢失更新-先锁后读-最后一步.png', '点刻度「先锁后读」，回到最后一步');
  console.log('场景一 先锁后读 最后一步：', JSON.stringify(await model()));
  // 拖动刻度尺：把圆点从第三个刻度拖回第一个
  const h = await page.locator('.bd-handle').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down(); await page.mouse.move(h.x + h.width / 2 - 460, h.y + h.height / 2, { steps: 12 }); await page.mouse.up();
  await page.waitForTimeout(300);
  await shot('08-丢失更新-拖动刻度尺后.png', '拖动刻度尺圆点到最左（先读后改）');
  console.log('拖动后参数：', JSON.stringify(await page.evaluate(() => ({ mode: state.mode, step: state.step }))));

  // —— 场景二：隔离级别 ——
  await scene(1); await shot('09-隔离级别-读已提交-第0步.png', '切到场景二：读已提交、第 0 步'); await audit('场景二 第 0 步');
  await param(0); await toStep(3); await shot('10-隔离级别-读未提交-第3步.png', '点刻度「读未提交」，走到第 3 步');
  await toStep(9); await shot('11-隔离级别-读未提交-最后一步.png', '读未提交 最后一步');
  console.log('读未提交 最后一步：', JSON.stringify(await model()));
  await audit('场景二 读未提交 最后一步');
  await param(1); await toStep(9); await shot('12-隔离级别-读已提交-最后一步.png', '读已提交 最后一步');
  console.log('读已提交 最后一步：', JSON.stringify(await model()));
  await param(2); await toStep(9); await shot('13-隔离级别-可重复读-最后一步.png', '可重复读 最后一步');
  console.log('可重复读 最后一步：', JSON.stringify(await model()));
  await audit('场景二 可重复读 最后一步');
  await param(3); await page.evaluate(() => steps.go(6)); await shot('14-隔离级别-可串行化-第6步.png', '可串行化 第 6 步：A 一直等 B');
  await toStep(9); await shot('15-隔离级别-可串行化-最后一步.png', '可串行化 最后一步');
  console.log('可串行化 最后一步：', JSON.stringify(await model()));

  // —— 场景三：死锁 ——
  await scene(2); await toStep(4); await shot('16-死锁-第4步-互相等待.png', '切到场景三，走到第 4 步：互相等待'); await audit('场景三 第 4 步');
  await toStep(6); await shot('17-死锁-最后一步.png', '死锁 最后一步');
  console.log('死锁 最后一步：', JSON.stringify(await model()));

  // —— 练习 ——
  await scene(3); await shot('18-练习-第1题.png', '切到练习：第 1 题');
  await page.locator('#quiz .bd-choice-option').nth(0).click();
  await shot('19-练习-第1题-选对.png', '第 1 题选 A');
  await toStep(1); await page.locator('#quiz .bd-choice-option').nth(0).click();
  await shot('20-练习-第2题-选错.png', '第 2 题选 A（脏读），看反馈');

  // —— 全量扫描：16:9 下每个场景、每个参数、每一步的标题栏 ——
  await scan('16:9 全部步骤的标题栏');
  await page.locator('#reset').click();      // 扫描会改状态，先重置回初始再截 4:3
  await page.waitForTimeout(300);

  // —— 4:3（1440 画布）——
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.waitForTimeout(400);
  await scene(0); await shot('21-4x3-首屏.png', '4:3 视口：场景一首屏'); await audit('4:3 场景一 第 0 步');
  await toStep(3); await shot('25-4x3-丢失更新-第3步-读数带标签.png', '4:3：走到第 3 步，两个读数都有未提交修改（窄屏改在表头右侧标出）'); await audit('4:3 场景一 第 3 步');
  await scene(1); await param(0); await toStep(9); await shot('22-4x3-隔离级别-读未提交-最后一步.png', '4:3：读未提交 最后一步');
  await audit('4:3 场景二 最后一步');
  await scene(2); await toStep(4); await shot('23-4x3-死锁-第4步.png', '4:3：死锁 第 4 步');
  await audit('4:3 场景三 第 4 步');
  await scene(3); await shot('26-4x3-练习-第1题.png', '4:3：练习第 1 题');
  await toStep(1); await shot('27-4x3-练习-第2题.png', '4:3：练习第 2 题');
  await scan('4:3 全部步骤的标题栏');

  // —— 重置 ——
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(300);
  await page.locator('#reset').click();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ state: state, hint: document.getElementById('hint').textContent, seg: [...document.querySelectorAll('#scene-seg button')].map((b) => b.getAttribute('aria-checked')) }));
  checks.push({ label: '重置后', state: after.state, hint: after.hint, seg: after.seg });
  await shot('24-重置后.png', '点重置');

  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify({ done, checks, errors }, null, 1));
  console.log('截图', done.length, '张 →', OUT);
  console.log('检查：', JSON.stringify(checks, null, 1));
  console.log('脚本错误：', errors.length ? errors : '无');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
