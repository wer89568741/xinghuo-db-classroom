import { reactive } from 'vue'
import { CAST, COFFEE, DOOR, EXIT, VISIT, VISITABLE, route, type Pt, type Who } from './layout'

export type SeatPose = 'work' | 'slack'
export type Activity =
  | 'seated'
  | 'leaving' // 坐姿淡出
  | 'toCoffee'
  | 'coffee'
  | 'toDoor'
  | 'restroom'
  | 'toVisit'
  | 'visit'
  | 'returning'
  | 'arriving' // 坐姿淡入

export type Facing = 'front' | 'back' | 'left' | 'right'
export type Emote = '' | 'note' | 'zzz' | 'sweat' | 'chat' | 'steam' | 'spark'

export interface Actor {
  id: Who
  activity: Activity
  pose: SeatPose
  /** 坐姿图层不透明度 0–1 */
  seatAlpha: number
  /** 行走精灵不透明度 0–1 */
  walkAlpha: number
  pos: Pt
  path: Pt[]
  facing: Facing
  frame: 'idle' | 'a' | 'b' | 'coffee'
  timer: number
  nextThink: number
  visitTarget: Who | null
  emote: Emote
  /** 被他人串门时为访客 id */
  visitedBy: Who | null
  speedMul: number
}

const WALK_SPEED = 92 // px/s，底图坐标
const FADE = 0.35
export const MAX_AWAY = 3

function rand(a: number, b: number): number {
  return a + Math.random() * (b - a)
}

function makeActor(id: Who): Actor {
  return {
    id,
    activity: 'seated',
    pose: 'work',
    seatAlpha: 1,
    walkAlpha: 0,
    pos: { ...EXIT[id] },
    path: [],
    facing: 'front',
    frame: 'idle',
    timer: 0,
    nextThink: rand(2, 7),
    visitTarget: null,
    emote: '',
    visitedBy: null,
    speedMul: 1,
  }
}

export const world = reactive({
  actors: Object.fromEntries(CAST.map((w) => [w, makeActor(w)])) as Record<Who, Actor>,
  hero: 'chen' as 'chen' | 'tang',
  /** 当前工单：被派单的人保持工作、不离座 */
  ticketOn: true,
  ticketPeople: ['su'] as Who[],
  paused: false,
  /** 教师“一键安静”：全员工作、无人走动 */
  quiet: false,
  doorOpen: 0, // 0–1
  doorUser: null as Who | null,
  coffeeUser: null as Who | null,
  clock: 0,
  log: [] as string[],
})

function note(msg: string): void {
  world.log.unshift(msg)
  if (world.log.length > 6) world.log.pop()
}

export function isBusy(id: Who): boolean {
  if (world.quiet) return true
  if (!world.ticketOn) return false
  return id === world.hero || world.ticketPeople.includes(id)
}

export function awayCount(): number {
  return CAST.filter((w) => world.actors[w].activity !== 'seated').length
}

function startWalk(a: Actor, to: Pt, act: Activity): void {
  a.path = route(a.pos, to).slice(1)
  a.activity = act
}

function leave(a: Actor, then: () => void): void {
  a.activity = 'leaving'
  a.timer = 0
  a.pos = { ...EXIT[a.id] }
  a.emote = ''
  pendingAfterLeave.set(a.id, then)
}

const pendingAfterLeave = new Map<Who, () => void>()

function think(a: Actor): void {
  a.nextThink = rand(4, 10)
  if (isBusy(a.id)) {
    a.pose = 'work'
    return
  }
  if (a.visitedBy) return
  const r = Math.random()
  const canLeave = awayCount() < MAX_AWAY
  if (r < 0.4 || !canLeave) {
    a.pose = a.pose === 'work' ? 'slack' : 'work'
    return
  }
  if (r < 0.62 && !world.coffeeUser) {
    world.coffeeUser = a.id
    note(`${a.id} 去喝咖啡`)
    leave(a, () => startWalk(a, COFFEE, 'toCoffee'))
    return
  }
  if (r < 0.8 && !world.doorUser) {
    world.doorUser = a.id
    note(`${a.id} 去洗手间`)
    leave(a, () => startWalk(a, DOOR, 'toDoor'))
    return
  }
  // 串门：找一个坐着、没被串门的人
  const targets = VISITABLE.filter(
    (w) => w !== a.id && world.actors[w].activity === 'seated' && !world.actors[w].visitedBy && !isBusy(w),
  )
  if (targets.length) {
    const t = targets[Math.floor(Math.random() * targets.length)]
    a.visitTarget = t
    world.actors[t].visitedBy = a.id
    note(`${a.id} 去找 ${t} 聊天`)
    leave(a, () => startWalk(a, VISIT[t].p, 'toVisit'))
    return
  }
  a.pose = a.pose === 'work' ? 'slack' : 'work'
}

