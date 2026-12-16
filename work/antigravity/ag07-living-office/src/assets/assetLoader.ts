// Asset Loader & Image Cache for AG07 Living Office
// Uses Vite eager glob imports so every single PNG/JPG bundles cleanly into offline dist/!

import sceneManifest from './scene/scene-layers.json'
import charManifest from './characters/manifest.json'
import type { CharacterId } from '../navigation/officeMap'

const sceneFiles = import.meta.glob<string>('./scene/*.{jpg,png}', { eager: true, import: 'default' })
const propFiles = import.meta.glob<string>('./props/*.png', { eager: true, import: 'default' })
const charFiles = import.meta.glob<string>('./characters/*/*.png', { eager: true, import: 'default' })

export interface RectBox {
  x: number
  y: number
  w: number
  h: number
}

export interface SpriteFrameInfo {
  file: string
  w: number
  h: number
  ax: number
  ay: number
  url: string
}

export interface SeatedLayerInfo extends RectBox {
  file: string
  url: string
}

export interface LoadedAssets {
  bgClean: HTMLImageElement
  deskMidground: HTMLImageElement
  chairs: Record<CharacterId, { img: HTMLImageElement; rect: RectBox }>
  props: Record<string, { img: HTMLImageElement; rect: RectBox }>
  characters: Record<
    CharacterId,
    {
      seated: Record<'work' | 'slack', { img: HTMLImageElement; rect: RectBox }>
      sprites: Record<string, { img: HTMLImageElement; info: SpriteFrameInfo }>
      spriteKeys: Set<string>
    }
  >
}

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = (e) => reject(new Error(`Failed to load ${url}: ${String(e)}`))
    img.src = url
  })
}

export function getAvailableSpriteSets(): Record<CharacterId, Set<string>> {
  const out = {} as Record<CharacterId, Set<string>>
  const chars = (charManifest as any).characters
  for (const id of ['chen', 'tang', 'lu', 'su', 'xu'] as CharacterId[]) {
    out[id] = new Set(Object.keys(chars[id]?.sprites || {}))
  }
  return out
}

export async function loadAllAssets(): Promise<LoadedAssets> {
  const bgUrl = sceneFiles['./scene/bg-clean.jpg']
  const mgUrl = sceneFiles['./scene/desk-midground.png']
  const [bgClean, deskMidground] = await Promise.all([loadImg(bgUrl), loadImg(mgUrl)])

  const chairs = {} as Record<CharacterId, { img: HTMLImageElement; rect: RectBox }>
  for (const id of ['chen', 'tang', 'lu', 'su', 'xu'] as CharacterId[]) {
    const m = (sceneManifest as any).chairs[id]
    const url = sceneFiles[`./scene/${m.file}`]
    chairs[id] = { img: await loadImg(url), rect: { x: m.x, y: m.y, w: m.w, h: m.h } }
  }

  const props: Record<string, { img: HTMLImageElement; rect: RectBox }> = {}
  for (const [key, m] of Object.entries((sceneManifest as any).props as Record<string, any>)) {
    const url = propFiles[`./props/${m.file}`]
    props[key] = { img: await loadImg(url), rect: { x: m.x, y: m.y, w: m.w, h: m.h } }
  }

  const characters = {} as LoadedAssets['characters']
  const cMan = (charManifest as any).characters
  for (const id of ['chen', 'tang', 'lu', 'su', 'xu'] as CharacterId[]) {
    const cEntry = cMan[id]
    const seatedWork = cEntry.seated.work
    const seatedSlack = cEntry.seated.slack
    const [wImg, sImg] = await Promise.all([
      loadImg(charFiles[`./characters/${seatedWork.file}`]),
      loadImg(charFiles[`./characters/${seatedSlack.file}`]),
    ])

    const sprites: Record<string, { img: HTMLImageElement; info: SpriteFrameInfo }> = {}
    const spriteEntries = Object.entries(cEntry.sprites as Record<string, any>)
    const imgs = await Promise.all(
      spriteEntries.map(([, info]) => loadImg(charFiles[`./characters/${info.file}`])),
    )
    spriteEntries.forEach(([k, info], i) => {
      sprites[k] = {
        img: imgs[i],
        info: { ...info, url: charFiles[`./characters/${info.file}`] },
      }
    })

    characters[id] = {
      seated: {
        work: { img: wImg, rect: { x: seatedWork.x, y: seatedWork.y, w: seatedWork.w, h: seatedWork.h } },
        slack: { img: sImg, rect: { x: seatedSlack.x, y: seatedSlack.y, w: seatedSlack.w, h: seatedSlack.h } },
      },
      sprites,
      spriteKeys: new Set(Object.keys(sprites)),
    }
  }

  return { bgClean, deskMidground, chairs, props, characters }
}
