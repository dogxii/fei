import * as T from '../lib/three.js'
import {clamp,rand,wrap} from '../config/balance.js'
import {common,shadow} from './atmosphere.js'
import {silhouette} from './flightLight.js'

// Windblown crystals move in world space. Fade before the local volume
// repeats, and leave the space between the camera and the bird clear.
function crystals(u){
  const geometry=new T.BufferGeometry()
  const points=Float32Array.from({length:2130*3},(_,i)=>rand(i*7.439))
  geometry.setAttribute('position',new T.BufferAttribute(points,3))
  const uniforms={...u,cold:{value:0},height:{value:1}}
  const m=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    vertexShader:`uniform float cold,height,clock;
      uniform vec3 sun;
      varying float alpha;
      void main(){
        vec3 p=position*vec3(36.,17.,36.);
        float a=sin(clock*.61+position.x*31.);
        p+=vec3(clock*1.46+a*.9,clock*(-.72-.43*position.y)+.68*sin(clock*1.12+position.z*34.),.28*clock);
        vec3 size=vec3(36.,17.,36.);
        vec3 delta=mod(p-cameraPosition+.5*size,size)-.5*size;
        float d=length(delta);
        float limit=1.-smoothstep(.76,.99,max(abs(delta.y)/8.5,d/18.));
        float glow=pow(max(0.,dot(normalize(delta),sun)),9.);
        float k=position.y*position.y;
        alpha=cold*smoothstep(1.8,4.,d)*limit*(.3+k*.41+.24*glow)*(.81+.17*a);
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+delta,1.);
        gl_PointSize=clamp(height*(.006+.013*k)/max(1.,d),1.4,5.3);
      }`,
    fragmentShader:`varying float alpha;uniform vec3 surfaceTint;
      void main(){
        vec2 q=gl_PointCoord-.5;
        gl_FragColor=vec4(vec3(.989,.967,.934)*mix(vec3(1.),surfaceTint,.645),alpha*(1.-smoothstep(.013,.25,dot(q,q))));
      }`})
  const flecks=new T.Points(geometry,m)
  flecks.frustumCulled=false
  return flecks
}
// Tiny ice particles detach as the plume rolls upwards. Share the
// billow's transform and age, so pausing freezes the entire spray.
function powderSpecks(billow,u){
  const geometry=new T.InstancedBufferGeometry()
  const seeds=Float32Array.from({length:39},(_,i)=>rand(i*221.81))
  geometry.setAttribute('position',new T.BufferAttribute(seeds,3))
  geometry.setAttribute('cloud',billow.instanceMatrix)
  geometry.setAttribute('dust',billow.instanceColor)
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`attribute mat4 cloud;attribute vec3 dust;
      uniform vec3 sun;
      varying float glow,alpha;
      void main(){
        float age=dust.z;
        float phi=position.x*6.2832+dust.y+age*(1.+3.*position.z);
        float r=(.16+.74*position.y)*cloud[0].x;
        vec3 origin=cloud[3].xyz;
        origin.xz+=r*vec2(cos(phi),sin(phi));
        origin.y+=r*(position.z*1.4-.33)+age*(.21+position.z);
        vec4 p=viewMatrix*vec4(origin,1.);
        float d=max(.01,-p.z);
        glow=pow(max(0.,dot(normalize(origin-cameraPosition),sun)),5.);
        alpha=dust.x*(.65+position.y*1.62)*smoothstep(.29,.76,d);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((.32+position.x*position.z*4.)/d,1.2,3.8);
      }`,
    fragmentShader:`varying float glow,alpha;uniform vec3 surfaceTint;
      void main(){
        vec2 p=gl_PointCoord-.5;
        vec3 k=mix(vec3(.86,.953,1.),vec3(1.,.981,.934),glow);
        gl_FragColor=vec4(k*surfaceTint,alpha*(1.-smoothstep(.03,.25,dot(p,p))));
      }`})
  const flecks=new T.Points(geometry,mat)
  flecks.frustumCulled=false
  flecks.renderOrder=1
  return flecks
}

