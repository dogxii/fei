import {streetView} from './streetView.js'
import {transit} from './transit.js'
import {cityLights} from './cityLights.js'
import {avenue} from './avenue.js'
import {observatory} from './observatory.js'
import * as T from '../lib/three.js'
import {traffic} from './traffic.js'
import {signal} from '../entities/traffic.js'
import {foliage} from './foliage.js'
import {wrap,count} from '../config/balance.js'
import {cityMaterial,treeMaterial} from './atmosphere.js'

function laneMap(){
  const c=document.createElement('canvas')
  c.width=c.height=1024
  const g=c.getContext('2d')
  g.scale(10.24,10.24)
  function rect(color,x,y,w,d){g.fillStyle=color;g.fillRect(x,y,w,d)}
  rect('#525259',0,0,100,100)
  rect('#b9b6a9',9,9,82,82)
  rect('#868580',9.32,9.32,81.36,81.36)
  rect('#acaaa1',9.46,9.46,81.08,81.08)
  rect('#83817d',13,13,74,74)
  for(let h=0;h<4;h++){
    rect('#d8b772',.16,14,.13,72)
    rect('#c1c3b9',8.51,11,.135,78)
    for(let i=0;i<11;i++)rect('#bcbcba',4.23,14+i*6.81,.15,3.62)
    for(let i=0;i<8;i++){
      rect('#dedcd5',.43+i,10.1,.535,2.9)
      rect('#dedcd5',.43+i,87,.535,2.9)
    }
    for(let i=0;i<5;i++){
      const y=17+i*16.5,x=10.9
      const shade=g.createRadialGradient(x,y,.4,x,y,5)
      shade.addColorStop(0,'rgba(22,26,22,.72)');shade.addColorStop(1,'rgba(39,39,38,0)')
      rect(shade,5,y-5,11,10)
    }
    g.translate(100,0);g.rotate(Math.PI/2)
  }
  const data=g.getImageData(0,0,1024,1024)
  let seed=12281
  for(let i=0;i<data.data.length;i+=4){
    seed=Math.imul(1664525,seed)+1013904223|0
    const k=((seed>>>24)/255-.5)*18
    for(let j=0;j<3;j++)data.data[i+j]+=k
  }
  g.putImageData(data,0,0)
  const map=new T.CanvasTexture(c)
  map.anisotropy=4
  return map
}
const mat=new T.Matrix4(),color=new T.Color(),q=new T.Quaternion(),rot=new T.Euler(),p=new T.Vector3(),scale=new T.Vector3()
function add(m,i,x,y,z,w,h,d,c,roll=0,pitch=0){
  q.setFromEuler(rot.set(pitch,0,roll))
  mat.compose(p.set(x,y,z),q,scale.set(w,h,d))
  m.setMatrixAt(i,mat)
  m.setColorAt(i,color.setHex(c,T.LinearSRGBColorSpace))
}
function batch(group,material,values,shadows){
  const geo=new T.BoxGeometry()
  geo.setAttribute('typeId',new T.InstancedBufferAttribute(Float32Array.from(values,v=>v[7]),1))
  const m=new T.InstancedMesh(geo,material,values.length)
  for(let i=0;i<values.length;i++){
    const [x,y,z,w,h,d,c,,roll,pitch]=values[i]
    add(m,i,x,y,z,w,h,d,c,roll,pitch)
  }
  if(shadows)m.layers.enable(1)
  group.add(m)
  m.computeBoundingSphere()
  return m
}
export function streets(scene,city,u,frustum){
  const lensGap={value:0},supportY={value:-100},phases={value:new T.Vector2()},view={...u,lensGap,phases,supportY}
  const lots=new T.DataTexture(city.lots,count*2,count*2)
  lots.wrapS=lots.wrapT=T.RepeatWrapping;lots.needsUpdate=true
  view.lots={value:lots}
  const spire=observatory(scene,view),travel=transit(scene,view)
  const walls=cityMaterial(view,laneMap()),leaves=treeMaterial(view),plane=new T.PlaneGeometry()
  const branches=avenue(view,leaves,plane,frustum)
  const drive=traffic(scene,view,city.drive,frustum),sway=foliage(scene,{...view,canopy:leaves.uniforms.leaves})
  const chunks=city.districts.filter(c=>c.main.length||c.trees.length).map(({cx,cz,main,detail,trees,boughs})=>{
    const group=new T.Group()
    scene.add(group)
    if(main.length)batch(group,walls,main,true)
    const near=detail.length?streetView(batch(group,walls,detail,false),frustum):null
    const grove=new T.InstancedMesh(plane,leaves,trees.length)
    trees.forEach(([x,z,h,base],i)=>grove.setMatrixAt(i,mat.makeScale(h,h,h).setPosition(x,base+h*.48,z)))
    grove.computeBoundingSphere();group.add(grove)
    return {cx,cz,group,near,grove,wood:branches(group,grove,boughs)}
  })
  const illuminate=cityLights(scene,city.districts,view)
  city.districts=null
  return (s,t,cam)=>{
    illuminate()
    phases.value.set(signal(t,true),signal(t,false))
    supportY.value=s.perch?s.groundY+.025:-100
    const distance=cam.position.distanceTo(s)
    lensGap.value=s.closeUp!==undefined&&distance>.2?distance*.91:0
    for(const {group,cx,cz,near,grove,wood} of chunks){
      const x=wrap(cx-s.x),z=wrap(cz-s.z)
      const r=Math.hypot(Math.max(0,Math.abs(x)-200),Math.max(0,Math.abs(z)-200))
      group.position.set(s.x+x,0,s.z+z)
      wood(r)
      group.visible=r<970;grove.visible=r<480
      if(near)near(r<240,group.position)
    }
    spire(s)
    travel(s,t)
    sway(s)
    drive(s,t,cam.position)
  }
}
