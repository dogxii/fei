import {birds,dt,clamp,extent,wrap} from '../config/balance.js'
import {riverCenter,seaY} from './bridge.js'
import {railZ} from './countryside.js'
import {startle} from './landing.js'

const {abs,hypot,min,max,sin,cos,sign}=Math
export const railTop=13.48,carLength=19,coaches=4
export const crossings=[]
for(let i=0;i<2;i++)for(const dir of [1,-1]){
  const gap=i*extent/2
  crossings.push({rail:true,dir,z:railZ+dir*2.19,y:railTop,
    start:gap+(dir>0?-1400:714),speed:dir>0?24.4:-28.1,radius:coaches*carLength/2})
  crossings.push({rail:false,dir,z:riverCenter+dir*39,y:seaY,
    start:gap+(dir>0?-198:513),speed:dir>0?6.36:-5.42,radius:10})
}
// The renderer, wave shader, Doppler and hulls all use the scenery clock,
// which pauses with the world. The origin is midway along the waterline.
export function transitPosition(route,t,s,out){
  const {rail,start,speed,y,z}=route
  out.x=s.x+wrap(start+t*speed-s.x)
  out.z=s.z+wrap(z-s.z)
  out.y=y+(rail?0:.055*sin(t*1.73+start)+.027*sin(t*2.51+start))
  return out
}
export function transitState(){
  const channel=()=>({level:0,pan:0,rate:1})
  return {rail:channel(),ship:channel(),contacts:0,until:0,pan:0,impact:0}
}
const ship=[
  // fore, aft, half beam, bottom and top. Taper the bow, protect the
  // pilothouse and leave the stern free above the handrails.
  [7.9,-9.68,2.77,-1,1.58],[9.24,7.9,1.94,-.56,1.69],[10,9.24,.95,-.14,1.78],
  [6.13,-6.7,2.28,1.5,3.94],[5.73,1.04,1.99,3.9,6.18],
  [-1.04,-3.96,1.11,3.9,5.53],[3.13,2.75,.2,6.13,7.23]
]
const train=[[coaches*carLength*.5,-coaches*carLength*.5,1.56,0,4.01]]
const position={x:0,y:0,z:0}
// On an actual head-on course the bird has time for one escape stroke.
// Ignore a pass beside the car, a crossing below the deck and any course
// already diverging. Do not turn the player's heading.
function looming(s,route){
  if(s.mode!=='air')return
  const vx=s.speed*sin(s.heading)*cos(s.pitch)
  const closing=route.dir*(route.speed-vx)
  if(closing<6)return
  const dist=route.dir*(s.x-position.x)-route.radius
  if(dist< -1||dist>closing*.46)return
  const eta=max(0,dist/closing)
  const z=s.z-position.z-s.speed*eta*cos(s.heading)*cos(s.pitch)
  const y=s.y-position.y
  const roof=route.rail?4.54:2.31
  if(y<-.07||y>roof||abs(z)>(route.rail?1.95:2.28))return
  const aim=clamp(Math.atan2(roof-y,max(.86,s.speed*eta*.75)),.09,.74)
  if(s.pitch>=aim)return
  s.pitch=min(aim,s.pitch+dt*6.6)
  s.drive=max(s.drive,.91)
  s.brace=max(s.brace,.61)
}
function contact(s,route,a){
  const {rail,dir}=route
  const size=birds[s.bird].span*.5
  const across=size*(1-.7*s.rest)
  const height=size*(.35+.42*abs(sin(s.bank))+.43*s.flap)
  const dx=hypot(sin(s.heading)*.55*size,cos(s.heading)*across)
  const dz=hypot(cos(s.heading)*.55*size,sin(s.heading)*across)
  let strike=0
  for(const [front,back,half,base,top] of rail?train:ship){
    const x=dir*(s.x-position.x),y=s.y-position.y,z=s.z-position.z
    const bow=front+dx-x,stern=x-back+dx,wall=half+dz-abs(z),roof=top+height-y
    if(y<base-height||min(bow,stern,wall,roof)<=0)continue
    // Cross at most 85 cm per step. All envelopes overlap at panel joins.
    // An approaching nose lifts or slides the bird off the nearest side,
    // avoiding a sustained push at the train's full speed.
    if(roof<=wall+.38&&roof<min(bow,stern)+.83){
      s.y+=roof+.012
      s.pitch=max(s.pitch,.12)
      strike=max(strike,.39)
    }else if(min(bow,stern)<wall&&min(bow,stern)<.91){
      s.x+=dir*(bow<stern?bow+.01:-stern-.01)
      s.z+=(sign(z)||dir)*min(wall+.011,dt*4.7)
      s.pitch=max(s.pitch,.59)
      strike=max(strike,rail?.84:.68)
    }else{
      s.z+=(sign(z)||dir)*(wall+.014)
      strike=max(strike,.5)
    }
  }
  if(!strike)return
  if(s.t>=a.until){
    a.contacts++;a.impact=strike;a.pan=dir*.41*cos(s.headingCam+s.lookX)
    s.speed=max(8,s.speed*(1-strike*.46))
    s.drive=1
    if(s.mode!=='air')startle(s,9)
  }
  a.until=s.t+.24
  s.brace=max(s.brace,.81)
  s.recoil=max(s.recoil,.24)
}
export function transitStep(s,t){
  const a=s.ambience.transit
  a.ship.level=a.rail.level=0
  if(s.y>151)return
  for(const route of crossings){
    const {rail,z,speed,radius}=route
    const reach=rail?137:100
    if(abs(wrap(s.z-z))>reach)continue
    transitPosition(route,t,s,position)
    const x=position.x-s.x,dz=position.z-s.z,dy=position.y+2-s.y
    if(abs(x)>radius+reach)continue
    if(abs(x)<radius+37&&abs(dy)<7){
      looming(s,route)
      if(abs(x)<radius+1&&abs(dz)<4)contact(s,route,a)
    }
    const dx=sign(x)*max(0,abs(x)-radius*.84)
    const d=hypot(dx,dy,dz)
    if(d>=reach)continue
    const channel=rail?a.rail:a.ship
    const energy=(1-d/reach)**2
    if(channel.level>=energy)continue
    channel.level=energy
    channel.pan=clamp((dx*cos(s.headingCam+s.lookX)+dz*sin(s.headingCam+s.lookX))/max(5,d),-.92,.92)
    const closure=(dx*(s.speed*sin(s.heading)-speed)-dz*s.speed*cos(s.heading))/max(11,d)
    channel.rate=clamp(1+closure/290,.86,1.16)
  }
}
