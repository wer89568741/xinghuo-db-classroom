import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'

const rootDir = path.resolve(__dirname)
const entryMode = process.env.AG08_ENTRY === 'director' ? 'director' : 'immersive'
const htmlFile = entryMode === 'director' ? 'director.html' : 'index.html'

/**
 * Converts Vite module tags to classic deferred IIFE scripts (no type="module" / crossorigin)
 * so both dist/index.html and dist/director.html can be double-clicked offline via file://
 * as well as served via local HTTP.
 */
function offlineFilePlugin(): Plugin {
  return {
    name: 'ag08-offline-file-html',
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

export default defineConfig({
  root: rootDir,
  base: './',
  cacheDir: path.join(rootDir, '.vite-cache'),
  plugins: [vue(), offlineFilePlugin()],
  server: {
    host: '127.0.0.1',
    port: 4198,
    strictPort: false,
  },
  build: {
    outDir: path.join(rootDir, 'dist'),
    emptyOutDir: entryMode === 'immersive',
    target: 'es2022',
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: path.join(rootDir, htmlFile),
      output: {
        format: 'iife',
        entryFileNames: `assets/${entryMode}-[hash].js`,
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
})
