import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, 'scenes');
fs.mkdirSync(outDir, { recursive: true });

for (let i = 1; i <= 24; i++) {
  const num = String(i).padStart(2, '0');
  const ep = `E${num}`;
  const prev = i > 1 ? `e${String(i - 1).padStart(2, '0')}.html` : null;
  const next = i < 24 ? `e${String(i + 1).padStart(2, '0')}.html` : null;
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${ep} 视觉与知识动态演示 · 星火数科（数据库篇）AG10</title>
  <style>
    body { margin: 0; padding: 18px; background: #06101C; color: #F8FAFC; font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif; }
    .nav { max-width: 1200px; margin: 0 auto 14px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
    .nav a { color: #93C5FD; text-decoration: none; font-size: 14px; font-weight: 600; padding: 6px 12px; border-radius: 8px; background: rgba(30,41,59,0.85); border: 1px solid rgba(148,163,184,0.28); }
    .nav a:hover { border-color: #38BDF8; color: #FFF; }
    .wrap { max-width: 1200px; margin: 0 auto; }
  </style>
</head>
<body>
  <nav class="nav">
    <a href="../index.html">← 返回 24 课动画预览画廊</a>
    <div style="display:flex;gap:8px;">
      ${prev ? `<a href="${prev}">上一课 ${prev.slice(0, 3).toUpperCase()}</a>` : ''}
      ${next ? `<a href="${next}">下一课 ${next.slice(0, 3).toUpperCase()}</a>` : ''}
    </div>
  </nav>
  <main class="wrap"><div id="stage"></div></main>
  <script src="../scenes-data.js"></script>
  <script src="../scene-renderer.js"></script>
  <script>
    window.AG10Animation.mount(document.getElementById('stage'), '${ep}', { assetPrefix: '../', initialScene: 'cover', autoplay: true });
  </script>
</body>
</html>
`;
  fs.writeFileSync(path.join(outDir, `e${num}.html`), html, 'utf8');
}
console.log('Generated 24 standalone scene HTML files in', outDir);
