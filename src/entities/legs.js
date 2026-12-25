import * as T from '../lib/three.js'
import {birds} from '../config/balance.js'
import {placement} from './landing.js'
import {talons} from './talons.js'
const {sin,cos,PI,max}=Math
const up=new T.Vector3(0,1,0)

// The feet live in the bird's heading frame. Plant one foot for half a
// gait cycle while the other lifts and swings past it.
export function legs(root,id){
  const color=new T.Color(),axis=new T.Vector3(),center=new T.Vector3(),scale=new T.Vector3()
  const rotation=new T.Quaternion(),matrix=new T.Matrix4()
  const thigh=[0xdedbd2,0xb49b79,0x654027][id],skin=[0xc77d62,0xc98827,0xb98231][id]
  const {toes,plant,folded}=talons(root,id)
  const foot=new T.InstancedMesh(new T.SphereGeometry(1,10,7),new T.MeshPhongMaterial({shininess:8}),26)
  foot.layers.set(2);foot.frustumCulled=false
  root.add(foot)
  let n
  function link(ax,ay,az,bx,by,bz,r,tint,r2=r){
    axis.set(bx-ax,by-ay,bz-az)
    scale.set(r,axis.length()*.5+r*.45,r2)
    rotation.setFromUnitVectors(up,axis.normalize())
    center.set((ax+bx)/2,(ay+by)/2,(az+bz)/2)
    foot.setMatrixAt(n,matrix.compose(center,rotation,scale))
    foot.setColorAt(n++,color.setHex(tint))
  }
  return (s,body)=>{
    const k=s.legs
    const tucked=k<=.025&&Math.cos(s.roll)<.34
    foot.visible=k>.025||tucked
    toes.visible=k>.025
    folded.visible=tucked
    if(!foot.visible)return
    n=0
    // Folded tarsi follow the breast through a roll. Once the legs
    // extend for landing, the ankles belong to the slope instead.
    if(tucked){
      foot.quaternion.copy(body.quaternion)
      foot.position.copy(body.position)
      foot.translateY(.055*((cos(s.roll)+1)/1.34)**2)
      folded.quaternion.copy(body.quaternion)
      folded.position.copy(foot.position)
    }else{
      foot.quaternion.identity()
      foot.position.set(0,0,0)
    }
    for(const side of [-1,1]){
      if(tucked){
        const x=.044*side
        link(x*.91,-.066,.119,x*.88,-.079,id===0?.153:.145,.008,skin)
        continue
      }
      const {x,z,lift}=placement(s,side)
      const upX=s.slope*sin(s.heading)+s.crossSlope*cos(s.heading)
      const upZ=s.slope*cos(s.heading)-s.crossSlope*sin(s.heading)
      const grade=x*upX+z*upZ
      const y=-birds[id].stance+.01+grade+lift
      const ankleY=-.059+k*(y+.059)
      const hipY=body.position.y-.055
      const jointZ=.079+(z-.022)*.38+.032*sin(s.impact*PI)
      const jointY=(hipY+ankleY)*.5
      const r=id===0?.008:.012
      link(x*.82+body.position.x,hipY,.014,x,jointY+.016,jointZ-.01,id===0?.025:.033,thigh)
      link(x,jointY+.033,jointZ-.023,x,jointY,jointZ,r,skin)
      link(x,jointY,jointZ,x,ankleY,z,r,id===0?0xb96e56:0xac742c)
      for(let j=1;j<=7;j++){
        const u=j/8,v=1-u
        link(x,jointY*v+ankleY*u,jointZ*v+z*u,x,jointY*v+ankleY*u+.001,jointZ*v+z*u+.001,r*(.96+.12*u),skin)
      }
      link(x,jointY+.006,jointZ,x,jointY-.008,jointZ,r*1.22,skin)
      plant(side,x,ankleY,z,upX,upZ,lift,k,s.perch?s.rest:0)
    }
    foot.count=n
    foot.instanceMatrix.needsUpdate=true
    foot.instanceColor.needsUpdate=true
  }
}

export function contact(scene){
  const pads=[new T.Vector3(),new T.Vector3()]
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{alpha:{value:0},pads:{value:pads}},
    vertexShader:`varying vec2 p;void main(){
      p=uv*2.-1.;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 p;uniform float alpha;uniform vec3 pads[2];
    void main(){
      float ao=.40*exp(-dot(p,p)*4.9);
      for(int i=0;i<2;i++){
        vec2 q=(p*vec2(.43,-.86)-pads[i].xy)*vec2(20.,13.);
        ao+=.52*exp(-dot(q,q))*pads[i].z;
      }
      gl_FragColor=vec4(.021,.025,.041,ao*alpha);
    }`})
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),mat)
  scene.add(shadow)
  return s=>{
    shadow.visible=!s.perch&&s.legs>.06&&s.y-s.groundY<1.2
    if(!shadow.visible)return
    const size=birds[s.bird].span
    shadow.scale.set(.43*size,1,.86*size)
    shadow.position.set(s.x,s.groundY+.003,s.z)
    shadow.rotation.set(-Math.atan(s.slope),-s.heading,Math.atan(s.crossSlope),'XZY')
    for(let i=0;i<2;i++){
      const {x,z,lift}=placement(s,2*i-1)
      pads[i].set(x,z-.022,max(0,1-lift*14)*s.rest)
    }
    mat.uniforms.alpha.value=s.legs*(1-max(0,s.y-s.groundY-.2))
  }
}
