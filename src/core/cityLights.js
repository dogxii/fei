import * as T from '../lib/three.js'
import {beacon} from '../entities/observatory.js'
import {extent} from '../config/balance.js'

// Only real fixtures emit halos. One depth-tested batch for the whole city,
// including the suspended pin lights on the sockets of each bridge.
export function cityLights(scene,districts,u){
  const points=[],types=[]
  function add(x,y,z,type){
    points.push(x,y,z)
    types.push(type)
  }
  for(const {main,detail,cx,cz} of districts){
    for(const [x,y,z,,,,,k] of main)if(k===13)add(cx+x,y,cz+z,2)
    for(const [x,y,z,w,h,,,k] of detail){
      if(k===15)add(x+cx,y-.13,z+cz,0)
      if(k===14)add(x+cx,y,z+cz,1)
      if(k===12&&w===.83&&h===.54)add(x+cx,y+.18,z+cz,3)
    }
  }
  add(beacon.x,268.7,beacon.z,2)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('fixture',new T.Float32BufferAttribute(types,1))
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:u,vertexShader:`
      uniform float clock;
      uniform vec4 cycleLight,front;
      attribute float fixture;
      varying vec3 radiance;
      varying float core;
      void main(){
        vec3 delta=position-cameraPosition;
        delta.xz-=${extent}.*round(delta.xz/${extent}.);
        float d=length(delta);
        bool beacon=fixture==2.;
        bool lamp=fixture==0.;
        float bulb=lamp?.64:fixture==1.?.15:.59;
        float range=beacon?860.:lamp?408.:fixture==1.?244.:714.;
        float on=smoothstep(.37,1.6,d)*(1.-smoothstep(range*.65,range,d));
        on*=beacon?.29+.7*smoothstep(.44,.98,cos(clock*2.65)):1.;
        vec3 tint=beacon?vec3(1.,.142,.042):lamp?vec3(1.,.686,.397):vec3(1.,.76,.511);
        float k=bulb/max(1.,d);
        float air=exp(-d*(.00061+.0033*front.y));
        radiance=tint*on*air*cycleLight.z*(.62+.51*front.y+.36*front.z);
        core=max(.004,min(.041,k*1.48));
        vec4 v=viewMatrix*vec4(cameraPosition+delta,1.);
        v.xyz*=max(.26,1.-bulb/max(d,.26));
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(12.+k*(lamp?2210.:1470.),7.,104.);
        if(on==0.)gl_Position=vec4(2.,2.,2.,1.);
      }`,fragmentShader:`varying vec3 radiance;varying float core;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float r=dot(q,q);
        float halo=.107*exp(-r*21.)+.23*exp(-r*103.);
        float light=exp(-r/core*1.91);
        gl_FragColor=vec4(radiance,light+halo);
      }`})
  const lights=new T.Points(g,m)
  lights.layers.enable(4)
  lights.frustumCulled=false
  lights.renderOrder=3
  scene.add(lights)
  return ()=>{lights.visible=u.cycleLight.value.z>.001}
}

