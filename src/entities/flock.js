import {company,accompany} from './company.js'
import {roostState,roostCapacity,stir} from './roost.js'
import {wild,groundHeight} from './countryside.js'
import {clamp,wrap} from '../config/balance.js'
import {riverCenter,seaY} from './bridge.js'
import {bayThermal} from './currents.js'

const {abs,sin,cos,hypot,PI}=Math
// Crosswind routes follow open street axes. In the bay the low group
// crosses the span between the roadway and the cable, well clear of piers.
const routes=[
  [-200,-140,51.4,11.6,3],[-300,224,32,-13,3],[-900,-177,65,12,3],
  [400,-78,33,-10,4],[800,212,50,12.4,3],
  [riverCenter-22,288,seaY+3,-11.3,4],[riverCenter+33,-298,37,12,3]
]
const phase=[0,1.7,4.9,3.05]
const offset=[0,3.3,-2.66,.6]
const ease=t=>{const k=clamp(t,0,1);return k*k*(3-2*k)}
const repeat=x=>x-600*Math.round(x/600)
// A small flock glides down the valley from the left shoulder. The offsets
// are measured along the route, so the birds bank one after another.
const crossing=[
  [.38,1.46,2.53,47],[.02,-1.67,.53,49],[-.13,1.69,1.27,45],
  [-.49,-.68,2.67,50],[-.61,-2.22,.16,49],[-.92,.41,1.09,48]
]
export const capacity=routes.reduce((n,row)=>n+row[4],0)+7+roostCapacity+crossing.length
export function seabirds(){
  return {company:company(),roost:roostState(),near:[],escape:new Int8Array(4*(routes.length+2)),count:0,calls:0,next:0,pan:0,level:0,caller:-1,
    crossing:0,departed:-1,passes:0,passTime:-1,
    glance:-1,side:0}
}

function leaveRidge(s,g){
  const start=s.ambience.passage.crossing,age=s.t-start
  g.crossing=0
  if(start<0||age<0||g.departed===start)return
  let nearest=8,pan=0
  for(let j=0;j<crossing.length;j++){
    const [lead,side,high,radius]=crossing[j],t=age+lead
    const speed=20,turn=Math.max(0,t-3.14),ramp=.252
    const arc=radius*(PI/2-ramp),distance=Math.min(arc,speed*turn)
    const angle=ramp+distance/radius,leg=speed*(t-turn)
    const a=2.399*j+t*1.59,wing=side+.41*sin(a)
    const x=-9.6+leg*sin(ramp)+radius*(cos(ramp)-cos(angle))+speed*turn-distance+wing*cos(angle)
    const z=550.4-leg*cos(ramp)-radius*(sin(angle)-sin(ramp))+wing*sin(angle)
    // Round out of the descent above the last crowns, then ride the updraft.
    const rise=hypot(.79,t-2.76)
    const pull=2.73*Math.exp(-1.62*(t-2.19)**2)
    // Level off above the long shoulder if the player chooses to follow.
    const cruise=Math.max(0,t-8),level=1-Math.exp(-cruise/4.6)
    const y=44.1+high-pull+8.83*rise-1.32*t+.54*sin(a*.83)-7.51*(cruise-4.6*level)
    const dx=wrap(x-s.x),dz=wrap(z-s.z),gap=hypot(dx,y-s.y,dz)
    if(gap>175)continue
    const b=g.near[g.count]??(g.near[g.count]={})
    const dodge=1-ease((gap-1.6)/6)
    b.x=s.x+dx;b.y=y+1.84*dodge;b.z=s.z+dz
    const separation=dodge?hypot(dx,b.y-s.y,dz):gap
    b.heading=angle+.034*cos(a)
    b.pitch=Math.atan2(8.83*(t-2.76)/rise-1.32+3.24*pull*(t-2.19)-7.51*level,speed)+.19*dodge
    b.bank=.068*sin(a)+.72*ease((t-2.79)/.66)*ease((arc-distance)/11)
    b.phase=age*(15.71+.52*j)+j*3.73
    b.power=.17+.71*ease((sin(t*2.1+j*1.1)-.05)/.8)+.11*dodge
    b.scale=(.59+.04*sin(j*1.83))*ease((age-.061*j)/.56)*ease((175-gap)/48)*ease((separation-.51)/1.14)
    b.fold=0;b.tone=.39+.23*cos(j*4.04)
    g.count++;g.crossing++
    if(separation<nearest){
      nearest=separation
      const yaw=s.headingCam+s.lookX
      pan=clamp((dx*cos(yaw)+dz*sin(yaw))/Math.max(2,separation),-.94,.94)
    }
  }
  if(!g.crossing)g.departed=start
  if(nearest<8&&g.passTime!==start){
    g.passTime=start;g.passes++
    g.glance=s.t;g.side=pan
  }
}