export function spindrift(scene,u){
  const flakes=crystals(u)
  const tracks=new T.InstancedMesh(new T.PlaneGeometry(.186,.25).rotateX(-Math.PI*.5),
    new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
      vertexShader:`uniform vec3 sun;
        varying vec2 p,lightDir;varying vec3 point,printData;
        void main(){
          p=vec2(position.x,-position.z);
          printData=instanceColor;
          lightDir=normalize(vec2(dot(sun,instanceMatrix[0].xyz),-dot(sun,instanceMatrix[2].xyz)));
          point=(instanceMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
        }`,
      fragmentShader:common+shadow+silhouette+`varying vec2 p,lightDir;varying vec3 point,printData;
        // Signed distance to the pressure pattern from each digit.
        float toe(vec2 q,vec2 tip){
          float t=clamp(dot(q,tip)/dot(tip,tip),0.,1.);
          float width=.0106-.004*t+.0013*cos(t*15.7)-.0046*smoothstep(.84,1.,t);
          return length(q-tip*t)-width;
        }
        float groove(vec2 q){
          float s=printData.g*.009;
          float d=min(toe(q,vec2(-.047+s,.084)),toe(q,vec2(.047+s,.084)));
          d=min(d,toe(q,vec2(s,.109)));
          d=min(d,toe(q,vec2(0.,-.052)));
          return min(d,length(q*vec2(1.,.85))-.015);
        }
        void main(){
          float g=noise(point.xz*620.)-.5;
          float rough=.005*g+.008*(noise(point.xz*191.)-.5);
          float d=groove(p)+rough;
          float aa=clamp(length(fwidth(p)),.0016,.009);
          float pad=1.-smoothstep(-.006-aa,.004+aa,d);
          float u=abs(p.x-.104*p.y*printData.g);
          float web=max(u-p.y*.56,p.y-.074-.01*cos(133.*u));
          float film=printData.b*(1.-smoothstep(-.009,.004,web+rough));
          float shadowSide=smoothstep(-.005,.009,groove(p+.006*lightDir)+rough);
          float edge=1.-smoothstep(.002,.019,d);
          float key=lit(point+vec3(0.,.46,0.));
          // A cool, compacted centre with a sunward lip of loose grains.
          // Leave the floor of the impression readable under a low sun.
          float ice=(.42+.58*key)*(1.-shadowSide)*smoothstep(-.015,.007,d);
          vec3 c=mix(vec3(.235,.322,.46),vec3(.713,.792,.912),ice);
          c+=.091*g;
          float opacity=max(.725*pad,.376*film);
          float rim=(1.-pad)*edge*(.12+.45*shadowSide)*(.6+.4*key);
          c=mix(c,vec3(1.,.987,.95),rim/max(.001,opacity+rim));
          gl_FragColor=vec4(surfaceLight(c,point)*wingShade(point,key),(opacity+rim)*printData.r);
        }`}),56)
  const billow=new T.InstancedMesh(new T.PlaneGeometry(),
    new T.ShaderMaterial({transparent:true,uniforms:u,depthWrite:false,
      vertexShader:`varying vec2 p;varying float opacity;varying float seed,age;varying vec3 pos;
        void main(){
          p=uv*2.-1.;
          opacity=instanceColor.r;seed=instanceColor.g;age=instanceColor.b;pos=instanceMatrix[3].xyz;
          vec4 centre=viewMatrix*instanceMatrix[3];
          centre.xy+=vec2(position.x+.23*position.y*sin(seed),.87*position.y)*instanceMatrix[0].x;
          gl_Position=projectionMatrix*centre;
        }`,
      fragmentShader:common+shadow+`varying vec2 p;varying float opacity;varying float seed,age;varying vec3 pos;
        void main(){
          vec2 q=vec2(p.x,p.y-age*2.4)+seed;
          float w=noise(q*3.)-.5;
          float grain=noise(q*13.+w);
          float mist=1.-smoothstep(.012,.98,dot(p,p)+.71*w+.23*(grain-.5));
          float up=smoothstep(-.42,.43,p.y+w*.73);
          float key=lit(pos+vec3(0.,.49,0.));
          vec3 shadowColor=vec3(.565,.643,.776);
          vec3 bright=mix(vec3(.926,.953,1.),vec3(1.,.976,.916),key);
          vec3 c=mix(shadowColor,bright,up);
          float fleck=smoothstep(.81,.98,noise(q*37.));
          float strength=opacity*mist*(.36+.82*grain+fleck*.68);
          gl_FragColor=vec4(surfaceLight(c,pos),strength);
        }`}),96)
  for(const cloud of [tracks,billow]){
    cloud.instanceMatrix.setUsage(T.DynamicDrawUsage)
    cloud.setColorAt(0,new T.Color())
    cloud.instanceColor.setUsage(T.DynamicDrawUsage)
    cloud.frustumCulled=false
  }
  const loose=powderSpecks(billow,u)
  scene.add(flakes,tracks,billow,loose)
  const tint=new T.Color(),matrix=new T.Matrix4()
  return (s,cam)=>{
    const a=s.ambience
    flakes.visible=!!a&&a.mountain>.05
    tracks.count=billow.count=loose.geometry.instanceCount=0
    if(!a)return
    if(flakes.visible){
      const {uniforms}=flakes.material
      uniforms.cold.value=a.mountain*(.53+.29*a.skim)*(1-.77*u.front.value.z)
      uniforms.height.value=Math.min(1152,innerHeight)*cam.projectionMatrix.elements[5]*.52
    }
    for(const p of a.snow.tracks){
      const x=s.x+wrap(p.x-s.x),z=s.z+wrap(p.z-s.z)
      if((x-s.x)**2+(z-s.z)**2>144)continue
      // Feet project straight down onto the triangle. Keep their horizontal
      // spread even on a slope by lifting only the vertical coordinate.
      const c=Math.cos(p.heading)*p.size,r=Math.sin(p.heading)*p.size
      matrix.set(c,0,-r,x,
        c*p.crossSlope+r*p.slope,1,c*p.slope-r*p.crossSlope,p.y+.002,
        r,0,c,z,0,0,0,1)
      tracks.setMatrixAt(tracks.count,matrix)
      const age=clamp((42-s.t+p.t)*.36,0,1)
      tracks.setColorAt(tracks.count++,tint.setRGB(age,p.side,s.bird===0?1:0))
    }
    for(const p of a.snow.puffs){
      const width=p.width*(p.spray?1.91+10*p.age:1.3+8*p.age)
      billow.setMatrixAt(billow.count,matrix.makeScale(width,width,width).setPosition(p.x,p.y,p.z))
      const strength=p.spray?.494*p.spray*(1-p.age/.436):.53*(1-p.age/.81)
      billow.setColorAt(billow.count++,tint.setRGB(strength,p.width*317,p.age))
    }
    loose.geometry.instanceCount=billow.count
    for(const m of [tracks,billow])if(m.count){
      m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true
    }
  }
}
