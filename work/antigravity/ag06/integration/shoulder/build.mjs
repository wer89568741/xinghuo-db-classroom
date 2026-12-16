// Offline assembly. Reuse the original AG08 camera, homographies and foley.
import {build} from 'vite'
import {copyFileSync, mkdirSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const dest = path.resolve(root, '../../../../../public/e24/shoulder')
const plates = path.resolve(root, '../../../ag08-transition/src/assets/processed')
mkdirSync(dest, {recursive:true})
for (const hero of ['chen', 'tang']) {
  for (const kind of ['ots-plate', 'pov-plate', 'pov-hand', 'shoulder-fg']) {
    const name = hero + '-' + kind + '.png'
    copyFileSync(path.join(plates, name), path.join(dest, name))
  }
}
await build({
  root, base:'./', configFile:false, publicDir:false, cacheDir:path.join(root, '.cache'),
  build:{outDir:dest, emptyOutDir:false, target:'es2022', minify:false,
    rollupOptions:{input:path.join(root,'host.js'), output:{format:'iife',entryFileNames:'host.js'}}}
})
