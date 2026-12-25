import * as T from '../lib/three.js'
import {vehicleGeometry,models} from '../entities/vehicles.js'
import {obscuresBird} from '../entities/contacts.js'
import {coachwork,contactMaterial} from './coachwork.js'

function pool(scene,geo,material,capacity){
  const batch=new T.InstancedMesh(geo,material,capacity)
  batch.frustumCulled=false
  batch.count=0
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(batch)
  return batch
}

export function traffic(scene,u,drive,frustum){
  const bodies=models.map((_,id)=>{
    const material=coachwork(id,u)
    return [32,112,640].map((capacity,level)=>{
      const geo=vehicleGeometry(id,level)
      const vehicle=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3)
      geo.setAttribute('vehicle',vehicle.setUsage(T.DynamicDrawUsage))
      const batch=pool(scene,geo,material,capacity)
      batch.setColorAt(0,new T.Color())
      batch.instanceColor.setUsage(T.DynamicDrawUsage)
      return batch
    })
  })
  const ground=pool(scene,new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),contactMaterial(u),256)
  const batches=[...bodies.flat(),ground]
  const sphere=new T.Sphere(new T.Vector3(),4.6)
  const mat=new T.Matrix4(),angle=new T.Euler(),color=new T.Color(),scale=new T.Vector3()
  let eye,bird
  function draw(car,x,y,z,yaw,pitch,travel,d2){
    sphere.center.set(x,y+.83,z)
    if(!frustum.intersectsSphere(sphere))return
    const {id}=car,m=models[id],level=d2<32**2?0:d2<101**2?1:2
    const batch=bodies[id][level],slot=batch.count++
    mat.makeRotationFromEuler(angle.set(pitch,yaw,0,'YXZ')).setPosition(x,y,z)
    batch.setMatrixAt(slot,mat)
    batch.setColorAt(slot,color.setHex(car.color,T.LinearSRGBColorSpace))
    const cut=d2<49&&u.lensGap.value>0&&obscuresBird(id,x,y,z,yaw,pitch,eye,bird)
    batch.geometry.attributes.vehicle.setXYZ(slot,(travel/m.tire)%(Math.PI*2),car.plate,cut?u.lensGap.value:0)
    if(d2<167**2){
      mat.scale(scale.set(m.width,1,m.length))
      ground.setMatrixAt(ground.count++,mat)
    }
  }
  function update(attribute,n){
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0,n*attribute.itemSize)
    attribute.needsUpdate=true
  }
  return (s,t,position)=>{
    eye=position;bird=s
    for(const batch of batches)batch.count=0
    drive(s,t,draw)
    for(const batch of batches){
      batch.visible=batch.count>0
      if(!batch.count)continue
      update(batch.instanceMatrix,batch.count)
      if(batch!==ground){
        update(batch.instanceColor,batch.count)
        update(batch.geometry.attributes.vehicle,batch.count)
      }
    }
  }
}
