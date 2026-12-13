import { defineConfig } from 'vite'
import path from 'node:path'
import office from '../vite.config'

export default defineConfig({
  ...office,
  root: __dirname,
  cacheDir: path.join(__dirname, '.vite-cache'),
  server: { host: '127.0.0.1', port: 4189, fs: { allow: [path.join(__dirname, '..'), path.resolve(__dirname, '../../../../node_modules')] } },
  build: { ...office.build, outDir: path.join(__dirname, 'dist') },
})

