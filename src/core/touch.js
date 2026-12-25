import {clamp,steerReach} from '../config/balance.js'
import {turnTaps} from '../entities/roll.js'
import {stickX,stickY} from './controls.js'

// A drag owns the whole stroke, including time spent resting in a turn.
// Only a finger that stayed near its starting point can enter a hover.
const holdMs=330,chordMs=230,slop=9
function point(id,x,y){
  return {id,x,y,dx:0,dy:0,drag:false}
}
function move(p,x,y,rx,ry){
  const dx=x-p.x,dy=y-p.y
  if(!p.drag&&Math.hypot(dx,dy)<slop)return
  p.drag=true
  p.dx=clamp(dx,-rx,rx);p.dy=clamp(dy,-ry,ry)
  // Let the origin slide at the limits, so a thumb near the edge can
  // immediately reverse without travelling back across the whole screen.
  p.x=x-p.dx;p.y=y-p.dy
}
export function touchControls(){
  const taps=turnTaps()
  let pilot=null,other=null,since=0,solo=false,pair=false,hover=false,turn=0
  function clear(){
    pilot=other=null
    solo=pair=hover=false
    turn=0
    taps.reset()
  }
  function age(now){
    if(now-since>=chordMs)pair=false
    if(solo&&!pilot.drag&&now-since>=holdMs)hover=true
  }
  function down(id,x,y,now,starting=false){
    if(!pilot){
      pilot=point(id,x,y)
      since=now
      solo=!starting
    }else if(other||pilot.id===id){
      pair=false
      return false
    }else{
      pair=solo&&!pilot.drag&&now-since<=145
      if(hover)pilot=point(pilot.id,pilot.x+pilot.dx,pilot.y+pilot.dy)
      other=point(id,x,y)
      solo=hover=false
      turn=0;taps.reset()
    }
    return true
  }
  function drag(id,x,y,now,width,height){
    const p=pilot?.id===id?pilot:other?.id===id?other:null
    if(!p)return
    age(now)
    if(hover){
      move(p,x,y,clamp(width*.32,126,356),clamp(height*.29,97,211))
      return
    }
    move(p,x,y,steerReach,54)
    if(!p.drag)return
    pair=false
    if(other===p&&!pilot.drag){other=pilot;pilot=p}
    if(solo&&!turn&&now-since<235&&Math.abs(p.dx)>Math.max(28,Math.abs(p.dy)*1.6)){
      turn=Math.sign(p.dx)
      taps.press(turn,now)
    }
  }
  function up(id,now){
    if(!pilot||(pilot.id!==id&&other?.id!==id))return
    age(now)
    if(other){
      // Either finger may lift first. Hand steering over at neutral and
      // never reinterpret a remaining finger as a fresh hold or tap.
      if(id===pilot.id)pilot=point(other.id,other.x+other.dx,other.y+other.dy)
      other=null
      return
    }
    const action=pair?'pause':solo&&!pilot.drag&&!hover?'beat':null
    if(turn)taps.release(turn,now)
    else taps.reset()
    pilot=null;turn=0
    solo=pair=hover=false
    return action
  }
  function sample(out,reverse,now,width,height){
    out.roll=taps.take()||out.roll
    out.hover=false
    if(!pilot)return
    age(now)
    const {dx,dy}=pilot
    if(hover){
      out.hover=true
      out.lookX=dx/clamp(width*.32,126,356)
      out.lookY=-dy/clamp(height*.29,97,211)
    }else{
      out.x=stickX(dx,dy)
      out.forward=stickY(dx,dy)
      out.y=out.forward*(reverse?-1:1)
      out.boost=!!other&&!pair
    }
  }
  return {down,drag,up,clear,sample,get active(){return !!pilot},
    owns(id){return pilot?.id===id||other?.id===id}}
}
