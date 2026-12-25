import {clamp,rand,wrap} from '../config/balance.js'
import {smooth} from './ridge.js'
import {lighthouse} from './harbour.js'

const {sin,cos,min,max,abs,atan2,hypot,PI}=Math
// Clear patches of paving on the cross paths. Larger gulls rest on the jetty.
export const roosts=[
  [50,-250,.31,11],[-450,-250,.31,8],[350,50,.31,9],
  [lighthouse.x,-423,lighthouse.y,6,true]
]
export const roostCapacity=roosts.reduce((n,[,,,size])=>n+size,0)
export const roostState=()=>({last:-12,bursts:0,level:0,pan:0,
  sites:roosts.map(()=>({start:null,delay:0,angle:0,loops:0,nextLoop:0}))})

// Acceleration and braking have symmetric integrals. Two broad turns
// bring each bird back to its own spot, with zero speed at either end.
const ramp=.51
const distance=t=>t<ramp?.5*t*t/ramp:t-ramp*.5
const resting=[[-1.09,.34],[.67,1.92],[-.76,-1.82],[1.96,-.08],[.83,-1.17],[-.27,.97],
  [.16,-.64],[.59,-2.75],[-2.27,.64],[1.46,1.09],[-1.19,2.45]]
function flockMember(b,j,x,y,z,t,spot,sea){
  const key=863+j*127
  const [spread,along]=resting[j]
  const size=sea?.59+rand(key+5)*.083:.282+rand(key+5)*.062
  const cycle=sea?17.2:14.2
  const period=cycle+rand(key+2)*1.63-ramp
  const orbit=(2+spot.loops)*period/2+ramp
  const elapsed=spot.start===null?-1:t-spot.start-rand(key+3)*.31
  const turn=sea?clamp(spot.angle,-.55,.55):spot.angle
  const delta=(rand(key+6)-.5)*(sea?.47:1.62)
  const heading=turn+delta
  const dir=j%2?1:-1
  const age=clamp(elapsed,0,orbit)
  const leave=smooth(age/.25),returning=smooth((orbit-age)/.43)
  const opened=leave*returning
  const near=min(age,orbit-age)
  const lift=smooth(near/3.89)
  const flown=age<orbit/2?distance(age):orbit-ramp-distance(orbit-age)
  const rad=dir*(sea?13.21+2.3*rand(key+9):9.41+3.9*rand(key+9))
  const angle=dir*4*PI*flown/period,phi=heading+angle
  const idle=sin(t*(2.11+rand(key))+key)
  const peck=(1-opened)*smooth((idle-.59)/.41)
  const peak=sea?13.5:17.1
  b.x=x+spread+rad*(cos(heading)-cos(phi))
  b.z=z+along+rad*(sin(heading)-sin(phi))
  const rise=opened*(.36+1.72*(1-Math.exp(-near*1.52)))+
    lift*(peak+j*.53+1.87*sin(age*.92+key))
  b.y=y+size*(.233-.053*peck)+rise
  b.base=y
  b.heading=phi+(.7*idle+.92*sin(key)-heading)*(1-opened)
  b.pitch=(.36-.41*peck)*(1-opened)+opened*(.081+.436*Math.sign(orbit*.5-age)*(1-lift))
  b.bank=dir*lift*(.41+.1*idle)
  b.phase=age*(sea?13.25:21.28)+key
  b.power=opened*(.98-.61*lift*smooth((idle+.14)/.67))
  b.scale=size
  b.fold=1-opened
  b.tone=sea?0:.46+rand(key+8)*.43
}
export function stir(s,group,n){
  const a=group.roost,t=s.t
  for(let i=0;i<roosts.length;i++){
    const [x,z,y,size,sea]=roosts[i],spot=a.sites[i]
    const dx=wrap(x-s.x),dz=wrap(z-s.z),h=s.y-y
    const cycle=sea?17.2:14.2
    if(spot.start!==null&&t>=spot.nextLoop){
      if(abs(h)<9&&dx*dx+dz*dz<9*9){
        spot.loops++
        spot.nextLoop+=(cycle-ramp)*.5
      }else spot.nextLoop=Infinity
    }
    if(spot.start!==null&&t-spot.start>cycle+2.1+spot.loops*(cycle+1.64-ramp)*.5){
      spot.start=null
      spot.delay=t+3.4
    }
    if(abs(dx)>101||abs(dz)>101||h>92)continue
    const proximity=hypot(dx,dz,h*1.39)
    const closing=(dx*sin(s.heading)-dz*cos(s.heading))/max(1,proximity)
    const reach=4.7+min(15,s.speed*.58)*max(.3,closing)
    if(spot.start===null&&t>=spot.delay&&proximity<reach){
      spot.start=t;spot.loops=0;spot.nextLoop=t+cycle-4.3
      spot.angle=sea?0:atan2(dx,-dz)
      if(t-a.last>3){
        a.last=t;a.bursts++
        a.pan=clamp((dx*cos(s.headingCam+s.lookX)+dz*sin(s.headingCam+s.lookX))/max(4,proximity),-.88,.88)
        a.level=1-.53*smooth(proximity/24)
      }
    }
    for(let j=0;j<size;j++){
      const b=group.near[n]??(group.near[n]={})
      flockMember(b,j,s.x+dx,y,s.z+dz,t,spot,sea)
      b.scale*=1-smooth((proximity-69)/26)
      n++
    }
  }
  return n
}
