import {dt,wrap,clamp} from '../config/balance.js'
import {alpine} from './ridge.js'
import {wild,groundPatch} from './countryside.js'
import {riverCenter,halfSpan,seaY,streetY,roadHeight,bridgeOffset,rampRun} from './bridge.js'
import {wave} from './waterline.js'
import {lawnEdge,lawnY,parkHalf} from './surfaces.js'
import {vehicleTop} from './vehicles.js'
import {towerGap,beacon} from './observatory.js'
import {Vector3} from '../lib/three.js'

const {abs,sin,cos,min,max}=Math
const up=new Vector3(0,1,0)
const normal=(x,z)=>new Vector3(-x,1,-z).normalize()
const ground=(kind,y,n=up)=>({kind,y,normal:n})

// Unlike the walking surface, a falling particle can pass under a bridge,
// land on a steep slope or strike the side of a building.
function floor(city,p,clock){
  const {x,z}=p
  if(wild(z)){
    const hill=groundPatch(x,z)
    if(hill.y<seaY+.1&&hill.y<wave(x,z,clock))return ground('water',wave(x,z,clock))
    return ground(hill.kind, hill.y,normal(hill.crossSlope,hill.slope))
  }
  const dz=abs(wrap(z)-riverCenter)-halfSpan
  if(dz<0)return ground('water',wave(x,z,clock))
  if(dz<rampRun&&bridgeOffset(x)<11){
    return ground('bridge',roadHeight(z),normal(0,(roadHeight(z+.05)-roadHeight(z-.05))*10))
  }
  if(city.terrain(x,z).park&&max(abs(wrapBlock(x)),abs(wrapBlock(z)))<parkHalf){
    return lawnEdge(x,z)>0?ground('lawn',lawnY):ground('path',.31)
  }
  return ground('street',streetY)
}
const wrapBlock=x=>x-100*Math.floor(x/100)-50

// Intersect a complete tick against the near faces. In a dive a point
// sample alone can miss a thin wall or the rim of a stepped roof.
function obstacle(p,o,x,z){
  const a=x-p.dx,b=z-p.dz,h=p.y-p.dy
  const {l,r,a:f,b:k}=o
  const y=o.hi+(o.roof?.425:o.windows?.33:0)
  if(min(h,p.y)>y||max(h,p.y)<o.lo||max(x,a)<l||min(x,a)>r||max(z,b)<f||min(z,b)>k)return
  let t=-1,n
  if(h>y&&p.dy<0){t=(y-h)/p.dy;n=up}
  if(a<l&&p.dx>0&&(l-a)/p.dx>t){t=(l-a)/p.dx;n=new Vector3(-1,0,0)}
  if(a>r&&p.dx<0&&(r-a)/p.dx>t){t=(r-a)/p.dx;n=new Vector3(1,0,0)}
  if(b<f&&p.dz>0&&(f-b)/p.dz>t){t=(f-b)/p.dz;n=new Vector3(0,0,-1)}
  if(b>k&&p.dz<0&&(k-b)/p.dz>t){t=(k-b)/p.dz;n=new Vector3(0,0,1)}
  if(t<0||t>1)return
  const X=a+p.dx*t,Z=b+p.dz*t,Y=h+p.dy*t
  if(X<l-.0001||X>r+.0001||Z<f-.0001||Z>k+.0001||Y<o.lo||Y>y+.0001)return
  return {kind:n!==up?'wall':o.deck?'bridge':'roof',t,normal:n,x:p.x-x+X,y:Y,z:p.z-z+Z}
}

function anchor(hit,x,y,z,yaw,pitch){
  const {point,axis}=hit.local
  hit.yaw=yaw
  const c=cos(yaw),s=sin(yaw),a=cos(pitch),b=sin(pitch)
  const v=point.y*b+point.z*a
  hit.x=x+point.x*c+v*s
  hit.y=y+point.y*a-point.z*b
  hit.z=z+v*c-point.x*s
  const u=axis.y*b+axis.z*a
  hit.normal.set(axis.x*c+u*s,axis.y*a-axis.z*b,u*c-axis.x*s)
}

export function followCar(city,hit,clock){
  let found=false
  city.drive(hit,clock,(car,x,y,z,yaw,pitch)=>{
    if(car!==hit.car)return
    anchor(hit,x,y,z,yaw,pitch)
    found=true
  },6)
  return found
}

function vehicle(p,city,clock,car,x,y,z,yaw,pitch){
  const c=cos(yaw),s=sin(yaw),a=cos(pitch),b=sin(pitch)
  const dx=p.x-x,dz=p.z-z,dy=p.y-y
  const side=dx*c-dz*s,along=dx*s+dz*c
  if(abs(side)>1.62||abs(along)>3.17||dy>2.28||dy<.26)return
  // Use the actual change in car position, including a turn or a ramp.
  let rx=p.dx,rz=p.dz,ry=p.dy
  city.drive(p,clock-dt,(before,X,Y,Z)=>{
    if(before===car){rx+=X-x;ry+=Y-y;rz+=Z-z}
  },6)
  const u=rx*c-rz*s,v=rx*s+rz*c
  function sample(t){
    const sideAt=side+u*(t-1),alongAt=along+v*(t-1),dyAt=dy+ry*(t-1)
    const z=alongAt*a-dyAt*b,top=vehicleTop(car.id,sideAt,z)
    return top===null?null:{x:sideAt,z,top,gap:dyAt*a+alongAt*b-top}
  }
  let before=sample(0)
  for(let i=1;i<=3;i++){
    const next=sample(i/3)
    if(next&&next.gap<=0&&((before&&before.gap>0)||(!before&&next.gap>-.12))){
      const t=before?(i-1+before.gap/(before.gap-next.gap))/3:i/3
      const h=sample(t)??next
      const level=(u,v)=>vehicleTop(car.id,h.x+u,h.z+v)??h.top
      const axis=normal((level(.012,0)-level(-.012,0))/.024,(level(0,.012)-level(0,-.012))/.024)
      const point=new Vector3(h.x,h.top,h.z)
      const hit={kind:'car',t,car,normal:new Vector3(),local:{point,axis}}
      anchor(hit,x,y,z,yaw,pitch)
      return hit
    }
    before=next
  }
}

export function contactBelow(city,p,clock){
  let hit
  function accept(candidate){
    if(candidate&&(!hit||hit.t>candidate.t))hit=candidate
  }
  if(!alpine(p.z)){
    city.near(p.x,p.z,(o,x,z)=>accept(obstacle(p,o,x,z)))
    if(p.y<4.5&&p.y>.25)city.drive(p,clock,(...car)=>accept(vehicle(p,city,clock,...car)),5)
    if(abs(wrap(p.x-beacon.x))<19&&abs(wrap(p.z-beacon.z))<19&&towerGap(p.x,p.y,p.z)<0){
      // The ribbed observatory has no planar face for a persistent mark.
      accept({kind:'tower',x:p.x,y:p.y,z:p.z,t:1,normal:up})
    }
  }
  if(p.y>2&&!wild(p.z))return hit
  const here=floor(city,p,clock)
  const after=p.y-here.y
  if(after>0)return hit
  const a={x:p.x-p.dx,z:p.z-p.dz}
  const before=p.y-p.dy-floor(city,a,clock-dt).y
  const t=before>0?clamp(before/(before-after),0,1):1
  const x=a.x+p.dx*t,z=a.z+p.dz*t
  const surface=floor(city,{x,z},clock-dt*(1-t))
  accept({...surface,x,z,t})
  return hit
}
