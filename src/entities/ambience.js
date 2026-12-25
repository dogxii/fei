import {transitState} from './transit.js'
import {snowState,snowStep} from './snow.js'
import {wakeState} from './waterline.js'
import {wingContact} from './wingContact.js'
import {windX,windZ} from './weather.js'
import {vortexState,shedVortices} from './vortices.js'
import {featherState,weatherFeathers} from './featherWeather.js'
import {alpine,smooth} from './ridge.js'
import {country,wild,groundHeight} from './countryside.js'
import {block,clamp,dt,rand,wrap} from '../config/balance.js'
import {riverCenter,halfSpan,seaY,deckY} from './bridge.js'
import {seabirds,observe} from './flock.js'
import {lawnEdge,lawnY} from './surfaces.js'
import {footprint,plantedSide} from './landing.js'
import {droppings} from './droppings.js'
import {passage,crossPass} from './passage.js'
const {sin,cos,hypot,min,max,sqrt}=Math

// Each flight owns its effects. Returning home clears any footprints and wakes.
export function surroundings(){
  return {
    transit:transitState(),snow:snowState(),wake:wakeState(),coat:featherState(),
    vortices:vortexState(),flock:seabirds(),droppings:droppings(),passage:passage(),
    trees:[],leaves:[],pressed:[],lastStep:0,mountain:0,skim:0,grass:0,gust:0,
    pine:false,rustles:0,treeLevel:0,treeSide:0,brushPan:0,eddy:0,
    carLevel:0,carSide:0,tide:0,shelter:0,canyon:0,nextWall:0,next:0,last:null
  }
}

// Nearby walls funnel air along the street. Sample each side independently
// so one long facade cannot outweigh a narrow street with two walls.
function streetWind(s,city,a){
  if(s.t<a.nextWall)return
  a.nextWall=s.t+1/27
  a.canyon=0
  if(!city.near||s.y>255)return
  const c=cos(s.headingCam),r=sin(s.headingCam)
  let left=0,right=0
  city.near(s.x,s.z,(box,x,z)=>{
    if(box.deck&&s.y<box.lo&&a.shelter>0)return
    if(box.hi-box.lo<5||box.r-box.l<10||box.b-box.a<10)return
    if(s.y>box.hi+2||s.y<box.lo-2)return
    const dx=x<box.l?box.l-x:x>box.r?box.r-x:0
    const dz=z<box.a?box.a-z:z>box.b?box.b-z:0
    const d2=dx*dx+dz*dz
    if(d2>32*32||d2<.001)return
    const d=sqrt(d2)
    const edge=1-min(1,min(Math.abs(dx),Math.abs(dz))/5)
    const top=min(1,(box.hi+2-s.y)/4,(s.y+2-box.lo)/3)
    const gain=.33*edge*top*(1-d/32)/(1+d*.036)
    if(dx*c+dz*r<0)left=max(left,gain)
    else right=max(right,gain)
  })
  a.canyon=min(1,(left+right)*3.2)
}

export const pressLife=.83,pressLimit=5
function tread(s,a){
  const trail=a.pressed
  while(trail.length&&s.t-trail[0].t>=pressLife)trail.shift()
  if(a.lastStep===s.stepCount)return
  a.lastStep=s.stepCount
  if(s.mode!=='ground'||!a.grass||s.speed<.07)return
  const p=footprint(s,plantedSide(s))
  if(s.landedOn!=='meadow'&&!(s.landedOn==='park'&&lawnEdge(p.x,p.z)>0))return
  if(trail.length>=pressLimit)trail.shift()
  trail.push(p)
}

// Reflected light from the bay and wind shelter under the deck.
function waterside(s,a){
  const across=wrap(s.z-riverCenter),bank=Math.abs(across)-halfSpan
  const height=max(0,s.y-seaY)
  a.tide=a.shelter=0
  if(bank>=44||height>44)return
  const span=Math.abs(s.x-Math.round(s.x/600)*600)
  const cover=clamp((14-span)/5,0,1)*clamp((1-bank)/5,0,1)
  a.shelter=cover*clamp((-s.y+.8)/2,0,1)
  const d=hypot(max(0,bank),height)
  const volume=max(0,1-d/44)**2
  a.tide=volume*(1-.72*cover*clamp((s.y+.45)/deckY,0,1))
}
// Sample the moving air at the bird, using the same direction and clock
// as the clouds.
function passingAir(s,a,w){
  const travel=w?.travel??s.t
  const x=s.x-travel*windX,z=s.z-travel*windZ
  const exposure=(1-.82*a.shelter)*(1-.53*a.treeLevel)
  a.eddy=exposure*(.56*sin(.041*x+.073*z-.012*s.y)+.29*sin(.097*x-.13*z+.069*s.y)
    +.15*sin(.276*x+.163*z+.014*s.y))
}
function shed(s,dx,dy,dz){
  const a=s.ambience,k=a.rustles*103
  const ux=sin(s.heading),uz=-cos(s.heading)
  const count=min(6,3+Math.floor(s.speed/8))
  for(let i=0;i<count&&a.leaves.length<24;i++){
    const n=k+i*17
    // Loose leaves originate on the side of the crown facing the bird.
    const reach=.68+rand(n)*1.6
    const drift=(rand(n+1)-.5)*2.3
    const momentum=min(s.speed*.54,11)*(.47+.53*rand(n+5))
    a.leaves.push({
      x:s.x+dx*.37+ux*reach+uz*drift,
      y:max(groundHeight(s.x,s.z)+.39,s.y+dy*.35+(rand(n+2)-.46)*1.62),
      z:s.z+dz*.37+uz*reach-ux*drift,
      vx:ux*momentum+uz*drift*2,vy:rand(n+3)*3.1-.9,vz:uz*momentum-ux*drift*2,
      angle:rand(n+4)*6.28,size:.074+.068*rand(n+6),age:0
    })
  }
}
function flutter(leaves){
  let live=0
  for(const leaf of leaves){
    const t=leaf.age+=dt
    if(t>2.3||leaf.y<groundHeight(leaf.x,leaf.z)+.04)continue
    const angle=t*6.4+leaf.angle
    leaf.vx+=(1.2+sin(angle)*1.4-leaf.vx)*dt*3
    leaf.vz+=(cos(angle)*1.3-leaf.vz)*dt*3
    leaf.vy+=(-1.72+.62*sin(angle*2)-leaf.vy)*dt*3.6
    leaf.x+=leaf.vx*dt;leaf.y+=leaf.vy*dt;leaf.z+=leaf.vz*dt
    leaves[live++]=leaf
  }
  leaves.length=live
}

