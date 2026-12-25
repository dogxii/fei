import * as T from '../lib/three.js'
import {windX,windZ} from '../entities/weather.js'
import {summitLine} from './skyline.js'
import {vaporField,cloudSize} from '../entities/clouds.js'

function turbulence(){
  const field=vaporField(),n=cloudSize
  const t=new T.DataTexture(field,n,n,T.RGFormat)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true
  t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}
export function daylight(u){
  const edge=new T.DataTexture(summitLine,summitLine.length,1,T.RedFormat)
  edge.magFilter=edge.minFilter=T.LinearFilter;edge.wrapS=T.MirroredRepeatWrapping
  edge.needsUpdate=true
  const daylight=new T.Vector4(),front=new T.Vector4(),airflow=new T.Vector3()
  const squall=new T.Vector4()
  const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const ambient=new T.Vector3(),horizon=new T.Vector3(),high=new T.Vector3()
  const glow=new T.Vector3(),palette=new T.Vector3()
  Object.assign(u,{edgeMap:{value:edge},vapor:{value:turbulence()},cycleLight:{value:daylight},
    front:{value:front},squall:{value:squall},airflow:{value:airflow},surfaceTint:{value:ambient},horizonTint:{value:horizon},
    zenithTint:{value:high},discTint:{value:glow}})
  return w=>{
    u.sun.value.set(w.x,w.y,w.z)
    const {day,gold,lamps,disc,cover,mist,fall,wet}=w
    const evening=gold*(.5-.5*Math.cos((w.hour-6)*Math.PI/12))
    const storm=cover*cover
    daylight.set(day,gold,lamps,disc)
    front.set(cover,mist,fall,wet)
    squall.set(Math.sin(w.bearing),-Math.cos(w.bearing),reduce?.matches?0:w.glow,w.rainbow)
    airflow.set(w.travel*windX,w.travel*windZ,w.wind)
    ambient.set(.248,.365,.536).lerp(palette.set(1.01,.998,.985),day)
    ambient.x+=.049*gold+.092*evening
    ambient.y-=.033*gold+.081*evening
    ambient.z-=.075*gold+.044*evening
    ambient.lerp(palette.set(.226+.453*day,.301+.465*day,.45+.382*day),storm*.95)
    horizon.set(.126,.199,.321).lerp(palette.set(.642,.766,.875),day)
    horizon.lerp(palette.set(.944,.738-.143*evening,.561+.041*evening),gold*.79)
    horizon.lerp(palette.set(.157+.419*day,.215+.424*day,.31+.396*day),storm)
    high.set(.01,.025,.081).lerp(palette.set(.088,.333,.609),day)
    high.lerp(palette.set(.105,.19,.429),.4*gold)
    glow.set(.612,.769,1.).lerp(palette.set(1.,.936,.782),day)
    glow.lerp(palette.set(1.,.716-.262*evening,.383-.199*evening),gold)
  }
}

// x,y,z,w = daylight, low sun, city light, visibility of the disc.
// Guards let close-up materials share the lighting without the distant sky.
export const localLight=`
#ifndef FEI_LOCAL_LIGHT
#define FEI_LOCAL_LIGHT
  uniform vec4 cycleLight,front;
  uniform vec3 airflow,surfaceTint,discTint;
  uniform sampler2D vapor;
  float directShare(){
    return (1.-.91*front.x*front.x)*(.38+.62*cycleLight.w);
  }
  float sunBreak(vec3 p){
    float layer=front.x;
    if(layer<.17||layer>.94)return 1.;
    vec2 q=(p.xz-airflow.xy+vec2(.32,-.64)*(370.-p.y))*.00083;
    float density=textureLod(vapor,q,1.6).r;
    float cover=smoothstep(.63,.84,density+(layer-.44)*.43);
    return 1.-cover*.28*smoothstep(.17,.49,layer)*(1.-smoothstep(.7,.94,layer));
  }
  vec3 surfaceLight(vec3 rgb,vec3 p){
    vec3 c=rgb*surfaceTint*sunBreak(p);
    return c+vec3(.008,.016,.027)*(1.-cycleLight.x);
  }
#endif
`

