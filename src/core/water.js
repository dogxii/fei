import * as T from '../lib/three.js'
import {rand,wrap} from '../config/balance.js'
import {crossings,transitPosition} from '../entities/transit.js'
import {lake} from '../entities/countryside.js'
import {riverCenter,halfSpan,seaY} from '../entities/bridge.js'
import {swells,dropletCap,ringCap,ringLife} from '../entities/waterline.js'
import {splashes} from './splash.js'
import {looseLimit} from '../entities/featherWeather.js'

// A few instants of a stroke are enough to disturb the reflected light
// immediately beside the inner wing. The rest stays in world space.
const taps=8
function spray(scene,trace,rings,u){
  // Share one upload and draw with particles shaken from the wings.
  const cap=dropletCap+looseLimit
  const geo=new T.BufferGeometry(),points=new Float32Array(cap*3)
  const data=new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',data)
  const material=new T.ShaderMaterial({
    uniforms:{surfaceTint:u.surfaceTint,size:{value:1}},transparent:true,depthWrite:false,
    vertexShader:`uniform float size;attribute vec3 drop;varying float alpha,frozen;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(size*drop.x/max(.13,-p.z),1.5,8.);
        alpha=drop.y*smoothstep(.23,.65,-p.z);
        frozen=drop.z;
      }`,
    fragmentShader:`varying float alpha,frozen;uniform vec3 surfaceTint;
      void main(){
        vec2 p=gl_PointCoord-vec2(.5);
        float amount=1.-smoothstep(.021,.24,dot(p,p));
        vec3 tint=mix(vec3(.39,.731,.87),vec3(1.19,1.17,1.09),.62-p.y);
        vec3 flake=mix(vec3(1.),surfaceTint,.48);
        gl_FragColor=vec4(mix(tint*surfaceTint,flake,frozen),alpha*amount);
      }`})
  const drop=new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('drop',drop)
  const cloud=new T.Points(geo,material)
  cloud.frustumCulled=false
  cloud.renderOrder=1
  scene.add(cloud)
  return (s,cam,idle)=>{
    const w=s.ambience.wake
    let start=w.trace.length-1
    while(start>=0&&w.trace[start].t>s.t)start--
    for(let i=0;i<taps;i++){
      const p=w.trace[start-i*2]
      if(!idle&&p)trace[i].set(s.x+wrap(p.x-s.x),s.z+wrap(p.z-s.z),s.t-p.t,p.power*p.side)
      else trace[i].w=0
    }
    for(let i=0;i<ringCap;i++){
      const p=w.rings[i]
      if(!idle&&p&&s.t>=p.t)rings[i].set(s.x+wrap(p.x-s.x),s.z+wrap(p.z-s.z),s.t-p.t,p.power)
      else rings[i].w=0
    }
    const loose=s.ambience.coat.loose
    cloud.visible=!idle&&w.drops.length+loose.length>0
    if(!cloud.visible)return
    material.uniforms.size.value=innerHeight*cam.projectionMatrix.elements[5]
    let n=0
    const back=w.now-s.t
    for(const p of w.drops){
      const age=p.age-back
      if(age<0)continue
      data.setXYZ(n,s.x+wrap(p.x-s.x)-p.vx*back,p.y-p.vy*back,s.z+wrap(p.z-s.z)-p.vz*back)
      drop.setXYZ(n++,p.size*(1-age/.37),.97*(1-(age/.24)**3),0)
    }
    for(const p of loose){
      const fade=1-p.age/p.life
      data.setXYZ(n,s.x+wrap(p.x-s.x),p.y,s.z+wrap(p.z-s.z))
      drop.setXYZ(n++,p.size*(.64+.36*fade),.81*fade,p.ice?1:0)
    }
    data.needsUpdate=drop.needsUpdate=true
    geo.setDrawRange(0,n)
  }
}

// Store a periodic slope field. The smaller ripples can then use hardware
// mip filtering as the eye approaches the horizon.
function slopes(){
  const n=256,values=new Float32Array(n*n),pixels=new Uint8Array(n*n*2)
  const ease=k=>k*k*(3-2*k)
  for(const width of [8,16,32,64]){
    const tile=Float32Array.from({length:width*width},(_,i)=>rand(1009*width+i)-.5)
    const scale=18/width
    for(let j=0;j<n;j++){
      const v=j*width/n,a=Math.floor(v),b=(a+1)%width,f=ease(v-a)
      for(let i=0;i<n;i++){
        const u=i*width/n,l=Math.floor(u),r=(l+1)%width,k=ease(u-l)
        const t=tile[a*width+l]*(1-k)+tile[a*width+r]*k
        const s=tile[b*width+l]*(1-k)+tile[b*width+r]*k
        values[j*n+i]+=scale*(t+(s-t)*f)
      }
    }
  }
  const encode=s=>Math.max(0,Math.min(255,Math.round(127.5+s*356)))
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const id=j*n+i
    pixels[id*2]=encode(values[j*n+(i+1)%n]-values[j*n+(i+n-1)%n])
    pixels[id*2+1]=encode(values[(j+1)%n*n+i]-values[(j+n-1)%n*n+i])
  }
  const tex=new T.DataTexture(pixels,n,n,T.RGFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipMapLinearFilter
  tex.magFilter=T.LinearFilter;tex.anisotropy=2;tex.needsUpdate=true
  return tex
}

