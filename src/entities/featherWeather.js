import {clamp,dt,rand} from '../config/balance.js'
import {Vector3} from '../lib/three.js'
import {outerWings} from './wingContact.js'
import {snowFraction} from './weather.js'

export const looseLimit=36
const point=new Vector3()
// A coat belongs to a particular flight. Its state follows the fixed step,
// even out of sight in first person. A bird on the title page has no history.
export function featherState(){
  return {water:0,powder:0,wingPowder:0,left:0,right:0,started:false,
    beat:0,turned:false,loose:[]}
}

function exposure(a,w){
  return (w?.fall??0)*(1-a.shelter)*(1-.46*Math.min(1,a.treeLevel))
}
const approach=(v,target,k)=>v+(target-v)*(1-Math.exp(-dt*k))

// Release a short, sparse arc from each affected hand. Keep its momentum
// in world space, so turning or changing views can't move an old spray.
function release(s,c,clock,spin){
  const r=Math.sin(s.heading),h=Math.cos(s.heading)
  const pitch=Math.sin(s.pitch),level=Math.cos(s.pitch)
  const gain=spin?1:Math.min(1,s.flap*1.24)
  outerWings(s,clock,(sign,matrix,quill)=>{
    const wet=Math.max(c.water,sign<0?c.left:c.right)
    const load=Math.max(wet,c.wingPowder*1.76)*gain
    const count=Math.min(15,Math.floor(15*load))
    const ice=c.wingPowder*1.76>wet
    const seed=67*Math.round(s.t/dt)+sign*397
    for(let i=0;i<count&&c.loose.length<looseLimit;i++){
      const key=seed+11*i
      const u=.06+.88*rand(key)
      point.set(sign*(.27*u-.11),.021+(quill.y-.021)*u,
        quill.z*(.53+.47*u)+.058*(rand(key+1)-.5)).applyMatrix4(matrix)
      const speed=s.speed*(.81+.18*rand(key+2))
      const side=sign*(.31+2.12*rand(key+3))*gain
      const lift=spin?-sign*s.rollDir*2.12:.63
      c.loose.push({x:point.x,y:point.y,z:point.z,
        vx:r*level*speed+h*side,vz:-h*level*speed+r*side,vy:pitch*speed+lift+1.72*(rand(key+4)-.5),
        size:(.00159+.0031*rand(key+5)**2)*(ice?1.34:1),age:0,
        life:.154+.113*rand(key+6),ice})
    }
  })
  c.wingPowder*=1-gain*(spin?.63:.33)
  c.left*=1-.31*gain;c.right*=1-.31*gain
}

function drift(drops){
  let live=0
  for(const p of drops){
    p.age+=dt
    if(p.age>=p.life)continue
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt
    const drag=p.ice?.954:.977
    p.vx*=drag;p.vz*=drag;p.vy=p.vy*drag-dt*(p.ice?4.6:9.81)
    drops[live++]=p
  }
  drops.length=live
}

export function weatherFeathers(s,w,clock=s.t){
  const a=s.ambience,c=a.coat
  const cold=snowFraction(s),sky=exposure(a,w)
  const rain=sky*(1-cold),snow=sky*cold
  const speed=clamp(s.speed/32,0,1)
  const roll=.5-.5*Math.cos(s.roll),stroke=s.flap*s.flap
  const sun=(w?.day??1)*(1-(w?.cover??0))
  if(!c.started){
    // Choosing a storm from Home starts with the same coat as its preview.
    c.water=rain
    c.powder=snow*.66
    c.wingPowder=snow*.48
    c.started=true
  }
  // Loose snow settles best on a folded wing. Rotation and downstrokes
  // release the outer snow first. Crossing below the snow line leaves beads.
  const melt=(1-cold)*(.6+rain)
  const catchRate=snow*(1-roll)
  const before=c.powder
  c.powder+=dt*(catchRate*(1-c.powder)*.84-
    c.powder*(.048+.57*speed+1.26*roll+.27*stroke+melt))
  c.wingPowder+=dt*(catchRate*(1-c.wingPowder)*.76-
    c.wingPowder*(.089+.98*speed+3.7*roll+2.31*stroke+melt))
  const drying=.047+.091*sun+.116*speed+.13*stroke
  c.water=approach(c.water,rain,rain>c.water?1.9:drying)
  c.water+=dt*(1-c.water)*before*.76*melt
  const shed=.20+speed*.31+.79*stroke
  const left=c.left*Math.exp(-dt*shed),right=c.right*Math.exp(-dt*shed)
  c.left=a.wake.sides&1?1:left
  c.right=a.wake.sides&2?1:right
  if(c.loose.length)drift(c.loose)
  const spin=roll>.31&&!c.turned
  if((spin||s.beats>c.beat)&&s.mode==='air'&&!a.wake.wet&&
    Math.max(c.left,c.right,c.water,c.wingPowder)>.115)release(s,c,clock,spin)
  c.beat=s.beats
  c.turned=roll>.31
}

// Pack without advancing the simulation. The preview and the first frame
// after Start use the current sky, before any flight ticks have run.
export function featherUniforms(s,w,preview,coat,tips){
  const a=s.ambience,c=a.coat
  const fresh=preview||!c.started
  const cold=snowFraction(s),sky=exposure(a,w)
  const rain=sky*(1-cold),snow=sky*cold
  coat.set(fresh?rain:c.water,fresh?snow*.66:c.powder,fresh?snow*.48:c.wingPowder,rain)
  tips.set(fresh?0:c.left,fresh?0:c.right,s.rest)
}
