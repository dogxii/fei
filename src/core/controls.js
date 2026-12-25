import {clamp,dt,steerAxis} from '../config/balance.js'
import {turnTaps} from '../entities/roll.js'

// Arrow keys stay available on every layout. Shift represents both keys
// in a binding, but each physical key gets a separate key-up event.
export const defaults=Object.freeze({left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',
  rollLeft:'KeyQ',rollRight:'KeyE',flap:'Space',boost:'Shift',view:'KeyV'})
export const commands=Object.keys(defaults)
const arrows={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}
const side={left:-1,right:1},vertical={up:1,down:-1},spin={rollLeft:-1,rollRight:1}
const physical=k=>k==='ShiftLeft'||k==='ShiftRight'?'Shift':k
const supported=k=>typeof k==='string'&&/^(Key[A-Z]|Digit[0-9]|Space|Shift)$/.test(k)&&k!=='KeyB'&&k!=='KeyP'
export const keyName=(layout,command,space)=>{
  const code=layout[command]
  return code==='Space'?space:code.replace(/^(Key|Digit)/,'')
}
export const commandFor=(layout,k)=>arrows[k]||commands.find(a=>layout[a]===physical(k))
export function decodeKeys(raw){
  let data
  try{data=JSON.parse(raw)}catch{}
  const layout={...defaults,legacy:false}
  if(!data||typeof data!=='object'||Array.isArray(data))return layout
  const codes=commands.map(k=>Object.hasOwn(data,k)?data[k]:defaults[k])
  if(!codes.every(supported)||new Set(codes).size!==commands.length)return layout
  return {...layout,...data,legacy:data.legacy===true}
}
// A swap leaves every action playable, including the displaced one.
// The dialog owns a draft until the player saves.
export function bind(layout,action,code){
  const k=physical(code)
  if(!supported(k))return null
  const other=commandFor(layout,k)
  if(other)layout[other]=layout[action]
  layout[action]=k
  return other&&other!==action?other:''
}

// Ignore resting thumb motion. Help a straight push stay straight, but
// return to the normal steering curve outside the fine range.
function trim(value,cross){
  const dead=3+Math.min(4,Math.abs(cross)*.09)
  const a=Math.abs(value)
  if(a<=dead)return 0
  if(a>=18)return value
  return Math.sign(value)*(a-dead)*18/(18-dead)
}
export const stickX=(dx,dy)=>steerAxis(trim(dx,dy))
export const stickY=(dx,dy)=>clamp(-trim(dy,dx)/54,-1,1)

// Keep a very short tap even if down and up arrived in the same
// rendered frame. A new opposite command supersedes it immediately.
function axis(minimum){
  let pulse=0,left=0
  return {
    press(sign){pulse=sign;left=minimum},
    read(held){
      if(left){left--;return pulse}
      return held
    },
    clear(){left=0}
  }
}
export function controls(){
  const held=new Map(),turn=axis(2),pitch=axis(2),twist=axis(1),taps=turnTaps()
  let flap=false,hold=0
  function press(code,action,now,legacy){
    if(held.has(code))return
    held.set(code,action)
    if(side[action]){
      turn.press(side[action])
      if(legacy)taps.press(side[action],now)
    }
    if(vertical[action])pitch.press(vertical[action])
    if(spin[action])twist.press(spin[action])
    if(action==='flap')flap=true
    // Count flight steps, independent of keyboard repeat and render rate.
    if(action==='drop')hold=Math.round(.5/dt)
  }
  function release(code,now){
    const action=held.get(code)
    held.delete(code)
    if(action==='drop')hold=0
    if(side[action])taps.release(side[action],now)
  }
  function sample(out,stick,reverse){
    // Map iteration is in press order, so the latest direction wins
    // when changing hands or rolling onto the opposite key.
    let x=0,y=0,roll=0,wings=flap,fast=false
    for(const k of held.values()){
      if(side[k])x=side[k]
      if(vertical[k])y=vertical[k]
      if(spin[k])roll=spin[k]
      if(k==='flap')wings=true
      if(k==='boost')fast=true
    }
    out.x=turn.read(x)
    out.forward=pitch.read(y)
    if(stick){
      const sx=stickX(stick.dx,stick.dy),sy=stickY(stick.dx,stick.dy)
      if(sx)out.x=sx
      if(sy)out.forward=sy
    }
    out.y=out.forward*(reverse?1:-1)
    out.flap=wings
    out.boost=fast
    out.hover=false
    out.roll=taps.take()
    out.spin=twist.read(roll)
    out.drop=hold===1
    if(hold)hold--
    flap=false
  }
  function clear(out){
    held.clear()
    turn.clear();pitch.clear();twist.clear();taps.reset()
    flap=false;hold=0
    sample(out)
  }
  return {press,release,sample,clear,beat(){flap=true},taps}
}
