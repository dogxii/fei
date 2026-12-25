import {approachingTower,skirtTower,beacon,towerGap} from './observatory.js'
import {groom,grooming} from './groom.js'
import {edge,smooth} from './ridge.js'
import {wild,country,groundHeight,groundPatch,townEnd} from './countryside.js'
import {pierGap,lighthouse} from './harbour.js'
import {seaY,riverCenter,halfSpan,deckY,streetY,streetOffset,bridgeOffset,roadHeight,rampRun} from './bridge.js'
import {surroundings,sense} from './ambience.js'
import {envelope,resolveCars} from './contacts.js'
import {landingState,landStep,stride,standingHeight} from './landing.js'
import {birds,clamp,dt,wrap} from '../config/balance.js'
import {rollState,rollStep,rollThrust} from './roll.js'
import {strokeState,moveWings} from './stroke.js'
import {transitStep} from './transit.js'
import {dropStep} from './droppings.js'
import {airmass,currents,departurePitch} from './currents.js'
const {sin,cos,atan2,abs,PI}=Math
export const delta=(a,b)=>atan2(sin(a-b),cos(a-b))
const followGain=1-Math.exp(-36*dt),leanGain=1-Math.exp(-15*dt),loadGain=1-Math.exp(-9*dt)
// The wing starts its stroke before the airspeed settles. The camera and
// wind can feel that difference without feeding a force back into flight.
const follow=k=>1-Math.exp(-k*dt)
const attack=follow(14),easeOff=follow(7),sustain=follow(3.18),open=follow(11),close=follow(5.8)
function followThrust(s,input){
  const free=s.mode==='air'&&!s.rollDir&&!s.recoil&&!s.avoid
  const gas=free?clamp(Number(input.boost||0),0,1)*(1-s.assist):0
  s.effort+=(gas-s.effort)*(gas>s.effort?attack:easeOff)
  s.cruiseEffort+=(s.effort-s.cruiseEffort)*sustain
  const gap=s.effort-s.cruiseEffort
  const push=clamp((gap-.05)/.54,0,1),relax=clamp((-gap-.035)/.23,0,1)
  // Don't repeat a full camera pull on each tap during the same burst.
  const reserve=1-.75*clamp((s.cruiseEffort-.37)/.34,0,1)
  const target=push*push*(2-push)*reserve-.071*relax*relax
  s.chase+=(target-s.chase)*(target>s.chase?open:close)
  s.chaseRoom+=((free?1:0)-s.chaseRoom)*leanGain
}
export function flight(bird=0,site=0,cameraMode=0){
  const state={...landingState(),...grooming(),...rollState(),site,ambience:surroundings(),bird,x:0,y:62,z:9,heading:0,bank:0,pitch:0,speed:birds[bird].speed,
    cameraMode,camBlend:cameraMode,camLead:0,camLean:0,camLoad:0,
    effort:0,cruiseEffort:0,chase:0,chaseRoom:1,
    boost:0,rush:0,hover:0,stoop:0,swoop:0,powerDive:0,leftTip:0,rightTip:0,turnResponse:0,departure:site===1,air:airmass(),
    ...strokeState(),assist:0,heave:0,brace:0,cruiseY:null,recovering:true,t:0,avoid:0,turn:0,headingCam:0,tilt:0,lookX:0,lookY:0}
  if(site===1){
    const z=992,pitch=-.156
    Object.assign(state,{z,y:groundHeight(0,z)+31,speed:birds[bird].speed*1.27,pitch,tilt:pitch,recovering:false})
  }
  if(site===2){
    // Frame a gap between the trees, then pass off-centre under the rail.
    // No programmed turn. A bank or a dive is available on the first tick.
    Object.assign(state,{x:502,y:6.1,z:-1065,heading:-.254,headingCam:-.254,
      speed:birds[bird].speed*1.14,cruiseY:6.1,recovering:false})
  }
  return state
}
const disc=Array.from({length:8},(_,i)=>[sin(i*PI*.25),cos(i*PI*.25)])
// The same clearance as the top of a bridge, measured from the asphalt.
// Vehicles never contribute to this height. Only actual contact can startle
// the bird. Keep the old clearance inside the blocks and at the town limits.
const clearanceRadius=1.32,cityGap=3.51
function streetFloor(x,z,bank){
  const verge=smooth((streetOffset(x,z)-9)/12)
  const end=1-smooth(Math.min(edge-z,z-townEnd)/18)
  const low=streetY+clearanceRadius
  const base=low+(cityGap-clearanceRadius)*Math.max(verge,end)
  if(bank>=rampRun)return base
  // On a crossing, climb the same slope as the tyres. Away from the
  // approaches keep the original lip of the quay above the water.
  const road=roadHeight(z)+clearanceRadius
  const quay=low+(cityGap-clearanceRadius)*(1-bank/rampRun)
  return Math.max(base,road+(quay-road)*smooth((bridgeOffset(x)-11)/6))
}
export function floor(s){
  if(wild(s.z)){
    const y=groundHeight(s.x,s.z)
    if(country(s.z)){
      const coast=smooth((y-seaY+4.8)/5.4)
      const skim=1.7-smooth(s.powerDive)*(1.675-.23*birds[s.bird].span)
      return Math.max(seaY+skim,y+1.43+2.08*coast)
    }
    const low=3.51-2.29*smooth(y/22)
    const height=.125+.292*birds[s.bird].span
    // Probe the full wing disc before a bank puts the lower wing
    // into a side wall. Keep the ordinary cruise clearance unchanged.
    const radius=birds[s.bird].span*.542
    let base=y+low-(1.22-height)*smooth(s.powerDive)*smooth((y-34)/21)
    if(y>22){
      let high=y
      for(const [x,z] of disc)high=Math.max(high,groundHeight(s.x+x*radius,s.z+z*radius))
      base=Math.max(base,y+(high-y+.121)*smooth((y-22)/6))
    }
    return base
  }
  const z=wrap(s.z-riverCenter),bank=abs(z)-halfSpan
  if(bank<0&&s.y>=deckY&&bridgeOffset(s.x)<=11)return deckY+clearanceRadius
  // Rise gently into the quay. When below the deck, leave enough space to turn.
  const u=smooth((bank+42)/42)
  const water=1.7-smooth(s.powerDive)*(1.675-.23*birds[s.bird].span)
  const base=bank>=0?streetFloor(s.x,wrap(s.z),bank):seaY+water+(12.52-water)*u
  if(z<49||z>158)return base
  const shoal=1-smooth(pierGap(s.x,s.z)/32)
  return Math.max(base,seaY+water+(12.52+lighthouse.y-water)*shoal)
}
function turnRate(s,type,pull){
  const agility=1+pull*(.44-.12*smooth((s.speed/type.speed-1)*1.25))
  return type.turn*clamp(type.speed/Math.max(s.speed,1),.66,1.32)*agility
}
// The crest of a ramp is drivable ground. Its leading edge should not
// steer the bird sideways. The soffit remains solid on a pass underneath.
function aboveDeck(s,o){
  return o.crossing&&(s.y>=deckY||abs(wrap(s.z-riverCenter))>=halfSpan)
}
// A straight ray can hit a building far outside a tight turn. Only when
// assistance would take over, check the banked path at the current speed.
// Round the box corners and overlap the probes along the arc. A padded
// square otherwise catches a diagonal turn even when both wings clear.
function hasTurningRoom(s,city,steer,firm,range){
  const samples=Math.ceil(range/1.25),length=range/samples,step=length/Math.max(s.speed,1)
  const margin=Math.hypot(1.6,length*.5)+.06
  const rate=turnRate(s,birds[s.bird],firm),span=length*cos(s.pitch)
  let x=s.x,z=s.z,y=s.y,heading=s.heading,bank=s.bank,blocked=false
  function check(o,X,Z){
    if(blocked||aboveDeck(s,o)||X<=o.l-margin||X>=o.r+margin||Z<=o.a-margin||Z>=o.b+margin||
       y<=o.lo-margin||y>=o.hi+margin)return
    blocked=Math.hypot(X-clamp(X,o.l,o.r),Z-clamp(Z,o.a,o.b),y-clamp(y,o.lo,o.hi))<margin
  }
  for(let i=0;i<samples;i++){
    const k=7.6+s.turnResponse*(steer*bank<0?11:6.9)
    const next=steer+(bank-steer)*Math.exp(-k*step)
    const yaw=rate*(steer*step+(bank-next)/k)
    x+=sin(heading+yaw*.5)*span
    z-=cos(heading+yaw*.5)*span
    y+=sin(s.pitch)*length
    if(towerGap(x,y,z)<margin)return false
    city.near(x,z,check)
    if(blocked)return false
    heading+=yaw;bank=next
  }
  return true
}
// A short swept path chooses the side of the approaching face before contact.
// The player can still bank away or climb over the roof.
function lookAhead(s,city,input,firm){
  const vx=sin(s.heading)*cos(s.pitch),vz=-cos(s.heading)*cos(s.pitch)
  const range=Math.min(26,Math.max(12,s.speed*.92))
  let first=approachingTower(s,vx,vz,range),side=0
  if(first<1){
    const edge=wrap(s.x-beacon.x)*cos(s.heading)+wrap(s.z-beacon.z)*sin(s.heading)
    side=Math.sign(s.avoid>0?s.turn:input.x||edge||1)
  }
  city.near(s.x,s.z,(o,x,z)=>{
    if(aboveDeck(s,o))return
    const dx=vx*range,dz=vz*range
    if(x+Math.max(0,dx)<o.l-1.6 || x+Math.min(0,dx)>o.r+1.6 ||
       z+Math.max(0,dz)<o.a-1.6 || z+Math.min(0,dz)>o.b+1.6)return
    const tx1=(o.l-1.6-x)/(dx||1e-9),tx2=(o.r+1.6-x)/(dx||1e-9)
    const tz1=(o.a-1.6-z)/(dz||1e-9),tz2=(o.b+1.6-z)/(dz||1e-9)
    const xt=Math.min(tx1,tx2),zt=Math.min(tz1,tz2),hit=Math.max(xt,zt)
    if(hit<0||hit>first||hit>Math.min(Math.max(tx1,tx2),Math.max(tz1,tz2)))return
    const alt=s.y+sin(s.pitch)*hit*range
    if(alt>o.hi+1.12||alt<o.lo-1.12)return
    const lateral=xt>zt?-Math.sign(dx)*cos(s.heading):-Math.sign(dz)*sin(s.heading)
    const edge=(x-o.x)*cos(s.heading)+(z-o.z)*sin(s.heading)
    side=Math.abs(lateral)>.31?Math.sign(lateral):Math.sign(s.avoid>0?s.turn:input.x||edge||1)
    first=hit
  })
  if((side||s.avoid)&&firm>0&&!wild(s.z)&&hasTurningRoom(s,city,input.x,firm,range)){
    s.avoid=s.assist=0
    return
  }
  if(side){
    s.turn=side
    s.avoid=.24
    s.assist=Math.max(s.assist,.32+(.99-first)*.68)
  }
}
function avoid(s,city){
  const radius=clearanceRadius
  let face=0,dx=0,dz=0
  city.near(s.x,s.z,(o,x,z)=>{
    if(s.y>o.hi+radius||s.y<o.lo-radius)return
    // The road sampler already supports the bird across the sloped join.
    // A second push from the box corner here would cancel the downslope.
    if(o.crossing&&s.y>=o.hi&&x>=o.l&&x<=o.r)return
    const X=x-clamp(x,o.l,o.r),Z=z-clamp(z,o.a,o.b),d=Math.hypot(X,Z)
    if(d>radius)return
    // At the lip of a roof or under a deck the nearest point can be
    // both below and ahead of us. Resolve along that normal, otherwise
    // crossing the horizontal margin snaps the bird a full radius up.
    const Y=s.y-clamp(s.y,o.lo,o.hi)
    if(Y){
      const gap=Math.hypot(d,Y)
      if(gap>=radius)return
      const k=(radius-gap)/gap
      dx+=X*k;dz+=Z*k;s.y+=Y*k
      if(Y*s.pitch<0)s.pitch=0
      return
    }
    if(!d)return
    dx+=X/d*(radius-d);dz+=Z/d*(radius-d)
    const away=atan2(X,-Z),ang=delta(s.heading,away)
    if(abs(ang)>PI*.5)face=abs(ang)>2.66?(s.turn||Math.sign(s.bank)||1):-Math.sign(ang)
  })
  s.x+=dx;s.z+=dz
  if(face){
    s.turn=face;s.assist=1;s.avoid=.24
    s.speed=Math.max(s.hover?0:8,s.speed-dt*42)
  }
}
// Use the slope immediately in front of the bird. The climb limit is
// set by its current airspeed. Holding dive and power lets it skim the
// snow, while dive alone still puts its feet down on a walkable slope.
function slopePitch(s,low,requested){
  const forwardX=sin(s.heading),forwardZ=-cos(s.heading)
  const reach=clamp(s.speed*.43,5,14)
  const near=groundHeight(s.x,s.z)
  let protect=-1.4
  for(let i=1;i<=3;i++){
    const d=reach*i/3
    const height=groundHeight(s.x+d*forwardX,s.z+d*forwardZ)
    const gain=(height-near)-(s.y-low)*.86
    protect=Math.max(protect,atan2(gain,d))
  }
  return clamp(Math.max(requested,protect),-.87,.88)
}
// Read a short stretch of asphalt in front of the breast. Lead the
// pitch response into both ends of the grade, including in reverse.
function roadPitch(s,low,pressure){
  if(low<1||s.y>low+1.7||bridgeOffset(s.x)>10.18)return 0
  const bank=abs(wrap(s.z-riverCenter))-halfSpan
  const reach=s.speed*.28
  if(bank < -reach||bank>rampRun+reach)return 0
  const dz=-cos(s.heading)*reach
  const rise=roadHeight(s.z+dz)-roadHeight(s.z)
  if(rise<0&&pressure>=-.12)return 0
  // Let a held dive lead the falling road. A neutral glide carries on
  // horizontally over the far edge instead of following the drop.
  const lead=rise<0?1-.22*pressure:1
  return atan2(rise,reach)*lead*(1-smooth((s.y-low-.45)/1.25))
}
function cliff(s,x,y,z){
  // A vertical granite face costs forward motion, never a vertical warp.
  // Spend only the distance available in this integration step.
  if(!wild(s.z))return
  const dx=s.x-x,dz=s.z-z
  const forward=Math.hypot(dx,dz)
  const rise=Math.max(0,floor(s)-y)
  const wall=rise>.032+forward*.89
  const span=s.speed*dt+.003
  if(!wall&&rise*rise+forward*forward<=span*span)return
  let a=0,b=1
  for(let i=0;i<6;i++){
    const k=(a+b)*.5
    s.x=x+dx*k;s.z=z+dz*k
    const up=Math.max(0,floor(s)-y)
    if(up*up+(k*forward)**2<=span*span&&(!wall||up<=Math.max(.066,forward*.72)))a=k
    else b=k
  }
  s.x=x+dx*a;s.z=z+dz*a
  if(!wall)return
  s.speed=Math.max(s.hover?0:8,s.speed-dt*38)
  s.brace=Math.max(.73,s.brace)
  if(!s.avoid){
    const p=groundPatch(s.x,s.z)
    const face=-p.crossSlope*cos(s.heading)-p.slope*sin(s.heading)
    s.turn=abs(s.bank)>.3?Math.sign(s.bank):Math.sign(face)||1
  }
  s.assist=1;s.avoid=.32
}

