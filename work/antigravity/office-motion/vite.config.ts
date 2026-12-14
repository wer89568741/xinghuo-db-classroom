import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'

const rootDir = path.resolve(__dirname)

/**
 * Converts the built HTML to classic deferred IIFE script loading (no type="module" / crossorigin)
 * so dist/index.html can be double-clicked offline directly via file:// AND served over 127.0.0.1.
 */
function offlineFilePlugin(): Plugin {
  return {
    name: 'ag01b-offline-file-html',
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

export default defineConfig({
  root: rootDir,
  base: './',
  cacheDir: path.join(rootDir, '.vite-cache'),
  plugins: [vue(), offlineFilePlugin()],
  server: {
    host: '127.0.0.1',
    port: 4175,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4176,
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
