import {clamp,dt,rand} from '../config/balance.js'
import {seaY} from './bridge.js'

// Leave the wind ripples to the shader. These two primary waves set
// the elevation on both sides of the air/water contact.
export const swells=[[.59,1.48,2.66,.044],[-2.28,1.17,3.86,.017]]
export function wave(x,z,t){
  let level=seaY
  for(const [kx,kz,hz,height] of swells)level+=height*Math.sin(kx*x+kz*z-hz*t)
  return level
}
export const dropletCap=256
export const crestLife=.15,crestCap=Math.ceil(crestLife/dt)+1
export const ringLife=.62,ringCap=4
export function wakeState(){
  return {drops:[],trace:[],rings:[],scrapes:0,last:-1,touch:-1,side:0,wet:false,sides:0,volume:0,now:0}
}

export function ripple(w,x,z,t,power){
  if(w.rings.length>=ringCap)w.rings.shift()
  w.rings.push({x,z,t,power})
}

function spray(s,w,p,side,immersion){
  const c=Math.cos(s.heading),r=Math.sin(s.heading)
  const seed=73*Math.round(s.t/dt)+side*19
  const entry=s.t-w.touch>.066||w.side!==side
  const speed=clamp((s.speed-6)/28,0,1)
  const bite=clamp(immersion*3.2,0,1)
  // The first cut and the chop passing under a loaded feather are stronger
  // than a sustained graze. Each patch keeps its own release direction.
  const power=clamp(.24+.38*speed+.42*bite+(entry?.32:0),.22,1)
  const crest={x:p.x,z:p.z,t:s.t,side,power,speed:s.speed,dx:r,dz:-c,seed:rand(seed+127)}
  if(entry)ripple(w,p.x,p.z,s.t,power)
  if(w.trace.length>=crestCap)w.trace.shift()
  w.trace.push(crest)
  const count=entry?22:6+Math.round(5*power)
  for(let i=0;i<count&&w.drops.length<dropletCap;i++){
    const k=seed+i*11
    const forward=s.speed*(.43+.5*rand(k))
    const outward=side*(i%4===0?-.62:1)*(.54+rand(k+2)*4.48)*(.38+.78*power)
    const lift=(.91+rand(k+1)*3.14)*(.31+.81*power)
    const jitter=(rand(k+5)-.5)*.046
    w.drops.push({x:p.x+r*jitter,y:p.y+.014,z:p.z-c*jitter,
      vx:r*forward+c*outward,vz:-c*forward+r*outward,vy:lift,
      size:(.0021+.009*rand(k+3)**2)*(.76+.34*power),age:0})
  }
}

export function advanceWake(w,now,t){
  w.now=now
  w.wet=false
  w.sides=0
  // Leave the final ripple at the exit point, not at the bird's next pose.
  const end=w.trace.at(-1)
  if(end&&now-end.t>1.5*dt&&now-end.t<=2.5*dt&&end.t-(w.rings.at(-1)?.t??-1)>.05)
    ripple(w,end.x,end.z,end.t,end.power)
  while(w.trace.length&&now-w.trace[0].t>crestLife)w.trace.shift()
  while(w.rings.length&&now-w.rings[0].t>ringLife)w.rings.shift()
  let alive=0
  for(const p of w.drops){
    p.age+=dt
    p.x+=dt*p.vx;p.y+=dt*p.vy;p.z+=dt*p.vz
    if(p.age>.24||p.y<wave(p.x,p.z,t))continue
    p.vy=p.vy*.973-dt*9.81;p.vx*=.955;p.vz*=.955
    w.drops[alive++]=p
  }
  w.drops.length=alive
}

export function skim(s,point,sign,immersion){
  const w=s.ambience.wake
  w.wet=true
  w.sides|=sign<0?1:2
  const power=clamp(.42+immersion+s.speed*.011,.3,1)
  // The leading splash rings for .59 s. A second crest under the same
  // wing can keep sending spray and hiss without doubling the attack.
  if(s.t-w.touch>.18&&s.t-w.last>(sign===w.side?.6:.34)){w.scrapes++;w.last=s.t}
  spray(s,w,point,sign,immersion)
  w.touch=s.t;w.side=sign;w.volume=power
}
