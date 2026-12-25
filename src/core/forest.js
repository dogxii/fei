import * as T from '../lib/three.js'
import {wrap,extent,rand} from '../config/balance.js'
import {edge,depth} from '../entities/ridge.js'
import {common,shadow} from './atmosphere.js'

// The boughs radiate from solid tapering trunks. Their tips bend down,
// twist around the tree and spread out horizontally on the lower tiers.
function evergreen(){
  const p=[],uv=[],faces=[],seed=[]
  const levels=4,arms=5
  let count=0
  for(let i=0;i<arms;i++){
    const direction=2*Math.PI*i/arms
    for(let j=0;j<=levels;j++)for(let k=0;k<=2;k++){
      const u=k/2,v=j/levels
      const a=direction+.21*Math.sin(8.2*v+i)+.21*u
      const radius=.249*u*(.96+.07*Math.cos(34*i))
      p.push(Math.sin(a)*radius,v-.019-.106*u*(1-.62*v)+.034*Math.cos(i*13)*u,Math.cos(a)*radius)
      uv.push(.5+u*.491*(i%2?1:-1),v)
      seed.push(i)
      if(j&&k){
        const left=count-3
        faces.push(left-1,left,count-1,count-1,left,count)
      }
      count++
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('branch',new T.Float32BufferAttribute(seed,1))
  geo.setIndex(faces)
  return geo
}
// Close boughs use paired upper and side profiles. Their stem, sag,
// sweep and pitch share a branch axis, even looking straight down.
function boughs(){
  const p=[],st=[],wind=[],indices=[]
  for(let i=0;i<111;i++){
    const k=i*61
    const a=i*2.399963+rand(k)*.43
    const h=.127+.845*(i+rand(k+7)*1.8)/112
    const length=(1.07-h)*(.17+.15*rand(k+1))
    const dip=.26+.19*rand(k+2)-h*.36
    const twist=(rand(k+6)-.5)*.74
    const lean=.61+rand(k+4)*.4
    for(let side=0;side<2;side++){
      const base=p.length/3,variant=rand(k+5+side)>.5?.5:0
      for(let j=0;j<=3;j++)for(let l=0;l<=2;l++){
        const u=j/3,v=l===0?0:l===1?(side?.7:.5):1
        const reach=u*length,width=(v-(side?.7:.5))*length*lean
        const phi=a+twist*u
        const up=h+reach*(.157*(1-u)-dip)+(side?width:.094*width-.247*Math.abs(width))
        const across=side?.146*width:width
        p.push(Math.sin(phi)*reach+Math.cos(phi)*across,up,Math.cos(phi)*reach-Math.sin(phi)*across)
        st.push(variant+.008+.488*u,(side?0:.5)+.016+.447*v)
        wind.push(u,i)
        if(l*j>0){
          const x=base+j*3+l
          indices.push(x-4,x-3,x,x-4,x,x-1)
        }
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(st,2))
  geo.setAttribute('flex',new T.Float32BufferAttribute(wind,2))
  geo.setIndex(indices)
  return geo
}
const branchVertex=`attribute vec2 flex;
  varying vec2 st;varying vec3 pos;varying float tone,branchY;
  uniform float clock;
  void main(){
    vec3 delta=instanceMatrix[3].xyz-cameraPosition;
    float weight=1.-smoothstep(11.,30.,length(delta.xz));
    vec3 p=position;
    p.xz*=.28+.72*weight;
    p.y+=.012*flex.x*sin(clock*2.31+instanceMatrix[3].x+flex.y*.26);
    pos=(instanceMatrix*vec4(p,1.)).xyz;
    tone=.79+.105*flex.x+.09*sin(flex.y);
    st=uv;branchY=p.y;
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }`
const vertex=`
attribute float family,branch;
uniform float clock;
varying vec2 st;
varying vec3 pos;
varying float tone,branchY;
void main(){
  vec3 b=position;
  vec3 anchor=(modelMatrix*instanceMatrix[3]).xyz;
  float wind=sin(clock*1.67+anchor.z*.33+anchor.x*.14)+.42*sin(clock*3.45+branch*5.13);
  float shrink=smoothstep(10.,34.,length(anchor.xz-cameraPosition.xz));
  b.xz*=.55+.45*shrink;
  b.x+=.005*max(.0,b.y)*wind;
  pos=(modelMatrix*instanceMatrix*vec4(b,1.)).xyz;
  st=vec2((family+uv.x)/3.,uv.y);
  tone=.955+.098*sin(anchor.x+anchor.z)+.047*cos(branch*4.35);
  branchY=b.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`
const cutout=`varying vec2 st;uniform sampler2D firs;
void main(){if(texture2D(firs,st).a<.47)discard;gl_FragColor=vec4(0.);}`
const canopy=common+shadow+`
varying vec2 st;varying vec3 pos;varying float tone,branchY;
uniform sampler2D firs;
uniform float lens;
void main(){
  vec4 leaf=texture2D(firs,st);
  float d=length(pos-cameraPosition);
  if(leaf.a<.46||d<lens+.24)discard;
  // A branch beside the lens should pass at the edge of the frame.
  // Clear the narrow sight line along the flight path. Break each
  // profile up along the needle clusters, never remove the trunk.
  float depth=1./gl_FragCoord.w-lens;
  if(depth<3.64){
    vec2 lateral=(viewMatrix*vec4(pos,1.)).xy;
    float centre=1.-smoothstep(.12,1.15,length(lateral));
    float tuft=noise(st*97.)+.34*noise(st*211.);
    if(depth<.51+.61*tuft+centre*(.74+1.09*tuft))discard;
  }
  vec3 ray=(pos-cameraPosition)/d;
  float key=lit(pos+sun*1.23);
  float rise=smoothstep(.06,.92,branchY);
  float frost=smoothstep(.26,.74,leaf.g)*smoothstep(9.,43.,pos.y);
  vec3 c=mix(leaf.rgb*vec3(.56,.85,.79)+vec3(.025,.078,.058),leaf.rgb,frost);
  c*=tone*(vec3(.544,.663,.796)+vec3(.47,.326,.178)*key)*(.85+.22*rise);
  c+=.108*pow(max(0.,dot(ray,sun)),17.)*vec3(1.,.84,.63)*(key+.11);
  gl_FragColor=vec4(haze(c,pos),1.);
}`
const bark=common+shadow+`varying vec3 pos,N;
void main(){
  vec2 p=vec2(pos.x+pos.z,pos.y*.13);
  vec3 wood=mix(vec3(.164,.137,.105),vec3(.336,.241,.162),noise(p*51.));
  wood*=.84+.26*noise(p*141.);
  float key=lit(pos+sun)*max(dot(normalize(N),sun),.0);
  gl_FragColor=vec4(haze(wood*(vec3(.62,.698,.848)+key*vec3(.78,.58,.385)),pos),1.);
}`

export function forest(scene,city,u,map,tips,frustum){
  const lens={value:0},uniforms={...u,firs:{value:map},lens}
  const leaves=new T.ShaderMaterial({side:T.DoubleSide,uniforms,vertexShader:vertex,fragmentShader:canopy})
  // The large depth map is cached as we fly. Project the resting boughs
  // so that refreshing it doesn't jump through several seconds of wind.
  const silhouettes=new T.ShaderMaterial({side:T.DoubleSide,colorWrite:false,
    uniforms:{...uniforms,clock:{value:0}},vertexShader:vertex,fragmentShader:cutout})
  const wood=new T.ShaderMaterial({uniforms:u,vertexShader:`varying vec3 pos,N;
    void main(){
      pos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      N=normal;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,fragmentShader:bark})
  const trunk=new T.CylinderGeometry(.0026,.014,.98,9).translate(0,.4,0)
  const close=new T.InstancedMesh(boughs(),new T.ShaderMaterial({
    uniforms:{...uniforms,firs:{value:tips}},side:T.DoubleSide,
    vertexShader:branchVertex,fragmentShader:canopy}),384)
  close.instanceMatrix.setUsage(T.DynamicDrawUsage)
  close.frustumCulled=false
  scene.add(close)
  const far=evergreen(),tiles=[]
  const mat=new T.Matrix4(),span=200
  for(let x=0;x<extent;x+=span)for(let z=edge;z<edge+depth;z+=span){
    const trees=[]
    for(let i=0;i<2;i++)for(let j=0;j<2;j++)trees.push(...city.terrain(x+i*100,z+j*100).trees)
    if(!trees.length)continue
    const family=new T.InstancedBufferAttribute(Float32Array.from(trees,t=>t.fir-1),1)
    function geometry(source){
      const g=new T.BufferGeometry()
      g.index=source.index;g.attributes={...source.attributes,family}
      return g
    }
    const low=geometry(far)
    const group=new T.Group(),cx=x+span/2,cz=z+span/2
    const crowns=new T.InstancedMesh(low,leaves,trees.length)
    const stems=new T.InstancedMesh(trunk,wood,trees.length)
    const ink=new T.InstancedMesh(low,silhouettes,trees.length)
    ink.layers.set(5)
    const size=new T.Vector3(),bounds=new T.Box3()
    trees.forEach((tree,i)=>{
      const {h,angle,base}=tree
      const px=wrap(tree.x-cx),pz=wrap(tree.z-cz)
      // Fir tips sway, but every vertex stays within this padded tile box.
      bounds.expandByPoint(size.set(px-h*.3,base-h*.2,pz-h*.3))
      bounds.expandByPoint(size.set(px+h*.3,base+h*1.03,pz+h*.3))
      mat.makeRotationY(angle).scale(size.set(h,h,h)).setPosition(px,base,pz)
      crowns.setMatrixAt(i,mat)
      stems.setMatrixAt(i,mat.makeScale(h,h,h).setPosition(px,base,pz))
    })
    ink.instanceMatrix=crowns.instanceMatrix
    group.add(ink,crowns,stems)
    scene.add(group)
    tiles.push({cx,cz,group,ink,crowns,stems,trees,bounds})
  }
  const sphere=new T.Sphere(),viewBox=new T.Box3()
  return (s,cam)=>{
    lens.value=Math.max(0,cam.position.distanceTo(s)-.28)
    close.count=0
    for(const {cx,cz,group,ink,crowns,stems,trees,bounds} of tiles){
      const x=wrap(cx-s.x),z=wrap(cz-s.z)
      const d=Math.hypot(Math.max(0,Math.abs(x)-100),Math.max(0,Math.abs(z)-100))
      group.visible=d<630
      if(!group.visible)continue
      group.position.set(s.x+x,0,s.z+z)
      // Keep the immutable instance buffers and let off-camera firs cast shadows.
      ink.visible=d<539
      crowns.visible=frustum.intersectsBox(viewBox.copy(bounds).translate(group.position))
      stems.visible=crowns.visible&&d<245
      if(d>34)continue
      for(let i=0;i<trees.length;i++){
        const tree=trees[i]
        const dx=wrap(tree.x-s.x),dz=wrap(tree.z-s.z),dy=tree.base+tree.h*.5-s.y
        if(dx*dx+dz*dz+dy*dy>32*32||close.count>=384)continue
        sphere.center.set(s.x+dx,s.y+dy,s.z+dz)
        sphere.radius=tree.h*.61
        if(!frustum.intersectsSphere(sphere))continue
        crowns.getMatrixAt(i,mat)
        mat.setPosition(s.x+dx,tree.base,s.z+dz)
        close.setMatrixAt(close.count++,mat)
      }
    }
    if(close.count){
      close.instanceMatrix.clearUpdateRanges()
      close.instanceMatrix.addUpdateRange(0,close.count*16)
      close.instanceMatrix.needsUpdate=true
    }
  }
}
