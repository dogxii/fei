import {posture,settleBody,wingStroke} from './wing.js'
import {legs} from './legs.js'
import {birdShape} from './birdShape.js'
import {birds,clamp,rand} from '../config/balance.js'
import {species} from './plumage.js'
const {sin,cos,abs,max,min}=Math
const lerp=(a,b,t)=>a+(b-a)*t
const sat=v=>clamp(v,0,1)
function smooth(a,b,v){
  const u=sat((v-a)/(b-a))
  return u*u*(3-2*u)
}

function flexPrimaries(wing,motion,s,t,wet){
  const {sign,pins}=wing
  const {id,flex,crosswind,ph,f,lean,tuck,roll}=motion
  // Keep the actual water and snow probe in charge of tip position.
  const near=max(s.ambience.skim,s.ambience.wake.wet?1:0,sign<0?s.leftTip:s.rightTip)
  const open=(1-s.rest)*(1-sat(near*3))*(1-.83*tuck)*(1-.52*abs(sin(roll)))*(1-.28*wet)
  const load=(.029+.093*abs(lean)+.063*f)*(id===2?1.4:id===1?.69:1)
  for(let i=0;i<pins.length;i++){
    const v=(i+.5)/pins.length-.5
    const lag=sin(ph-1.67-v*.94)
    const flutter=(.009+.014*flex+.025*abs(crosswind))*sin(t*(4.38+.31*i)+i*1.94+sign)
      +.019*motion.stream*sin(t*19.4-.8*i+sign*.54)
    const twist=.12*lag*f+.084*sign*lean+.053*crosswind
    pins[i].rotation.set(open*(twist*(.62-v)+flutter),
      -sign*open*(load*v+.38*flutter),sign*open*(flutter+.113*f*v*lag+.068*v*sign*lean))
  }
}

// Distant gulls share the same contour at lower resolution.
export function gullGeometry(){
  return birdShape(0,5).g.geometry()
}

