import * as T from '../lib/three.js'
import {capacity} from '../entities/flock.js'
import {gullGeometry} from '../entities/bird.js'
import {common,shadow} from './atmosphere.js'

// One instanced draw. Shoulder and outer wing flex at different phases,
// so the flock can glide, flap or bank independently without extra skeletons.
export function seabirdView(scene,u,map){
  const geo=gullGeometry()
  const motion=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4)
  geo.setAttribute('motion',motion.setUsage(T.DynamicDrawUsage))
  const mat=new T.ShaderMaterial({
    uniforms:{...u,feathers:{value:map}},
    side:T.DoubleSide,
    vertexShader:`
      attribute vec4 motion;
      attribute vec3 tucked;
      varying vec4 markings;
      attribute vec4 detail;
      attribute vec3 chest;
      varying vec3 pos,n,breast;
      varying vec4 plume;
      varying vec2 st;
      mat2 roll(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
      void main(){
        vec3 p=position;
        float f=motion.y,t=motion.x;
        float side=sign(p.x);
        float reach=abs(p.x);
        float wing=smoothstep(.082,.137,reach);
        float wrist=smoothstep(.33,.57,reach);
        float upper=side*wing*(.145+f*.67*sin(t));
        float lower=side*wrist*(-.224+f*.52*sin(t-1.26));
        p.xy=roll(lower)*(p.xy-vec2(.45*side,.07))+vec2(.45*side,.07);
        p.xy=roll(upper)*(p.xy-vec2(.07*side,.03))+vec2(.07*side,.03);
        p.z+=wrist*.145*f*max(0.,cos(t-.58));
        p.y-=.024*f*sin(t);
        p=mix(p,tucked,motion.z);
        // Slightly shorter hands and a rounder neck in the rock doves.
        float dove=smoothstep(.0,.41,motion.w);
        p.x*=1.-dove*.16*wing;
        p.yz*=1.+vec2(.36,.12)*dove;
        p.x*=1.+dove*.21*(1.-wing);
        p.y+=smoothstep(.14,.36,-p.z)*motion.z*.054;
        p.y+=.15*smoothstep(.16,.34,p.z)*motion.z*(1.-wing);
        markings=vec4(reach,position.z,position.y,motion.w);
        pos=(instanceMatrix*vec4(p,1.)).xyz;
        n=normalize(mat3(instanceMatrix)*vec3(roll(upper+lower)*normal.xy,normal.z));
        plume=detail;breast=chest;st=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:common+shadow+`
      uniform sampler2D feathers;
      varying vec4 markings;
      varying vec3 pos,n,breast;
      varying vec4 plume;
      varying vec2 st;
      void main(){
        vec4 base=texture2D(feathers,st);
        if(base.a<.42&&plume.z<.0005)discard;
        vec3 body=mix(base.rgb,texture2D(feathers,breast.xy).rgb,breast.z);
        vec3 color=mix(body,texture2D(feathers,plume.xy).rgb,plume.z);
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
        vec3 light=vec3(.58,.63,.71)+.10*N.y+max(0.,dot(sun,N))*lit(pos)*vec3(.54,.43,.31);
        color=sqrt(color);
        if(markings.w>.0){
          float wing=smoothstep(.078,.153,markings.x);
          float throat=(1.-wing)*smoothstep(.116,.202,-markings.y);
          float bar=1.-smoothstep(.023,.046,abs(abs(markings.x-.475)-.075));
          float sheen=abs(dot(N,normalize(pos-cameraPosition)));
          vec3 dove=mix(vec3(.28,.354,.432),vec3(.694,.701,.687),markings.w);
          vec3 neck=mix(vec3(.21,.107,.263),vec3(.107,.327,.279),smoothstep(.22,.65,sheen));
          dove=mix(dove,neck,throat*.84);
          color=(.23+.79*color)*dove*(1.-.62*bar);
        }
        gl_FragColor=vec4(haze(color*plume.w*light,pos),1.);
      }`
  })
  const flock=new T.InstancedMesh(geo,mat,capacity)
  flock.frustumCulled=false
  flock.instanceMatrix.setUsage(T.DynamicDrawUsage)
  flock.count=0
  scene.add(flock)
  const shade=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),
    new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`
      varying vec2 point;
      void main(){
        point=position.xz;
        gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
      }`,fragmentShader:`
      varying vec2 point;
      void main(){
        gl_FragColor=vec4(.049,.068,.094,.51*(1.-smoothstep(.0,.5,length(point))));
      }`}),capacity)
  shade.frustumCulled=false
  shade.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(shade)
  const pose=new T.Object3D()
  const bounds=new T.Sphere(new T.Vector3(),1.2)
  return (group,frustum)=>{
    flock.count=shade.count=0
    if(!group||!group.count)return
    for(let i=0;i<group.count;i++){
      const b=group.near[i]
      bounds.center.set(b.x,b.y,b.z)
      if(!b.scale||!frustum.intersectsSphere(bounds))continue
      pose.position.copy(bounds.center)
      pose.scale.setScalar(b.scale)
      pose.rotation.set(b.pitch,-b.heading,-b.bank,'YXZ')
      pose.updateMatrix()
      const slot=flock.count++
      flock.setMatrixAt(slot,pose.matrix)
      motion.setXYZW(slot,b.phase,b.power,b.fold,b.tone)
      if(b.fold>0){
        pose.position.y=b.base+.007
        pose.rotation.set(0,-b.heading,0)
        pose.scale.set(b.scale*.71*b.fold,1,b.scale*1.51*b.fold)
        pose.updateMatrix()
        shade.setMatrixAt(shade.count++,pose.matrix)
      }
    }
    if(shade.count)shade.instanceMatrix.needsUpdate=true
    if(flock.count)flock.instanceMatrix.needsUpdate=motion.needsUpdate=true
  }
}
