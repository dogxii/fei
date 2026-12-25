import * as T from '../lib/three.js'
import {dt,wrap,rand,clamp} from '../config/balance.js'
import {markLimit} from '../entities/droppings.js'
import {followCar} from '../entities/fallContact.js'
import {shadow} from './atmosphere.js'
import {silhouette} from './flightLight.js'

const vary=`
  varying vec3 local,world,surface;
  varying vec4 pattern;`
const vertex=vary+`
  attribute vec4 detail;
  void main(){
    pattern=detail;
    local=position;
    world=(instanceMatrix*vec4(position,1.)).xyz;
    mat3 axes=mat3(instanceMatrix);
    vec3 square=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
    surface=normalize(axes*(normal/max(square,vec3(.000000001))));
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`
const light=vary+`
  uniform vec3 sun;`+shadow+silhouette+`
  vec3 finish(vec3 color,float wet,vec3 n){
    float beam=lit(world+n*.041);
    vec3 v=normalize(cameraPosition-world);
    float gloss=pow(max(.0,dot(n,normalize(sun+v))),37.);
    color*=.76+beam*(.17+.32*max(0.,dot(sun,n)));
    color+=wet*(.067+.49*gloss*beam)*discTint;
    return surfaceLight(color,world)*wingShade(world,beam);
  }`
const liquid=light+`
  void main(){
    vec3 n=normalize(surface);
    float dark=smoothstep(.19,.63,local.y+.34*local.z+.14*sin(local.x*9.+pattern.x));
    vec3 color=mix(vec3(.976,.961,.903),vec3(.296,.257,.146),dark*pattern.y);
    if(pattern.z>.5)color=vec3(.49,.764,.886);
    gl_FragColor=vec4(finish(color,1.,n),1.);
  }`
const decal=light+`
  void main(){
    vec2 p=local.xy*1.77;
    float seed=pattern.x,wet=pattern.z;
    vec2 q=p+vec2(.052*sin(12.*p.y+seed),.069*sin(14.*p.x-seed));
    float a=atan(q.y,q.x+.0001);
    float r=length(q);
    float spur=pow(max(0.,sin(11.*a+seed+1.54*sin(3.*a))),8.);
    float edge=.714+.121*cos(a*5.+seed)+.106*sin(a*8.+seed)+.383*spur;
    float coat=1.-smoothstep(edge-.076,edge,r);
    // Detached flecks from the radial splash and a fine wet margin.
    vec2 cell=floor(p*6.);
    float hash=fract(sin(dot(cell,vec2(17.83,71.75))+seed)*1243.91);
    float specks=(1.-smoothstep(.81,1.72,r))*step(.75,hash);
    float dotSize=.11+.23*fract(17.1*hash);
    float dotAlpha=1.-smoothstep(dotSize*.65,dotSize,length(fract(p*6.)-.5));
    float stain=(1.-smoothstep(edge-.04,edge+.19,r))*.41;
    float alpha=max(max(stain,coat),specks*dotAlpha);
    if(alpha<.018)discard;
    float grit=.046*cos(61.*p.x+sin(26.*p.y))*cos(55.*p.y);
    float core=length((q+vec2(.108,-.074))*vec2(.89,1.33))+grit+.064*sin(a*4.);
    vec3 shell=vec3(.946,.941,.881)+.068*sin(4.*a+p.y*19.);
    vec3 moss=mix(vec3(.207,.165,.095),vec3(.431,.372,.229),.48+3.5*grit);
    vec3 col=mix(moss,shell,smoothstep(.211,.39,core));
    col=mix(vec3(.229,.198,.134),col,max(coat,specks));
    gl_FragColor=vec4(finish(col,wet,surface),alpha*pattern.y);
  }`