export function bird(scene,id,map,coat){
  const d=species[id]
  const {g,body,head,fan:{tail,vanes},wings}=birdShape(id)
  const lid={value:0},root=g.build(map,d.eye,lid)
  const feet=legs(root,id)
  scene.add(root)
  root.scale.setScalar(birds[id].span/2)
  return {root,pose(s,preview,t){
    const motion=posture(body,s,preview,t)
    const {f,lean,ph,sweep,tuck,lift,wake,load,change,pull,trim,gather,drive,recover,twist}=motion
    const wet=coat?.x??s.ambience.coat.water
    const snow=coat?.y??s.ambience.coat.powder
    const shower=coat?.w??wet
    if(preview)body.rotation.x=-.185+.041*sin(t*.79)
    const cycle=(t+id*.32)%(10.9+id*.67)
    lid.value=1-smooth(.016,.114,min(abs(cycle-2.84),abs(cycle-9.11)))
    lid.value=max(lid.value,shower*(1-smooth(.018,.106,abs(cycle-5.34))))
    head.rotation.set(-s.pitch*(.54-.31*tuck)+.055*lift+.02*cos(t*2.5)-.081*pull-.063*gather+.081*drive-.064*recover-.292*s.hover,
      -lean*.52-.256*change-.12*load+.082*sin(t*1.52)-preview*.32-.159*twist,lean*.78+.29*sin(motion.roll)-.094*twist,'YXZ')
    if(preview)head.rotation.x+=.134
    const rest=s.rest,pace=s.pace,stride=s.stride
    root.morphTargetInfluences[0]=rest
    // Wet barbs press flat. At rest and in snow the tips of the mantle
    // and breast stand proud. The neck retracts into a headwind.
    const breeze=.061*sin(3.17*t+id)+.037*sin(5.46*t)
    root.morphTargetInfluences[1]=clamp(.117+.71*snow-.29*wet+.19*rest+breeze*(.46+snow+rest),-.22,.94)
    const care=s.preen*rest,reach=abs(care),shake=s.shake*rest
    const nibble=.5+.5*cos(s.t*11.87+.62*sin(s.t*6))
    root.morphTargetInfluences[1]+=shake*(.44+.14*cos(s.t*37))+.21*reach
    settleBody(body,s,motion)
    const {rear,bob,tailLift}=motion
    if(rest>0){
      head.rotation.x=lerp(head.rotation.x,-body.rotation.x+.066+.035*sin(2.1*t)-.06*bob,rest)
      // Short glances separated by still holds. Nearby moving traffic
      // draws the gaze, without moving the player's heading or the camera.
      const period=t*.61+id*8.75,k=Math.floor(period)
      const scan=lerp(rand(k+3),rand(k+4),smooth(.08,.284,period-k))*1.52-.76
      const look=scan*(1-.68*pace)*(1-abs(s.watch))+.92*s.watch-.48*s.turning
      const pivot=abs(s.turning)
      head.rotation.y=lerp(head.rotation.y,clamp(look*(1-.86*pivot)-.77*s.turning,-1.06,1.06),rest)
      head.rotation.z*=1-rest
    }
    const brace=.74*shower+.54*snow+.69*motion.stream+.48*drive
    head.position.z=d.neck+rest*(.026+.031*pace*cos(stride*2))-.016*abs(change)+.022*brace
    head.position.y=.029+rest*(.055+.006*pace*sin(stride*2))+.019*abs(change)-.012*brace
    head.rotation.x+=.118*tailLift*rest-.064*brace
    // A quick glance at a close companion. Never turn the camera, and
    // leave head control to the player in a bank or while looking around.
    const flock=s.ambience.flock,age=s.t-flock.glance
    if(!preview&&flock.glance>=0&&age<.84&&s.mode==='air'&&!s.rollDir){
      const notice=smooth(.034,.23,age)*(1-smooth(.41,.84,age))
      const free=1-sat(abs(s.gaze)+abs(lean)+abs(s.lookX)+abs(s.lookY)+s.assist)
      head.rotation.y-=.68*notice*free*clamp(flock.side*1.67,-1,1)
      head.rotation.x+=.087*notice*free
    }
    if(s.lookX||s.lookY){
      const turn=clamp(abs(s.lookX)+abs(s.lookY),0,1)
      head.rotation.y=head.rotation.y*(1-.9*turn)-clamp(.74*s.lookX,-1.2,1.2)
      head.rotation.x+=.51*s.lookY
    }
    if(reach||shake){
      // Turn over one shoulder before drawing the bill through the coverts.
      head.rotation.y=head.rotation.y*(1-reach)+care*(2.673+.133*nibble)+.23*shake*sin(s.t*37+1.05)
      head.rotation.x=lerp(head.rotation.x,-.072-.221*nibble,reach)
      head.rotation.z+=.273*care+.096*shake*cos(s.t*37+.43)
      head.position.z+=.021*reach
      head.position.y+=.048*reach*(1-.42*nibble)
      head.position.x=-.022*care
      lid.value=max(lid.value,.74*reach*nibble,.85*shake)
    }else head.position.x=0
    const spread=.184*abs(lean)+.146*max(0,s.pitch)-.143*sweep-.048*tuck+.227*motion.inverted
      +.122*abs(change)+.135*max(0,pull)+.082*f*(.5-.5*cos(ph-.54))+.23*trim+.149*s.swoop-.067*motion.stream
      +.203*gather-.229*drive+.238*recover+.187*s.hover+.106*motion.outer
    tail.rotation.set(.049+.019*wake*sin(t*11.69)+s.pitch*(.26-.133*tuck)+.085*f*cos(ph-.68)-.21*pull+.29*trim
      +.126*gather-.087*drive+.124*recover,
      lean*.185+.245*change+.068*load+.062*motion.crosswind*sin(t*3.75-.65)+.214*twist,
      -lean*.29-.263*change+.218*sin(motion.roll))
    for(const {quill,lane} of vanes){
      const response=(1-rest)*abs(lane)
      const yaw=Math.sign(lane)*smooth(.04,.85,abs(lane))*.16*spread
      const twist=.021*change+.014*lean+.009*motion.crosswind
      const ripple=.006*sin(4.3*t-4*lane)+.008*f*cos(ph-.81-lane*.45)
      quill.rotation.set(response*(lane*twist+ripple),yaw,.112*lane*spread+.27*twist*response)
    }
    tail.rotation.x=lerp(tail.rotation.x-.222*motion.inverted,-body.rotation.x-(id===0?.39:.445)-.48*max(0,rear)-.068*pace+.026*sin(t*2.7)-.033*pace*sin(2*stride),rest)
    tail.rotation.y+=rest*(.073*pace*sin(stride)+.239*s.turning)
    tail.scale.x=lerp(1+spread*1.86+.07*lift,id===2?.48:.55,rest)
    tail.rotation.x-=tailLift*(.275+.31*rest)
    tail.scale.x*=1-.18*tailLift+.27*shake
    tail.rotation.y+=.106*care+.137*shake*sin(s.t*37-1.36)
    tail.rotation.x+=.082*reach+.049*shake*cos(s.t*37-.62)
    feet(s,body)
    for(const wing of wings){
      const {shoulder,elbow,wrist,hand,tip,sign}=wing
      wingStroke(wing,motion,sign<0?s.leftTip:s.rightTip)
      flexPrimaries(wing,motion,s,t,wet)
      if(rest>0){
        const remain=1-rest
        for(const joint of [shoulder,elbow,wrist,hand,tip]){
          joint.rotation.set(joint.rotation.x*remain,joint.rotation.y*remain,joint.rotation.z*remain)
        }
        shoulder.rotation.z+=sign*(.143*shake*(1+.48*cos(s.t*37-.72))+.106*max(0,-sign*care))
      }
    }
  }}
}
