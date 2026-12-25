import {Vector3} from '../lib/three.js'
import {birds,dt,rand} from '../config/balance.js'
import {smooth} from './ridge.js'
import {outerWings} from './wingContact.js'

export const lifetime=.24
// Include the two neighbours used to smooth a parcel and one future tick.
export const capacity=Math.ceil(lifetime/dt)+3
export function vortexState(){
  return {points:[],next:0,count:0,until:0,travel:0,last:new Vector3(),
    left:plume(13,0),right:plume(1207,.07)}
}
function section(){
  return {left:new Vector3(),right:new Vector3(),normal:new Vector3(),span:new Vector3(),velocity:new Vector3()}
}
// Each wisp has a finite length, clear gap and peak chosen once at
// release. A stationary wing cannot start the next one by waiting.
function plume(seed,delay){
  return {seed,offset:-delay,length:1,end:0,peak:0}
}
function pulse(p,step){
  if(step===0)return 0
  p.offset+=step
  if(p.offset>=p.end){
    p.offset-=p.end
    p.seed+=3
    p.length=.116+.108*rand(p.seed)
    p.end=p.length+.028+.12*rand(p.seed+1)**2
    p.peak=.75+.35*rand(p.seed+2)
  }
  const u=p.offset/p.length
  return p.peak*smooth(u/.36)*smooth((1-u)/.39)
}
// Soften the brightest turns in wet air while leaving faint wisps alone.
function concentration(value){
  return value<.8?value:.8+.52*Math.tanh((value-.8)/.52)
}
function downstroke(prev,tip,normal,span,pressure){
  if(!prev)return 0
  // The normal is perpendicular to body travel, leaving only the motion
  // of the feathers, including the changing wing angle in a bank.
  const load=smooth((prev.dot(normal)-tip.dot(normal))/(2.15*span*dt))
  return pressure+(load-pressure)*.345
}
export function shedVortices(s,clock,w){
  const v=s.ambience.vortices,type=birds[s.bird]
  const strength=s.mode==='air'?s.rush:0
  if(strength>.001)v.until=s.t+lifetime
  else if(!v.count||s.t>v.until){
    v.last.copy(s)
    v.count=v.next=0
    return
  }
  const step=v.last.distanceTo(s)
  // A contact correction or a jump to another position isn't airspeed.
  if(step>type.dive*dt*1.23){
    v.last.copy(s)
    v.count=v.next=0
    return
  }
  const a=v.points[v.next]??(v.points[v.next]=section())
  a.velocity.subVectors(s,v.last).multiplyScalar(1/dt)
  v.last.copy(s)
  outerWings(s,clock,(sign,matrix,tip)=>{
    const p=sign<0?a.left:a.right
    p.set(sign*.156,tip.y,tip.z+.014).applyMatrix4(matrix)
  })
  a.span.subVectors(a.right,a.left)
  a.tuck=smooth((.78-a.span.length()/type.span)/.47)
  a.normal.crossVectors(a.span,a.velocity).normalize()
  a.span.crossVectors(a.velocity,a.normal).normalize()
  a.speed=step/dt
  a.t=s.t
  const air=s.ambience
  a.wind=(w?.wind??1)*(1-.82*air.shelter)*(1-.42*air.treeLevel)*(1+.21*air.eddy)
  const prev=v.count?v.points[(v.next+capacity-1)%capacity]:null
  a.leftPush=downstroke(prev?.left,a.left,a.normal,type.span,prev?.leftPush)
  a.rightPush=downstroke(prev?.right,a.right,a.normal,type.span,prev?.rightPush)
  const load=Math.abs(s.bank)*.28+Math.max(0,s.pitch-s.tilt)*.91+.06*s.flap
  const damp=.21*(w?.mist??0)+.11*(w?.fall??0)+.15*s.ambience.skim
  const density=strength*(.81+load+damp)*(1-.58*s.brace)*smooth(a.speed/type.speed)
  // Normalize by each species' fast cruise so a kite and a falcon
  // leave a similar number of wisps per second at full effort.
  const advance=step/type.fast*(1+.38*load+.12*air.eddy)
  v.travel+=advance
  a.travel=v.travel
  a.leftFog=concentration(density*(pulse(v.left,advance)+.37*a.leftPush)*(1+.23*s.bank))
  a.rightFog=concentration(density*(pulse(v.right,advance)+.37*a.rightPush)*(1-.23*s.bank))
  v.next=(v.next+1)%capacity
  v.count=Math.min(capacity,v.count+1)
}