const waves=`
  uniform float clock;
  varying vec3 pos;
  varying vec2 swell;
  varying vec4 projected;
  uniform mat4 across;
  void main(){
    vec2 q=position.xz;
    vec2 f=q*q,g=f*f;
    vec2 p=q*(9.+f*100.+g*g*1380.)+modelMatrix[3].xz;
    const vec4 first=vec4(${swells[0]}),second=vec4(${swells[1]});
    vec2 k=first.xy,l=second.xy;
    float a=dot(k,p)-clock*first.z,b=dot(l,p)-clock*second.z;
    float falloff=1.-smoothstep(12.,36.,length(p-cameraPosition.xz));
    falloff*=1.-smoothstep(19.,40.,cameraPosition.y-modelMatrix[3].y);
    float h=(first.w*sin(a)+second.w*sin(b))*falloff;
    swell=-(first.w*k*cos(a)+second.w*l*cos(b))*falloff;
    pos=vec3(p.x,modelMatrix[3].y+h,p.y);
    projected=across*vec4(p.x,modelMatrix[3].y,p.y,1.);
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }`
const finish=`
  varying vec3 pos;
  varying vec2 swell;
  varying vec4 projected;
  uniform float mirrorWeight;
  uniform sampler2D coast;
  uniform sampler2D waveMap;
  uniform float channel;
  uniform vec3 vessels[4];
  uniform vec4 trace[${taps}];
  uniform vec4 rings[${ringCap}];
  vec2 ripples(vec2 q){
    return texture2D(waveMap,q).rg*2.-1.;
  }
  void main(){
    vec3 v=pos-cameraPosition;
    float d=length(v);
    v/=d;
    vec2 p=pos.xz;
    vec2 a=ripples(p*vec2(.012,.026)+vec2(.005,-.015)*clock);
    vec2 b=ripples(mat2(.045,.059,-.026,.087)*p+vec2(.021,-.018)*clock);
    vec2 c=ripples(mat2(.187,.082,-.166,.30)*p-vec2(.046,.058)*clock);
    vec2 slope=swell+.103*a+.082*b+.058*c;
    float wetSurface=abs(p.y-channel)>151.?1.:smoothstep(10.,13.,abs(mod(p.x+300.,600.)-300.));
    float ring=rainRing(p,d)*wetSurface;
    if(front.z>.01&&d<64.){
      vec2 storm=ripples(p*.873-vec2(.114,.287)*clock);
      slope+=storm*(.17*front.z*wetSurface+.37*ring);
    }
    float spume=0.;
    if(abs(p.y-channel)<100.&&d<456.){
      for(int i=0;i<4;i++){
        vec3 ship=vessels[i];
        vec2 local=p-ship.xy;
        float aft=9.78-local.x*ship.z;
        if(aft<0.||aft>126.||abs(local.y)>38.)continue;
        float side=abs(local.y),chop=b.x*.38+c.y*.27;
        float run=smoothstep(.0,4.,aft)*(1.-smoothstep(11.,126.,aft));
        float beam=min(2.79,aft*.81);
        float trail=side-beam-.257*max(0.,aft-3.4)+chop;
        float wake=run*(1.-smoothstep(.08,1.13+.047*aft,abs(trail)));
        float bow=run*(1.-smoothstep(.0,.73,abs(side-beam)+chop*.35))*(1.-smoothstep(6.,22.,aft));
        float wash=smoothstep(17.,22.,aft)*(1.-smoothstep(21.,108.,aft))
          *(1.-smoothstep(.63,2.47+aft*.064,side+chop));
        float white=max(max(.91*bow,wash),wake*.82);
        float curls=smoothstep(-.69,.59,chop+.61*a.x+.36*c.x);
        spume=max(spume,white*(.19+curls*.89)*(1.-smoothstep(260.,456.,d)));
        slope+=vec2(-ship.z*.12,sign(local.y)*.24)*wake*cos(trail*4.8);
        slope+=(a+b)*(.17*wash+.18*bow);
        slope*=1.-.55*(1.-smoothstep(2.,4.,side))*smoothstep(.0,6.,aft)*(1.-smoothstep(18.,22.,aft));
      }
    }
    if(d<26.&&rings[0].w>0.){
      for(int i=0;i<${ringCap};i++){
        vec4 cut=rings[i];
        if(cut.w==0.)break;
        vec2 delta=p-cut.xy;
        float radius=length(delta);
        float phase=(radius-.031-cut.z*1.76+.017*a.y)/(.034+.09*cut.z);
        float energy=cut.w*(1.-smoothstep(.04,${ringLife},cut.z));
        float ripple=energy*(1.-smoothstep(.27,2.7,abs(phase)));
        slope+=ripple*.27*sin(phase*3.4)*delta/max(.01,radius);
        spume=max(spume,ripple*.41*(1.-smoothstep(.1,.8,abs(phase))));
      }
    }
    if(d<6.&&trace[0].w!=0.){
      float strongest=0.;
      vec2 push=vec2(0.);
      for(int i=1;i<${taps};i++){
        vec4 last=trace[i-1],before=trace[i];
        if(before.w*last.w<=0.||before.z-last.z>.05)break;
        vec2 axis=before.xy-last.xy;
        float u=clamp(dot(p-last.xy,axis)/max(dot(axis,axis),.00001),0.,1.);
        vec4 segment=mix(last,before,u);
        vec2 r=p-segment.xy;
        float width=.027+segment.z*1.92;
        float arc=length(r)/width+.21*c.x;
        float strength=abs(segment.w)*(1.-smoothstep(.057,.15,segment.z));
        float curl=(1.-smoothstep(.91,1.96,arc))*strength;
        if(curl>strongest){
          strongest=curl;
          push=.29*curl*sin(arc*5.1)*r/width;
        }
        float lip=1.-smoothstep(.04,.34,abs(arc-1.08));
        spume=max(spume,curl*(.95-.55*smoothstep(.13,.94,arc)+.55*lip));
      }
      slope+=push;
      // Round beads of foam and two fine wavelets along the quill track.
      if(spume>.001){
        vec2 foam=p+clock*vec2(.034,-.047);
        float tuft=.57*noise(foam*24.)+.43*noise(foam*115.);
        spume*=smoothstep(.22,.646,tuft+.12*b.x);
        slope+=(tuft-.5)*spume*.69;
      }
    }
    vec3 n=normalize(vec3(slope.x,1.,slope.y));
    vec3 ray=reflect(v,n);
    float glancing=1.-clamp(dot(-v,n),0.,1.);
    float fresnel=.155+.695*pow(glancing,3.7);
    // Wave faces refract light into the first metre of water. Break up
    // the straight cuts of the building shadows at a low sun angle.
    vec2 bend=(a*.54+b*.38+c*.18)*(.59+1.45*(1.-sun.y));
    float light=lit(pos+vec3(bend.x,0.,bend.y));
    float depth=noise(p*vec2(.031,.052)+clock*.029);
    vec3 base=mix(vec3(.054,.219,.263),vec3(.103,.354,.383),depth);
    base*=.731+.325*light+.16*slope.y;
    vec3 reflection=sky(ray);
    if(mirrorWeight>.0){
      vec2 uv=.5+.5*projected.xy/max(.01,projected.w);
      uv+=slope*vec2(.13,.33)*(.68+.32*glancing)*mix(.48,1.,smoothstep(.8,3.,d));
      vec2 border=smoothstep(vec2(.0),vec2(.055),min(uv,1.-uv));
      vec4 sampleColor=texture2D(coast,uv)*mirrorWeight*border.x*border.y;
      reflection=reflection*(1.-sampleColor.a)+sampleColor.rgb;
    }
    vec3 color=mix(surfaceLight(base,pos),reflection,fresnel);
    vec3 halfLight=normalize(sun-v);
    float highlight=max(0.,dot(n,halfLight));
    float gleam=pow(highlight,88.)*.41+pow(highlight,680.)*1.83;
    color+=light*gleam*discTint*directShare()*(.48+.52*cycleLight.x)*(1.-smoothstep(70.,390.,d));
    vec2 channelPos=abs(vec2(mod(pos.x+300.,600.)-300.,pos.z-channel));
    vec2 pier=abs(channelPos-vec2(11.,75.))-vec2(4.,7.);
    vec2 foot=abs(channelPos-vec2(11.,146.))-vec2(1.29,2.33);
    float wall=max(channelPos.x-11.,106.-channelPos.y);
    float bank=min(min(149.-channelPos.y,max(foot.x,foot.y)),min(wall,max(pier.x,pier.y)));
    if(abs(pos.z-channel)<151.&&bank<2.4){
      float edge=bank+.19*sin(p.x*2.+clock*3.2)+.22*a.y;
      float froth=(1.-smoothstep(.12,1.7,edge))*smoothstep(-.28,.43,b.y+c.x*.53);
      color=mix(color,vec3(.82,.91,.92)*surfaceTint*(.54+.44*light),froth*.72);
    }
    color=mix(color,vec3(.812,.94,.984)*surfaceTint,.92*spume*(.65+.35*light));
    color+=.347*ring*surfaceTint;
    color*=mix(1.,wingShade(pos,light),.66);
    gl_FragColor=vec4(airPath(color,pos),1.);
  }`

