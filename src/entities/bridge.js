import {block,clamp,wrap} from '../config/balance.js'

export const riverCenter=-550,halfSpan=150,streetY=.01,deckY=2,seaY=-9
export const rampRun=20
const grade=(deckY-streetY)/rampRun
export const bridgeOffset=x=>Math.abs(x-6*block*Math.round(x/(6*block)))
const axis=n=>Math.abs(n-block*Math.round(n/block))
export const streetOffset=(x,z)=>Math.min(axis(x),axis(z))
export function roadHeight(z){
  const beyond=Math.abs(wrap(z)-riverCenter)-halfSpan
  return deckY-grade*clamp(beyond,0,rampRun)
}

// A positive rotation about X raises the negative-Z edge. Offset the
// solid below its top face so both lips meet the crossings exactly.
export function ramp(side){
  const pitch=side*Math.atan(grade),height=2.06
  const z=riverCenter+side*(halfSpan+rampRun/2)-height*.5*Math.sin(pitch)
  const y=(deckY+streetY)/2-height*.5*Math.cos(pitch)
  return {y,z,pitch,height,length:Math.hypot(rampRun,deckY-streetY)}
}
