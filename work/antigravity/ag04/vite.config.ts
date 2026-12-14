import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(rootDir, '../../..')

/**
 * Converts the built HTML to classic deferred IIFE script loading (no type="module" / crossorigin)
 * so dist/index.html can be double-clicked offline directly via file:// AND served over 127.0.0.1.
 */
function offlineFilePlugin(): Plugin {
  return {
    name: 'ag04-offline-file-html',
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
      return out
    },
  }
}

/**
 * OfficeWorld 的迷你显示器占位间接引用了 sqlEngine.ts，AG04 预览仅使用 E01 附件桌面，
 * 提供轻量空桩以避免打入无关的 sql.js WASM 体积。
 */
function sqlWasmStub(): Plugin {
  const id = 'virtual:sql-wasm'
  return {
    name: 'ag04-sql-wasm-stub',
    resolveId(src) {
      return src === id ? '\0' + id : null
    },
    load(src) {
      return src === '\0' + id ? 'export default ""' : null
    },
  }
}

export default defineConfig({
  root: rootDir,
  base: './',
  cacheDir: path.join(rootDir, '.vite-cache'),
  plugins: [vue(), sqlWasmStub(), offlineFilePlugin()],
  server: {
    host: '127.0.0.1',
    port: 4192,
    strictPort: false,
    fs: {
      allow: [repoRoot],
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4193,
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