// The lit part of each tile follows the window spacing of its own facade.
// Window occupancy is stable in local coordinates, even across a city wrap.
export const cityGlow=`
  vec3 roomLight(vec2 tile,vec3 size,float style,vec3 finish,float distanceToEye){
    vec2 scale=style<1.5?vec2(7.,6.93):style<2.5?vec2(7.2,6.4):
      style<3.5?vec2(7.97,7.26):vec2(9.97,7.4);
    vec2 q=vec2(fract(tile.x),1.-fract(tile.y))*.98+.01;
    vec2 pane=q*scale;
    if(style<1.5)pane-=vec2(.008,.093);
    if(style>1.5&&style<2.5)pane+=vec2(-.021,.016);
    vec2 cell=floor(pane)+floor(tile)*vec2(11.,9.)+floor(size.xz*13.);
    float random=hash(cell),floorSeed=hash(vec2(floor(cell.x*.23),cell.y));
    float seed=.79*random+.21*floorSeed;
    float on=smoothstep(.54,.644,seed);
    vec2 uv=fract(pane);
    vec2 margin=abs(uv-.5);
    vec2 halfWidth=style<2.5?vec2(.196,.3):style<3.5?vec2(.332,.252):vec2(.439,.431);
    float aa=.014+min(.11,distanceToEye*.00037);
    vec2 edge=smoothstep(halfWidth-aa,halfWidth+aa,margin);
    float opening=(1.-edge.x)*(1.-edge.y);
    if(style<3.5){
      float mask=smoothstep(.017,.074,finish.b-finish.r+.044);
      if(style<1.5)mask=1.-smoothstep(.293,.576,finish.r);
      if(style>2.5)mask=1.-smoothstep(.38,.71,finish.r);
      opening*=mask;
    }
    float evening=smoothstep(.0,.69,cycleLight.z-.119*random);
    float shade=hash(cell-vec2(2.,17.));
    float blinds=.54+.46*smoothstep(.028+.54*shade,.098+.54*shade,uv.y);
    float frame=.56+.44*smoothstep(.011,.039,abs(uv.y-.5));
    float lamp=1.-smoothstep(.042,.196,distance(uv,vec2(.32+.35*shade,.337)));
    vec3 tint=mix(vec3(1.,.589,.241),vec3(1.,.873,.648),floorSeed);
    if(shade>.855)tint=vec3(.571,.775,.927);
    float depth=(.612+lamp*.65)*frame*blinds;
    float area=.031*smoothstep(183.,362.,distanceToEye);
    float spill=.068*exp(-7.4*dot(margin,margin));
    return tint*(opening*depth+area+spill)*on*evening*(.74+.36*shade);
  }
  // Low amber markers on the inside of the bridge rails. Match the
  // 8 m spacing and the 0.70 m height of the lights above the deck.
  vec3 bridgeLight(vec3 p,vec3 v,float d){
    float z=bridgeStation(p.z);
    vec2 offset=vec2(abs(mod(p.x+50.,100.)-50.)-10.68,mod(z+4.,8.)-4.);
    float cone=1./(1.+dot(offset,offset)*.91);
    float glow=.25*cone*cone*(1.-smoothstep(144.,148.,abs(z)));
    if(front.w>.005&&d<54.&&v.y<0.){
      vec2 hit=p.xz+v.xz*.70/max(.085,-v.y);
      float along=bridgeStation(hit.y);
      vec2 delta=vec2(abs(mod(hit.x+50.,100.)-50.)-10.68,mod(along+4.,8.)-4.);
      delta/=vec2(.32+.022*d,1.08+.062*d);
      glow+=.49*front.w*exp(-dot(delta,delta))*(1.-smoothstep(144.,147.,abs(along)))
        *(.39+.93*texture2D(vapor,p.xz*vec2(.037,.18)).g)*(1.-smoothstep(23.,54.,d));
    }
    return vec3(1.,.583,.236)*glow*cycleLight.z;
  }
  vec3 streetLight(vec3 p,vec3 v,float d){
    vec2 lane=vec2(abs(mod(p.x+50.,100.)-50.),mod(p.z,100.));
    vec2 offset=vec2(lane.x-7.91,lane.y-(lane.y<33.?13.:lane.y<70.?53.:87.));
    float cone=1./(1.+dot(offset,offset)*.037);
    vec3 tint=vec3(.348,.219,.093)*cone*cone;
    if(front.w>.005&&d<125.){
      float grit=texture2D(vapor,p.xz*vec2(.018,.053)).g;
      vec2 hit=p.xz+v.xz*6.59/max(.14,-v.y);
      vec2 gap=vec2(abs(mod(hit.x+50.,100.)-50.)-7.91,mod(hit.y,100.));
      gap.y-=gap.y<33.?13.:gap.y<70.?53.:87.;
      float width=.72+.041*d;
      gap/=vec2(width,4.3+width);
      tint+=vec3(.764,.512,.243)*(grit*.94+.22)*front.w*exp(-dot(gap,gap))*(1.-smoothstep(63.,125.,d));
    }
    return tint*cycleLight.z;
  }
`
