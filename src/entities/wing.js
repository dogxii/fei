import {clamp} from '../config/balance.js'
import {smooth} from './ridge.js'
const {sin,cos,max}=Math

// Both the skinned model and surface probes use this armature,
// relative to the breast and in units of one half-span.
export function armature(bone,body,sign){
  const shoulder=bone(body,sign*.059,.036,-.074)
  const elbow=bone(shoulder,sign*.178,.003,.085)
  const wrist=bone(elbow,sign*.208,.01,-.118)
  const hand=bone(wrist,sign*.202,0,.051)
  const tip=bone(hand,sign*.182,0,.074)
  return {shoulder,elbow,wrist,hand,tip,sign}
}

export function posture(body,s,preview,t){
  const id=s.bird,f=s.flap,ph=s.phase
  const roll=s.roll||0
  const inverted=(1-cos(roll))*.5
  // The initial lift leads the power stroke. Recover with the opposite
  // wing as the upper surface takes the load again. The three envelopes
  // meet at zero across the seam of a continuous roll.
  const u=Math.abs(roll)/(2*Math.PI),dir=Math.sign(roll)
  const gather=smooth(u/.093)*smooth((.24-u)/.147)*(1-.8*f)*(s.rollTime<.5?1:.48)
  const drive=s.rollDrive
  const recover=smooth((u-.562)/.243)*smooth((1-u)/.167)
  const twist=dir*(.87*gather-.61*drive-.72*recover)
  const free=preview?0:max(s.wingRoom,.74*s.ambience.skim)*(1-s.rest)*(1-inverted)
  // The gaze follows the intended line. The breast settles into the bank
  // ahead of the long flight feathers, which still carry the old load.
  const lean=preview?-.224+.123*sin(t*.73):s.bank+.42*free*(s.trail-s.bank)
  const change=clamp(s.gaze-s.trail,-1,1)*free
  const load=lean*free
  const pull=clamp((s.pitch-s.tilt)*4.3,-1,1)*free
  const stream=s.rush*free*(1-.81*f)*(1-.51*Math.abs(lean))
  const sweep=max(0,-s.pitch,s.assist*.53,s.brace*.52,.36*stream*(1-.86*drive))
  // In a stoop the falcon draws the elbow back and brings the wrist
  // forward beside the neck. The hand then folds down the flank.
  const steep=clamp((-s.pitch-.23)/.655,0,1)
  const tuck=id===1?steep*steep*(3-2*steep)*(1-.74*f):0
  const lift=f*sin(ph),power=f*cos(ph)
  const wake=preview?0:(.54*s.ambience.treeLevel+.31*s.ambience.skim+.4*s.brace)*clamp(s.speed/19,0,1)
  const turbulence=sin(t*2.51)+.51*sin(t*4.21)+wake*(.74*sin(t*10.31)+sin(t*6.67))
  const flex=free*(1-tuck)*(1-.82*f)
  // A supported glide changes camber without adding a powered beat.
  // Release the extra flex near the surface, mid-roll or in a tight bank.
  const pass=s.ambience.passage
  const room=flex*s.wingRoom*(1-s.rollLag)*(1-s.assist)*(1-.65*Math.abs(lean))
  const arch=pass.load*room,outer=pass.tips*room
  const wind=flex*s.ambience.gust
  const crosswind=wind*cos(s.heading-.378)
  const trim=flex*(.044*sin(t*2.66+id)+.029*sin(t*4.14+.45*id))+.138*s.cushion+.159*s.swoop
    +wind*(.034*sin(t*3.17)+.021*sin(t*6.08))
  body.rotation.set(.087+s.pitch*(.78+.19*tuck)-.058*tuck-.061*lift+.008*turbulence+.153*inverted+.062*pull+.035*load*load-.044*stream
    +.074*gather-.129*drive+.095*recover+s.hover*(.33+.037*power)+.039*arch,
    -lean*.082-.058*change-.068*twist,-lean*.965-roll+.021*crosswind*sin(t*3.75),'YXZ')
  body.position.y=-.038*lift+.006*turbulence+.016*trim-.018*load*load+.013*wind*sin(t*3.17-.47)
    -.041*gather+.042*drive-.074*inverted+.032*recover+s.hover*(.026*sin(t*3.1)-.033*lift)+.056*(arch-outer)
  body.position.x=.015*change+dir*(.064*drive-.061*recover)
  return {id,f,lean,ph,sweep,tuck,lift,power,wake,t,roll,inverted,change,load,pull,flex,trim,crosswind,stream,
    gather,drive,recover,twist,arch,outer,brush:s.brush}
}

// Match the rump to the articulated body, including the slope at rest.
// Rendering and the one-off release probe use the very same transform.
export function settleBody(body,s,motion){
  const {rest,pace,stride}=s,{id,t}=motion
  const age=s.t-s.ambience.droppings.start
  const ease=x=>{const u=clamp(x,0,1);return u*u*(3-2*u)}
  const lift=age>0&&age<.48?ease(age/.133)*(1-ease((age-.16)/.32)):0
  const rear=rest?Math.atan(s.slope*cos(s.heading)-s.crossSlope*sin(s.heading)):0
  const bob=pace*sin(2*stride)
  if(rest>0){
    body.position.x+=rest*(.011*pace*sin(stride)+.013*s.turning)
    const side=Math.atan(s.slope*sin(s.heading)+s.crossSlope*cos(s.heading))
    const soften=sin(Math.PI*s.impact)
    const pitch=(id===0?.451:.506)-.052*pace+.022*bob-.105*soften-rear*(rear>0?.62:.27)
    body.rotation.x+=(pitch-body.rotation.x-.134*lift)*rest
    body.rotation.z*=1-rest
    body.rotation.z+=(.046*pace*sin(stride)+.48*side-.07*s.turning)*rest
    const height=.004*sin(3.2*t)-.048*soften+.013*bob+.064*Math.abs(rear)
    body.position.y+=(height-body.position.y-.015*lift)*rest
    const r=s.shake*rest,lean=s.preen*rest
    body.rotation.z+=.091*lean+.119*r*sin(s.t*37)
    body.rotation.x+=.078*Math.abs(lean)-.046*r
    body.position.y-=.016*Math.abs(lean)+.013*r*cos(s.t*37)
  }
  motion.rear=rear;motion.bob=bob;motion.tailLift=lift
}

