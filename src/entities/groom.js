import {birds,dt,rand} from '../config/balance.js'
import {smooth} from './ridge.js'
import {looseLimit} from './featherWeather.js'

export function grooming(){
  return {preen:0,shake:0,care:{at:0,side:0,time:0,span:0,cycles:0}}
}

// The spray belongs to the folded shoulders. Once a bead leaves the
// feathers it stays in world space even if the bird springs into flight.
function scatter(s,load){
  const c=s.ambience.coat
  const ice=c.powder>c.water,scale=birds[s.bird].span*.5
  const cos=Math.cos(s.heading),sin=Math.sin(s.heading)
  const seed=Math.round(s.t/dt)*143
  for(let i=0;i<22*load&&c.loose.length<looseLimit;i++){
    const k=seed+i*8,sign=i%2?-1:1
    const a=scale*sign*(.054+.046*rand(k)),b=scale*(rand(k+1)*.27-.12)
    const side=sign*(.31+1.33*rand(k+2)),back=1.94*(rand(k+3)-.5)
    c.loose.push({x:s.x+a*cos-b*sin,y:s.y+scale*(.05+.064*rand(k+4)),z:s.z+a*sin+b*cos,
      vx:side*cos-back*sin,vz:side*sin+back*cos,vy:.41+1.46*rand(k+5),
      size:(.0019+.0029*rand(k+6))*(ice?1.66:1),age:0,life:.177+.167*rand(k+7),ice})
  }
  c.water*=.67;c.left*=.4;c.right*=.4
  c.powder*=.38;c.wingPowder*=.28
}

// Schedule in simulation time. The first rest after a wet flight is
// different from a quiet dry perch. Turning or walking always takes over.
export function groom(s){
  const g=s.care
  if(s.mode!=='ground'||Math.abs(s.lookX)+Math.abs(s.lookY)>.1||s.pace>.08||Math.abs(s.turning)>.1||s.t-s.ambience.droppings.start<.58){
    g.at=g.span=0
    s.preen-=Math.sign(s.preen)*Math.min(Math.abs(s.preen),dt*6.5)
    s.shake=Math.max(0,s.shake-dt*11)
    return
  }
  const c=s.ambience.coat
  const load=Math.max(c.water,c.powder,c.left,c.right,c.wingPowder)
  if(!g.at){
    const delay=rand(Math.round(s.t/dt)+s.bird*17)
    g.at=s.t+(load>.27?.76+.54*delay:2.57+1.62*delay)
  }
  if(s.t<g.at)return
  if(!g.span){
    const key=Math.round(s.t/dt)+s.bird*137
    g.side=load>.27?0:rand(key)>.5?1:-1
    g.span=g.side?1.63+.48*rand(key+1)+.09*s.bird:.77+.051*s.bird
    g.time=0
  }
  const u=g.time/g.span
  g.time+=dt
  const v=g.time/g.span
  if(g.side){
    s.preen=g.side*smooth(v/.24)*smooth((1-v)/.31)
  }else{
    s.shake=smooth(v/.26)*smooth((1-v)/.46)
    if((u<.26&&v>=.26)||(u<.52&&v>=.52))scatter(s,load)
  }
  if(u<.19&&v>=.19)g.cycles++
  if(v>=1){
    g.at=s.t+5.8+10.1*rand(217*g.cycles+s.bird)
    g.span=0
  }
}