function goHome(a: Actor): void {
  a.emote = ''
  startWalk(a, EXIT[a.id], 'returning')
}

function releaseVisit(a: Actor): void {
  if (a.visitTarget) {
    const t = world.actors[a.visitTarget]
    if (t.visitedBy === a.id) {
      t.visitedBy = null
      t.emote = ''
    }
    a.visitTarget = null
  }
}

function stepWalk(a: Actor, dt: number): boolean {
  let remain = WALK_SPEED * a.speedMul * dt
  while (remain > 0 && a.path.length) {
    const tgt = a.path[0]
    const dx = tgt.x - a.pos.x
    const dy = tgt.y - a.pos.y
    const d = Math.hypot(dx, dy)
    if (d < 0.01) {
      a.path.shift()
      continue
    }
    if (Math.abs(dx) > Math.abs(dy)) a.facing = dx > 0 ? 'right' : 'left'
    else a.facing = dy > 0 ? 'front' : 'back'
    const s = Math.min(d, remain)
    a.pos.x += (dx / d) * s
    a.pos.y += (dy / d) * s
    remain -= s
    if (s >= d) a.path.shift()
  }
  a.timer += dt
  a.frame = Math.floor(a.timer / 0.24) % 2 === 0 ? 'a' : 'b'
  return a.path.length === 0
}

function tickActor(a: Actor, dt: number): void {
  switch (a.activity) {
    case 'seated': {
      a.seatAlpha = 1
      a.walkAlpha = 0
      if (isBusy(a.id)) a.pose = 'work'
      if (a.visitedBy) {
        a.pose = 'slack'
        a.emote = 'chat'
      } else if (a.emote === 'chat') a.emote = ''
      if (!a.visitedBy) {
        if (a.pose === 'slack') a.emote = a.id === 'xu' || a.id === 'lu' ? 'zzz' : 'note'
        else a.emote = isBusy(a.id) && a.id === world.hero ? '' : ''
      }
      a.nextThink -= dt
      if (a.nextThink <= 0) think(a)
      break
    }
    case 'leaving': {
      a.timer += dt
      const k = Math.min(1, a.timer / FADE)
      a.seatAlpha = 1 - k
      a.walkAlpha = k
      a.facing = 'front'
      a.frame = 'idle'
      if (k >= 1) {
        a.timer = 0
        const then = pendingAfterLeave.get(a.id)
        pendingAfterLeave.delete(a.id)
        then?.()
      }
      break
    }
    case 'toCoffee':
      if (stepWalk(a, dt)) {
        a.activity = 'coffee'
        a.timer = 0
        a.facing = 'front'
        a.frame = 'coffee'
        a.emote = 'steam'
      }
      break
    case 'coffee':
      a.timer += dt
      a.frame = 'coffee'
      if (a.timer > rand(5, 5.2)) {
        world.coffeeUser = null
        goHome(a)
      }
      break
    case 'toDoor':
      if (stepWalk(a, dt)) {
        a.activity = 'restroom'
        a.timer = 0
        a.facing = 'back'
        a.frame = 'idle'
      }
      break
    case 'restroom': {
      a.timer += dt
      const t = a.timer
      // 0–0.4 开门，0.4–0.8 进门淡出，0.8–1.2 关门；7s 后反向出门
      if (t < 0.4) world.doorOpen = t / 0.4
      else if (t < 0.8) {
        world.doorOpen = 1
        a.walkAlpha = 1 - (t - 0.4) / 0.4
      } else if (t < 1.2) {
        a.walkAlpha = 0
        world.doorOpen = 1 - (t - 0.8) / 0.4
      } else if (t < 8) {
        world.doorOpen = 0
        a.walkAlpha = 0
      } else if (t < 8.4) world.doorOpen = (t - 8) / 0.4
      else if (t < 8.8) {
        world.doorOpen = 1
        a.facing = 'front'
        a.walkAlpha = (t - 8.4) / 0.4
      } else if (t < 9.2) {
        a.walkAlpha = 1
        world.doorOpen = 1 - (t - 8.8) / 0.4
      } else {
        world.doorOpen = 0
        world.doorUser = null
        goHome(a)
      }
      break
    }
    case 'toVisit': {
      const tgt = a.visitTarget ? world.actors[a.visitTarget] : null
      if (!tgt || tgt.activity !== 'seated') {
        releaseVisit(a)
        goHome(a)
        break
      }
      if (stepWalk(a, dt)) {
        a.activity = 'visit'
        a.timer = 0
        a.facing = VISIT[tgt.id].face
        a.frame = 'idle'
        a.emote = 'chat'
      }
      break
    }
    case 'visit':
      a.timer += dt
      a.frame = 'a'
      a.emote = 'chat'
      if (a.timer > 6 || !a.visitTarget || (a.visitTarget && isBusy(a.visitTarget))) {
        releaseVisit(a)
        goHome(a)
      }
      break
    case 'returning':
      if (stepWalk(a, dt)) {
        a.activity = 'arriving'
        a.timer = 0
        a.facing = 'front'
        a.frame = 'idle'
      }
      break
    case 'arriving': {
      a.timer += dt
      const k = Math.min(1, a.timer / FADE)
      a.walkAlpha = 1 - k
      a.seatAlpha = k
      if (k >= 1) {
        a.activity = 'seated'
        a.pose = 'work'
        a.speedMul = 1
        a.nextThink = rand(4, 9)
      }
      break
    }
  }
}

