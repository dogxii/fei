import {birds,clamp,dt} from '../config/balance.js'
import {smooth} from './ridge.js'

const {abs,PI,max,min}=Math
// Mean aerodynamic effort, the timing of an individual stroke and the
// delayed response of the airframe have different lifetimes. All three
// advance in simulation time so the tip probes and the model agree.
export function strokeState(){
  return {drive:0,phase:0,flap:0,beats:0,stroke:1,period:0,force:0,
    lastStroke:0,restUntil:0,paired:false,heldWing:false,queuedWing:false,
    gaze:0,trail:0,wingRoom:1,cushion:0,brush:0,thrustUntil:0}
}

export function moveWings(s,input,room,powered=false){
  const type=birds[s.bird],air=s.mode==='air',launch=s.mode==='launch'
  const steer=s.mode==='ground'?s.turning:input.x*(1-s.assist)+s.turn*s.assist
  s.gaze+=(steer-s.gaze)*dt*29
  s.trail+=(s.bank-s.trail)*dt*5.8
  // Snow rising under the bird pushes both wrists up. Passing branches
  // only catch the near wing. Use the same local air as the sound mix.
  const a=s.ambience
  const ridge=air?a.skim*smooth(.27+4.8*(s.pitch-s.tilt)):0
  s.cushion+=(ridge-s.cushion)*dt*10
  s.brush+=((air?a.treeLevel*a.treeSide:0)-s.brush)*dt*12
  const press=input.flap&&!s.heldWing
  s.heldWing=input.flap
  if(s.mode==='ground'){
    s.stroke=1;s.force=s.flap=s.drive=s.phase=s.wingRoom=0
    s.restUntil=s.thrustUntil=0
    s.queuedWing=s.paired=false
    return
  }
  // A flick of Space (or a screen tap) finishes one stroke. Pressing
  // again during recovery may schedule one more, never a backlog.
  if(press){
    if(s.stroke>.54||s.force<.28)s.queuedWing=true
    s.thrustUntil=s.t+type.stroke*.52
  }
  if(s.rollDir||room<.27||!air){
    s.queuedWing=false
    s.thrustUntil=0
  }
  const since=s.t-s.lastStroke
  const pull=s.pitch-s.tilt
  const loaded=(abs(s.bank)>.43&&abs(s.bank-s.trail)>.17)||pull>.065
  const trim=since>type.stroke*(loaded?1.43:4.7)&&s.pitch>-.19&&s.speed<type.speed*1.39
  const correcting=s.recovering||trim&&s.air.soar<.24&&s.swoop<.09
  const clear=!s.rollDir&&room>.34
  if(s.stroke===1&&clear){
    const ready=s.queuedWing||s.t>=s.restUntil
    const work=air?powered||s.queuedWing||correcting:s.drive>.12
    if(ready&&work){
      const second=s.paired&&since<type.stroke*1.28
      const strong=launch||s.queuedWing||powered
      s.force=air?(strong?.99:s.recovering?.83:loaded?.71:.59):launch?1:.88
      if(second)s.force*=.91
      const pressure=clamp(s.speed/type.speed-1,-.3,.5)
      const duration=launch?.89:second?1.045:strong?1:1.105
      s.period=type.stroke*(duration+.098*pressure-.045*abs(s.bank))
      s.paired=!second
      s.stroke=0;s.lastStroke=s.t;s.queuedWing=false
      // A pair ends in a short extension under load. The next explicit
      // press can always break this glide.
      s.restUntil=s.t+s.period+(second&&air?type.stroke*(.42-.32*s.hover):0)
    }
  }
  if(s.stroke===1){s.flap=0;return}
  const prev=s.stroke
  const u=s.stroke=min(1,prev+dt/s.period)
  s.phase+=(u-prev)*2*PI
  // Return to a fully supported wing at either end. On a dive or
  // roll, bleed the remaining stroke into the fold instead of snapping.
  s.force=min(s.force,max(room,s.force-dt*5.1))
  s.flap=clamp(s.force*smooth(u/.24)*smooth((1-u)/.27),0,1)
  if(prev<.46&&u>=.46&&s.flap>.28)s.beats++
}