export const skyLight=`
  uniform sampler2D edgeMap;
  uniform vec4 squall;
  uniform vec3 zenithTint,horizonTint;
  float twinkle(vec3 ray,float height){
    vec2 q=ray.xz*(93./(1.+height));
    vec2 cell=floor(q);
    float pick=hash(cell),density=smoothstep(.876,.991,pick);
    vec2 f=fract(q)-.12-.76*vec2(hash(cell+7.3),hash(cell-19.1));
    float blur=clamp(.08*length(dFdx(q)+dFdy(q)),.0,.064);
    float core=1.-smoothstep(.008,.078+blur,length(f));
    return density*core*(.58+.19*sin(clock*1.94+pick*2371.));
  }
  vec3 cloudLayer(vec3 skyColor,vec3 ray,float sunRay,float openSky){
    float amount=front.x,ht=ray.y;
    float a=smoothstep(.13,.43,amount)*openSky;
    if(a<.001)return skyColor;
    vec2 span=ray.xz*(max(68.,472.-cameraPosition.y)/(.19+.96*max(0.,ht)));
    vec2 q=(span+cameraPosition.xz-airflow.xy)*.00083;
    vec2 r=q*4.13+airflow.yx*.00054;
    float field=texture2D(vapor,q).r;
    float grain=texture2D(vapor,r).r;
    float cloud=.74*field+.26*grain+.78*amount-.36;
    float opacity=smoothstep(.477,.61,cloud);
    float glow=pow(sunRay,9.);
    float edge=1.-smoothstep(.53,.793,cloud);
    float depth=smoothstep(.5,.99,cloud);
    vec3 base=mix(vec3(.126,.164,.256),vec3(.878,.906,.94),cycleLight.x);
    base=mix(base,horizonTint,.53*cycleLight.y+.28*front.y);
    vec3 color=base*(1.046-.535*depth+.32*(grain-.5));
    color+=edge*glow*discTint*(.22+.18*cycleLight.x)*(1.-.56*front.x);
    color+=.072*glow*discTint*(1.-front.z);
    return mix(skyColor,color,a*opacity);
  }
  vec3 skyMix(vec3 ray,vec3 nearColor,float blend) {
    float ht=ray.y;
    float az=atan(ray.x,-ray.z)/3.14159265;
    vec2 uv=vec2(az+.511,clamp(.416+ht*.886,.01,.992));
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    dx.x-=2.*round(dx.x*.5);dy.x-=2.*round(dy.x*.5);
    if(blend<=0.)return nearColor;
    float day=cycleLight.x,gold=cycleLight.y;
    float storm=front.x*front.x;
    float cutoff=1.-(132.+texture2D(edgeMap,vec2(uv.x,.5)).r*255.)/624.;
    float openSky=smoothstep(cutoff-.004,cutoff+.006,uv.y);
    vec3 ridge=textureGrad(summits,uv,dx,dy).rgb;
    float light=clamp(dot(ray,sun),0.,1.);
    float nearSun=pow(light,5.);
    float y=max(0.,ht);
    float above=smoothstep(-.08,.96,pow(y,.598));
    vec3 air=mix(horizonTint,zenithTint,above);
    // Retain the original fine high clouds, but not their baked orange colour.
    vec2 highUV=vec2(uv.x-airflow.x*.000033,clamp(.01+ht*.92,.014,.99));
    vec3 detail=textureGrad(clouds,highUV,dx,dy).rgb;
    float filament=smoothstep(.20,.69,ht)*smoothstep(.24,.88,detail.r);
    air=mix(air,vec3(.867,.912,.962)*surfaceTint,filament*.62);
    float skyRough=ridge.g-.5*(ridge.r+ridge.b);
    air+=vec3(.064+.18*skyRough,.054+.23*skyRough,.047+.29*skyRough)*day*(1.-above);
    air=mix(air,ridge,.74*gold*day*(1.-smoothstep(.17,.49,y))*(1.-storm));
    if(day<.93&&openSky>0.)air+=twinkle(ray,y)*smoothstep(.04,.39,y)*(1.-day)*vec3(.86,.935,1.);
    vec3 snow=mix(ridge,vec3(dot(ridge,vec3(.266,.63,.104)))*vec3(.954,1.,1.078),.77*(1.-gold*day)+.17*storm);
    snow=mix(snow*surfaceTint,air,.103+.27*storm);
    snow=mix(snow,horizonTint,.82*(1.-smoothstep(-.19,.045,ht)));
    vec3 col=mix(snow,air,openSky);
    float disc=smoothstep(.999763,.99982,light);
    float radiance=.156*nearSun+.307*pow(light,76.)+.52*pow(light,715.);
    float transmission=(1.-.902*storm)*(.3+.7*cycleLight.w);
    col+=discTint*radiance*transmission*(.16+.84*openSky)*(.46+.54*day);
    if(disc>0.){
      vec3 disk=mix(vec3(.869,.908,1.),vec3(1.,.959,.796),day);
      float maria=textureLod(vapor,(ray.xz+ray.xy)*13.1,.0).r;
      disk*=1.+(maria-.54)*.51*(1.-day);
      col=mix(col,max(disk,col),disc*openSky*cycleLight.w*(1.-.94*storm));
    }
    col=cloudLayer(col,ray,light,openSky);
    float low=1.-smoothstep(72.,245.,cameraPosition.y);
    float veil=front.y*(.27+.72*low)+.47*storm;
    col=mix(col,horizonTint,min(.961,veil*(1.-.56*smoothstep(.05,.571,ht))));
    if(squall.z>.001&&openSky>.0){
      vec3 core=normalize(vec3(squall.x,.36,squall.y));
      float pulse=pow(max(.0,dot(ray,core)),17.);
      float soft=textureLod(vapor,(ray.xz+ray.yy)*.39,.4).r;
      col+=vec3(.296,.33,.49)*pulse*soft*openSky*squall.z;
    }
    if(squall.w>.001&&ht>.0){
      // A narrow band centred on the antisolar direction. The outside
      // is red. Fade gently into the distant hills behind the city.
      float arc=(dot(-sun,ray)-.7431)*46.;
      vec3 spectral=exp(-2.34*pow(abs(vec3(arc)-vec3(.05,.53,.99)),vec3(2.)));
      float thin=.72+.28*textureLod(vapor,ray.xz*.84,.77).x;
      col+=spectral*vec3(.183,.16,.167)*squall.w*thin*smoothstep(.019,.14,ht);
    }
    col+=cycleLight.z*vec3(.044,.021,.018)*(1.-smoothstep(.012,.39,y));
    return mix(nearColor,col,blend);
  }
  vec3 sky(vec3 ray){return skyMix(ray,vec3(0.),1.);}
  // Short capillary rings at the drop impact, in metres on ground or water.
  float rainRing(vec2 p,float d){
    if(front.z<.016||d>11.)return 0.;
    vec2 q=p*2.73;
    vec2 cell=floor(q);
    float phase=clock*1.624+hash(cell);
    float t=fract(phase);
    cell+=floor(phase)*.97;
    vec2 offset=fract(q)-.28-.44*vec2(hash(cell+3.11),hash(cell-11.13));
    float wave=abs(length(offset)-.184*t);
    float amount=smoothstep(.36,.85,hash(cell+7.3));
    amount*=smoothstep(.21,.84,texture2D(vapor,p*.06).r);
    return (1.-smoothstep(.004,.021+.003*d,wave))*smoothstep(.0,.18,t)*(1.-t)*amount*front.z*(1.-smoothstep(3.,11.,d));
  }
  vec3 airPath(vec3 rgb,vec3 pos){
    vec3 v=pos-cameraPosition;
    float d=length(v);
    vec3 ray=v/max(d,.01);
    float facing=max(dot(ray,sun),0.);
    float beam=directShare()*(.26+.74*cycleLight.x);
    vec3 h=mix(horizonTint,discTint,pow(facing,4.)*beam*.545);
    float low=1.-smoothstep(46.,207.,.62*pos.y+.38*cameraPosition.y);
    float hazeDepth=front.y*(.00176+.0122*low);
    if(front.y>.11&&d>6.){
      // Integrate a drifting bank at two points along the actual line
      // of sight. From above, broken patches reveal the valley floor.
      vec3 a=cameraPosition+v*.35,b=cameraPosition+v*.8;
      float layer=textureLod(vapor,(a.xz-airflow.xy*.48+a.y*.35)*.00211,.7).r;
      float curl=textureLod(vapor,(b.xz-airflow.xy*.57+b.y*.92)*.00428,.7).r;
      float bank=smoothstep(.336,.659,layer*.57+curl*.43);
      hazeDepth*=mix(1.,.52+bank*.852,smoothstep(.11,.72,front.y));
    }
    float fog=.00114+.00049*low+hazeDepth+front.z*.00187;
    float f=1.-exp(-max(0.,d-6.)*fog);
    h+=vec3(.077,.032,.006)*cycleLight.z*low*(1.-smoothstep(.055,.29,ray.y));
    vec3 c=mix(rgb,h,f);
    c+=pow(facing,26.)*min(.196,d*.00079)*discTint*beam;
    return scatter(skyMix(ray,c,smoothstep(674.,966.,d)),ray,d);
  }
  vec3 haze(vec3 rgb,vec3 pos){return airPath(surfaceLight(rgb,pos),pos);}
`
