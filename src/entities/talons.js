import * as T from '../lib/three.js'
import {clamp} from '../config/balance.js'

const {sin,cos,hypot,PI}=Math

// The stance origin is the centre of the contact pad. The toes follow the
// same three front grooves and short rear groove as the impressions in snow.
// Both feet share one mesh. Only the two ankle transforms change each frame.
export function talons(root,id){
  const gull=id===0
  const skin=new T.Color([0xe18b69,0xe3a133,0xd69846][id])
  const sole=new T.Color([0x95544b,0x975529,0x805034][id])
  const horn=new T.Color(gull?0x754839:0x241f22)
  const color=new T.Color()
  const pos=[],rgb=[],indices=[]
  function add(x,y,z,gain){
    pos.push(x,y,z)
    rgb.push(color.r*gain,color.g*gain,color.b*gain)
  }
  function rings(n,m,point){
    const base=pos.length/3
    for(let j=0;j<=n;j++)for(let i=0;i<m;i++){
      point(j/n,2*PI*i/m)
      if(j===0)continue
      const a=base+(j-1)*m+i,b=base+(j-1)*m+(i+1)%m
      indices.push(a,b,a+m,b,b+m,a+m)
    }
  }
  // Low pad, flared where the three digits branch off.
  rings(10,14,(u,a)=>{
    const r=sin(.002+(PI-.004)*u)
    color.copy(sole).lerp(skin,u)
    add(.018*r*cos(a),.004-.013*cos(u*PI),-.023*r*sin(a)-.004,.78+.22*u)
  })
  for(const toe of [-1,0,1,2]){
    const back=toe===2
    const dx=back?0:toe*.047,dz=back?(gull?.029:.052):toe===0?-.109:-.084
    const length=hypot(dx,dz),x=dx/length,z=dz/length
    const joint=length*(gull?.916:back?.704:.79)
    const thick=(gull?.0072:.0092)*(back&&gull?.71:1)
    const scales=back?5:toe===0?12:10
    // Flatten the underside, with broad joints and thin dorsal scales.
    rings(scales*3,10,(u,a)=>{
      const top=sin(a),edge=cos(a)
      const ridge=.5-.5*cos(u*scales*2*PI)
      const bump=Math.pow(cos(u*PI*(back?1:2)),6)
      const w=thick*(.95-.23*u+.22*bump)*(.95+.065*ridge)
      const h=(top<0?.0086:w*(1+.17*ridge))
      const d=joint*u
      color.copy(sole).lerp(skin,clamp(.53+top*.57,.0,1))
      add(x*d+z*edge*w,h*top+.0016*bump,z*d-x*edge*w,(.69+.29*ridge+.27*bump)*(.83+.17*top))
    })
    // A curved, pointed claw. Tilt the cross-sections along the arc so
    // the tip still has a sharp silhouette when filmed in profile.
    const span=length-joint,bow=gull?.0034:.0096
    rings(12,10,(u,a)=>{
      const d=joint-.004+(span+.004)*u
      const h=bow*sin((.22+.78*u)*PI)-.009*u*u
      const tilt=Math.atan2(bow*.78*PI*cos((.22+.78*u)*PI)-.018*u,span+.004)
      const w=thick*(.82-.68*u)*(1-.97*u**3)
      const t=d-sin(tilt)*w*sin(a)
      color.copy(horn).lerp(sole,.38*(1-u)**4)
      add(x*t+z*w*cos(a),h+cos(tilt)*w*sin(a),z*t-x*w*cos(a),.82+.48*u+.28*sin(a))
    })
  }
  if(gull){
    // A thin scalloped web between adjacent front toes.
    for(const side of [-1,1])for(let i=0;i<=10;i++){
      const t=i/10,k=pos.length/3
      color.copy(skin).lerp(sole,.19+.28*sin(PI*t))
      add(0,-.004,-.003,1)
      add(side*.039*t,-.005+.001*sin(PI*t),-.093+.021*t+.007*sin(PI*t),1)
      if(i)indices.push(k-2,k-1,k+1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const material=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:19,specular:0x1a1613})
  const toes=new T.InstancedMesh(geo,material,2)
  toes.instanceMatrix.setUsage(T.DynamicDrawUsage)
  toes.layers.set(2)
  toes.frustumCulled=false
  root.add(toes)
  const pose=new T.Matrix4()
  // Fold the very same digits back into the slipstream. The gull closes
  // its web into a narrow fan. The raptors curl their longer talons in.
  const curled=geo.clone()
  const point=curled.attributes.position,tone=curled.attributes.color
  for(let i=0;i<point.count;i++){
    const x=point.getX(i),y=point.getY(i),z=point.getZ(i)
    const u=clamp(-z/.109,0,1),curl=gull?.29:1.19
    const tip=curl*u*u
    const reach=(gull?.79:.57)*(-z)-tip*u*.014
    const lift=(gull?.014:.021)*u*u
    point.setXYZ(i,-x*(gull?.54:.48),.71*y*cos(tip)+lift,reach-.64*y*sin(tip))
    const shadow=.51+.26*u
    tone.setXYZ(i,tone.getX(i)*shadow,tone.getY(i)*shadow,tone.getZ(i)*shadow)
  }
  curled.computeVertexNormals()
  const folded=new T.InstancedMesh(curled,material,2)
  for(const side of [-1,1]){
    pose.makeRotationY(-.176*side)
    pose.setPosition(.039*side,-.079,gull?.153:.145)
    folded.setMatrixAt(side<0?0:1,pose)
  }
  folded.layers.set(2)
  folded.frustumCulled=false
  root.add(folded)
  function plant(side,x,y,z,upX,upZ,lift,extend,grip=0){
    // Toe-off flexes down only while the foot is in the air. On contact
    // the entire foot, including the tips, follows the local snow plane.
    const c=1-.63*(1-extend)-.18*grip,curl=2.8*lift+.4*(1-extend)+(gull?.28:.49)*grip
    const s=-side*.093*c
    pose.set(c,0,s,x,
      (c*upX-s*upZ)*extend,1,(c*upZ+s*upX)*extend+curl,y,
      -s,0,c,z,0,0,0,1)
    toes.setMatrixAt(side<0?0:1,pose)
    if(side>0)toes.instanceMatrix.needsUpdate=true
  }
  return {toes,plant,folded}
}
