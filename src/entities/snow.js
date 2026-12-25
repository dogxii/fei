import {rand,birds,dt} from '../config/balance.js'
import {snowHeight} from './ridge.js'
import {footprint,plantedSide} from './landing.js'

// Owned by one flight. A footprint or a puff of snow stays where the
// foot or the tips were, even after a turn. Nothing ages on pause.
export function snowState(){
  return {tracks:[],puffs:[],last:0,next:0,brushes:0,down:false}
}
function print(s,side){
  const tracks=s.ambience.snow.tracks
  const point=footprint(s,side)
  point.y=snowHeight(point.x,point.z,point)
  if(tracks.length>=56)tracks.shift()
  tracks.push(point)
}
function burst(s,x,y,z,amount,strength){
  const f=s.ambience.snow
  const k=Math.floor(s.t*90)*113
  const c=Math.cos(s.heading),r=Math.sin(s.heading)
  for(let i=0;i<amount;i++){
    if(f.puffs.length>=96)break
    const n=k+i*19,side=i%2?1:-1
    const spread=side*(.23+.62*rand(n))
    const drift=(.56+rand(n+3))*spread*strength
    const ahead=.74*s.speed*rand(n+4)
    f.puffs.push({x:x+c*spread,y:y+.09,z:z+r*spread,
      vx:ahead*r+drift*c,vy:(.6+rand(n+2))*strength,vz:-ahead*c+drift*r,
      width:.035+.18*rand(n+7),age:0})
  }
}
// Downwash catches loose powder on each side. Carry the spray briefly
// with the air column over the local slope before drag separates the wake.
function plumes(s){
  const a=s.ambience,f=a.snow
  const c=Math.cos(s.heading),r=Math.sin(s.heading)
  const scale=birds[s.bird].span*.5
  const velocity=s.speed*Math.cos(s.pitch)
  for(let i=0;i<5&&f.puffs.length<96;i++){
    const n=Math.round(90*s.t)*121+i*7
    const side=(i+Math.round(90*s.t))%2?1:-1
    const ahead=.062+rand(n)*.21
    const tip=side*scale*(.69+.54*rand(n+1))
    const x=s.x+ahead*r+tip*c,z=s.z-ahead*c+tip*r
    const ground=snowHeight(x,z)
    const carry=velocity*(.84+.19*rand(n+2))
    const drift=side*(1.12+2.31*rand(n+3))
    const press=1+.35*side*s.bank
    const lift=a.skim*press*(1.82+2.32*rand(n+4))
    f.puffs.push({x,y:ground+.084,z,vx:carry*r+drift*c,vz:-carry*c+drift*r,
      vy:lift,width:(.094+.221*rand(n+5))*scale,age:0,spray:a.skim*press})
  }
}
export function snowStep(s){
  const a=s.ambience,f=a.snow
  const down=s.landedOn==='snow'
  if(down&&!f.down){
    print(s,-1);print(s,1)
    burst(s,s.x,s.groundY,s.z,18,.78)
  }
  if(f.down&&!down&&s.mode==='launch')burst(s,s.x,s.groundY,s.z,24,1.65)
  if(down&&s.stepCount!==f.last&&s.speed>.07)print(s,plantedSide(s))
  f.down=down
  f.last=s.stepCount
  while(f.tracks.length&&s.t-f.tracks[0].t>42)f.tracks.shift()
  if(a.rustles!==f.brushes){
    f.brushes=a.rustles
    if(a.pine&&a.mountain>.54){
      const tree=a.last
      const dx=Math.sin(s.heading),dz=-Math.cos(s.heading)
      const side=Math.sign(a.brushPan)
      burst(s,s.x+dx*2.36-dz*side,Math.min(s.y+1.2,tree.base+tree.h),s.z+dz*2.36+dx*side,23,1.19)
    }
  }
  if(a.skim>.36&&s.t>=f.next){
    f.next=s.t+.027
    plumes(s)
  }
  let n=0
  for(const p of f.puffs){
    p.age+=dt
    if(p.age>(p.spray?.436:.81))continue
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt
    if(p.spray){
      p.y=snowHeight(p.x,p.z)+.084+p.age*(p.vy-3.56*p.age)
      p.vx*=.976;p.vz*=.976
    }else{
      p.vy-=dt*3.56;p.vx*=.944;p.vz*=.944
    }
    f.puffs[n++]=p
  }
  f.puffs.length=n
}
