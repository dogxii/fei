import {dt,wrap} from '../config/balance.js'
import {smooth,snowHeight} from './ridge.js'
import {cloudDensity} from './clouds.js'

const windResponse=1-Math.exp(-dt*12)
const wingResponse=1-Math.exp(-dt*14),tipResponse=1-Math.exp(-dt*7.5)
export function passage(){
  return {approach:false,exit:-1,crossing:-1,shade:0,lull:0,light:0,load:0,tips:0,cloud:0}
}
export function crossPass(s,height,w){
  const p=s.ambience.passage
  const x=wrap(s.x),z=wrap(s.z),forward=Math.cos(s.heading)
  const flying=s.mode==='air'&&s.speed>8&&!s.rollDir
  const valley=Math.abs(x)<45&&z>485&&z<755
  const envelope=valley?(1-smooth((Math.abs(x)-15)/30))*(1-smooth((height-13)/21)):0
  p.shade=envelope*smooth((726-z)/64)*smooth((z-588)/41)
  const inbound=flying&&forward>.68&&envelope>.38
  if(!inbound||z<580)p.approach=false
  else if(z>620&&z<713&&s.ambience.treeLevel>.13)p.approach=true
  const shelter=p.approach?smooth((633-z)/20)*smooth((z-594)/15)*envelope:0
  p.lull+=(shelter-p.lull)*windResponse
  // The town first clears the last pair of firs over a falling snow lip.
  // Approaching from town, circling overhead or walking through won't count.
  if(p.approach&&z<=602&&z>585){
    const ahead=snowHeight(x+Math.sin(s.heading)*30,z-forward*30)
    if(s.y-height-ahead>10){
      p.approach=false;p.exit=s.t
      if((p.crossing<0||s.t-p.crossing>58)&&(w?.day??1)>.32&&(w?.fall??0)<.54)p.crossing=s.t
    }
  }
  const age=s.t-p.exit
  p.light=p.exit<0?0:smooth(age/.41)*(1-smooth((age-.71)/1.82))*envelope
  // The shoulders take the change in pressure first. The outer vanes
  // catch up as the bird leaves the sheltered air behind the trees.
  const pressure=(p.light-.87*p.lull-.18*p.shade)*smooth((s.speed-10)/15)
  p.load+=(pressure-p.load)*wingResponse
  p.tips+=(p.load-p.tips)*tipResponse
  p.cloud=cloudDensity(s.x,s.y,s.z,w)
}