export function tick(s,input,city,clock=s.t+dt,weather){
  const x=s.x,y=s.y,z=s.z
  const before=s.y<5.7&&s.y>-.7?envelope(s):null
  s.t+=dt
  s.recoil=Math.max(0,s.recoil-dt)
  // The gaze is independent of both steering and the rear camera axis.
  // Returning to centre never changes the flight path.
  s.lookX+=clamp((2.81*(input.lookX||0)-s.lookX)*dt*10,-dt*6.8,dt*6.8)
  s.lookY+=clamp((1.08*(input.lookY||0)-s.lookY)*dt*10,-dt*4.6,dt*4.6)
  if(abs(s.lookX)<.0002)s.lookX=0
  if(abs(s.lookY)<.0002)s.lookY=0
  const trim=departurePitch(s,input)
  currents(s,weather,input)
  advance(s,rollStep(s,input,city),city,trim)
  // At a reversal the lens rotates through level while the bird is still
  // turning. Filter the amount of bank separately to avoid a zoom pulse.
  s.camLean+=(s.bank-s.camLean)*leanGain
  s.camLoad+=(abs(s.bank)-s.camLoad)*loadGain
  s.camBlend=clamp(s.camBlend+(s.cameraMode?1:-1)*dt*5,0,1)
  skirtTower(s)
  city.pass(s,x,y,z)
  // A sideways slip around a pole can move a low wing onto a rising verge.
  if(s.mode==='air'){
    if(s.y<4.1||wild(s.z))s.y=Math.max(s.y,floor(s))
  }else if(s.mode!=='ground'&&wild(s.z)){
    s.y=Math.max(s.y,groundHeight(s.x,s.z)+standingHeight(s.bird))
  }
  transitStep(s,clock)
  if(before)resolveCars(s,before,city.drive,clock)
  if(s.mode==='ground')stride(s,x,z)
  // Charge only from height actually lost in a deliberate, sustained dive.
  // A fast level pass, a roll, or the opening glide cannot bank this energy.
  if(s.mode!=='air'||s.rollDir||s.recoil)s.stoop=s.swoop=0
  else if(input.y<-.21&&s.pitch<-.23&&y>s.y)
    s.stoop=Math.min(1,s.stoop+(y-s.y)/23)
  else s.stoop=Math.max(0,s.stoop-dt*(input.y>.09?.39:.72))
  sense(s,city,clock,weather)
  dropStep(s,input.drop,city,clock,weather,x,y,z)
  groom(s)
  followThrust(s,input)
}
function advance(s,input,city,trim){
  // Keep a fine steering range for threading gaps. A committed stick or
  // key press banks sooner. Carry the faster settling rate through release.
  const firm=smooth((abs(input.x)-.75)*4)
  s.turnResponse=Math.max(firm,s.turnResponse-dt*3.6)
  const overWater=s.y<5&&abs(wrap(s.z-riverCenter))<halfSpan
  const skim=(overWater||wild(s.z))&&s.mode==='air'&&input.y<-.12&&(input.flap||input.boost)
  s.powerDive=clamp(s.powerDive+dt*(skim?1.94:-.92),0,1)
  const low=floor(s)
  if(landStep(s,input,city,low)){
    s.hover=0
    s.camLead=0
    s.rollLag=s.rollDrive=0
    s.boost=Math.max(0,s.boost-dt*6)
    s.rush=Math.max(0,s.rush-dt*6)
    moveWings(s,input,s.mode==='launch'?1:s.wingRoom)
    return
  }
  const holding=input.hover&&!s.recoil&&!input.boost&&!s.rollDir
  s.hover=clamp(s.hover+dt*(holding?2.6:-1.7),0,1)
  const hover=smooth(s.hover)
  const type=birds[s.bird]
  if(s.cruiseY===null)s.cruiseY=s.y+type.drop*.71
  s.avoid=Math.max(0,s.avoid-dt)
  if(!s.avoid)s.assist=0
  else s.assist*=.964
  // Don't turn away from a wall while already stationary beside it.
  // Real contacts still run, including vehicles crossing the bird's path.
  if(!holding||s.speed>8)lookAhead(s,city,input,firm)
  else s.avoid=s.assist=0
  const pressure=input.y
  // In a pull-out the expanded wings first turn airspeed into height.
  // The falcon carries its line longest. A commanded beat always wins.
  const energy=s.stoop*smooth((s.speed/type.speed-1.08)/.58)*(1-s.assist)
  const soaring=pressure>.09&&energy>.15&&!input.flap&&!input.boost&&!s.rollDir
  const convert=soaring?energy*pressure*type.carry:0
  s.swoop+=(convert-s.swoop)*dt*(convert?9:6.5)
  let pitch=pressure*(pressure>0?.69:.83)+trim+.119*convert
  let grade=0
  if(wild(s.z))pitch=slopePitch(s,low,pitch)
  else if(s.y<low+5){
    grade=roadPitch(s,low,pressure)
    pitch=Math.max(pitch,grade-.115*(s.y-low))
  }
  if(s.y>320)pitch=Math.min(pitch,(338-s.y)*.04)
  if(holding)pitch*=1-hover
  const flap=!s.rollDir&&(holding||input.flap||pressure>.09&&!soaring||s.avoid>0||s.speed<type.speed*.76)
  const turn=input.x*(1-s.assist)+s.turn*s.assist
  const response=s.turnResponse*(1-s.assist)
  const reverse=turn*s.bank<0
  // Unload a bank sooner when centring the controls. Preserve the
  // established turning radius and the faster roll into a reversal.
  const centre=1-smooth(abs(turn)*3)
  s.bank+=(turn-s.bank)*dt*(7.6+response*(reverse?11:6.9+5.6*centre))
  // Returning to level or pulling against a dive has more authority
  // than initiating one. Limit angular travel on an abrupt reversal.
  const counter=pressure*s.pitch<0?1:1-smooth(abs(pressure)*4)
  const recover=counter*smooth(abs(s.pitch)/.32)
  s.pitch+=clamp((pitch-s.pitch)*(4.9+3.25*recover),-7.8,7.8)*dt
  const v=type.speed+Math.max(0,-s.pitch)*(type.dive-type.speed)*1.28
  // A tighter bank trades a little speed for turn rate. A stoop still
  // needs a wider arc than a level glide, and avoidance keeps its own rate.
  const pull=firm*(1-s.assist)
  // Add forward thrust, not lift or a faster simulation clock. Speed
  // already gained in a dive survives release and a change of view.
  const pressing=s.recoil?0:Number(input.boost||0)
  s.boost+=clamp(pressing-s.boost,-dt*1.52,dt*4.4)
  const thrust=pressing?(.31*pressing+.69*smooth(Math.min(s.boost,pressing)))*(1-s.assist):0
  const extra=type.fast-type.speed,manual=input.flap?5:0
  const target=v+manual+thrust*(extra-manual)*(1-.15*abs(s.bank))+s.air.flow-s.air.drag-
    abs(s.bank)*(1.65+pull*.85)
  const responseRate=.57+(flap?.48:0)+(target>s.speed?thrust*(flap?.51:1.03):0)
  const kick=rollThrust(s,thrust)
  const drag=target<s.speed&&!s.avoid&&!s.recoil?1-.55*s.rollDrive:1
  const gain=(target-s.speed)*responseRate*(1-.54*convert)*drag+kick
  // A braking stroke arrests motion over several wingbeats. On release,
  // regain airspeed continuously before rejoining the normal glide.
  if(holding)s.speed=Math.max(0,s.speed-dt*(s.speed*3.6+17)*smooth(2*s.hover))
  else{
    const launch=hover*Math.max(0,type.speed-s.speed)*1.9
    s.speed=clamp(s.speed+(gain+launch-sin(s.pitch)*(7.6+2.21*convert))*dt,hover?0:8,type.dive)
  }
  const rush=smooth(s.boost)*smooth((s.speed-type.speed)/extra)
  const wake=s.rollLag*(.47+.47*s.rollDrive)*smooth((s.speed/type.speed-1)/.18)
  s.rush=Math.max(rush,wake)
  s.heading+=s.bank*turnRate(s,type,pull)*dt
  s.heading+=s.turn*s.assist*dt*2.22
  const ds=s.speed*dt,x=s.x,z=s.z
  const slip=s.air.slip*dt*(1-hover)
  s.x+=sin(s.heading)*cos(s.pitch)*ds+cos(s.heading)*slip
  s.z-=cos(s.heading)*cos(s.pitch)*ds-sin(s.heading)*slip
  cliff(s,x,s.y,z)
  const nextFloor=floor(s)
  // Use actual height lost in the glide to schedule the next burst. A manual
  // climb or dive establishes a new cruise altitude when the player levels out.
  const beatLift=type.lift*.283*s.drive*(1-.38*s.flap*cos(s.phase-.24))
  // Ease passive sink in a low street glide. Neither the trim nor the
  // floor queries traffic, so a car at this height must still be dodged.
  const cushion=s.y<6&&nextFloor>0&&!wild(s.z)?
    (1-smooth((s.y-3.7)/2.3))*(1-smooth((streetOffset(s.x,s.z)-9)/8)):0
  const sink=type.sink*(1+.47*abs(s.bank))*(1-.84*cushion)
  const impulse=(beatLift-sink)*(1-abs(pressure))-.74*(1-cos(s.roll))
  s.heave+=(impulse*(1-hover)-s.heave)*dt*7
  const lift=s.air.lift*(1-smooth((s.y-321)/16))
  s.y=clamp(s.y+sin(s.pitch)*ds+(s.heave+lift)*dt*(1-hover),nextFloor,338)
  if(!wild(s.z)&&s.y===nextFloor&&s.pitch<0&&grade>=0)s.pitch*=.85
  avoid(s,city)
  const dynamic=delta(s.heading,s.headingCam)*dt*(8.5+response*9)
  if(s.camBlend>0){
    // Two damped stages on the shortest arc. Keep the first stage relative
    // to the view so a new flight can spawn at any heading.
    s.camLead+=delta(s.heading,s.headingCam+s.camLead)*followGain
    const step=dynamic+(s.camLead*followGain-dynamic)*smooth(s.camBlend)
    s.headingCam+=step
    s.camLead-=step
  }else{
    s.headingCam+=dynamic
    s.camLead=0
  }
  const follow=counter*smooth(abs(s.pitch-s.tilt)/.34)
  s.tilt+=(s.pitch-s.tilt)*dt*(5.3+1.7*follow)
  if(s.departure||soaring||lift>type.sink||s.rollDir||flap||abs(pressure)>.045||abs(s.pitch)>.035){
    s.cruiseY=s.y
    s.recovering=false
  }else{
    if(cushion)s.cruiseY=Math.max(s.cruiseY,nextFloor)
    const reserve=type.drop*clamp(s.speed/type.speed,.78,1.18)
    if(s.y<=s.cruiseY-reserve)s.recovering=true
    // Account for residual lift as the last power stroke eases out.
    if(s.y+.245*Math.max(0,s.heave)>=s.cruiseY)s.recovering=false
  }
  // Once a powered dive has built airspeed the bird holds its wings in
  // the flow. A fresh pull-up or slower glide restores the full stroke.
  const active=flap||s.recovering||(s.t<s.thrustUntil&&pressure>=-.045&&!s.rollDir)
  const tuck=smooth((-pressure-.16)/.42)*smooth((s.speed/type.speed-1.07)/.47)
  // Extend the primaries on a fast pass just over the surface.
  const skimWeight=wild(s.z)&&!country(s.z)?smooth((1.39-s.y+groundHeight(s.x,s.z))/.72):smooth((seaY+1.93-s.y)/1.21)
  const flow=(1-tuck*.92)*(1-.96*skimWeight)
  const power=active?flow:0
  s.drive+=(power-s.drive)*dt*7
  s.wingRoom=1-skimWeight
  // Short bursts separated by a loaded glide. Do not speed up each
  // stroke or force climbing when the player only asks for more speed.
  const push=thrust>.2&&(s.speed<type.speed+.73*extra||s.t-s.lastStroke>type.stroke*3.15)
  moveWings(s,input,s.rollDir?0:flow,flap||push)
}
// Pull the chase camera in when turning away from a high wall.
export function clearance(s,city,offset){
  let dist=1
  if(towerGap(s.x+offset.x,s.y+offset.y,s.z+offset.z)<.18){
    dist=.24
    while(dist<.99&&towerGap(s.x+offset.x*dist,s.y+offset.y*dist,s.z+offset.z*dist)>.18)dist+=.06
    dist-=.06
  }
  city.near(s.x,s.z,(b,x,z)=>{
    let enter=0,exit=1
    for(const [val,v,l,r] of [[x,offset.x,b.l,b.r],[z,offset.z,b.a,b.b],[s.y,offset.y,b.lo,b.hi]]){
      if(Math.abs(v)<.0001){if(val<l||val>r)return;continue}
      const a=(l-val)/v,d=(r-val)/v
      enter=Math.max(enter,Math.min(a,d));exit=Math.min(exit,Math.max(a,d))
      if(enter>exit)return
    }
    dist=Math.min(dist,enter-.068)
  })
  return clamp(dist,.22,1)
}
