import {clamp,wrap} from '../config/balance.js'
import {smooth} from './ridge.js'
import {groundHeight,lake} from './countryside.js'
import {riverCenter,seaY} from './bridge.js'
import {lighthouse} from './harbour.js'

const {sin,cos,abs,max,min,hypot,atan2,sign}=Math
export const company=()=>({start:-1,next:0,encounters:0})
const span=x=>x-600*Math.round(x/600)
// Check in the starting heading frame. Each companion has a different
// straight lead and orbit. Reserve room for both birds' avoidance strokes
// around the lantern or around the entire crown of the island grove.
const grove={x:lake.x+165,z:lake.z-15}
function clearPass(s,side,r,c,speed,radius,obstacle,margin){
  const x=wrap(obstacle.x-s.x),z=wrap(obstacle.z-s.z)
  const along=x*r-z*c,across=x*c+z*r
  for(let j=0;j<2;j++){
    const lead=(speed-.41*j)*5.91-5.3-j*1.96
    if(along> -8-margin&&along<lead+margin&&abs(across)<margin)return false
    const orbit=radius+5*j
    if(abs(hypot(along-lead,across-side*orbit)-orbit)<margin)return false
  }
  return true
}
// A loose pair intercepts a straight glide over open water. Choose the
// open side of the bay for their eventual turn. Both the departure and the
// following climb use world coordinates captured once on entry.
function meet(s,a){
  if(s.t<a.next||s.mode!=='air'||s.speed<9||s.speed>26||abs(s.pitch)>.19||abs(s.bank)>.45||s.rollDir)return
  const onLake=abs(wrap(s.x-lake.x))<350&&abs(wrap(s.z-lake.z))<152
  const bay=abs(wrap(s.z-riverCenter))<97&&abs(span(s.x))>86
  if((!bay&&!onLake)||s.y<(onLake?13:5)||s.y>109)return
  if(onLake&&groundHeight(s.x,s.z)>seaY)return
  const r=sin(s.heading),c=cos(s.heading),speed=clamp(s.speed+3.78,15.6,29.3)
  const lead=speed*5.91-5.3
  const x=s.x+r*lead,z=s.z-c*lead
  const radius=onLake?58:39
  let dir=0
  for(const side of [1,-1]){
    const cx=x+side*c*radius,cz=z+side*r*radius
    if(onLake){
      // Near the water keep the full orbit within the low shore. Above
      // the crowns the pair can take the wider circuit over the fields.
      const low=s.y<28
      if(abs(wrap(cz-lake.z))>(low?136:295)||abs(wrap(cx-lake.x))>(low?335:429))continue
      if(s.y<23&&!clearPass(s,side,r,c,speed,radius,grove,48))continue
    }else{
      if(abs(wrap(cz-riverCenter))>68||abs(span(cx))<radius+55||sign(span(cx))!==sign(span(s.x)))continue
      if(s.y<=52&&!clearPass(s,side,r,c,speed,radius,lighthouse,14))continue
    }
    dir=side
    break
  }
  if(!dir)return
  Object.assign(a,{start:s.t,x:s.x,z:s.z,y:s.y,heading:s.heading,dir,radius,speed})
  a.encounters++
}
export function accompany(s,group,count){
  const a=group.company
  if(a.start<0)meet(s,a)
  if(a.start<0)return count
  const age=s.t-a.start,turn=max(0,age-5.91)
  const climb=turn*2.22
  let gap=Infinity
  for(let j=0;j<2;j++){
    const side=j?1:-1
    const radius=a.radius+5*j
    const pace=a.speed-.41*j
    // Ease off after overtaking, then take a few strokes to leave.
    // Both reach the surveyed turn point at the original speed. Steering
    // or accelerating away cannot drag the pair along with the player.
    const coast=smooth((age-1.86-.43*j)/2.18)-smooth((age-4.16-.09*j)/(1.75-.09*j))
    const glide=smooth((age-1.53-.37*j)/.78)*(1-smooth((age-3.86-.09*j)/.63))
    const lead=pace*min(age,5.91)-5.3-j*(1.96-1.84*glide)-5.37*coast
    const slide=side*(2.68+.63*j+.43*sin(age*1.4+j)-.36*glide)
    const p=a.heading,angle=a.dir*pace*turn/radius
    const dx=lead*sin(p)+slide*cos(p)+radius*a.dir*(cos(p)-cos(p+angle))
    const dz=-lead*cos(p)+slide*sin(p)+radius*a.dir*(sin(p)-sin(p+angle))
    const x=a.x+dx,z=a.z+dz
    const y=a.y+.31+.74*j+climb+.54*sin(age*1.22+j)-(.36+.32*j)*coast+(.29-.68*j)*glide
    const d=hypot(x-s.x,y-s.y,z-s.z)
    gap=min(gap,d)
    if(d>167)continue
    const b=group.near[count]??(group.near[count]={})
    const evade=1-smooth((d-1)/4)
    b.x=x+side*evade*1.37*cos(p+angle)
    b.z=z+side*evade*1.37*sin(p+angle)
    b.y=y+1.52*evade
    b.heading=p+angle+side*.043*cos(age*1.4+j)
    b.pitch=.034*cos(age*1.22+j)+atan2(2.22*smooth(turn),pace)-.037*glide
    b.bank=a.dir*.63*smooth((age-5.4)*1.09)+side*.064*cos(age*1.5)
    b.phase=age*(10.71+.37*j)+j*2.6
    b.power=.87*smooth((sin(age*1.67+j*.83)-.14)/.67)*(1-.91*glide)
    b.scale=(.697-.061*j)*smooth(age/.6)*smooth((167-d)/49)*smooth((d-.46)/1.04)
    b.fold=b.tone=0
    count++
  }
  if(gap>185){a.start=-1;a.next=s.t+22}
  return count
}
