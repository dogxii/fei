import {block,count,extent,wrap,rand,clamp} from '../config/balance.js'
import {models} from './vehicles.js'

import {roadHeight,streetY,riverCenter,halfSpan} from './bridge.js'
const paint=[0xf6f6ec,0xd6dde0,0x31485b,0x842e32,0x497384,0xbfc3c4,0x252933,0xb64332,
  0xe4e4e0,0x385569,0x235050,0x8f959e,0xf8f7f0,0x5a3542,0x1d385a,0xe5ded0]
const {abs,PI,sin,cos,atan2}=Math
import {townEnd as back} from './countryside.js'
import {edge} from './ridge.js'
const bank=riverCenter+halfSpan,farBank=riverCenter-halfSpan
const circle=(p,n)=>p-Math.floor(p/n)*n
const origin=21,cruise=10
// Both sets of lamps follow the same green wave as the cars. 0 = green,
// 1 = amber, 2 = red. The slowest vehicles clear the middle before red.
export function signal(time,along){
  const station=circle(origin+cruise*time+(along?0:block/2),block)
  return station<16||station>=block-24?0:station<24?1:2
}

// Preassign stable identities on the periodic map. Perpendicular streets
// pass through junctions half a block apart. Within a wave there is room
// for a little speed variation and independent spacing in the four lanes.
export function routes(){
  const lanes=[]
  const ease=k=>k*k*(3-2*k)
  function lane(i,along,offset,dir,base=0,end=0){
    const bridge=along&&i%6===0,turn=along,land=end-base
    const length=turn?2*land:extent
    const cars=[]
    for(let j=0;j<length/block;j++){
      const key=2897*(i+14)+(along?13:467)+j*31+dir*121+(offset>4?703:0)
      if(rand(key)<.19)continue
      const k=rand(key+1)
      const id=k<.38?0:k<.68?1:k<.88?2:3
      const color=id===3?0xffb817:paint[Math.floor(rand(key+2)*paint.length)]
      const stagger=turn?(offset>4?12:-12)+rand(key+3)*2-1:(offset>4?6:-6)+rand(key+3)*9-4.5
      const start=j*block+origin+(along?0:block/2)+stagger
      cars.push({id,color,start,phase:rand(key+7)*PI*2,plate:100000+key*32749%900000})
    }
    lanes.push({road:i*block,along,bridge,turn,dir,offset,length,cars,base,land})
  }
  for(let i=-count/2;i<count/2;i++)for(const d of [2.16,6.29]){
    if(i%6===0)lane(i,true,d,1,back,edge)
    else{
      lane(i,true,d,1,bank,edge)
      lane(i,true,d,-1,back,farBank)
    }
    const z=i*block
    if(z>back&&z<edge&&(z<farBank||z>bank))for(const side of [-1,1])lane(i,false,d,side)
  }
  return (s,time,visit,range=370)=>{
    for(const {road,along,bridge,turn,dir,offset,length,cars,base,land} of lanes){
      const transverse=along?s.x:s.z
      const center=transverse+wrap(road-transverse)
      if(abs(center-transverse)>range+8)continue
      for(const car of cars){
        let travel=cruise*time+(turn?1.1:2.4)*sin(time*.38+car.phase)
        const station=circle(car.start+travel,length)
        let x,z,y=streetY+.006,yaw=0,pitch=0
        if(turn){
          // On avenues ending at either shore or the hills, alternate arrivals from the two
          // lanes, merge and slow for a single, tangent 5.6 m radius turn.
          const forward=station<land
          const d=forward?station:length-station
          const near=d<land/2,sign=near?-1:1
          const radius=5.6,span=PI*radius/2
          const dist=near?d:land-d
          const delay=dist*.5*(1-ease(clamp((dist-7)/66,0,1)))
          const path=dist-delay
          travel+=(forward?1:-1)*sign*delay
          if(path<span){
            const angle=path/radius*(forward?-1:1)*sign
            x=center+sign*radius*sin(angle)
            z=base+(near?span:land-span)+sign*radius*cos(angle)
            yaw=atan2(sign*cos(angle),-sign*sin(angle))
          }else{
            const blend=clamp((path-11)/35,0,1)
            const lateral=radius+(offset-radius)*ease(blend)
            const slope=(offset-radius)*6*blend*(1-blend)/35
            x=center+(forward?-lateral:lateral)
            z=base+(near?path:land-path)
            yaw=atan2(sign*slope,forward?1:-1)
          }
          z=s.z+wrap(z-s.z)
          if(bridge){
            const axle=models[car.id].axle,dz=cos(yaw)*axle
            const a=roadHeight(z+dz),b=roadHeight(z-dz)
            pitch=-atan2(a-b,2*axle)
            y=(a+b)*.5+.006
          }
        }else{
          x=s.x+wrap(dir*station-s.x)
          z=center+dir*offset
          yaw=dir*PI/2
        }
        const d2=(x-s.x)**2+(z-s.z)**2+(y-s.y)**2
        if(d2<range*range)visit(car,x,y,z,yaw,pitch,travel,d2)
      }
    }
  }
}
