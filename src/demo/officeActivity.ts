import { COFFEE, DOOR, EXIT, depthScale, route, type Pt } from '../../work/antigravity/living-office/src/scene/layout.ts'
import { SPRITES, type FrameName } from '../../work/antigravity/living-office/src/scene/assets.ts'
import type { Hero } from '../lesson/course.ts'

// 固定使用桌子外侧的过道。走速按路程计算，让左右两张桌子出发时的步幅一致。
function path(start:Pt, end:Pt) {
  const points=route(start,end)
  const legs=points.slice(1).map((p,i)=>{
    const from=points[i]
    const dx=p.x-from.x, dy=p.y-from.y
    return {from,dx,dy,seconds:Math.hypot(dx,dy)/180}
  })
  const seconds=legs.reduce((sum,segment)=>sum+segment.seconds,0)
  function at(t:number,back:boolean) {
    let remaining=back?seconds-t:t
    for (const leg of legs) {
      if (remaining<=leg.seconds) {
        const f=remaining/leg.seconds
        const dx=back?-leg.dx:leg.dx, dy=back?-leg.dy:leg.dy
        const gait=Math.abs(dx)>Math.abs(dy)?'side':dy<0?'back':'front'
        const step=Math.floor(t*5)%2?'a':'b'
        return {
          x:leg.from.x+f*leg.dx, y:leg.from.y+f*leg.dy,
          frame:(gait+'_'+step) as FrameName, flip:gait==='side' && dx<0,
        }
      }
      remaining-=leg.seconds
    }
    return {...(back?start:end),frame:'idle' as const,flip:false}
  }
  return {seconds,at}
}

const paths={
  chen:{coffee:path(EXIT.chen,COFFEE),door:path(EXIT.chen,DOOR)},
  tang:{coffee:path(EXIT.tang,COFFEE),door:path(EXIT.tang,DOOR)},
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v))

// 只让同批实习生短暂离座。主角、带教、主管和测试始终可点。
export function officeWalk(peer:Hero, elapsed:number) {
  const destination=elapsed>=62?'door':'coffee'
  const t=elapsed-(destination==='door'?62:11)
  const trip=paths[peer][destination]
  const hold=destination==='door'?5.6:3.3
  const end=2*trip.seconds+hold
  if(t<0 || t>=end) return
  const stop=t-trip.seconds
  let door=0, alpha=1
  let pose:{x:number;y:number;frame:FrameName;flip:boolean}
  if(stop<0) pose=trip.at(t,false)
  else if(stop>=hold) pose=trip.at(stop-hold,true)
  else if(destination==='coffee') {
    pose={...COFFEE,frame:stop<.25||hold-stop<.25?'idle':'coffee',flip:false}
  } else {
    // 门板开合各一次，走进门后不再绘制人物，不展示门内的场景。
    const d=Math.min(stop,hold-stop)
    door=clamp(d/.36)*clamp((1.18-d)/.36)
    alpha=clamp((.8-d)/.35)
    pose={...DOOR,frame:stop<hold/2?'back_a':'front_b',flip:false}
  }
  // 同一角色仅有一个位置。坐姿与过道立姿之间不叠印两人。
  alpha*=clamp(Math.min(t,end-t)/.16)
  const size=depthScale(pose.y)
  const sprite=SPRITES[peer][pose.frame]
  const w=sprite.w*size, h=sprite.h*size
  const lift=stop<0||stop>=hold?2*Math.abs(Math.sin(t*5*Math.PI)):0
  return {
    frame:pose.frame, url:sprite.url, flip:pose.flip, alpha, door,
    rect:{x:pose.x-w/2, y:pose.y-h-lift,w,h},
    activity:stop<0||stop>=hold?'walking':destination,
  }
}
