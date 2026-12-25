import {alight} from './perch.js'
import {wild,groundHeight} from './countryside.js'
import {birds,dt,clamp} from '../config/balance.js'
import {surface} from './surfaces.js'
import {deckY,streetOffset} from './bridge.js'
const {sin,cos,abs,min,max,PI}=Math
const mix=(a,b,k)=>a+(b-a)*k
const ease=n=>{const u=clamp(n,0,1);return u*u*(3-2*u)}
export const halfSpan=id=>birds[id].span*.5
export const standingHeight=id=>birds[id].stance*halfSpan(id)
// Body-space ankles for the visible legs, their shadows and snow marks.
// The planted half of a step travels backwards at walking speed. A step
// counter can skip a quiet step during deceleration, so use the actual phase.
export const plantedSide=s=>Math.floor(s.stride/PI)%2?-1:1
export function placement(s,side){
  const a=s.stride+side*PI*.5
  const swing=max(0,cos(a))
  const forward=-(2/PI)*Math.asin(sin(a))*.117*s.pace
  return {x:side*(.062+(.006+.011*swing)*s.pace),
    z:.022+forward+.105*(1-s.legs),lift:.069*swing**2*s.pace}
}
// The same ankle placement drives the visible feet, snow prints and grass.
export function footprint(s,side){
  const size=halfSpan(s.bird),foot=placement(s,side)
  const forward=-size*foot.z,across=size*foot.x
  const c=cos(s.heading),r=sin(s.heading)
  return {x:s.x+forward*r+across*c,z:s.z-forward*c+across*r,t:s.t,size,heading:s.heading,side}
}
export function landingState(){
  return {mode:'air',perch:null,goAround:false,carContacts:0,contactUntil:0,contactLevel:0,recoil:0,release:false,rise:0,landedOn:null,rest:0,legs:0,closeUp:0,impact:0,
    stride:0,walk:0,pace:0,stepCount:0,turning:0,groundY:0,slope:0,crossSlope:0,watch:0}
}
function follow(s){
  const diff=s.heading-s.headingCam
  const near=ease(s.closeUp/.75)
  s.headingCam+=Math.atan2(sin(diff),cos(diff))*mix(dt*(10+7*s.turnResponse),1,near)
  const look=s.mode==='flare'?s.pitch*ease((s.y-s.groundY-.8)/3):s.pitch
  s.tilt+=(look-s.tilt)*dt*6
}
function walk(s,input,city){
  const scale=halfSpan(s.bird)
  const passing=-s.ambience.carSide*ease(s.ambience.carLevel/.23)
  s.watch+=(passing-s.watch)*dt*6.2
  s.impact=max(0,s.impact-dt*2.8)
  s.rest=min(1,s.rest+dt*2.15)
  s.closeUp=min(1,s.closeUp+dt*1.45)
  s.turning+=(input.x-s.turning)*dt*(13+9*s.turnResponse)
  s.heading+=s.turning*dt*(2.48+.92*s.turnResponse)
  // The held dive that made contact must not also start a walk.
  if(input.y>-.12)s.release=false
  if(s.perch){
    s.walk=0
    return
  }
  const forward=s.release?0:max(0,-input.y)
  const desired=forward*scale*1.38
  s.walk+=clamp(desired-s.walk,-dt*6,dt*6)
  const nx=s.x+dt*sin(s.heading)*s.walk,nz=s.z-dt*cos(s.heading)*s.walk
  const pad=surface(city,nx,nz,s.groundY+.31)
  if(!pad||abs(pad.y-s.groundY)>.28)s.walk=0
  else{
    s.x=nx;s.z=nz
    s.groundY=pad.y;s.landedOn=pad.kind;s.slope=pad.slope;s.crossSlope=pad.crossSlope||0
  }
  const base=s.groundY+standingHeight(s.bird)
  if(wild(s.z))s.y=base
  else s.y+=(base-s.y)*min(1,dt*35)
}
// Animate only the distance that survived collision resolution. Keep the
// requested walking velocity separate so a glancing contact can slide.
export function stride(s,x,z){
  const scale=halfSpan(s.bird)
  const travel=Math.hypot(s.x-x,s.z-z)
  s.speed=travel<1e-7?0:min(abs(s.walk),travel/dt)
  const move=s.speed+.17*abs(s.turning)
  s.pace+=(min(1,move/(.54*scale))-s.pace)*dt*16
  const last=Math.floor(s.stride/PI)
  s.stride+=move*dt*2*PI/(.467*scale)
  if(last!==Math.floor(s.stride/PI)&&s.pace>.3)s.stepCount++
}
// Below cruising clearance, the current stick still controls heading and
// vertical speed. No target point or precomputed landing trajectory.
function lift(s){
  s.perch=null
  s.mode='launch'
  s.goAround=false
  s.landedOn=null
  s.rise=0
  s.walk=s.pace=s.turning=s.impact=s.watch=0
}
// A moving bumper prompts a short escape stroke. No heading change or reset.
export function startle(s,speed){
  lift(s)
  s.recoil=.4
  s.speed*=1-clamp(speed*.021,.12,.45)
  s.drive=max(s.drive,.54)
}
function lowFlight(s,input,city,low){
  const type=birds[s.bird],stance=standingHeight(s.bird)
  const height=max(0,s.y-s.groundY-stance)
  const dive=input.y<-.12&&!input.flap&&!input.boost&&!s.recoil
  if(s.mode==='launch'&&dive&&s.rise>.26&&height>.62)s.mode='flare'
  // Releasing early over a street levels out. Once the feet are low
  // enough for a go-around, finish the climb through that same height.
  const abort=s.mode==='flare'&&!dive
  s.goAround=abort&&(s.goAround||s.y<low-.28)
  const glide=abort&&!s.goAround&&input.y<=.12&&!s.recoil&&
    s.groundY<=deckY&&streetOffset(s.x,s.z)<=9&&!wild(s.z)
  if(s.mode==='flare'&&!glide&&(input.y>.12||input.flap||input.boost))lift(s)
  const down=s.mode==='flare'&&dive
  const up=s.mode==='launch'
  if(up)s.rise+=dt
  const braking=1-ease(height/4.5)
  const opening=up?ease(s.rise/.24):0
  const strength=clamp((-input.y-.12)/.88,0,1)
  const descent=(.54+2.1*height)*(.28+.72*strength)
  const climb=up?mix(2.1,4.7+input.y*2.8,opening)+6*ease(s.recoil/.4):2.35
  const vertical=down?-min(descent,max(1.1,s.speed*.75)):glide?clamp((low-s.y)/dt,0,max(1.8,s.speed*.11)):climb
  const speed=down?min(max(s.speed,type.speed*.5),1+height*(2.8+strength*.51)):glide?max(type.speed,s.speed):type.speed
  s.speed+=clamp((speed-s.speed)*dt*10,-dt*55,dt*(up||glide?18:11))
  const turn=input.x*(1-.82*braking)
  s.bank+=(turn-s.bank)*dt*(8+6*s.turnResponse)
  s.heading+=input.x*dt*(1.23+.66*braking+.46*s.turnResponse)
  const pitch=down?mix(-.68*strength,.36,braking):up?.54:glide?0:.12
  s.pitch+=(pitch-s.pitch)*dt*7
  const forward=s.speed*cos(s.pitch)
  const transfer=Math.sqrt(max(0,s.speed*s.speed-vertical*vertical))
  const d=dt*(down&&wild(s.z)?min(forward,transfer):forward)
  let x=s.x+d*sin(s.heading),z=s.z-d*cos(s.heading)
  // Expand clearance with the wing stroke, before the full flight
  // collision radius takes over. Slide along a wall instead of snapping.
  const radius=.44+.88*ease(height/3)
  city.near(x,z,(o,X,Z)=>{
    if(s.y>o.hi||s.y<o.lo)return
    const dx=X-clamp(X,o.l,o.r),dz=Z-clamp(Z,o.a,o.b)
    const dist=Math.hypot(dx,dz)
    if(dist>=radius||!dist)return
    x+=dx*(radius/dist-1)
    z+=dz*(radius/dist-1)
  })
  const hill=wild(z)
  const rise=hill?groundHeight(x,z)-s.groundY:0
  // Brake relative to the snow, so a dropping slope cannot outrun a flare.
  const nextY=s.y+dt*vertical+(down?rise*ease(1-height/4.8):0)
  const pad=surface(city,x,z,max(s.y,nextY)+.29)
  if(hill&&up){
    // Take off into rising terrain by shortening the horizontal stroke
    // until there is clearance for the next wing beat.
    if(rise>dt*climb*.46&&height<3.8){
      x=s.x;z=s.z
    }
    s.x=x;s.z=z
    s.groundY=groundHeight(x,z,s)
    s.y=nextY
  }else if(!pad||pad.y>nextY+stance||pad.y<s.groundY-.34){
    // Hold clear of a wall, parapet or the water. On a climb the bird
    // can clear the edge once its wings are above the lip.
    if(!up)lift(s)
    s.y+=dt*climb
    if(s.y>s.groundY+1.55){
      let free=true
      city.near(x,z,(o,X,Z)=>{
        if(X>o.l-.66&&X<o.r+.66&&Z>o.a-.66&&Z<o.b+.66&&s.y>o.lo-.45&&s.y<o.hi+.52)free=false
      })
      if(free&&(!hill||s.y>groundHeight(x,z)+.59)){s.x=x;s.z=z}
      else s.heading+=dt*(input.x<0?-1.92:1.92)
    }
  }else{
    s.x=x;s.z=z
    s.groundY=pad.y;s.slope=pad.slope;s.crossSlope=pad.crossSlope||0
    s.y=max(pad.y+stance,nextY)
    if(down&&s.y<=pad.y+stance){
      s.mode='ground';s.landedOn=pad.kind;s.release=true
      s.impact=1;s.speed=s.pitch=s.bank=s.flap=0
      s.legs=1
      return
    }
  }
  const tuck=down?1-ease(height/.48):0
  s.rest+=clamp(tuck-s.rest,-dt*4,dt*3)
  const feet=down?1-ease((height-.48)/2.1):0
  s.legs+=clamp(feet-s.legs,-dt*2.7,dt*4)
  const close=down?.84*(1-ease(height/.95)):0
  s.closeUp+=clamp(close-s.closeUp,-dt*1.78,dt*1.85)
  // Regain forward speed before handing off to the normal flight model.
  // An early handoff would trigger its stall recovery and climb over cars.
  const power=s.recoil?1:down?.83*ease((height-.27)/.72):up?opening:glide?1-ease((s.speed/type.speed-.48)/.3):1
  s.drive+=(power-s.drive)*dt*11
  s.wingRoom=ease((height-.38)/1.7)
  const clear=glide?s.y>=low&&s.speed>=type.speed*.78:s.y>=max(low+.1,s.groundY+3.6)
  if(!down&&clear&&s.rest===0&&s.legs===0&&s.closeUp===0){
    s.mode='air';s.goAround=false;s.cruiseY=s.y;s.groundY=0;s.slope=s.crossSlope=0;s.recovering=false
  }
}
export function landStep(s,input,city,low){
  if(s.mode==='air'){
    if(input.y>=-.12||input.flap||input.boost)return false
    const perch=city.approach?.(s,input,city.near)
    const pad=perch||surface(city,s.x,s.z,s.y)
    if(!pad||(!perch&&s.y-pad.y>max(4.35,s.speed*.38)))return false
    s.perch=perch||null
    s.mode='flare';s.groundY=pad.y;s.slope=pad.slope||0;s.crossSlope=pad.crossSlope||0
    s.avoid=s.assist=s.turn=s.heave=0
  }
  if(s.perch&&s.mode==='flare'){
    // At toe reach the feet finish closing on release. An active pull-up,
    // flap or turn can still break away until the feet take the load.
    const release=input.y>=-.12&&s.y-s.groundY-standingHeight(s.bird)>.39
    if(release||input.y>.12||input.flap||input.boost||abs(input.x)>.6)lift(s)
  }
  if(s.mode==='ground'&&(input.flap||input.y>.35))lift(s)
  if(s.mode==='ground')walk(s,input,city)
  else if(s.perch)alight(s)
  else lowFlight(s,input,city,low)
  follow(s)
  return true
}
