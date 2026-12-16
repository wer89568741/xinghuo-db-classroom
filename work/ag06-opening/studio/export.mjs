// node work/ag06-opening/studio/export.mjs [封面秒数] [目标秒数]
// 添加 --self-test 可只在内存中检查编码、封装和解码，无需课件或输出文件。
import { chromium } from 'playwright'
import { stat, writeFile } from 'node:fs/promises'
import { resolve, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const dry = process.argv.includes('--self-test')
const [cover = 14, goals = 14] = process.argv.slice(2).filter(s => s !== '--self-test').map(Number)
const fps = 30
const counts = (dry ? [1, 1] : [cover, goals]).map(s => Math.round(s * fps))
if (counts.some(n => !Number.isInteger(n) || n < 1 || n > 3600)) throw Error('每页须为 1 帧到 120 秒')

async function encode({ counts, fps, dry }) {
  const width = 1920, height = 1080
  const canvas = document.querySelector('canvas#film')
  if (!dry) await window.opening.ready
  if (canvas?.width !== width || canvas.height !== height) throw Error('需要 1920 × 1080 的 canvas#film')
  const ctx = dry && canvas.getContext('2d')
  const packets = [], sync = []
  const us = n => Math.round(n * 1e6 / fps)
  let config, failure
  const encoder = new VideoEncoder({
    error(e) { failure = e },
    output(chunk, meta) {
      // 下方的 MP4 单轨封装按显示顺序收帧，不允许丢帧或 B 帧乱序。
      if (chunk.timestamp !== us(packets.length)) failure = Error('编码输出帧序错误')
      if (meta.decoderConfig?.description) {
        const next = new Uint8Array(meta.decoderConfig.description)
        if (config && config.toBase64() !== next.toBase64()) failure = Error('编码参数发生变化')
        config = next
      }
      if (chunk.type === 'key') sync.push(packets.length + 1)
      const bytes = new Uint8Array(chunk.byteLength)
      chunk.copyTo(bytes)
      packets.push(bytes)
    }
  })
  encoder.configure({ codec: 'avc1.640028', width, height, framerate: fps, bitrate: 18_000_000,
    hardwareAcceleration: 'prefer-software', latencyMode: 'quality', avc: { format: 'avc' } })
  const total = counts[0] + counts[1]
  for (let n = 0; n < total; n++) {
    const page = n < counts[0] ? 1 : 2
    const local = page === 1 ? n : n - counts[0]
    if (dry) {
      ctx.fillStyle = page === 1 ? '#e24d16' : '#2674db'
      ctx.fillRect(0, 0, width, height)
      ctx.clearRect(local * 12, 0, 100, 200)
    } else await window.opening.seek(page, local / fps)
    const frame = new VideoFrame(canvas, { timestamp: us(n), duration: us(n + 1) - us(n) })
    encoder.encode(frame, { keyFrame: local % (2 * fps) === 0 })
    frame.close()
    if (encoder.encodeQueueSize >= 10) await encoder.flush()
    if (failure) throw failure
    if (n % (2 * fps) === 0) console.log('MP4', n, '/', total)
  }
  await encoder.flush()
  encoder.close()
  if (failure) throw failure
  if (!config || packets.length !== total || sync[0] !== 1) throw Error('视频轨不完整')

  // ISO BMFF，单轨恒定帧率、单块 mdat，moov 前置。优先复用浏览器原生 Blob。
  const zeros = n => new Uint8Array(n)
  const u16 = n => new Uint8Array([n >>> 8, n])
  const u32 = n => new Uint8Array([n >>> 24, n >>> 16, n >>> 8, n])
  const words = (...ns) => new Blob(ns.map(u32))
  const box = (type, ...payload) => {
    const body = new Blob(payload)
    return new Blob([u32(body.size + 8), type, body])
  }
  const full = (type, ...payload) => box(type, u32(0), ...payload)
  const identity = words(65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000)
  const timing = words(0, 0, fps * 1000, total * 1000)
  const ftyp = box('ftyp', 'isom', u32(512), 'isomiso2avc1mp41')
  const mvhd = full('mvhd', timing, u32(65536), u16(256), zeros(10), identity, zeros(24), u32(2))
  const tkhd = box('tkhd', words(7, 0, 0, 1, 0, total * 1000), zeros(16), identity, words(width << 16, height << 16))
  const mdhd = full('mdhd', timing, u16(0x55c4), u16(0))
  const hdlr = full('hdlr', u32(0), 'vide', zeros(12), 'VideoHandler\0')
  const vmhd = box('vmhd', u32(1), zeros(8))
  const dinf = box('dinf', full('dref', u32(1), box('url ', u32(1))))
  const avc1 = box('avc1', zeros(6), u16(1), zeros(16), u16(width), u16(height),
    words(72 << 16, 72 << 16, 0), u16(1), zeros(32), u16(24), u16(65535), box('avcC', config))
  const stsd = full('stsd', u32(1), avc1)
  const stts = full('stts', words(1, total, 1000))
  const stsc = full('stsc', words(1, 1, total, 1))
  const stsz = full('stsz', words(0, total), ...packets.map(p => u32(p.length)))
  const stss = full('stss', words(sync.length, ...sync))
  function moov(offset) {
    const stbl = box('stbl', stsd, stts, stsc, stsz, full('stco', words(1, offset)), stss)
    const mdia = box('mdia', mdhd, hdlr, box('minf', vmhd, dinf, stbl))
    return box('moov', mvhd, box('trak', tkhd, mdia))
  }
  const movie = new Blob([ftyp, moov(ftyp.size + moov(0).size + 8), box('mdat', ...packets)], { type: 'video/mp4' })

  // 写文件前用同一台浏览器实际载入成片，跳到换页及尾帧并检查解码状态。
  const video = document.createElement('video')
  const waitFor = event => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('视频复验超时 ' + event)), 15000)
    video['on' + event] = () => { clearTimeout(timer); resolve() }
    video.onerror = () => reject(Error(video.error.message))
  })
  const loaded = waitFor('loadeddata')
  video.src = URL.createObjectURL(movie)
  await loaded
  if (video.videoWidth !== width || video.videoHeight !== height || Math.abs(video.duration - total / fps) > .001)
    throw Error('成片尺寸或时长错误')
  for (const index of [counts[0] - 1, counts[0], total - 1]) {
    const done = waitFor('seeked')
    video.currentTime = (index + .5) / fps
    await done
    if (dry) {
      ctx.drawImage(video, 0, 0)
      const [r, , b] = ctx.getImageData(800, 500, 1, 1).data
      if ((index < counts[0]) !== (r > b)) throw Error('跨页帧定位错误')
    }
  }
  URL.revokeObjectURL(video.src)
  if (!dry) {
    const size = 1024 * 1024
    for (let i = 0; i < movie.size; i += size)
      await window.saveBatch(new Uint8Array(await movie.slice(i, i + size).arrayBuffer()).toBase64())
  }
  return { width, height, fps, frames: total, duration: video.duration, bytes: movie.size }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', viewport: { width: 1920, height: 1080 } })
  // 导出需读回像素。仅在 Playwright 内存中响应本目录的同源文件请求，不监听端口。
  const origin = 'http://127.0.0.1'
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (dry) return route.fulfill({ contentType: 'text/html', body: '<canvas id="film" width="1920" height="1080"></canvas>' })
    const file = resolve(root, '.' + decodeURIComponent(url.pathname))
    const local = relative(root, file)
    if (isAbsolute(local) || local.startsWith('..') || !(await stat(file).catch(() => null))?.isFile())
      return route.fulfill({ status: 404 })
    await route.fulfill({ path: file })
  })
  page.on('console', msg => { if (msg.text().startsWith('MP4') || msg.type() === 'error') console.log(msg.text()) })
  page.on('pageerror', e => console.error(e))
  const parts = []
  await page.exposeFunction('saveBatch', data => { parts.push(Buffer.from(data, 'base64')) })
  await page.goto(origin + '/index.html?render=1')
  const result = await page.evaluate(encode, { counts, fps, dry })
  if (!dry) {
    const movie = Buffer.concat(parts)
    if (movie.length !== result.bytes) throw Error('视频传输不完整')
    await writeFile(resolve(root, 'preview.mp4'), movie)
  }
  console.log(dry ? '编码自检通过' : 'preview.mp4', result)
} finally {
  await browser.close()
}
