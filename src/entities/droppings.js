import {Object3D,Vector3} from '../lib/three.js'
import {birds,dt,clamp,rand} from '../config/balance.js'
import {posture,settleBody} from './wing.js'
import {windX,windZ} from './weather.js'
import {contactBelow,followCar} from './fallContact.js'
import {ripple} from './waterline.js'

const {hypot,min,max}=Math
export const markLimit=24
const torso=new Object3D(),vertical=new Vector3(0,1,0)
const releaseDelay=11*dt
const cooldown=1.18
export function droppings(){
  return {start:-2,pending:false,released:0,hits:0,marks:[],flying:[],last:null,now:0}
}

function release(s,clock,d,x,y,z){
  const scale=birds[s.bird].span*.5
  const motion=posture(torso,s,0,clock)
  settleBody(torso,s,motion)
  const seed=17*d.released+149*s.bird+6
  // Start just under the rump, in the bird's rolled and pitched frame.
  const origin=new Vector3(0,-.071,.171).applyQuaternion(torso.quaternion)
    .add(torso.position).multiplyScalar(scale).applyAxisAngle(vertical,-s.heading)
  const jet=new Vector3((rand(seed+3)-.5)*.21,-.74-.14*rand(seed+4)+.96*s.rest,1.28+.72*rand(seed)+.91*s.rest)
    .applyQuaternion(torso.quaternion).applyAxisAngle(vertical,-s.heading)
  // The displacement includes a walking step, a flare or a diving turn.
  d.flying.push({x:s.x+origin.x,y:s.y+origin.y,z:s.z+origin.z,
    vx:(s.x-x)/dt+jet.x,vy:(s.y-y)/dt+jet.y,vz:(s.z-z)/dt+jet.z,
    jet,dx:0,dy:0,dz:0,time:s.t,size:scale*(.0155+.004*rand(seed+1)),seed})
  d.released++
  d.pending=false
}

function land(s,p,hit){
  const d=s.ambience.droppings,n=hit.normal
  const speed=hypot(p.vx,p.vy,p.vz)
  const force=max(0,-(p.vx*n.x+p.vy*n.y+p.vz*n.z))
  hit.time=s.t-(1-hit.t)*dt
  hit.power=clamp(force/16,.08,1)
  hit.seed=p.seed
  hit.soft=['meadow','lawn','snow'].includes(hit.kind)
  hit.width=p.size*(2.72+1.63*Math.sqrt(hit.power))*(hit.soft?.91:1)
  hit.length=1+.61*min(1,(speed-force)/9)
  hit.angle=Math.atan2(p.vx,p.vz)-(hit.yaw??0)
  hit.fade=0
  // Keep the last fraction of flight until the interpolated view reaches
  // impact. Without it the drop disappears a tick before the splat.
  hit.source=p
  d.hits++
  d.last=hit
  if(hit.kind==='water'){
    ripple(s.ambience.wake,hit.x,hit.z,hit.time,.37+.46*hit.power)
    return
  }
  if(hit.kind==='tower')return
  if(d.marks.length>=markLimit)d.marks.shift()
  d.marks.push(hit)
}

function ageMarks(city,d,clock,rain){
  let count=0
  for(const mark of d.marks){
    mark.fade+=dt*((mark.soft?1/25:1/46)+rain*.186)
    if(mark.fade>=1)continue
    if(mark.car&&!followCar(city,mark,clock))continue
    d.marks[count++]=mark
  }
  d.marks.length=count
}

export function dropStep(s,pressed,city,clock,weather,x,y,z){
  const d=s.ambience.droppings
  d.now=s.t
  if(pressed&&s.t-d.start>=cooldown){
    d.start=s.t
    d.pending=true
  }
  if(d.marks.length)ageMarks(city,d,clock,weather?.fall??0)
  let count=0
  for(const p of d.flying){
    const wind=(weather?.wind??1)*(.43+.48*clamp((p.y-4)/25,0,1))
    const vx=p.vx-windX*wind,vz=p.vz-windZ*wind
    const drag=dt*(.025+.00008/p.size)*hypot(vx,p.vy,vz)
    p.vx-=vx*drag;p.vz-=vz*drag
    p.vy-=p.vy*drag+dt*9.81
    p.dx=p.vx*dt;p.dy=p.vy*dt;p.dz=p.vz*dt
    p.x+=p.dx;p.y+=p.dy;p.z+=p.dz
    const hit=contactBelow(city,p,clock)
    if(hit)land(s,p,hit)
    else d.flying[count++]=p
  }
  d.flying.length=count
  if(d.pending&&s.t-d.start>=releaseDelay-1e-8)release(s,clock,d,x,y,z)
}
