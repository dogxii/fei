import {groundHeight,wild} from '../entities/countryside.js'
import {smooth} from '../entities/ridge.js'
import {birds,clamp,wrap} from '../config/balance.js'
import {bridgeOffset,roadHeight,riverCenter,halfSpan,streetY,deckY,seaY} from '../entities/bridge.js'
import {clearance,delta} from '../entities/flight.js'

const lookout={x:0,y:240,z:1006,heading:0}
const preview={x:-66,y:86,z:-413,heading:0}
const waterside={x:165,y:32,z:-1366,heading:0}
const views=[preview,lookout,waterside]
// Progress belongs to the current flight. Reversing the view mid-move
// retraces the path. The caller freezes it on pause and clears it on Home.
export function advanceView(phase,target,elapsed,reduce){
  return reduce?target:phase+clamp(target-phase,-elapsed*2,elapsed*2)
}

// Follow the asphalt when the player looks up under the tail. Keep the
// space below the bridge available to the same camera on a water pass.
function pavement(x,y,z){
  const water=Math.abs(wrap(z-riverCenter))<halfSpan
  if(bridgeOffset(x)<=11&&(!water||y>=deckY))return roadHeight(z)
  return water?seaY:streetY
}

export function cameraRig(cam,city){
  const offset=cam.position.clone()
  const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  let zoom=1,arc=0
  return (b,s,first,idle,t,dt)=>{
    const a=cam.aspect,portrait=a<1,here=idle?views[s.site]:s
    const close=portrait?Math.min(s.closeUp,.26+.74*s.rest):s.closeUp
    const yaw=idle?.078+.042*Math.sin(t*.27):s.headingCam+s.lookX
    const dive=clamp((s.speed-birds[s.bird].speed)/17,0,1)
    const phase=Number(first),fov=idle?43:60+9*phase
    // A brief separation along the existing rear axis. An uninterrupted
    // boost returns to the normal speed-based framing as the lens catches up.
    const swing=idle||reduce?.matches||s.mode!=='air'?0:s.chase*s.chaseRoom*
      (1-.46*s.camBlend)*(1-.66*phase)*(1-.75*close)*(portrait?.81:1)*
      (1-.96*s.rollLag)*(1-.6*Math.abs(s.bank))*(1-.58*s.assist)
    cam.fov=Math.max(fov,Math.atan((idle?.387:.507)/a)*360/Math.PI)+dive*(portrait?4:9)+swing*(portrait?1.78:2.62)
    cam.updateProjectionMatrix()
    if(idle){
      // Offset the lens to balance the nearer wing in the three-quarter view.
      cam.projectionMatrix.elements[8]=portrait?.216:.204
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    }
    const height=wild(s.z)?s.y-groundHeight(s.x,s.z):s.y
    const rush=.092*smooth((s.speed-15)/16)
    const horizon=rush+(.146-rush)*smooth((height-4)/30)
    const pitch=s.tilt*(s.tilt>0?.65:.89)
    const bank=Math.abs(s.bank),soft=smooth(s.camBlend)
    const turnDepth=.13*bank*(1-soft)+.072*s.camLoad*soft
    const turnTilt=.041*bank*(1-soft)+.023*s.camLoad*soft
    const lean=s.bank*(.088+.142*phase)*(1-soft)+s.camLean*(.066+.095*phase)*soft
    // Let the bird pull ahead along the same rear axis. The full length
    // still goes through the terrain, wall and first-person checks below.
    const lag=reduce?.matches?0:s.rollLag*(portrait?.174:.229)
    const distance=idle?Math.max(.82,1.59/Math.max(a,1.226)):
      Math.max(1.12,1.1/Math.max(a,.80))+turnDepth+.68*horizon+.09*dive+lag+.138*swing
    // Going on foot only shortens the boom. Keep the same rear axis,
    // elevation and lens from the final approach through the next takeoff.
    // On a steep downhill landing the terrain rises behind the tail.
    // Rotate the complete rear rig by the slope, independently of zoom.
    const home=(portrait?.545:.46)-horizon-pitch*.63
    let axis=clamp(home-s.lookY,-1.11,1.3)
    if(s.lookY>0&&!idle){
      let base=s.mode==='air'?seaY:s.groundY
      const maxReach=birds[s.bird].span*distance
      if(s.y>=streetY&&s.y<deckY+maxReach+.12&&!wild(s.z)){
        const x=s.x-Math.sin(yaw)*maxReach,z=s.z+Math.cos(yaw)*maxReach
        base=Math.max(base,pavement(s.x,s.y,s.z),pavement(x,s.y,z))
      }
      const safe=Math.asin(clamp((base+.108-s.y)/maxReach,-1,1))
      axis=Math.max(axis,Math.min(home,safe))
    }
    let grade=0
    if(!idle&&phase<1&&wild(s.z)&&height<9){
      const reach=birds[s.bird].span*distance
      const x=-Math.sin(yaw),z=Math.cos(yaw)
      for(let i=1;i<=7;i++){
        const d=i*reach/7
        const y=groundHeight(s.x+x*d,s.z+z*d)+.143
        grade=Math.max(grade,Math.atan2(y-s.y,d)-axis)
      }
      grade=Math.min(grade,1.28-axis)
    }
    const elev=idle?.214:grade+axis
    offset.set(-Math.sin(yaw)*Math.cos(elev),Math.sin(elev),Math.cos(yaw)*Math.cos(elev))
      .multiplyScalar(birds[s.bird].span*(distance+close*((portrait?.72:.788)-distance)))
    const limit=idle?1:clearance(s,city,offset)
    // Reach the wall without pushing the camera through the tail. A very
    // close wall behind the bird is clipped by the environment shader.
    const minimum=Math.min(1,birds[s.bird].span*(portrait?.72:.788)/offset.length())
    zoom=Math.max(minimum,Math.min(limit,zoom+dt*2.7))
    cam.position.set(here.x,here.y,here.z)
    if(phase<1){
      const approach=smooth(phase/.765)
      cam.position.addScaledVector(offset,zoom*(1-approach))
      // Travel above the shoulders and out past the beak before settling
      // into first person. A tall screen sees farther down during a dive.
      const crest=birds[s.bird].span*Math.sin(approach*Math.PI*.5)*(1-smooth((phase-.64)/.36))
      const lead=crest*approach*(.22+.26*Math.max(0,-s.tilt)+(portrait?.145:0))
      cam.position.y+=.52*crest
      cam.position.x+=Math.sin(yaw)*lead
      cam.position.z-=Math.cos(yaw)*lead
    }
    cam.position.y+=close*.126*phase
    const tilt=-.313-grade+horizon+pitch*.63-turnTilt+home-axis
    // Unwrap from the nearest angle on entry. A switch halfway through
    // a roll must not cause a second spin as the physics angle resets.
    const roll=s.roll||0
    arc=phase>0&&phase<1?arc+delta(roll,arc):0
    const eyeRoll=phase===1?roll:arc*phase
    cam.rotation.set(idle?-elev:tilt*(1-phase)+clamp(s.tilt-.086+s.lookY,-1.51,1.51)*phase,
      -yaw,idle?0:lean-eyeRoll,'YXZ')
    b.root.visible=phase<.73
    b.root.position.set(here.x,here.y,here.z)
    b.root.rotation.y=idle?-yaw+2.486+.082*Math.cos(t*.58):-s.heading
    b.pose(s,Number(idle),t)
    return here
  }
}
