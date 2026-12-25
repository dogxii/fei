import {models} from './vehicles.js'
import {birds,dt} from '../config/balance.js'
import {startle} from './landing.js'
const {hypot,sin,cos,abs,min,max}=Math

// The renderer uses local +Z for the bonnet and YXZ rotation. Keep the
// bumpers low and cut the cabin back at both sloping windscreens.
const hulls=models.map(({width,length,deck,rise,glass},id)=>{
  const w=width/2,l=length/2,base=deck+.102
  const [rear,back,front,nose]=glass.map(k=>k*l)
  const cabin=deck+rise+(id===1?.16:.14)
  const screen=(end,top,sign)=>{
    const slope=sign*(end-top)/(cabin-base),n=hypot(1,slope)
    return [0,slope/n,sign/n,(sign*end+slope*base)/n]
  }
  const box=(x,h,z,offset=0)=>[[1,0,0,x],[-1,0,0,x],[0,1,0,h],[0,-1,0,0],
    [0,0,1,z+offset],[0,0,-1,z-offset]]
  const parts=[box(w+.02,base,l+.11),[
    [1,0,0,w*.96],[-1,0,0,w*.96],[0,1,0,cabin],[0,-1,0,-deck],
    screen(rear,back,-1),screen(nose,front,1)
  ]]
  if(id===3)parts.push(box(.32,deck+rise+.26,.13,-.19))
  return parts
})

function pose(x,y,z,yaw,pitch){
  return {x,y,z,c:cos(yaw),s:sin(yaw),p:cos(pitch),q:sin(pitch)}
}
function normal(car,[x,y,z]){
  const f=car.q*y+car.p*z
  return {x:car.c*x+car.s*f,y:car.p*y-car.q*z,z:-car.s*x+car.c*f}
}
// Only a car that actually lies between the two points may be cut away.
// A close pass along a door must leave its rear quarter and wheels intact.
export function obscuresBird(id,x,y,z,yaw,pitch,eye,bird){
  const car=pose(x,y,z,yaw,pitch)
  for(const part of hulls[id]){
    let enter=0,exit=1
    for(const plane of part){
      const n=normal(car,plane),edge=plane[3]+.065
      const a=n.x*(eye.x-x)+n.y*(eye.y-y)+n.z*(eye.z-z)-edge
      const b=n.x*(bird.x-x)+n.y*(bird.y-y)+n.z*(bird.z-z)-edge
      if(a>0&&b>0){exit=-1;break}
      if(a>0)enter=max(enter,a/(a-b))
      else if(b>0)exit=min(exit,a/(a-b))
      if(enter>exit)break
    }
    if(enter<=exit)return true
  }
  return false
}
// A turning ellipsoid follows the bird. Wing reach shrinks on folding,
// vertical reach grows with bank, the downstroke and the extended feet.
export function envelope(s){
  const size=birds[s.bird].span*.5,spread=1-s.rest
  // The outer primaries are still low when the shoulder starts to recover.
  const stroke=max(0,-sin(s.phase-.46),-sin(s.phase-.79))
  const vertical=max(birds[s.bird].stance*s.legs,.17+.51*spread*abs(sin(s.bank)),
    .17+.62*spread*s.flap*stroke,.98*spread*abs(sin(s.roll||0)))
  return {x:s.x,y:s.y,z:s.z,c:cos(s.heading),s:sin(s.heading),
    side:size*(.19+.80*spread),length:size*.535,height:size*vertical}
}
function gap(a,b,n,d){
  const r=hypot((n.x*a.c+n.z*a.s)*a.side,(n.x*a.s-n.z*a.c)*a.length,n.y*a.height)
  return n.x*(a.x-b.x)+n.y*(a.y-b.y)+n.z*(a.z-b.z)-d-r
}
// Clip relative motion against every expanded face. Preserve tangential
// motion on a scrape, including during a turn or a change of bridge grade.
function sweep(parts,a,b,prev,now){
  let first
  for(const planes of parts){
    let enter=0,exit=1,face=null,closest=-Infinity
    for(const plane of planes){
      const n=normal(now,plane)
      const from=gap(a,prev,normal(prev,plane),plane[3]),to=gap(b,now,n,plane[3])
      if(from>0&&to>0){exit=-1;break}
      if(from<=0&&to>0)exit=min(exit,from/(from-to))
      if(from>0){
        const u=from/(from-to)
        if(u>=enter){enter=u;face={n,to,speed:(from-to)/dt}}
      }else if(!enter&&to>closest&&n.y>-.5){
        closest=to;face={n,to,speed:(from-to)/dt}
      }
      if(enter>exit)break
    }
    if(enter>exit||!face||face.to>0||face.n.y<-.5)continue
    if(!first||enter<first.enter)first={...face,enter}
  }
  return first
}
export function resolveCars(s,before,drive,clock){
  const previous=new Map()
  drive(s,clock-dt,(car,x,y,z,yaw,pitch)=>previous.set(car,pose(x,y,z,yaw,pitch)),7)
  if(!previous.size)return
  drive(s,clock,(car,x,y,z,yaw,pitch)=>{
    const now=pose(x,y,z,yaw,pitch)
    // Test in the tilted chassis frame so the low lip of a ramp stays solid.
    if((s.y-y)*now.p+((s.x-x)*now.s+(s.z-z)*now.c)*now.q<-.04)return
    const hit=sweep(hulls[car.id],before,envelope(s),previous.get(car),now)
    if(!hit)return
    const {n,to,speed}=hit
    const depth=.00001-to
    if(n.y<.2){
      const amount=depth/(n.x*n.x+n.z*n.z)
      s.x+=n.x*amount;s.z+=n.z*amount
    }else{
      s.x+=n.x*depth;s.y+=n.y*depth;s.z+=n.z*depth
    }
    if(s.t>s.contactUntil){
      s.carContacts++
      s.contactLevel=Math.sqrt(min(1,max(0,speed)/13))
    }
    if((s.mode==='ground'&&(speed>2||n.y>.2))||(s.mode!=='ground'&&s.t>s.contactUntil))startle(s,speed)
    s.contactUntil=s.t+.19
  },5)
}
