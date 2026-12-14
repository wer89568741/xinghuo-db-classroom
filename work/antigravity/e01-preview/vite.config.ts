import { defineConfig, type Plugin } from 'vite'
import path from 'node:path'
import vue from '@vitejs/plugin-vue'
const here = __dirname
const local = (name: string) => path.resolve(here, 'src', name)

// 仅在这个预览构建中为上游组件提供适配器，原来的两个小样可继续独立运行。
function previewOnly(): Plugin {
  return {
    name: 'e01-local-parts',
    enforce: 'pre',
    resolveId(id, importer) {
      const from = importer?.split('?')[0].replaceAll('\\', '/')
      if (from?.endsWith('/living-office/src/components/OfficeWorld.vue')) {
        if (id === '../desktop/Desktop.vue') return local('office/MiniScreen.vue')
        if (id === '../desktop/store') return '\0e01:screen-size'
      }
      if (from?.includes('/phase3/src/components/') && id === './CharacterAvatar.vue') {
        return local('Actor.vue')
      }
    },
    load(id) {
      if (id === '\0e01:screen-size') return 'export const DESK_W = 1600'
    },
  }
}

export default defineConfig({
  root: here, base: './', cacheDir: path.join(here, '.vite-cache'),
  plugins: [previewOnly(), vue(), {
    name: 'e01-offline-html',
    enforce: 'post',
    transformIndexHtml(html) {
      // Rollup 输出单份 IIFE，传统脚本可从 file:// 离线打开。
      return html.replace(/<script type="module" crossorigin src=/, '<script defer src=')
        .replaceAll(' crossorigin ', ' ')
    },
  }],
  server: { host: '127.0.0.1', port: 4191, fs: { allow: [path.resolve(here, '../../..')] } },
  resolve: { alias: { '@repo-assets': path.resolve(here, '../../../src/assets') } },
  build: {
    outDir: path.join(here, 'dist'), target: 'es2022',
    rollupOptions: { output: { format: 'iife' } },
  },
})

