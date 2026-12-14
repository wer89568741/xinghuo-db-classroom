import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

const e01Local = (name: string) => path.resolve(__dirname, 'src/components/e01', name)

// 仅替换活办公室缩略屏与首课头像，避免引入第二套模拟 SQL 桌面。
function e01LocalParts(): Plugin {
  return {
    name: 'e01-local-parts',
    enforce: 'pre',
    resolveId(id, importer) {
      const from = importer?.split('?')[0].replaceAll('\\', '/')
      if (from?.endsWith('/living-office/src/components/OfficeWorld.vue')) {
        if (id === '../desktop/Desktop.vue') return e01Local('MiniScreen.vue')
        if (id === '../desktop/store') return '\0e01:screen-size'
      }
      if (from?.includes('/phase3/src/components/') && id === './CharacterAvatar.vue') {
        return e01Local('Actor.vue')
      }
    },
    load(id) {
      if (id === '\0e01:screen-size') return 'export const DESK_W = 1600'
    },
  }
}

export default defineConfig({
  plugins: [e01LocalParts(), vue()],
  resolve: {
    alias: {
      '@repo-assets': path.resolve(__dirname, 'src/assets'),
    },
  },
  server: { host: '127.0.0.1' },
  optimizeDeps: { include: ['sql.js'] },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    // Monaco is lazy-loaded only when a teacher approaches the SQL workstation.
    chunkSizeWarningLimit: 3000,
  },
})