export function wingStroke({shoulder,elbow,wrist,hand,tip,sign},motion,raiseTip=0){
  const {id,f,lean,ph,sweep,tuck,lift,power,wake,t,roll,inverted,load,change,pull,trim,flex}=motion
  const inside=sign*lean
  const recovery=f*max(0,cos(ph+.78))**2
  const gust=wake*(.069*sin(t*8.14+sign*1.4)+.021*sin(t*15.01+sign))
    +motion.crosswind*(.036*sin(t*3.75+sign*1.28)+.018*sin(t*6.52+sign))
  const raise=gust+(id===1?.073:.114)+.027*sin(t*2.84+sign*.84)-.084*inside
  // Shorten the inside wing, extend the outside one. Differential
  // twist changes sides first when reversing. Unloading fans both tips.
  const curve=sign*load,shift=sign*change
  const bend=(max(0,curve)+.52*max(0,shift)+.66*max(0,sign*motion.brush))*(1-.65*tuck)
  const reach=max(0,-curve)
  const arc=1-.27*bend+.09*reach
  const draft=trim+.026*flex*sin(t*3.31+sign*1.42)
  const flare=max(0,pull)
  // Humerus leads the power stroke. On recovery the wrist folds, and
  // the primaries twist open and lag behind the forearm.
  shoulder.rotation.set(.065+.128*power-.066*shift+.054*pull,
    -sign*(.092*sweep+.068*recovery+.454*tuck+.19*bend-.069*reach),
    sign*(raise+.636*arc*lift+raiseTip+draft+.084*curve-.095*shift+.148*flare))
  elbow.rotation.set(.045*power,sign*(.18*recovery+.12*sweep+.868*tuck+.268*bend),
    sign*(.107*f*sin(ph-.49)+.061+.063*tuck+.061*bend))
  wrist.rotation.set(.148*f*cos(ph-.52)-.136*shift-.09*curve+.085*pull,
    -sign*((id===1?.147+sweep*.76+.63*tuck:sweep*.67)+.478*recovery+.03*inside+.41*bend-.094*reach-.144*flare),
    sign*(-.19+.15*tuck+.427*f*sin(ph-1.09)*arc-.042*inside+.038*sin(t*2.04+sign)
      -.163*bend+.13*shift+.083*flare+.041*flex*sin(t*3.1+sign*.76)))
  hand.rotation.set(.09*power-.15*shift,-sign*(.21*sweep+.104*recovery+.102*bend-.112*flare),
    sign*(-.057+.063*tuck+.153*f*sin(ph-1.56)+.114*shift+.069*curve-.082*pull))
  tip.rotation.z=sign*(.89*gust+.065+.045*sin(t*5.1+sign)+.15*f*sin(ph-1.95)+.109*shift+.065*flare)
  const {arch,outer}=motion
  if(Math.abs(arch)+Math.abs(outer)>.00001){
    const climb=max(0,arch),fold=max(0,-arch)
    shoulder.rotation.z+=sign*(.17*climb-.061*fold)
    shoulder.rotation.y-=sign*(.104*fold-.041*climb)
    elbow.rotation.y+=sign*.29*fold
    wrist.rotation.y+=sign*(.155*outer-.19*fold)
    wrist.rotation.z+=sign*(.112*outer-.136*arch)
    hand.rotation.x+=.096*(outer-arch)
    hand.rotation.y+=sign*.092*outer
  }
  if(roll){
    // Fold the inside wrist first. The opposite wing stays long enough
    // to turn the breast, then the load trades sides to arrest the spin.
    const {gather,drive,recover,twist}=motion
    const side=sign*sin(roll),fold=(.63+.334*side)*side*side+.152*inverted
    const stroke=.39*gather-.315*drive+.149*recover
    shoulder.rotation.z+=sign*(stroke+.112*inverted)-.127*twist
    shoulder.rotation.x+=.087*drive-.11*side-.072*recover
    shoulder.rotation.y-=sign*(.215*fold+.073*drive)
    elbow.rotation.y+=sign*(.476*fold+.101*drive)
    elbow.rotation.z+=sign*(.116*gather-.078*drive+.075*fold)
    wrist.rotation.y-=sign*(.71*fold+.063*drive)
    wrist.rotation.z+=sign*(.142*gather+.269*drive-.146*recover-.125*side)
    wrist.rotation.x-=.193*side+.116*drive
    hand.rotation.y-=sign*.074*fold
    hand.rotation.x+=.141*side-.124*inverted+.093*recover
    hand.rotation.z+=sign*(.141*drive-.169*recover-.068*gather)
    tip.rotation.z+=sign*(.14*drive-.128*recover)
  }
}
