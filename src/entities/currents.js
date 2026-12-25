import {clamp,dt,wrap} from '../config/balance.js'
import {wild,groundHeight} from './countryside.js'
import {alpine,smooth,snowHeight} from './ridge.js'
import {riverCenter,halfSpan,seaY} from './bridge.js'
import {windX,windZ} from './weather.js'

const {sin,cos,abs,max,min}=Math
const norm=1/Math.hypot(windX,windZ)
export const airmass=()=>({flow:0,slip:0,lift:0,drag:0,soar:0})
export const bayThermal={x:143,z:riverCenter+35}
const weight=[.94,.71,1.12]

// A gliding bird crabs into the prevailing wind. Only gusts and changes
// of exposure move it sideways. All velocities here are metres per second.
export function currents(s,w,input){
  const local=s.air,a=s.ambience
  if(!w||s.mode!=='air'){
    local.flow=local.slip=local.lift=local.drag=local.soar=0
    return
  }
  const hill=wild(s.z),edge=abs(wrap(s.z-riverCenter))
  const bay=smooth((halfSpan+17-edge)/45)
  const floor=hill?Math.max(groundHeight(s.x,s.z),seaY):seaY*bay
  const height=s.y-floor
  const free=smooth((height-1.8)/10)*(1-a.shelter*.9)*(1-.61*min(1,a.treeLevel))
  const canyon=min(1,(a.room.left.gain+a.room.right.gain)*3.2)
  const wind=w.wind, gust=a.eddy
  const vx=sin(s.heading),vz=-cos(s.heading)
  const along=norm*(windX*vx+windZ*vz)
  const across=norm*(windZ*vx-windX*vz)
  const exposure=free*(.84+.33*bay)
  const stream=exposure*wind*(1+gust*(.28+.22*bay))
  const tail=stream*(along*1.72+gust*canyon*1.96)
  const drift=across*stream*(.088+.49*gust)*(1-.86*canyon)
  const drag=(.36+.77*free)*w.fall*weight[s.bird]
  // Sample the windward and leeward sides of the mountain instead of
  // using the much noisier normal of the triangle under the feet.
  let rising=0
  if(hill&&height<90){
    const slope=(groundHeight(s.x+windX,s.z+windZ)-groundHeight(s.x-windX,s.z-windZ))*.5*norm
    rising=clamp(slope*3.75,-.54,1.75)*wind*(1-smooth((height-15)/75))
  }
  if(bay>0){
    // The gulls off the quay circle this same column. The soft edge lets
    // a bank carry through it without a sharp kick at the boundary.
    const dx=wrap(s.x-bayThermal.x),dz=wrap(s.z-bayThermal.z)
    const core=1-smooth((dx*dx+dz*dz-34*34)/(87*87-34*34))
    rising+=core*(1-smooth((height-57)/88))*(2.52-1.34*w.cover)
  }
  const soaring=exposure*weight[s.bird]*(1-smooth(abs(input.y)*3))*(s.rollDir?0:1)
  const lift=soaring*(rising+.42*wind*gust*(.45+bay+.5*canyon))
  const k=dt*3.7
  local.flow+=(tail-local.flow)*k
  local.drag+=(drag-local.drag)*k
  local.slip+=(drift*(1-s.assist)-local.slip)*k
  local.lift+=(lift-local.lift)*k
  local.soar=smooth((local.lift-.2)/1.4)
}

// Leave the snow saddle on a descending glide. There is no steering
// correction or timed path. The first manoeuvre ends this trim for good.
export function departurePitch(s,input){
  if(!s.departure)return 0
  if(s.mode!=='air'||input.x||input.y||input.hover||input.flap||input.spin||input.roll||
     s.rollDir||s.avoid||!alpine(s.z)||s.z<504||abs(s.x)>16||abs(s.heading)>.05){
    s.departure=false
    return 0
  }
  const reach=clamp(s.speed*1.06,18,40)
  const here=snowHeight(s.x,s.z)
  const ahead=snowHeight(s.x,s.z-reach)
  const cushion=5.7+2.1*cos(s.z*.039)
  const dive=Math.atan2((ahead-here)*.87+(here+cushion-s.y)*.97,reach)
  const release=smooth((s.t-.32)/1.29)
  return (-.091*(1-release)+release*clamp(dive,-.6,.094))*smooth((s.z-504)/62)
}
