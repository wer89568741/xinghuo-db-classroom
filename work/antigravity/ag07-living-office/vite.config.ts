import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'
import fs from 'node:fs'

const rootDir = path.resolve(__dirname)

/**
 * Produces offline file:// compatible classic deferred IIFE HTML for BOTH:
 * - dist/index.html (Formal Experience Mode, zero debug controls)
 * - dist/director.html (Animation Director Inspection Studio)
 */
function dualOfflineEntryPlugin(): Plugin {
  let builtIndexHtml = ''
  return {
    name: 'ag07-dual-offline-entry',
    enforce: 'post',
    transformIndexHtml(html) {
      let scriptTag = ''
      let out = html.replace(
        /<script\s+type="module"\s+crossorigin\s+src="([^"]+)"><\/script>/,
        (_m, src: string) => {
          scriptTag = `<script defer src="${src}"></script>`
          return ''
        },
      )
      out = out.replace(
        /<link\s+rel="stylesheet"\s+crossorigin\s+href="([^"]+)">/,
        '<link rel="stylesheet" href="$1">',
      )
      if (scriptTag) {
        out = out.replace('</body>', `  ${scriptTag}\n</body>`)
      }
      builtIndexHtml = out
      return out
    },
    writeBundle(options) {
      const outDir = options.dir || path.join(rootDir, 'dist')
      if (!builtIndexHtml) return
      const directorHtml = builtIndexHtml
        .replace(
          '<title>星火数科 · 动态办公室</title>',
          '<title>星火数科 · 动态办公室（动画导演模式）</title>',
        )
        .replace(
          '</head>',
          '  <script>window.__AG07_MODE__ = "director";</script>\n</head>',
        )
      fs.writeFileSync(path.join(outDir, 'director.html'), directorHtml, 'utf-8')
    },
  }
}

export default defineConfig({
  root: rootDir,
  base: './',
  cacheDir: path.join(rootDir, '.vite-cache'),
  plugins: [vue(), dualOfflineEntryPlugin()],
  server: {
    host: '127.0.0.1',
    port: 4197,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4198,
    strictPort: false,
  },
  build: {
    outDir: path.join(rootDir, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        format: 'iife',
      },
    },
  },
})