export function tick(dt: number): void {
  if (world.paused) return
  world.clock += dt
  for (const id of CAST) tickActor(world.actors[id], dt)
}

/** 立即全员回座（切课、复位、一键安静、进入电脑前的兜底）。 */
export function seatAll(): void {
  for (const id of CAST) {
    const a = world.actors[id]
    pendingAfterLeave.delete(id)
    a.activity = 'seated'
    a.pose = 'work'
    a.seatAlpha = 1
    a.walkAlpha = 0
    a.path = []
    a.visitTarget = null
    a.visitedBy = null
    a.emote = ''
    a.speedMul = 1
    a.pos = { ...EXIT[id] }
    a.nextThink = rand(3, 8)
  }
  world.doorOpen = 0
  world.doorUser = null
  world.coffeeUser = null
}

/** 让某人尽快回座（主角被点电脑时）。返回是否已在座。 */
export function summon(id: Who): boolean {
  const a = world.actors[id]
  if (a.activity === 'seated') {
    a.pose = 'work'
    return true
  }
  if (a.activity === 'restroom' || a.activity === 'leaving') {
    // 门后或刚起身：直接回座，避免让全班等待
    if (world.doorUser === id) {
      world.doorUser = null
      world.doorOpen = 0
    }
    if (world.coffeeUser === id) world.coffeeUser = null
    pendingAfterLeave.delete(id)
    a.activity = 'arriving'
    a.timer = 0
    a.walkAlpha = 0
    return false
  }
  if (world.coffeeUser === id) world.coffeeUser = null
  releaseVisit(a)
  a.speedMul = 3
  if (a.activity !== 'returning' && a.activity !== 'arriving') goHome(a)
  return false
}

/** 调试 / 演示：强制某人做某个动作。 */
export function force(id: Who, what: 'coffee' | 'restroom' | 'slack' | 'work' | 'visit'): void {
  const a = world.actors[id]
  if (a.activity !== 'seated') return
  if (what === 'slack' || what === 'work') {
    a.pose = what
    a.nextThink = rand(6, 10)
    return
  }
  if (awayCount() >= MAX_AWAY) return
  if (what === 'coffee' && !world.coffeeUser) {
    world.coffeeUser = id
    leave(a, () => startWalk(a, COFFEE, 'toCoffee'))
  } else if (what === 'restroom' && !world.doorUser) {
    world.doorUser = id
    leave(a, () => startWalk(a, DOOR, 'toDoor'))
  } else if (what === 'visit') {
    const t = VISITABLE.find((w) => w !== id && world.actors[w].activity === 'seated' && !world.actors[w].visitedBy && !isBusy(w))
    if (!t) return
    a.visitTarget = t
    world.actors[t].visitedBy = id
    leave(a, () => startWalk(a, VISIT[t].p, 'toVisit'))
  }
}
