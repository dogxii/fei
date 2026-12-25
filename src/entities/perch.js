import {birds,clamp,dt,extent,wrap} from '../config/balance.js'
import {smooth} from './ridge.js'

const {abs,min,max,hypot,sin,cos,floor}=Math
// Short, usable portions of actual branches, lamps, railings and wire.
// Index at the support itself. The glide can only reach the adjacent
// bucket so no per-frame search over city geometry is needed.
const step=40,width=extent/step
const key=(i,j)=>((i%width+width)%width)*width+(j%width+width)%width
// Only the actual contact surface can be below the final toe position.
// Reject an obstructed glide before giving up normal collision handling.
function obstructed(s,p,near){
  let hit=false
  const dx=p.dx||1e-9,dz=p.dz||1e-9
  near(s.x,s.z,(o,x,z)=>{
    if(hit||o.hi<=p.y||o.lo>s.y+.19)return
    const x0=(o.l-.26-x)/dx,x1=(o.r+.26-x)/dx
    const z0=(o.a-.26-z)/dz,z1=(o.b+.26-z)/dz
    const enter=max(0,min(x0,x1),min(z0,z1),(s.y-o.hi-.19)/p.dy)
    const exit=min(1,max(x0,x1),max(z0,z1),(s.y-o.lo+.19)/p.dy)
    if(enter<exit)hit=true
  })
  return hit
}
export function roostIndex(){
  const grid=[]
  function bar(kind,x,y,z,X,Y,Z){
    const length=hypot(X-x,Z-z),k=key(floor((x+X)*.5/step),floor((z+Z)*.5/step))
    const list=grid[k]??(grid[k]=[])
    list.push({kind,x,y,z,length,ux:(X-x)/length,uz:(Z-z)/length,grade:(Y-y)/length})
  }
  function approach(s,input,near){
    if(s.y>22||s.y<2||s.pitch>-.126||s.speed>27||s.rollDir||s.recoil||
      abs(s.bank)>.49||abs(input.x)>.6||s.assist>.39)return
    const vx=sin(s.heading),vz=-cos(s.heading),stance=birds[s.bird].span*.5*birds[s.bird].stance
    const rate=clamp(-.7*Math.tan(s.pitch)-.27*input.y,.27,1.13)
    const a=floor(s.x/step),b=floor(s.z/step)
    let best=Infinity,pad
    for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
      const list=grid[key(i,j)]
      if(!list)continue
      for(const p of list){
        const h=s.y-stance-p.y
        if(h<.98||h>8.7)continue
        const slope=p.y<2?max(rate,-input.y*.697):rate
        const dx=wrap(p.x-s.x),dz=wrap(p.z-s.z)
        const u=clamp((vx*h/slope-dx)*p.ux+(vz*h/slope-dz)*p.uz,0,p.length)
        const x=dx+p.ux*u,z=dz+p.uz*u,y=h-p.grade*u
        const ahead=x*vx+z*vz,side=abs(z*vx-x*vz)
        if(ahead<2.31||ahead>min(11,s.speed*.61)||side>.58||y<.94||abs(y-ahead*slope)>1.06)continue
        const score=abs(y-ahead*slope)+side*1.45
        if(score>=best)continue
        best=score
        const distance=hypot(x,y,z)
        pad={x:s.x+x,z:s.z+z,y:p.y+p.grade*u,kind:p.kind,ux:p.ux,uz:p.uz,age:0,
          dx:x,dz:z,dy:y,duration:max(.49,distance*1.89/s.speed),speed:s.speed}
      }
    }
    if(pad&&!obstructed(s,pad,near))return pad
  }
  return {bar,approach}
}

// Pay for all displacement during a real braking stroke. A player can
// release the dive or steer away right up to the moment the toes close.
export function alight(s){
  const p=s.perch
  p.age+=dt
  const t=min(1,p.age/p.duration)
  const remaining=(1-t)**1.89
  s.x=p.x-p.dx*remaining
  s.z=p.z-p.dz*remaining
  s.y=p.y+p.dy*remaining+birds[s.bird].span*.5*birds[s.bird].stance
  s.speed=min(p.speed,1.89*hypot(p.dx,p.dz,p.dy)/p.duration)*(1-t)**.89
  s.bank*=1-dt*8
  const down=-Math.atan2(p.dy,hypot(p.dx,p.dz))
  const brake=smooth((t-.19)/.43)
  s.pitch+=(down+(.44-down)*brake-s.pitch)*dt*8
  s.legs=smooth((t-.19)/.67)
  s.rest=smooth((t-.48)/.56)
  s.closeUp=.88*smooth((t-.33)/.69)
  s.wingRoom=1-smooth((t-.37)/.47)
  s.drive+=dt*11*(s.wingRoom-s.drive)
  if(t<1)return
  s.mode='ground';s.landedOn='perch';s.release=true
  s.legs=s.rest=s.impact=1
  s.speed=s.pitch=s.bank=s.flap=0
}
