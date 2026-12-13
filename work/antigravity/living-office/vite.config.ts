import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'
import fs from 'node:fs'

const rootDir = path.resolve(__dirname)

/**
 * Converts the built HTML to classic deferred IIFE script loading (no type="module" / crossorigin)
 * so dist/index.html can be double-clicked offline directly via file:// AND served over 127.0.0.1.
 */
function offlineFilePlugin(): Plugin {
  return {
    name: 'ag03-offline-file-html',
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
      out = out.replace(/<link\s+rel="stylesheet"\s+crossorigin\s+href="([^"]+)">/, '<link rel="stylesheet" href="$1">')
      if (scriptTag) {
        out = out.replace('</body>', `  ${scriptTag}\n</body>`)
      }
      return out
    },
  }
}

/** 把 sql.js 的 wasm 以 base64 内联，保证 file:// 双击离线可用。 */
function sqlWasmInline(): Plugin {
  const id = 'virtual:sql-wasm'
  return {
    name: 'ag03-sql-wasm-inline',
    resolveId(src) {
      return src === id ? '\0' + id : null
    },
    load(src) {
      if (src !== '\0' + id) return null
      const file = path.resolve(rootDir, '../../../node_modules/sql.js/dist/sql-wasm.wasm')
      return `export default ${JSON.stringify(fs.readFileSync(file).toString('base64'))}`
    },
  }
}

export default defineConfig({
  root: rootDir,
  base: './',
  cacheDir: path.join(rootDir, '.vite-cache'),
  plugins: [vue(), sqlWasmInline(), offlineFilePlugin()],
  server: {
    host: '127.0.0.1',
    port: 4185,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4186,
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

