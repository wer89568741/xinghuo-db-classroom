import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { instanceId, makeApp } from './app.ts'
import { VERSION } from '../src/lesson/course.ts'
import { PACKAGE_VERSION } from '../src/lesson/workshop.ts'

const host = '127.0.0.1'
const dev = process.argv.includes('--dev')
const port = Number(process.env.CLASSROOM_PORT ?? (dev ? 5174 : 4179))
const root = resolve(import.meta.dirname, '..')
const db = process.env.CLASSROOM_DB ?? resolve(root, '.local', 'classroom.sqlite')
const dist = resolve(root, 'dist')
const openBrowser = !dev && process.argv.includes('--open')
function showBrowser(address: string) {
  if (!openBrowser || process.env.CLASSROOM_NO_OPEN === '1' || process.platform !== 'win32') return
  if (process.argv.includes('--demo')) address += '/?demo=1'
  const child = spawn('explorer.exe', [address], { windowsHide: true, detached: true, stdio: 'ignore' })
  child.on('error', () => console.log('请用浏览器打开 ' + address))
  child.unref()
}
if (!dev && !existsSync(resolve(dist, 'index.html'))) {
  console.error('尚未生成授课页面，请先运行 npm run build。')
  process.exit(1)
}
const app = await makeApp(db, dev ? undefined : dist, dev)
let vite: import('vite').ViteDevServer | undefined
app.addHook('onClose', async () => { await vite?.close() })
try {
  const address = await app.listen({ port, host })
  if (dev) {
    const { createServer } = await import('vite')
    vite = await createServer({
      server: { host, port: 5173, strictPort: true, proxy: { '/api': address }, fs: { deny: ['**/.local/**', '**/archive/**', '**/.git/**', '**/.env*'] } },
    })
    await vite.listen()
    vite.printUrls()
  } else {
    console.log(`星火数科 · 教师机课堂   ${address}\n授课时请保留此窗口。结束后按 Ctrl+C 停止服务。`)
    showBrowser(address)
  }
} catch (e) {
  await app.close()
  if ((e as NodeJS.ErrnoException).code === 'EADDRINUSE') {
    const address = 'http://' + host + ':' + port
    if (openBrowser) {
      try {
        const check = await fetch(address + '/api/ready', { signal: AbortSignal.timeout(1800), redirect: 'error' })
        const info = await check.json() as { version?: string; instance?: string; application?: string }
        if (info.application === PACKAGE_VERSION && info.version === VERSION && info.instance === instanceId(dist, db)) {
          console.log('本目录的课堂已经启动。' + address)
          showBrowser(address)
          process.exit(0)
        }
      } catch { /* Another service is using the port. */ }
    }
    console.error(`端口 ${port} 已被占用。请先关闭另一份课包，或指定其他 CLASSROOM_PORT。`)
    process.exit(1)
  }
  throw e
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => void app.close())
}
