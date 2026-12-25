import * as T from '../lib/three.js'
import {clamp,rand} from '../config/balance.js'
import {country} from '../entities/countryside.js'
import {common,shadow,treeBasis} from './atmosphere.js'

const {sin,cos,sqrt,PI}=Math
// A folded blade with a midrib, two lobes and a pointed tip. The attached
// sprays are in fractions of a tree's height. Free leaves are metre-scaled.
function blades(attached){
  const points=[],tones=[],roots=[],indices=[],veins=[]
  function leaf(anchor,start,axis,width,tone,flex){
    const first=points.length/3
    for(const [u,v] of [[0,0],[.34,-1],[.35,0],[.34,1],[.7,-.74],[.71,0],[.7,.74],[1,0]]){
      const p=start.clone().addScaledVector(axis,u).addScaledVector(width,v)
      p.y+=(sin(PI*u)*.095+Math.abs(v)*.063)*axis.length()
      points.push(p.x,p.y,p.z)
      const k=tone*(.71+u*.44-Math.abs(v)*.085)
      tones.push(.382*k,.494*k,.114*k)
      veins.push(u,v)
      roots.push(anchor.x,anchor.y,anchor.z,flex)
    }
    for(const n of [0,1,2,0,2,3,1,4,2,2,4,5,2,5,6,2,6,3,4,7,5,5,7,6])indices.push(first+n)
  }
  function twig(anchor,stem,turn){
    const first=points.length/3
    const edge=new T.Vector3(cos(turn),.23,-sin(turn))
    for(const u of [-.1,.86])for(const side of [-1,1]){
      const p=anchor.clone().addScaledVector(stem,u).addScaledVector(edge,side*.00074)
      points.push(p.x,p.y,p.z)
      roots.push(anchor.x,anchor.y,anchor.z,.72+.28*u)
      tones.push(.19,.17,.075)
      veins.push(0,2)
    }
    for(const n of [0,1,2,1,3,2])indices.push(first+n)
  }
  const origin=new T.Vector3()
  if(!attached)leaf(origin,origin.clone().set(-.48,0,0),new T.Vector3(1,0,0),new T.Vector3(0,0,.265),1.42,0)
  else for(let i=0;i<108;i++){
    const n=i*19+41,turn=i*2.39996
    const up=rand(n)*1.82-.82,radius=(.235+.115*rand(n+1))*sqrt(1-up*up)
    const base=new T.Vector3(sin(turn)*radius,.56+.327*up,cos(turn)*radius)
    const stem=new T.Vector3(.044*sin(turn),.018*(up+.35),.044*cos(turn))
    twig(base,stem,turn)
    const tone=.68+.19*up+.41*rand(n+2)
    for(let j=0;j<6;j++){
      const a=turn+(j%2?-1:1)*(.35+rand(n+j+3)*1.1)
      const start=base.clone().addScaledVector(stem,j/6)
      const len=.013+.010*rand(n+j+10)
      const axis=new T.Vector3(sin(a),rand(n+j+5)*1.14-.64,cos(a)).multiplyScalar(len)
      const edge=new T.Vector3(cos(a),.28*sin(a*14),-sin(a)).multiplyScalar(len*.271)
      leaf(base,start,axis,edge,tone,.72+.28*j/5)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('vein',new T.Float32BufferAttribute(veins,2))
  geo.setAttribute('pigment',new T.Float32BufferAttribute(tones,3))
  geo.setAttribute('branch',new T.Float32BufferAttribute(roots,4))
  geo.setIndex(indices)
  return geo
}

export function foliage(scene,u){
  const wake=new T.Vector4()
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{...u,wake:{value:wake}},
    vertexShader:treeBasis+`attribute vec3 pigment;attribute vec2 vein;
      attribute vec4 branch;
      uniform vec4 wake;
      uniform float clock,lensGap;uniform vec3 airflow;
      uniform sampler2D canopy;
      // A branch must be connected to the visible crown, even when the
      // camera passes through it. Detached leaves move independently.
      float support(vec3 anchor,float h){
        vec3 p=instanceMatrix[3].xyz+vec3(0.,.48*h,0.);
        mat3 basis=treeFrame(p,h);
        vec3 ray=anchor-cameraPosition;
        float denom=dot(ray,basis[2]);
        if(denom>-.005)return 0.;
        vec3 hit=cameraPosition+ray*(dot(p-cameraPosition,basis[2])/denom);
        vec2 uv=vec2(dot(hit-p,basis[0]),dot(hit-p,basis[1]))/h+.5;
        float d=-(viewMatrix*vec4(hit,1.)).z;
        float bound=1.-smoothstep(.38,.48,length(uv-vec2(.5,.55)));
        float cover=smoothstep(.24,.72,textureLod(canopy,uv,4.).a);
        return bound*cover*smoothstep(lensGap+.63,lensGap+1.6,min(d,-(viewMatrix*vec4(p,1.)).z+.85));
      }
      varying vec3 tint,pos;varying vec2 uvLeaf;
      void main(){
        pos=(instanceMatrix*vec4(position,1.)).xyz;
        if(branch.w>0.){
          vec3 center=(instanceMatrix*vec4(branch.xyz,1.)).xyz;
          vec3 delta=center-wake.xyz;
          float h=instanceMatrix[1].y;
          float d=length(delta);
          float pulse=dot(branch.xyz,vec3(17.,11.,23.))+clock*2.6;
          float gust=wake.w*(1.-smoothstep(.35,3.5,d));
          vec3 wind=vec3(.65*sin(pulse),.48*cos(1.3*pulse),sin(.73*pulse));
          pos+=branch.w*(wind*(.003*h*airflow.z+.065*gust)+delta*(.16*gust/(d+.14)));
          float detail=1.-smoothstep(.43*h+3.5,.43*h+7.,length(instanceMatrix[3].xyz+vec3(0.,h*.58,0.)-wake.xyz));
          pos=mix(center,pos,detail*support(center,h));
        }
        tint=pigment*(branch.w>0.?season(instanceMatrix[1].y):vec3(1.52,.83,.72));uvLeaf=vein;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:shadow+`
      uniform float lensGap;
      varying vec3 tint,pos;varying vec2 uvLeaf;
      void main(){
        if(gl_FragCoord.w*lensGap>1.)discard;
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        float sun=lit(pos)*(.4+.6*abs(dot(n,vec3(.35,.49,-.8))));
        float v=abs(uvLeaf.y);
        float aa=max(.008,fwidth(v));
        float rib=1.-smoothstep(.0,.024+aa,v);
        float vein=abs(fract(uvLeaf.x*8.-v*1.3)-.5);
        float line=1.-smoothstep(.0,.065,vein);
        vec3 color=tint*(vec3(.44,.53,.48)+vec3(.88,.75,.45)*sun);
        color+=vec3(.102,.095,.037)*(rib+.46*line)*(1.-smoothstep(.075,.31,aa))*step(v,1.);
        gl_FragColor=vec4(surfaceLight(color,pos),1.);
      }`
  })
  function pool(fixed,size){
    const mesh=new T.InstancedMesh(blades(fixed),material,size)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false;mesh.count=0
    scene.add(mesh)
    return mesh
  }
  const sprays=pool(true,16),loose=pool(false,24)
  // Soft projected shade with a darker patch at the foot of each trunk.
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),
    new T.ShaderMaterial({uniforms:{...u,wake:{value:wake}},transparent:true,depthWrite:false,
      vertexShader:`varying vec2 q; varying vec3 pos; varying float opacity;
        uniform vec3 sun;uniform vec4 wake;
        void main(){
          float h=instanceMatrix[1].y;
          vec3 base=instanceMatrix[3].xyz;
          q=position.xz*1.47;
          pos=base+vec3(q.x-.38*sun.x,0.,q.y-.38*sun.z)*h;
          opacity=1.-smoothstep(.43*h+6.,.43*h+11.8,length(base+vec3(0.,h*.58,0.)-wake.xyz));
          gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
      fragmentShader:common+shadow+`
        varying vec2 q; varying vec3 pos; varying float opacity;
        void main(){
          if(pos.y>.2){
            vec2 edge=abs(mod(pos.xz,100.)-50.);
            if(max(edge.x,edge.y)>38.)discard;
          }
          float mottling=noise(pos.xz*3.6+.25*sin(clock*1.03));
          float shadeAt=1.-smoothstep(.19,.53,length(q)+.1*(noise(pos.xz*1.4)-.45));
          float root=1.-smoothstep(0.,.16,length(q-.38*sun.xz));
          float a=max(.47*root,shadeAt*(.16+.26*mottling)*lit(pos+vec3(.0,.27,.0)));
          gl_FragColor=vec4(.021,.048,.068,opacity*a);
        }`}),36)
  shade.instanceMatrix.setUsage(T.DynamicDrawUsage)
  shade.frustumCulled=false;scene.add(shade)
  const pose=new T.Object3D()
  function put(mesh){
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count++,pose.matrix)
  }
  return s=>{
    sprays.count=loose.count=shade.count=0
    if(!s.ambience)return
    wake.set(s.x,s.y,s.z,clamp(s.speed/18,0,1))
    for(const {x,z,h,gap,id} of s.ambience.trees){
      if(id.fir)continue
      if(shade.count<36&&!country(z)){
        pose.position.set(x,id.base+.006,z)
        pose.rotation.set(0,0,0);pose.scale.setScalar(h)
        put(shade)
      }
      if(gap>=7||sprays.count===16)continue
      pose.position.set(x,id.base,z)
      pose.rotation.set(0,h*3.5,0)
      pose.scale.setScalar(h)
      put(sprays)
    }
    for(const {x,y,z,angle,size,age} of s.ambience.leaves){
      pose.position.set(x,y,z)
      pose.rotation.set(age*7+angle,age*3.7-angle,.9*sin(angle+age*6))
      pose.scale.setScalar(size*clamp((2.3-age)*3,0,1))
      put(loose)
    }
    if(shade.count)shade.instanceMatrix.needsUpdate=true
    if(sprays.count)sprays.instanceMatrix.needsUpdate=true
    if(loose.count)loose.instanceMatrix.needsUpdate=true
  }
}
