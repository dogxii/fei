import * as T from '../lib/three.js'

import {extent} from '../config/balance.js'
import {columns,rows,field} from '../entities/ridge.js'
import {cloudBase,cloudTop} from '../entities/clouds.js'

// The same height field anchors both the walking surface and the air.
// Filtered half floats are enough for the soft lower edge of the mist.
function snowMap(){
  const heights=field(),raw=new Uint16Array(heights.length)
  for(let i=0;i<heights.length;i++)raw[i]=T.DataUtils.toHalfFloat(heights[i])
  const map=new T.DataTexture(raw,columns,rows+1,T.RedFormat,T.HalfFloatType)
  map.magFilter=map.minFilter=T.LinearFilter
  map.wrapS=T.RepeatWrapping;map.needsUpdate=true
  return map
}
function eddies(){
  const pixels=new Uint8Array(128*128)
  let state=2623
  for(let i=0;i<pixels.length;i++){
    state=Math.imul(1664525,state)+1013904223|0
    pixels[i]=state>>>24
  }
  const map=new T.DataTexture(pixels,128,128,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
// Integrate the actual depth map along camera rays. Four intervals make
// close objects cut off the light behind them. They also keep the cost
// independent of overdraw in a forest or through the trusses of a bridge.
export const airLight=`
  uniform sampler2D beamMap,flurryMap,cloudMap;
  uniform vec2 pixel;
  uniform float alpineAir;
  uniform vec3 passLight;
  vec3 scatter(vec3 c,vec3 ray,float d){
    if(pixel.x<=0.||d<1.25)return c;
    vec4 beams=texture2D(beamMap,gl_FragCoord.xy*pixel);
    vec4 volume=clamp((vec4(d)-vec4(1.25,14.,38.,79.))/vec4(12.75,24.,41.,75.),0.,1.);
    float litPath=dot(beams*volume,vec4(.175,.264,.31,.251));
    float alignment=max(0.,dot(ray,sun));
    float forward=pow(alignment,14.);
    float density=mix(.53,1.,alpineAir);
    float shafts=directShare()*(.176+.824*cycleLight.x)*litPath*(.066+.33*forward+.128*pow(alignment,60.))*density;
    vec3 light=mix(vec3(.776,.845,.921),discTint,pow(alignment,4.));
    if(alpineAir>.001){
      vec4 ice=texture2D(flurryMap,gl_FragCoord.xy*pixel);
      float amount=dot(ice*volume,vec4(.47,.69,.98,1.31))*alpineAir;
      vec3 glow=mix(vec3(.653,.764,.923),vec3(1.,.929,.832),min(1.,dot(beams,vec4(.195))+.57*forward));
      // The canopy takes away warm, direct light. Keep the nearby snow
      // legible, and let shafts show through the windblown spindrift.
      float grove=passLight.x*cycleLight.x;
      c*=1.-vec3(.235,.158,.075)*grove*(1.-smoothstep(18.,108.,d));
      glow=mix(glow,vec3(.574,.688,.802)+discTint*litPath*(.11+.36*forward),.78*grove);
      c=mix(c,glow*surfaceTint,1.-exp(-amount*1.37));
      shafts*=1.+grove*.91+passLight.y*.57;
    }
    if(cameraPosition.y>205.){
      // The opacity-weighted depth interval keeps the near side of a
      // rock face clear when a high cloud is actually beyond it.
      vec4 cloud=texture2D(cloudMap,gl_FragCoord.xy*pixel);
      vec3 cell=cloud.yzw/max(.004,cloud.x);
      float mid=cell.y*700.,span=max(4.,cell.z*425.);
      float portion=smoothstep(max(1.,mid-span),mid+span,d);
      float sunward=pow(alignment,8.)*directShare();
      vec3 crest=mix(vec3(.919,.953,1.),discTint,.14+.33*cycleLight.y);
      vec3 bank=mix(vec3(.349,.45,.586),crest,cell.x)*surfaceTint;
      bank+=discTint*sunward*(.135+.36*(1.-cloud.x))*cycleLight.x;
      float nearby=1.-.84*smoothstep(177.,576.,mid);
      c=mix(c,bank,cloud.x*portion*nearby*smoothstep(205.,267.,cameraPosition.y));
    }
    return c+light*shafts*(1.-.79*c);
  }
`
export function sunlight(renderer,u){
  const map=new T.WebGLRenderTarget(1,1,{depthBuffer:false,count:3})
  const pixel=new T.Vector2()
  u.pixel={value:pixel}
  u.beamMap={value:map.texture}
  u.flurryMap={value:map.textures[1]}
  u.cloudMap={value:map.textures[2]}
  u.passLight={value:new T.Vector3()}
  u.alpineAir={value:0}
  u.elevation={value:snowMap()}
  const screen=new T.Scene()
  const sampler=new T.ShaderMaterial({uniforms:{sunMatrix:u.sunMatrix,shade:u.shade,
    vapor:u.vapor,front:u.front,airflow:u.airflow,sun:u.sun,
    densitySteps:{value:4},clock:u.clock,alpineAir:u.alpineAir,elevation:u.elevation,eddies:{value:eddies()},
    rayBasis:{value:new T.Matrix3()},lens:{value:new T.Matrix4()}},
    depthWrite:false,depthTest:false,
    vertexShader:`uniform mat3 rayBasis;uniform mat4 lens;varying vec3 direction;
      void main(){
        direction=rayBasis*(lens*vec4(position.xy,.4,1.)).xyz;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`uniform mat4 sunMatrix;uniform sampler2D shade;varying vec3 direction;
      uniform int densitySteps;layout(location=1) out vec4 flurries;
      layout(location=2) out vec4 cloud;
      uniform vec3 airflow,sun;
      uniform vec4 front;
      uniform sampler2D vapor;
      uniform float clock,alpineAir;
      uniform sampler2D elevation,eddies;
      // Same moving cells as cloudDensity(). Integrate only the slab
      // between the two possible cloud limits, never the whole sky.
      vec4 bank(vec3 dir,float jitter){
        float inv=1./(abs(dir.y)<.0001?.0001:dir.y);
        vec2 range=(vec2(${cloudBase}.,${cloudTop}.)-cameraPosition.y)*inv;
        float start=max(1.6,min(range.x,range.y));
        float end=min(680.,max(range.x,range.y));
        if(start>=end)return vec4(0.);
        float total=0.,light=0.,mean=0.,square=0.;
        int steps=densitySteps*6;
        for(int i=0;i<steps;i++){
          float l=float(i)/float(steps),r=float(i+1)/float(steps);
          float lengthStep=(end-start)*(r-l)*(.43+.57*(r+l));
          float d=start+(end-start)*l*(.43+.57*l)+lengthStep*jitter;
          vec3 p=cameraPosition+dir*d;
          vec2 uv=(p.xz-airflow.xy)/${extent}.;
          float broad=textureLod(vapor,3.*uv+vec2(.37,.19),0.).r;
          float curl=textureLod(vapor,9.*uv+p.y*vec2(.00091,-.00163),0.).r;
          vec2 wisps=23.*uv+p.y*vec2(-.0014,.0028);
          float wisp=textureLod(vapor,wisps,0.).r;
          float cell=.53*broad+.31*curl+.16*wisp;
          float center=266.+45.*(broad-.44)+24.*(curl-.5)+14.*(wisp-.5);
          float width=10.+14.*front.x+22.*(cell-.43);
          float mass=smoothstep(.432,.621,cell+.25*front.x)*smoothstep(-3.,7.,width-abs(p.y-center));
          if(mass<.001)continue;
          float a=(1.-total)*(1.-exp(-.054*mass*lengthStep*(1.-smoothstep(360.,680.,d))));
          float top=smoothstep(-.57,1.,(p.y-center)/max(3.,width));
          // Probe the up-light side of each lobe. Evening light grazes
          // the sides, midday light falls on the crests.
          float overhang=textureLod(vapor,9.*uv+p.y*vec2(.00091,-.00163)+sun.xz*.045,.5).r;
          float edge=textureLod(vapor,wisps+sun.xz*.061,.4).r;
          light+=a*clamp(.21+.68*top+1.57*(curl-overhang)+.76*(wisp-edge)+.22*sun.y,.035,1.);
          mean+=a*d;square+=a*d*d;total+=a;
          if(total>.993)break;
        }
        float spread=sqrt(max(0.,square*total-mean*mean));
        return vec4(total,light,mean/700.,1.81*spread/425.);
      }
      float drift(vec3 p){
        vec2 uv=vec2((p.x+1.)/${extent}.,(mod(p.z-400.,${extent}.)+1.)/1002.);
        float surface=texture(elevation,uv).x;
        float dy=p.y-surface;
        if(dy<-.46||dy>49.||surface<30.)return 0.;
        vec2 wind=p.xz-vec2(2.36,.47)*clock;
        vec2 q=vec2(wind.x,wind.y+.37*wind.x)+vec2(.371,.652)*dy;
        float band=texture(eddies,q*vec2(.00036,.00066)).x;
        float fold=texture(eddies,q*vec2(.0011,.0021)+vec2(.00056*clock,0.)).x;
        float fine=texture(eddies,q*vec2(.0031,.0056)+dy*.003).x;
        float swirl=band*.56+fold*.31+fine*.13;
        float curl=smoothstep(.455,.858,swirl);
        float moisture=1.-smoothstep(.17,5.6+9.3*curl,max(0.,dy));
        // A crosswind lifts snow from the two shoulders over the last
        // lip. The veil is thickest above a low pilot's line of travel.
        vec2 local=mod(p.xz-vec2(0.,636.)+${extent/2}.,${extent}.)-${extent/2}.;
        float pass=(1.-smoothstep(21.,67.,abs(local.x)))*(1.-smoothstep(27.,55.,abs(local.y+local.x*.26)));
        float loft=pass*smoothstep(.1,9.,dy)*(1.-smoothstep(21.+17.*swirl,49.,dy));
        float lift=loft*(.26+.93*smoothstep(.24,.76,swirl))*(.84+.24*airflow.z);
        return (curl*moisture+lift)*smoothstep(-.46,.45,dy)*smoothstep(30.,73.,surface);
      }
      float sampleLight(vec3 coord){
        float edge=max(abs(coord.x-.5),abs(coord.y-.5));
        float lit=step(coord.z-.00032,texture2D(shade,coord.xy).r);
        return mix(lit,.66,smoothstep(.43,.49,edge));
      }
      void main(){
        vec3 origin=(sunMatrix*vec4(cameraPosition,1.)).xyz*.5+.5;
        vec3 ray=mat3(sunMatrix)*normalize(direction)*.5;
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        vec4 c=vec4(0.),mist=vec4(0.);
        vec3 axis=normalize(direction);
        for(int i=0;i<8;i++){
          float f=(float(i)+jitter)/8.;
          c.x+=sampleLight(origin+ray*(1.25+f*12.75));
          c.y+=sampleLight(origin+ray*(14.+f*24.));
          c.z+=sampleLight(origin+ray*(38.+f*41.));
          c.w+=sampleLight(origin+ray*(79.+f*75.));
        }
        if(alpineAir>.001){
          // One height lookup per step. A uniform sample budget keeps
          // mobile compilers from unrolling all the turbulence lookups.
          vec4 starts=vec4(1.25,14.,38.,79.);
          vec4 spans=vec4(12.75,24.,41.,75.);
          for(int i=0;i<densitySteps*4;i++){
            int band=i/densitySteps;
            float f=(float(i%densitySteps)+jitter)/float(densitySteps);
            float d=starts[band]+spans[band]*f;
            mist[band]+=drift(cameraPosition+axis*d);
          }
        }
        gl_FragColor=c*.125;
        flurries=mist/float(densitySteps);
        cloud=cameraPosition.y>205.?bank(axis,.442+.116*jitter):vec4(0.);
      }`})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),sampler)
  quad.frustumCulled=false
  screen.add(quad)
  return (cam,air,idle)=>{
    pixel.set(0,0)
    if(idle)return
    u.alpineAir.value=air
    const {width,height}=renderer.domElement
    const ratio=Math.min(.23,236/Math.max(width,height))
    map.setSize(Math.max(1,Math.round(width*ratio)),Math.max(1,Math.round(height*ratio)))
    cam.updateMatrixWorld()
    sampler.uniforms.rayBasis.value.setFromMatrix4(cam.matrixWorld)
    sampler.uniforms.lens.value.copy(cam.projectionMatrixInverse)
    renderer.setRenderTarget(map)
    renderer.render(screen,cam)
    renderer.setRenderTarget(null)
    pixel.set(1/width,1/height)
  }
}
