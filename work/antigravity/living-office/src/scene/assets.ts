import layersJson from '../assets/layers/layers.json'
import spritesJson from '../assets/sprites/sprites.json'
import type { Who } from './layout'

const layerUrls = import.meta.glob('../assets/layers/*.{png,jpg}', { eager: true, import: 'default' }) as Record<string, string>
const spriteUrls = import.meta.glob('../assets/sprites/*.png', { eager: true, import: 'default' }) as Record<string, string>

function layerUrl(file: string): string {
  return layerUrls[`../assets/layers/${file}`]
}
function spriteUrl(file: string): string {
  return spriteUrls[`../assets/sprites/${file}`]
}

export const BG_URL = layerUrl('bg-empty.jpg')

export interface SeatLayer {
  url: string
  x: number
  y: number
  w: number
  h: number
}

type SeatJson = Record<string, Record<string, { file: string; x: number; y: number; w: number; h: number }>>
const seated = (layersJson as { seated: SeatJson }).seated

export const SEAT_LAYERS = Object.fromEntries(
  Object.entries(seated).map(([who, poses]) => [
    who,
    Object.fromEntries(Object.entries(poses).map(([pose, v]) => [pose, { ...v, url: layerUrl(v.file) }])),
  ]),
) as unknown as Record<Who, Record<'work' | 'slack', SeatLayer>>

export type FrameName = 'idle' | 'front_a' | 'front_b' | 'coffee' | 'back_a' | 'back_b' | 'side_a' | 'side_b'

export interface SpriteFrame {
  url: string
  w: number
  h: number
}

type SpriteJson = Record<string, Record<string, { file: string; w: number; h: number }>>

export const SPRITES = Object.fromEntries(
  Object.entries(spritesJson as SpriteJson).map(([who, frames]) => [
    who,
    Object.fromEntries(Object.entries(frames).map(([n, v]) => [n, { url: spriteUrl(v.file), w: v.w, h: v.h }])),
  ]),
) as unknown as Record<Who, Record<FrameName, SpriteFrame>>

/** 预加载全部图层，避免第一次离座时闪烁。 */
export function preloadAll(): Promise<void> {
  const urls = [BG_URL, ...Object.values(layerUrls), ...Object.values(spriteUrls)]
  return Promise.all(
    urls.map(
      (u) =>
        new Promise<void>((res) => {
          const img = new Image()
          img.onload = () => res()
          img.onerror = () => res()
          img.src = u
        }),
    ),
  ).then(() => undefined)
}
