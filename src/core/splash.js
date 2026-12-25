import * as T from '../lib/three.js'
import {seaY} from '../entities/bridge.js'
import {swells,crestCap,crestLife} from '../entities/waterline.js'
import {wrap} from '../config/balance.js'

// At each point where a quill cut the surface two unequal, curling fans
// leave the wave. Their bases lag behind their rims as they shed speed.
const shape=`
  uniform float clock;
  attribute vec4 cut,throwing;
  varying vec4 film;
  varying vec3 spot;
  void main(){
    float u=position.x,v=position.y;
    float wing=position.z*sign(throwing.w);
    float outer=step(0.,position.z);
    float seed=fract(cut.w+.463*outer);
    float t=cut.z;
    float age=t/${crestLife};
    float push=abs(throwing.w);
    vec2 tangent=throwing.xy,side=wing*vec2(-tangent.y,tangent.x);
    float roll=sin(u*7.+seed*41.+age*1.9);
    float fringe=sin(u*23.-seed*18.+age*2.3);
    float energy=(.34+push*.78)*mix(.56,1.,outer)*(.8+seed*.38);
    float spread=(.31+2.04*v*v+.49*u+.35*roll)*energy;
    float lift=(2.37-1.04*u*u+.56*roll+.41*fringe)*energy;
    float h=max(0.,lift*t-4.91*t*t);
    float travel=t*throwing.z*mix(.57,.79,v)*exp(-t*2.85);
    travel+=u*(throwing.z*.0048+.023+t*(.28+.47*v));
    vec2 q=cut.xy+tangent*travel+side*(spread*t+.012+.014*roll);
    const vec4 a=vec4(${swells[0]}),b=vec4(${swells[1]});
    float y=${seaY}.+a.w*sin(dot(q,a.xy)-clock*a.z)+b.w*sin(dot(q,b.xy)-clock*b.z);
    spot=vec3(q.x,y-.009+v*h,q.y);
    gl_Position=projectionMatrix*viewMatrix*vec4(spot,1.);
    film=vec4(u,v,age,seed);
  }`

const waterFilm=`
  varying vec4 film;
  varying vec3 spot;
  void main(){
    vec2 uv=film.xy;
    float age=film.z;
    vec2 st=uv*vec2(5.2,7.6)+vec2(film.w*137.,-age*1.68);
    float glass=noise(st);
    float flakes=noise(st*3.7+glass);
    float frost=.42*glass+.38*flakes+.2*noise(spot.xz*126.-age);
    float neck=smoothstep(.08,.7,uv.y);
    float rim=smoothstep(.5,.95,uv.y+.41*(flakes-.5));
    float thin=smoothstep(.21,.79,age);
    float holes=smoothstep(.21,.49,frost-.19*neck-.36*thin+.091*rim);
    float fade=(1.-smoothstep(.37,1.,abs(uv.x)))*(1.-smoothstep(.91,1.,uv.y));
    float alpha=holes*fade*(1.-smoothstep(.35,.91,age))*smoothstep(.0,.113,age);
    if(alpha<.012)discard;
    float light=lit(spot);
    float sheen=smoothstep(.45,.79,frost+.21*rim);
    vec3 tint=mix(vec3(.175,.505,.593),vec3(.867,.951,1.),.24+.76*sheen);
    tint+=vec3(.32,.30,.26)*smoothstep(.71,.87,frost)*directShare();
    tint*=surfaceTint*(.69+.35*light);
    gl_FragColor=vec4(tint,alpha*(.35+.44*sheen));
  }`

export function splashes(scene,u,shading){
  const mesh=new T.InstancedBufferGeometry()
  const points=[],faces=[],cols=10,rows=5
  for(const side of [-1,1]){
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const v=points.length/3,k=v+cols+1
      points.push((i/cols)*2-1,j/rows,side)
      if(i<cols&&j<rows)faces.push(v,v+1,k,k,v+1,k+1)
    }
  }
  mesh.setAttribute('position',new T.Float32BufferAttribute(points,3))
  mesh.setIndex(faces)
  function attributes(name){
    const a=new T.InstancedBufferAttribute(new Float32Array(crestCap*4),4).setUsage(T.DynamicDrawUsage)
    mesh.setAttribute(name,a)
    return a
  }
  const cut=attributes('cut'),throwing=attributes('throwing')
  const mat=new T.ShaderMaterial({vertexShader:shape,fragmentShader:shading+waterFilm,
    uniforms:u,side:T.DoubleSide,depthWrite:false,transparent:true})
  mat.forceSinglePass=true
  const fans=new T.Mesh(mesh,mat)
  fans.frustumCulled=false
  scene.add(fans)
  return (s,idle)=>{
    let n=0
    if(!idle)for(const p of s.ambience.wake.trace){
      const t=s.t-p.t
      if(t<=0||t>=crestLife)continue
      cut.setXYZW(n,s.x+wrap(p.x-s.x),s.z+wrap(p.z-s.z),t,p.seed)
      throwing.setXYZW(n++,p.dx,p.dz,p.speed,p.side*p.power)
    }
    fans.visible=n>0
    mesh.instanceCount=n
    if(n)cut.needsUpdate=throwing.needsUpdate=true
  }
}
