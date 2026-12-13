// Node 24 reads the same TypeScript sound designer as the browser.
import { execFileSync } from 'node:child_process'
import { access, rename, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { foley } from '../src/foley.ts'

const source = fileURLToPath(new URL('../evidence/cuts-silent.mp4', import.meta.url))
const target = fileURLToPath(new URL('../陈一航-转场对比.mp4', import.meta.url))
const temporary = fileURLToPath(new URL(`../evidence/mix.${process.pid}.tmp.mp4`, import.meta.url))
await access(source)

// Zero-based start frames in render.mjs, including the two returns.
const rate = 48000
const perFrame = rate / 30
const track = new Float32Array(300 * perFrame)
for (const [frame, mode] of [[30, 'first'], [94, 'back'], [144, 'daily'], [187, 'back'], [237, 'comic']]) {
  track.set(foley(mode, rate), frame * perFrame)
}
const ffmpeg = process.env.FFMPEG_PATH || execFileSync('python', [
  '-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())',
], { encoding: 'utf8', windowsHide: true }).trim()
try {
  execFileSync(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', source,
    '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', 'pipe:0',
    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart', temporary,
  ], { windowsHide: true, input: Buffer.from(track.buffer), stdio: ['pipe', 'ignore', 'inherit'] })
  await rename(temporary, target)
  console.log(`Saved ${target}`)
} finally {
  await rm(temporary, { force: true })
}
