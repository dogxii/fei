import * as T from '../lib/three.js'
import {extent,rand} from '../config/balance.js'
import {snowFraction} from '../entities/weather.js'
import {deckY,halfSpan,riverCenter} from '../entities/bridge.js'

// Each drop follows a continuous trajectory in a repeating volume. The
// volume follows the lens; the contents stay in the world when the bird
// turns. Rain and flakes are separate populations across the freezing line.
export function precipitation(scene,u){
  const count=innerWidth<680?7216:10416
  const geo=new T.InstancedBufferGeometry()
  const quad=new T.PlaneGeometry(2,2)
  geo.setAttribute('position',quad.getAttribute('position'))
  geo.setIndex(quad.index)
  const seed=Float32Array.from({length:count*4},(_,i)=>rand(i*6.821+868))
  geo.setAttribute('seed',new T.InstancedBufferAttribute(seed,4))
  const uniforms={...u,velocity:{value:new T.Vector3()},rainTime:{value:0},resolutionY:{value:1},
    flakeShare:{value:0},fallFade:{value:1}}
  const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 seed;
      uniform float resolutionY,flakeShare,rainTime,fallFade;
      uniform vec3 velocity,airflow;
      uniform vec4 front,cycleLight;
      varying vec2 q;
      varying float opacity,frozen;
      void main(){
        q=position.xy;
        frozen=step(.59,seed.w);
        float amount=mix(1.-flakeShare,flakeShare,frozen)*front.z;
        gl_Position=vec4(2.,2.,2.,1.);
        opacity=0.;
        if(amount<.002)return;
        float weight=fract(seed.w*29.17);
        float gravity=mix(10.8+4.7*weight,1.19+.81*weight,frozen);
        vec3 size=mix(vec3(32.,24.,32.),vec3(35.,25.,35.),frozen);
        vec3 p=(seed.xyz-.5)*size;
        p.y-=gravity*rainTime;
        p.xz+=airflow.xy*(.197+.13*weight);
        float oscillation=rainTime*(1.12+seed.z)+52.*seed.x;
        p.xz+=frozen*vec2(sin(oscillation),cos(oscillation*.656))*.47;
        vec3 delta=mod(p-cameraPosition+size*.5,size)-size*.5;
        float d=length(delta);
        float edge=max(d/(size.x*.5),abs(delta.y)/(size.y*.5));
        if(edge>=1.||d<.92)return;
        vec3 world=cameraPosition+delta;
        // There is open sky on either side of the deck, even when the
        // listener is in its acoustic shadow.
        if(world.y<${deckY}.&&abs(mod(world.x+300.,600.)-300.)<11.
          &&abs(mod(world.z-(${riverCenter}.)+${extent/2}.,${extent}.)-${extent/2}.)<${halfSpan}.)return;
        vec3 view=mat3(viewMatrix)*delta;
        if(view.z>-.54)return;
        vec3 motion=vec3(airflow.z*1.46,-gravity,airflow.z*.57)-velocity;
        vec3 rel=mat3(viewMatrix)*motion;
        vec2 flow=rel.xy-view.xy*(rel.z/view.z);
        float speed=max(.00001,length(flow));
        vec2 axis=flow/speed;
        float pixel=-2.*view.z/(resolutionY*projectionMatrix[1].y);
        float width=mix(.005,.015,frozen)*(.58+.83*weight);
        float radius=max(width,pixel*mix(.86,1.35,frozen));
        float lengthwise=radius+speed*mix(.0087,.0018,frozen)*(.63+.47*weight);
        view.xy+=vec2(axis.y,-axis.x)*q.x*radius+axis*q.y*lengthwise;
        gl_Position=projectionMatrix*vec4(view,1.);
        float fade=smoothstep(1.35,3.72,d)*(1.-smoothstep(.55,1.,edge));
        opacity=fade*fallFade*amount*(.65+.54*weight)*mix(.493,.82,frozen);
        opacity*=mix(.724,1.,cycleLight.x)*(.74+.26*min(width/pixel,1.));
      }`,
    fragmentShader:`
      varying vec2 q;
      varying float opacity,frozen;
      uniform vec3 surfaceTint;
      void main(){
        float core=1.-smoothstep(.018,1.,dot(q,q));
        vec3 color=mix(vec3(.76,.856,.923),vec3(.991,.998,1.),frozen);
        gl_FragColor=vec4(color*mix(vec3(1.),surfaceTint,.314),opacity*core);
      }`})
  const drops=new T.Mesh(geo,material)
  drops.frustumCulled=false;drops.renderOrder=4
  scene.add(drops)
  let compiled=false
  return (s,w,idle,height,t)=>{
    drops.visible=w.fall>.002||!compiled
    if(!drops.visible)return
    compiled=true
    const speed=(idle?4:s.speed)*Math.cos(s.pitch)
    uniforms.velocity.value.set(Math.sin(s.heading)*speed,s.speed*Math.sin(s.pitch),-Math.cos(s.heading)*speed)
    uniforms.flakeShare.value=snowFraction(s)
    uniforms.rainTime.value=idle?t:w.elapsed
    uniforms.resolutionY.value=idle?Math.min(410,height):height
    uniforms.fallFade.value=idle?.76:1-.2*s.ambience.treeLevel
  }
}
