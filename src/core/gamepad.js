import {clamp,dt} from '../config/balance.js'

// Standard mapping, independent of the vendor's button legends. Keep the
// two sticks and trigger as distinct controls across a menu transition.
const A=1,B=2,X=4,Y=8,LB=16,RB=32,RT=128,start=512
const up=4096,down=8192,left=16384,right=32768
const steer=1<<17,look=1<<18
const buttons=A|B|X|Y|LB|RB|start|up|down|left|right
const empty=[]
export function gamepadReader(nav){
  // An embedding document can prohibit gamepad access. Respect that
  // decision for this page, without confusing it with an empty device list.
  let enabled=!!nav.getGamepads
  return ()=>{
    if(!enabled)return empty
    try{return nav.getGamepads()}catch(error){
      if(error.name!=='SecurityError')throw error
      enabled=false
      return empty
    }
  }
}
function stick(out,x,y,dead){
  if(Math.abs(x)<.063)x=0
  if(Math.abs(y)<.063)y=0
  const radius=Math.hypot(x,y)
  if(radius<=dead){out.x=out.y=0;return}
  const v=clamp((radius-dead)/(.98-dead),0,1)
  const gain=v*(.61+.39*v)/radius
  out.x=x*gain
  out.y=-y*gain
}
function read(r,pad){
  r.pad=pad
  const {axes,buttons:list}=pad
  stick(r.left,axes[0],axes[1],.166)
  stick(r.right,axes[2],axes[3],.184)
  const trigger=r.trigger=clamp((list[7].value-.065)/.935,0,1)
  let bits=0
  for(let i=0;i<16;i++)if(list[i].pressed)bits|=1<<i
  bits&=buttons
  if(trigger)bits|=RT
  if(r.left.x||r.left.y)bits|=steer
  if(r.right.x||r.right.y)bits|=look
  r.edge=bits&~r.held
  r.held=bits
  r.blocked&=bits
  r.live=bits&~r.blocked
  return r.edge&buttons||r.live&~buttons&&
    (trigger>.12||Math.max(Math.abs(r.left.x),Math.abs(r.left.y),Math.abs(r.right.x),Math.abs(r.right.y))>.09)
}
function direction(r){
  const {live}=r
  if(live&up)return 'up'
  if(live&down)return 'down'
  if(live&left)return 'left'
  if(live&right)return 'right'
  if(!(live&steer))return ''
  const {x,y}=r.left
  if(Math.max(Math.abs(x),Math.abs(y))<.41)return ''
  return Math.abs(x)>Math.abs(y)?x>0?'right':'left':y>0?'up':'down'
}

export function controller(){
  const slots=new Map()
  let owner=null,heldB=0,repeating='',again=0
  const buzz=feedback()
  function block(){
    for(const r of slots.values()){r.blocked=r.held;r.live=0}
    heldB=0;repeating=''
    buzz.stop()
  }
  function leave(){block();owner=null}
  function poll(pads,mode,now){
    if(!slots.size&&!pads.length)return
    let next=null,priority=0
    for(const pad of pads){
      if(!pad||pad.connected===false||pad.mapping!=='standard'||pad.axes.length<4||pad.buttons.length<16)continue
      let slot=slots.get(pad.index)
      if(!slot){
        slot={held:0,blocked:0,left:{},right:{}}
        slots.set(pad.index,slot)
      }
      const used=read(slot,pad)
      const rank=slot.edge&buttons?3:slot.edge?2:slot===owner||!owner?1:0
      if(used&&rank>priority){next=slot;priority=rank}
    }
    for(const [i,r] of slots)if(!pads[i]?.connected||pads[i].mapping!=='standard'){
      slots.delete(i)
      if(r===owner){leave();return 'disconnect'}
    }
    if(!mode){block();return}
    if(next&&next!==owner){
      if(owner)owner.blocked|=owner.held
      heldB=0;repeating=''
      buzz.stop()
      owner=next
    }
    if(!owner)return
    const {edge}=owner
    if(edge&start)return 'pause'
    if(mode==='flight'){
      if(edge&Y)return 'view'
      return
    }
    if(edge&B)return 'back'
    if(edge&A)return 'accept'
    if(mode==='title'){
      if(edge&X)return 'sound'
      if(edge&LB)return 'prev'
      if(edge&RB)return 'next'
      if(edge&Y)return 'site'
    }
    const dir=direction(owner)
    if(dir!==repeating){
      repeating=dir;again=now+398
      return dir
    }
    if(dir&&now>=again){again=now+139;return dir}
  }
  function apply(out,reverse){
    if(!owner)return
    const {live,left,right,trigger}=owner
    if(live&steer){
      out.x=left.x
      out.forward=left.y
      out.y=out.forward*(reverse?1:-1)
    }
    if(live&look){out.lookX=right.x;out.lookY=right.y}
    if(live&A)out.flap=true
    if(live&RT&&!out.boost)out.boost=trigger
    if(live&(LB|RB))out.spin=Number(!!(live&RB))-Number(!!(live&LB))
    heldB=live&B?heldB+1:0
    if(heldB===Math.round(.5/dt))out.drop=true
  }
  return {poll,block,leave,apply,get active(){return !!owner},
    feedback(s){if(owner)buzz.update(s,owner.pad.vibrationActuator)}}
}

// A short, sparse impulse at physical contact. Optional hardware must
// never interrupt handling, even when removed during a vibration.
function feedback(){
  let actuator,flight,mode,cars,craft,wet,trees,cool=0,until=0
  function stop(){
    if(actuator)actuator.reset?.()?.catch(()=>{})
    flight=actuator=null;cool=until=0
  }
  function update(s,device){
    if(!device?.playEffect||device.effects&&!device.effects.includes('dual-rumble'))return
    const a=s.ambience
    let strong=0,weak=0,duration=0
    if(s===flight){
      if(cars!==s.carContacts||craft!==a.transit.contacts){
        strong=.36;weak=.29;duration=118
      }else if(mode!==s.mode&&s.mode==='ground'){
        strong=.16;weak=.12;duration=68
      }else if(s.t>cool&&wet!==a.wake.scrapes){
        weak=.14;duration=72
      }else if(s.t>cool&&trees!==a.rustles){
        weak=.092;duration=49
      }
    }
    flight=s;mode=s.mode;cars=s.carContacts;craft=a.transit.contacts
    wet=a.wake.scrapes;trees=a.rustles
    if(s.t>until)actuator=null
    if(!duration)return
    cool=s.t+.31;actuator=device;until=s.t+.001*duration
    device.playEffect('dual-rumble',{duration,strongMagnitude:strong,weakMagnitude:weak})?.catch(()=>{})
  }
  return {stop,update}
}
