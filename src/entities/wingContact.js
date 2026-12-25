import {groundHeight} from './countryside.js'
import {Object3D,Vector3} from '../lib/three.js'
import {birds,clamp} from '../config/balance.js'
import {armature,posture,wingStroke} from './wing.js'
import {species} from './plumage.js'
import {seaY} from './bridge.js'
import {wave,advanceWake,skim} from './waterline.js'

// A bare copy of the armature, with no mesh, for the 90 Hz contact step.
// Only its matrices are scratch space. Each flight owns the deflection,
// trail, timing and audio state so a restart can't inherit a prior wake.
function joint(parent,x,y,z){
  const bone=new Object3D()
  parent.add(bone)
  bone.position.set(x,y,z)
  return bone
}
const root=new Object3D(),chest=joint(root,0,0,0)
const probes=[-1,1].map(sign=>armature(joint,chest,sign))
const point=new Vector3()
const quills=species.map((d,id)=>{
  const [, ,pivot,ratio]=d.wing
  const middle=(d.front.at(-1)+d.rear.at(-1))*.5
  // Mid-chord of the outermost primary, relative to the last joint.
  return {y:[-.052,-.048,.062][id],z:(middle-pivot)*ratio+d.sweep-.018}
})

function align(s,t){
  root.position.set(s.x,s.y,s.z)
  root.rotation.y=-s.heading
  root.scale.setScalar(birds[s.bird].span*.5)
  return posture(chest,s,0,t)
}

// The hand releases loose water or powder on a power stroke. Sample the
// same armature as the contact test, including any shoulder correction.
export function outerWings(s,t,visit){
  const pose=align(s,t)
  for(const wing of probes){
    const {sign,tip}=wing
    wingStroke(wing,pose,sign<0?s.leftTip:s.rightTip)
    tip.updateWorldMatrix(true,false)
    visit(sign,tip.matrixWorld,quills[s.bird])
  }
}

export function wingContact(s,t,hill){
  const w=s.ambience.wake
  if(hill&&s.mode==='flare'){
    // The first braking stroke overlaps the final bank. Ease the
    // primaries back with the elbow as the wing starts to fold.
    s.leftTip*=.91;s.rightTip*=.91
  }else s.leftTip=s.rightTip=0
  advanceWake(w,s.t,t)
  const scale=birds[s.bird].span*.5
  if((!hill&&s.y>seaY+scale*1.32)||s.mode!=='air')return
  const pose=align(s,t)
  const quill=quills[s.bird]
  for(const wing of probes){
    const {tip,shoulder,sign}=wing
    wingStroke(wing,pose)
    let lift=0,depth=0
    // In a tight uphill bank the first shoulder rotation moves the
    // primary uphill as well as up. Recheck the new patch of slope.
    const attempts=hill?7:3
    for(let i=0;i<=attempts;i++){
      tip.updateWorldMatrix(true,false)
      point.set(sign*.17,quill.y,quill.z).applyMatrix4(tip.matrixWorld)
      const gap=(hill?groundHeight(point.x,point.z)+.096:wave(point.x,point.z,t))-point.y
      if(i===0)depth=gap
      if(gap<.009||i===attempts||lift>=1.59)break
      // This correction moves the shoulder independently of the camera.
      const a=clamp((gap-.005)/(.91*scale),0,Math.min(.53,1.59-lift))
      lift+=a
      shoulder.rotation.z+=sign*a
    }
    if(sign<0)s.leftTip=lift
    else s.rightTip=lift
    if(hill||depth<-.006||s.speed<6)continue
    skim(s,point,sign,depth/scale)
  }
}