// Sample the flock in player time. The same world point drives the model
// and its positional call. A close approach only deflects the other birds.
export function observe(s){
  const group=s.ambience.flock,t=s.t
  let count=0,closest=42,caller=-1
  function place(id,j,dx,dy,dz,yaw,pitch,bank){
    if(wild(s.z+dz)){
      const under=groundHeight(s.x+dx,s.z+dz)
      const height=under+24+3*j
      dy=Math.max(dy,height-s.y)
      if(s.y+dy===height){
        const slope=groundHeight(s.x+dx+sin(yaw)*5,s.z+dz-cos(yaw)*5)-under
        pitch=clamp(Math.atan(slope/5),-.48,.48)
      }
    }
    const d2=dx*dx+dy*dy+dz*dz
    if(d2>185*185)return
    const d=Math.sqrt(d2),f=phase[j]+id
    const bird=group.near[count]??(group.near[count]={})
    const alert=1-ease((d-2.8)/14)
    // Keep the reaction inside the clear corridor, and out of the camera.
    const side=j%2?1:-1
    const slot=id*4+j
    if(!alert||!group.escape[slot])group.escape[slot]=id===5||dy>=0?1:-1
    const open=group.escape[slot]
    const horizontal=alert*side*1.72
    bird.fold=bird.tone=0
    bird.x=s.x+dx+horizontal*cos(yaw)
    bird.z=s.z+dz+horizontal*sin(yaw)
    bird.y=s.y+dy+open*alert*2.35+.067*sin(t*2.8+f)
    bird.pitch=pitch+open*.18*alert
    bird.heading=yaw+side*.21*alert
    bird.bank=bank+side*.3*alert
    bird.phase=t*(10.21+.76*cos(f))+f*2.13
    bird.power=Math.max(alert,.84*ease((sin(1.42*t+f*1.23)-.28)/.58))
    const gap=hypot(bird.x-s.x,bird.y-s.y,bird.z-s.z)
    bird.scale=(.68+.052*cos(f))*(1-ease((d-121)/64))*ease((gap-.55)/1.32)
    count++
    if(gap<closest){
      caller=id;closest=gap
      group.pan=clamp(((bird.x-s.x)*cos(s.headingCam+s.lookX)+(bird.z-s.z)*sin(s.headingCam+s.lookX))/Math.max(3,gap),-.92,.92)
    }
  }
  for(let i=0;i<routes.length;i++){
    const [road,start,y,v,n]=routes[i]
    const z=wrap(road-s.z)
    if(abs(z)>192)continue
    const x=repeat(start+v*t-s.x)
    if(abs(x)>209)continue
    for(let j=0;j<n;j++){
      const a=t*.44+phase[j]+i
      const dx=x-Math.sign(v)*j*3.92+.73*cos(a*.8)
      const dz=z+offset[j]+1.22*sin(a)
      const low=y<0
      const bridge=low?ease((79-abs(repeat(s.x+dx)))/67):0
      const dy=y-s.y+(low?.62:1.74)*sin(.79*a)+bridge*12.48+.13*j
      place(i,j,dx,dy,dz,Math.sign(v)*PI/2+.044*cos(a),.035*cos(.79*a),.093*sin(a))
    }
  }
  // Two gulls ride the avenue in the same direction. They follow their
  // own line, so a diving or faster player naturally overtakes them.
  const street=repeat(-s.x)
  if(abs(street)<196){
    const z=repeat(-5-12.4*t-s.z)
    if(abs(z)<204){
      for(let j=0;j<2;j++){
        const side=j?1:-1,k=t*.52+j*1.42
        place(routes.length+1,j,street+side*(4.2+1.7*sin(k)),60.64+1.31*sin(k*.76)-s.y,
          z-6.9*j+.9*sin(k),side*.074*cos(k),.043*cos(k*.76),-side*.16*sin(k))
      }
    }
  }
  // A few birds bank round the same patch of rising air off the quay.
  const bay=wrap(bayThermal.z-s.z),cx=wrap(bayThermal.x-s.x)
  if(abs(bay)<265&&abs(cx)<247){
    for(let j=0;j<3;j++){
      const angle=.264*t+j*.41,r=42+j*3.5
      place(routes.length,j,cx+r*sin(angle),21+2.95*j+2.6*sin(angle*.82)-s.y,
        bay-r*cos(angle),PI/2+angle,.038*sin(angle),.31+.053*j)
    }
  }
  const pair=stir(s,group,count)
  group.count=accompany(s,group,pair)
  // A passing companion can call just as it comes alongside. Share the
  // interval with the distant routes so a busy quay stays quiet enough.
  const age=t-group.company.start
  if(age>.76&&age<3.7)for(let i=pair;i<group.count;i++){
    const b=group.near[i],dx=b.x-s.x,dz=b.z-s.z
    const d=hypot(dx,b.y-s.y,dz)
    if(d>18||d>=closest)continue
    closest=d;caller=routes.length+2
    group.pan=clamp((dx*cos(s.headingCam+s.lookX)+dz*sin(s.headingCam+s.lookX))/Math.max(3,d),-.92,.92)
  }
  leaveRidge(s,group)
  if(caller<0){group.caller=-1;return}
  if(t>1.36&&caller!==group.caller&&t>=group.next){
    group.caller=caller
    group.level=1-closest/68
    group.calls++
    if(caller===routes.length+2){group.glance=t;group.side=group.pan}
    group.next=t+10.8+3.4*cos(caller*4.1)
  }
}
