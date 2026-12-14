import type { Actor } from '../../phase3/src/data/e01'
import portraitsManifest from '../../living-office/src/assets/portraits/portraits.json'

import portraitChen from '../../living-office/src/assets/portraits/portrait-chen.jpg'
import portraitTang from '../../living-office/src/assets/portraits/portrait-tang.jpg'
import portraitSu from '../../living-office/src/assets/portraits/portrait-su.jpg'
import portraitLu from '../../living-office/src/assets/portraits/portrait-lu.jpg'
import portraitXu from '../../living-office/src/assets/portraits/portrait-xu.jpg'
import portraitZhou from '../../living-office/src/assets/portraits/portrait-zhou.jpg'

import avatarChen from '../../living-office/src/assets/portraits/avatar-chen.jpg'
import avatarTang from '../../living-office/src/assets/portraits/avatar-tang.jpg'
import avatarSu from '../../living-office/src/assets/portraits/avatar-su.jpg'
import avatarLu from '../../living-office/src/assets/portraits/avatar-lu.jpg'
import avatarXu from '../../living-office/src/assets/portraits/avatar-xu.jpg'
import avatarZhou from '../../living-office/src/assets/portraits/avatar-zhou.jpg'

export interface CastAsset {
  portrait: string
  avatar: string
  w: number
  h: number
  /** 立绘原生朝向：'right' 表示人物脸部略向右看，'left' 表示略向左看 */
  naturalFacing: 'left' | 'right'
  /** 面部纵向焦点百分比，供大屏裁切对齐视线 */
  eyeFocusY: string
}

export const CAST_ASSETS: Record<Actor, CastAsset> = {
  chen: {
    portrait: portraitChen,
    avatar: avatarChen,
    w: portraitsManifest.chen.w,
    h: portraitsManifest.chen.h,
    naturalFacing: 'right',
    eyeFocusY: '18%',
  },
  tang: {
    portrait: portraitTang,
    avatar: avatarTang,
    w: portraitsManifest.tang.w,
    h: portraitsManifest.tang.h,
    naturalFacing: 'right',
    eyeFocusY: '22%',
  },
  su: {
    portrait: portraitSu,
    avatar: avatarSu,
    w: portraitsManifest.su.w,
    h: portraitsManifest.su.h,
    naturalFacing: 'left',
    eyeFocusY: '20%',
  },
  lu: {
    portrait: portraitLu,
    avatar: avatarLu,
    w: portraitsManifest.lu.w,
    h: portraitsManifest.lu.h,
    naturalFacing: 'right',
    eyeFocusY: '21%',
  },
  xu: {
    portrait: portraitXu,
    avatar: avatarXu,
    w: portraitsManifest.xu.w,
    h: portraitsManifest.xu.h,
    naturalFacing: 'left',
    eyeFocusY: '22%',
  },
  zhou: {
    portrait: portraitZhou,
    avatar: avatarZhou,
    w: portraitsManifest.zhou.w,
    h: portraitsManifest.zhou.h,
    naturalFacing: 'right',
    eyeFocusY: '20%',
  },
}

export const ALL_CAST_PRELOAD_URLS: readonly string[] = Object.values(CAST_ASSETS).flatMap((item) => [
  item.portrait,
  item.avatar,
])
