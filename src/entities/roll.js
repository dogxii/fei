import {birds,clamp,dt,wrap} from '../config/balance.js'
import {wild,groundHeight} from './countryside.js'
import {smooth} from './ridge.js'
import {riverCenter,halfSpan,seaY} from './bridge.js'
import {towerGap} from './observatory.js'

const {sin,cos,PI,abs}=Math
export const rollState=()=>({roll:0,rollDir:0,rollTime:0,rollHold:0,rollDrive:0,rollLag:0,
  nextRoll:0,rolls:0,spinning:false,finishing:false})

// The first tap remains a normal steering input. Only a short tap followed
// by a second press on the same side can take the wings off the level.
export function turnTaps(){
  let side=0,down=0,up=false,queued=0
  return {
    press(dir,now){
      if(up&&side===dir&&now-down<=370){
        queued=dir;side=0
      }else{side=dir;down=now}
      up=false
    },
    release(dir,now){
      if(side===dir)up=now-down<=220
    },
    take(){const dir=queued;queued=0;return dir},
    reset(){side=queued=0;up=false}
  }
}

function clear(s,city,boost){
  if(s.mode!=='air'||s.avoid>0||s.t<s.nextRoll||s.recoil>0||s.speed<10||s.pitch<-.48)return false
  // Look along the intended glide as well as directly below the breast.
  // Stopping a roll against a roof mid-stroke would expose the lower wing.
  // Include the ground covered by the push. Keep the probes close enough
  // to see a thin crossing even when entering from a powered dive.
  const type=birds[s.bird]
  const pace=Math.max(s.speed,type.speed+(type.fast-type.speed)*(.54+.58*(boost||0)))
  const reach=pace*1.59,steps=Math.ceil(reach/3.6)
  const vx=sin(s.heading),vz=-cos(s.heading)
  for(let i=0;i<=steps;i++){
    const travel=reach*i/steps
    const x=s.x+vx*travel,z=s.z+vz*travel
    const y=s.y+Math.min(0,s.pitch)*Math.min(travel,s.speed*.28)
    const base=wild(z)?Math.max(seaY,groundHeight(x,z)):abs(wrap(z-riverCenter))<halfSpan?seaY:0
    if(y-base<6||towerGap(x,y,z)<3)return false
    let blocked=false
    city.near(x,z,(box,X,Z)=>{
      if(X>box.l-2&&X<box.r+2&&Z>box.a-2&&Z<box.b+2&&y>box.lo-1.9&&y<box.hi+4.6)blocked=true
    })
    if(blocked)return false
  }
  return true
}

const halfTime=[.54,.47,.61]

// One power stroke per turn. Its timing follows the bird, including a
// deliberately held inversion. A second turn can recover speed lost to
// drag, but can't stack another full impulse on top of the first one.
export function rollThrust(s,throttle){
  if(!s.rollDir&&!s.rollLag)return 0
  const u=abs(s.roll)/(2*PI)
  const powered=s.rollDir&&!s.avoid&&!s.recoil
  s.rollDrive=smooth((u-.006)/.14)*smooth((.486-u)/.19)
  // Follow the surge at the physics rate. Stay back between consecutive
  // turns and let the body lead the camera as the wings open again.
  const follow=s.spinning&&!s.finishing?.9+.09*s.rollDrive:
    smooth((1-u)/.33)*(.68+.32*s.rollDrive)
  const lag=powered?smooth(s.rollTime/.19)*follow:0
  s.rollLag+=(lag-s.rollLag)*dt*(lag>s.rollLag?13:5.6)
  if(!lag&&s.rollLag<.001)s.rollLag=0
  if(!powered||!s.rollDrive)return 0
  const type=birds[s.bird],reserve=type.fast-type.speed
  const limit=type.fast+.31*reserve*throttle+s.air.flow-s.air.drag
  return s.rollDrive*clamp((limit-s.speed)*4.45,0,2.58*reserve)*.47/halfTime[s.bird]
}

function level(s,input){
  s.rollDir=s.roll=0
  s.nextRoll=s.t+(s.spinning?.12:.24)
  s.spinning=s.finishing=false
  return input
}
// A held roll carries angular speed through upright. Load the wings a
// little as they open, then accelerate through the folded part. Only
// brake on the final approach to level flight.
function spin(s,input,city){
  const dir=s.rollDir,angle=abs(s.roll),left=2*PI-angle
  const rate=PI/(.92*halfTime[s.bird])
  s.rollTime+=dt
  if(input.spin!==dir||s.avoid||s.recoil)s.finishing=true
  if(!s.finishing&&left<rate*.16&&!clear(s,city,input.boost))s.finishing=true
  const speed=rate*smooth(s.rollTime/.164)*(1-.095*cos(2*angle)+.114*sin(angle))
  const step=dt*(s.finishing?Math.min(speed,Math.sqrt(78*left)):speed)
  if(step>=left){
    if(s.finishing)return level(s,input)
    s.rolls++
    s.roll=dir*(step-left)
  }else s.roll=dir*(angle+step)
  // Use airspeed to carry the bird through the inverted part. Leave
  // the player some bank and climb authority during a long sequence.
  const trim=(birds[s.bird].sink+.59)/(.69*Math.max(10,s.speed))
  const lift=trim+.087*cos(angle)+.13*(1-smooth(s.rollTime/.25))
  return {x:input.x*.42,y:clamp(lift+input.y*.32,-.11,.42),flap:false,boost:input.boost}
}
export function rollStep(s,input,city){
  if(!s.rollDir){
    const dir=input.spin||input.roll
    if(!dir||!clear(s,city,input.boost))return input
    s.rollDir=Math.sign(dir)
    s.spinning=!!input.spin
    s.rollTime=s.rollHold=0
    s.rolls++
  }
  if(s.spinning)return spin(s,input,city)
  const half=halfTime[s.bird],dir=s.rollDir
  // Pitch up slightly on entry. Tuck through the fast part, open upside
  // down, then unload and glide out. No bank or steering can latch on.
  const hold=input.x*dir>.52&&s.rollHold<.68&&!s.avoid
  // Commit to passing through inverted before the two paths diverge.
  // Only a held second swipe or steer tap should stop at the halfway pose.
  if(s.rollTime<half*.68)s.finishing=!hold
  if(!s.finishing&&s.rollTime>=half&&s.rollTime<half+dt&&hold)s.rollHold+=dt
  else s.rollTime+=dt
  const phase=s.rollTime/half
  if(phase>=2)return level(s,input)
  const mid=phase-1,angle=Math.sign(mid)*smooth(abs(mid))
  const through=s.finishing?smooth((.30-abs(mid))/.25):0
  s.roll=dir*PI*(1+angle+(.32*mid-angle)*through)
  const pitch=.22*(1-smooth(phase*1.7))-.058*sin(phase*PI*.5)+.083*smooth(phase-1.45)
  return {x:0,y:pitch+clamp(input.y,-.07,.33)*.38,flap:false,boost:input.boost}
}