export function water(scene,renderer,u,shading){
  const view=new T.PerspectiveCamera()
  // Layer 1 contains the substantial structures, without traffic, foliage,
  // sky or the water itself. Transparent pixels fall back to the reflected sky.
  view.layers.set(1)
  view.layers.enable(4)
  const across=new T.Matrix4(),dir=new T.Vector3(),clear=new T.Color()
  const map=new T.WebGLRenderTarget(1,1)
  const trace=Array.from({length:taps},()=>new T.Vector4(0,0,0,0))
  const rings=Array.from({length:ringCap},()=>new T.Vector4(0,0,0,0))
  const crests=splashes(scene,u,shading)
  const droplets=spray(scene,trace,rings,u)
  const boats=crossings.filter(route=>!route.rail)
  const craft=boats.map(()=>new T.Vector3()),point=new T.Vector3()
  const uniforms={...u,vessels:{value:craft},trace:{value:trace},rings:{value:rings},waveMap:{value:slopes()},across:{value:across},channel:{value:riverCenter},
    mirrorWeight:{value:0},coast:{value:map.texture}}
  const surface=new T.PlaneGeometry(2,2,84,84).rotateX(-Math.PI/2)
  const distant=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2)
  const sea=new T.Mesh(distant,
    new T.ShaderMaterial({uniforms,vertexShader:waves,fragmentShader:shading+finish}))
  sea.frustumCulled=false
  sea.renderOrder=2
  scene.add(sea)
  return (cam,preview,s)=>{
    crests(s,preview)
    droplets(s,cam,preview)
    const eye=cam.position
    const center=eye.z+wrap(riverCenter-eye.z)
    const pond=Math.hypot(Math.max(0,Math.abs(wrap(eye.x-lake.x))-lake.rx-80),
      Math.max(0,Math.abs(wrap(eye.z-lake.z))-lake.rz-72))
    const off=Math.min(pond,Math.max(0,Math.abs(eye.z-center)-halfSpan))
    const range=Math.hypot(off,eye.y-seaY)
    sea.visible=range<970
    // Outside the near swell, both meshes are mathematically flat.
    sea.geometry=off>38||eye.y-seaY>=40?distant:surface
    sea.position.set(Math.round(eye.x),seaY,Math.round(eye.z))
    sea.updateMatrixWorld()
    uniforms.channel.value=center
    for(let i=0;i<boats.length;i++){
      transitPosition(boats[i],u.clock.value,eye,point)
      craft[i].set(point.x,point.z,boats[i].dir)
    }
    cam.getWorldDirection(dir)
    const retreat=T.MathUtils.smoothstep(off,28,88)*T.MathUtils.smoothstep(dir.z*Math.sign(eye.z-center),.74,.95)
    const weight=preview?0:(1-retreat)*(1-T.MathUtils.smoothstep(range,125,310))
    uniforms.mirrorWeight.value=weight
    if(!weight)return
    if(s.y<seaY+2.4)view.layers.enable(3)
    else view.layers.disable(3)
    const span=Math.min(512,Math.round(Math.max(renderer.domElement.width,renderer.domElement.height)/2))
    map.setSize(Math.max(1,Math.round(span*Math.min(1,cam.aspect))),Math.max(1,Math.round(span/Math.max(1,cam.aspect))))
    view.position.copy(eye);view.position.y=2*seaY-eye.y
    dir.y*=-1
    view.up.set(0,1,0).applyQuaternion(cam.quaternion)
    view.up.y*=-1
    view.lookAt(dir.add(view.position))
    view.updateMatrixWorld()
    view.projectionMatrix.copy(cam.projectionMatrix)
    // Overscan keeps the reflected shoreline on screen as the surface rolls.
    view.projectionMatrix.elements[0]*=.88
    view.projectionMatrix.elements[5]*=.84
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert()
    across.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse)
    const alpha=renderer.getClearAlpha()
    renderer.getClearColor(clear)
    renderer.setRenderTarget(map);renderer.setClearColor(0,0)
    renderer.render(scene,view)
    renderer.setRenderTarget(null);renderer.setClearColor(clear,alpha)
  }
}
