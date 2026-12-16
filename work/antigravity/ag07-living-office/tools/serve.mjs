// Zero-dependency offline local HTTP server for AG07 Living Office
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { exec } from 'node:child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const port = Number(process.env.AG07_PORT || 4197)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '')
  const filePath = path.resolve(root, rel)
  if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404)
    res.end('Not Found')
    return
  }
  const ext = path.extname(filePath).toLowerCase()
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' })
  fs.createReadStream(filePath).pipe(res)
})

server.listen(port, '127.0.0.1', () => {
  const openArgIdx = process.argv.indexOf('--open')
  const suffix = openArgIdx >= 0 && process.argv[openArgIdx + 1] ? process.argv[openArgIdx + 1] : '/'
  const url = `http://127.0.0.1:${port}${suffix}`
  console.log(`AG07 Living Office server running at ${url}`)
  console.log(`  Experience Mode : http://127.0.0.1:${port}/`)
  console.log(`  Director Mode   : http://127.0.0.1:${port}/director.html`)
  console.log(`  Lesson 24 Leave : http://127.0.0.1:${port}/?lesson=e24`)
  if (openArgIdx >= 0) {
    exec(`start "" "${url}"`)
  }
})