export function sense(s,city,clock,weather){
  const a=s.ambience,c=cos(s.headingCam+s.lookX),r=sin(s.headingCam+s.lookX)
  const fx=cos(s.headingCam),fz=sin(s.headingCam)
  waterside(s,a)
  streetWind(s,city,a)
  if(a.leaves.length)flutter(a.leaves)
  let count=0,weight=0,bodyPan=0,best=Infinity,closest=null
  // Sample the same wrapped blocks and tree heights as the renderer.
  const hill=wild(s.z),base=hill?groundHeight(s.x,s.z):0
  const field=country(s.z)
  const altitude=s.y-base
  if(field)a.tide=.79*(1-smooth((base-seaY)/6))*(1-smooth((s.y-seaY)/31))
  a.mountain=alpine(s.z)?smooth(base/49):0
  a.skim=smooth((base-29)/22)*(1-smooth((altitude-1)/5))*smooth((s.speed-4)/20)
  const meadow=field?smooth((base-seaY-.7)/1.6):hill?1-smooth((base-20)/15):0
  const lawn=!hill&&s.y<5&&city.terrain(s.x,s.z).park?smooth(lawnEdge(s.x,s.z)/.82):0
  a.grass=meadow*(1-smooth((altitude-.55)/3.6))+lawn*(1-smooth((s.y-lawnY-.36)/3.7))
  if(altitude<29||hill){
    const x0=Math.floor((s.x-22)/block),x1=Math.floor((s.x+22)/block)
    const z0=Math.floor((s.z-22)/block),z1=Math.floor((s.z+22)/block)
    for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
      for(const tree of city.terrain(i*block,j*block).trees){
        const dx=wrap(tree.x-s.x),dz=wrap(tree.z-s.z)
        const h=tree.h
        const v=tree.fir?clamp((s.y-tree.base)/h,.14,.9):.58
        const dy=tree.base+v*h-s.y
        const radius=h*(tree.fir?.232-.157*v:.43)
        const d2=dx*dx+dz*dz+dy*dy*1.14
        if(d2>(radius+13)**2)continue
        const distance=sqrt(d2),gap=distance-radius
        const u=1-max(0,gap)/13,w=u*u*u*u
        weight+=w
        bodyPan+=w*(dx*fx+dz*fz)/max(1.8,distance)
        if(gap<12){
          const near=a.trees[count]??(a.trees[count]={})
          near.x=s.x+dx;near.z=s.z+dz;near.h=h;near.gap=gap;near.id=tree
          count++
          if(gap<best){best=gap;closest=near}
        }
      }
    }
  }
  a.trees.length=count
  a.treeLevel=sqrt(min(weight,1.15))*(.25+.75*clamp(s.speed/15,0,1))
  a.treeSide=weight?clamp(bodyPan/weight,-.93,.93):0
  crossPass(s,altitude,weather)
  observe(s)
  if(best>1.8)a.last=null
  if(best<.86&&s.speed>4&&s.t>=a.next&&closest.id!==a.last){
    const dx=closest.x-s.x,dy=closest.id.base+.58*closest.h-s.y,dz=closest.z-s.z
    a.last=closest.id;a.next=s.t+.42;a.rustles++
    a.brushPan=clamp((dx*c+dz*r)/max(2,hypot(dx,dz)),-.88,.88)
    a.pine=!!closest.id.fir
    if(!a.pine)shed(s,dx,dy,dz)
  }

  snowStep(s)
  tread(s,a)
  // Damp the change of load when crossing a line of trees or leaving
  // cover. Contact probes and the skinned wings consume the same value.
  const load=clamp(((weather?.wind??1)-1.12)*.92,0,1)*(1-.89*a.shelter)*(1-.61*a.treeLevel)
  a.gust+=(load-a.gust)*(1-Math.exp(-dt*5.8))
  passingAir(s,a,weather)
  wingContact(s,clock,hill&&altitude<2.6&&base>seaY)
  shedVortices(s,clock,weather)
  weatherFeathers(s,weather,clock)
  // Nearby traffic changes the direction of a ground startle.
  a.carLevel=a.carSide=0
  if(s.y>15||s.y< -1)return
  weight=bodyPan=0
  city.drive(s,clock,(_,x,y,z)=>{
    const dx=x-s.x,dz=z-s.z,dy=y+.52-s.y,d=hypot(dx,dy,dz)
    if(d>16||dy>2.8)return
    const level=(1-d/16)**2/(1+.026*d*d),w=level*level
    weight+=w
    bodyPan+=w*(dx*fx+dz*fz)/max(2.2,d)
  },17)
  if(weight){
    a.carLevel=min(1,sqrt(weight))
    a.carSide=clamp(bodyPan/weight,-.92,.92)
  }
}
