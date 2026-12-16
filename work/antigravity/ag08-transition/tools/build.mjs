import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(root, '..', '..', '..')
const vueTsc = path.join(repoRoot, 'node_modules', '.bin', 'vue-tsc.cmd')
const viteBin = path.join(repoRoot, 'node_modules', '.bin', 'vite.cmd')
const cfg = path.join(root, 'vite.config.ts')

function run(cmd, args, envExtra = {}) {
  execFileSync(cmd, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, ...envExtra },
  })
}

console.log('1/3 Running vue-tsc type check...')
run(vueTsc, ['-p', path.join(root, 'tsconfig.json'), '--noEmit'])

console.log('2/3 Building Entry 1: Immersive Experience (dist/index.html)...')
run(viteBin, ['build', '--config', cfg], { AG08_ENTRY: 'immersive' })

console.log('3/3 Building Entry 2: Transition Director Studio (dist/director.html)...')
run(viteBin, ['build', '--config', cfg], { AG08_ENTRY: 'director' })

console.log('AG08 offline dual-entry build complete -> dist/index.html & dist/director.html')
