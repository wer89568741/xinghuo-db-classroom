// 从未修改的 AG07 源码重建 E24 独立 IIFE。构建不写 AG07 或其他课程目录。
import { build, normalizePath } from 'vite'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const base = import.meta.dirname
const src = normalizePath(resolve(base, '../../../ag07-living-office/src'))
const out = resolve(base, '../../../../../public/e24/living')
const framePath = src + '/components/e24-frames.ts'
const read = file => readFileSync(src + '/' + file, 'utf8').replaceAll('\r\n','\n')
// 只保留办公室画面和角色碰撞区；显示器、便签、对话、输入均归 AG06 宿主。
function makePainter() {
  const vue = read('components/LivingOfficeCanvas.vue')
  function segment(start, end) {
    const a = vue.indexOf(start), b = vue.indexOf(end, a)
    if (a < 0 || b <= a) throw new Error('AG07 组件结构已变化，需复核 ' + start)
    return vue.slice(a, b)
  }
  return [
    segment('import {\n  CANVAS,', 'const props ='),
    segment('interface HitBox', 'let hitBoxes'),
    segment('const SEATED_SPRITE_ANCHOR', 'function getCameraTransform'),
    'export function officePainter(canvas: HTMLCanvasElement, engine: LivingOfficeEngine, assets: LoadedAssets) {',
    'const props = { engine, assets, showAnchors:false }; const hoveredTarget = {value:null}; let hitBoxes:HitBox[]=[];',
    segment('function drawChair', 'function drawLuLeaveStickyNote'),
    'return function render() {',
    segment("const ctx = canvas.getContext('2d')", 'if (props.isolatedActor) {\n    renderIsolatedStage'),
    segment('// 1. Base clean office', '// Lesson 24: Lu'),
    segment('// 10. Head desk chair', '// 14. Name tags'),
    'ctx.restore(); return hitBoxes; } }',
  ].join('\n')
}
await build({
  root: base, configFile: false, base:'./', publicDir:false,
  cacheDir:resolve(base,'.cache'), logLevel:'warn',
  plugins:[{
    name:'e24-office-adapter', enforce:'pre',
    resolveId(id) {
      if (id === 'office-painter') return framePath
    },
    load(id) {
      if (id === framePath) return makePainter()
    },
    transform(code, id) {
      if (id === src + '/behavior/officeEngine.ts') {
        // 无 Vue 视图订阅，直接读写原始对象。
        return code.replace("import { reactive } from 'vue'", 'const reactive = state => state')
      }
      if (id === src + '/assets/assetLoader.ts') {
        // 陆工缺席，只要空椅与保温杯，不装入他的精灵。
        return code.replace("'./characters/*/*.png'", "'./characters/{chen,tang,su,xu}/*.png'")
          .replace('const cEntry = cMan[id]', "if (id === 'lu') continue; const cEntry = cMan[id]")
      }
    }
  }],
  build:{
    outDir:out, emptyOutDir:false, target:'es2022', assetsInlineLimit:0,
    rollupOptions:{
      input:resolve(base,'host.ts'),
      output:{format:'iife', entryFileNames:'host.js', assetFileNames:'assets/[name]-[hash][extname]'}
    }
  }
})