// Decals stay in the struck surface's tangent plane. The short jet,
// separated beads and impact spray share one pool of small 3D meshes.
export function droppingsView(scene,u,city){
  function batch(geometry,capacity,fragmentShader,transparent=false){
    const material=new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader,transparent,
      depthWrite:!transparent,polygonOffset:transparent,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    const detail=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('detail',detail)
    const mesh=new T.InstancedMesh(geometry,material,capacity)
    mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return {
      reset(){mesh.count=0},
      add(matrix,seed,tint,wet){
        if(mesh.count>=capacity)return
        detail.setXYZW(mesh.count,seed,tint,wet,0)
        mesh.setMatrixAt(mesh.count++,matrix)
      },
      finish(){
        mesh.visible=mesh.count>0
        if(mesh.visible)detail.needsUpdate=mesh.instanceMatrix.needsUpdate=true
      }
    }
  }
  const marks=batch(new T.PlaneGeometry(2,2),markLimit,decal,true)
  const fluid=batch(new T.SphereGeometry(1,12,8),96,liquid)
  const matrix=new T.Matrix4(),rotation=new T.Quaternion()
  const point=new T.Vector3(),axis=new T.Vector3(),across=new T.Vector3(),offset=new T.Vector3()
  const size=new T.Vector3(),up=new T.Vector3(0,1,0)
  const carView={normal:new T.Vector3()}
  function bead(p,r,h,seed,dark,water){
    matrix.compose(p,rotation,size.set(r,h,r))
    fluid.add(matrix,seed,dark,water)
  }
  function flight(p,back,age){
    const r=p.size
    point.x-=back*p.dx;point.y-=back*p.dy;point.z-=back*p.dz
    axis.copy(p.jet).normalize().lerp(offset.set(p.vx,p.vy,p.vz).normalize(),T.MathUtils.smoothstep(age,.048,.244)).normalize()
    rotation.setFromUnitVectors(up,axis)
    const taper=1-T.MathUtils.smoothstep(age,0,.26)
    bead(point,r,r*(1.15+1.12*taper),p.seed,1,0)
    if(taper>0)for(let i=1;i<=3;i++){
      offset.copy(point).addScaledVector(axis,-r*(2.1+i*1.09)-age*i*.077)
      offset.y+=i*age*.041
      const a=r*(.66-i*.103)*taper
      bead(offset,a,a*1.53,p.seed+i,0,0)
    }
  }
  function impact(m,age,frame=m){
    const water=m.kind==='water',n=frame.normal,angle=m.angle+(frame.yaw??0)
    axis.set(Math.sin(angle),0,Math.cos(angle)).projectOnPlane(n)
    if(axis.lengthSq()<.001)axis.set(0,1,0)
    axis.normalize()
    across.crossVectors(n,axis)
    const fade=1-T.MathUtils.smoothstep(m.fade,.66,1)
    const r=m.width*(.43+.57*T.MathUtils.smoothstep(age,0,.051))
    if(!water){
      const y=m.car?.006:m.kind==='lawn'||m.kind==='meadow'?.013:.002
      offset.copy(point).addScaledVector(n,y)
      matrix.makeBasis(axis,across,n).scale(size.set(r*m.length,r,1)).setPosition(offset)
      marks.add(matrix,m.seed,.98*fade,1-T.MathUtils.smoothstep(age,1.,14.))
    }
    rotation.identity()
    if(age>.23&&!m.soft)return
    const blades=m.kind==='lawn'||m.kind==='meadow'
    for(let j=0;j<10;j++){
      const k=m.seed+j*5
      const t=age*(.68+rand(k+2)*.64)
      const h=t*(.45+rand(k)*(.49+.63*m.power)-4.905*t)
      if(h<=0&&(!blades||j>=5))continue
      const a=rand(k+1)*Math.PI*2
      const span=h>0?t*(.32+rand(k+3)*.77):r*(.42+rand(k+3)*.7)
      offset.copy(point).addScaledVector(axis,span*Math.cos(a)).addScaledVector(across,span*Math.sin(a))
      offset.addScaledVector(n,h>0?h:.018+.022*rand(k))
      const radius=r*(.074+.091*rand(k+4))*fade
      bead(offset,radius,radius*.89,k,0,water?1:0)
    }
  }
  return (s,cam,idle,clock)=>{
    fluid.reset();marks.reset()
    if(!idle){
      const d=s.ambience.droppings
      function near(p){
        const eye=cam.position
        point.set(eye.x+wrap(p.x-eye.x),p.y,eye.z+wrap(p.z-eye.z))
        return point.distanceToSquared(eye)<30*30&&s.t>=p.time
      }
      for(const p of d.flying)if(near(p))flight(p,clamp((d.now-s.t)/dt,0,1),s.t-p.time)
      if(d.last&&s.t<d.last.time&&near(d.last.source)){
        flight(d.last.source,(d.now-s.t)/dt,s.t-d.last.source.time)
      }
      for(const m of d.marks){
        if(!near(m))continue
        if(m.car){
          // Traffic uses the display clock. At road speed a single physics
          // tick of lead moves a decal farther than its own diameter.
          carView.car=m.car;carView.local=m.local
          carView.x=m.x;carView.y=m.y;carView.z=m.z
          if(!followCar(city,carView,clock))continue
          point.set(carView.x,carView.y,carView.z)
          impact(m,s.t-m.time,carView)
        }else impact(m,s.t-m.time)
      }
      if(d.last?.kind==='water'&&s.t-d.last.time<.23&&near(d.last))impact(d.last,s.t-d.last.time)
    }
    fluid.finish();marks.finish()
  }
}
