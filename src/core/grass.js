import * as T from '../lib/three.js'
import {block,count,rand,wrap} from '../config/balance.js'
import {fieldStep,across,length,countryZ,fields,rows} from '../entities/countryside.js'
import {columns,edge,depth,grid,ridgeZ} from '../entities/ridge.js'
import {parkHalf,pathHalf,lawnY} from '../entities/surfaces.js'
import {shadow} from './atmosphere.js'
import {silhouette} from './flightLight.js'
import {pasture} from './turf.js'
import {pressLife,pressLimit} from '../entities/ambience.js'

// A root in either triangle has a height between the four corner samples.
// Use that entire interval, including a little room for shader rounding,
// so the last patch on a bank or under a low wing cannot pop out.
export function meadowGap(x,y,z){
  const f=fields(),step=fieldStep
  const x0=Math.floor((x-16)/step),x1=Math.floor((x+16)/step)
  const z0=Math.max(0,Math.floor((z-16)/step)),z1=Math.min(rows-1,Math.floor((z+16)/step))
  let gap=Infinity
  for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
    const col=(i%across+across)%across,k=j*across+col,l=col===across-1?k-col:k+1
    const high=Math.max(f[k],f[l],f[k+across],f[l+across])
    if(high< -9.25)continue
    const low=Math.min(f[k],f[l],f[k+across],f[l+across])
    const side=Math.max(Math.abs(x-(i+.5)*step),Math.abs(z-(j+.5)*step))-step*.5
    gap=Math.min(gap,Math.max(side,low-y,y-high)-.025)
    if(gap<=2)return gap
  }
  return gap
}

// A small, fixed population per distance band. Whole patches wrap across
// the camera in the invisible border. No buffer uploads as the bird moves.
function tuft(side,n,leaves,detail){
  const g=new T.InstancedBufferGeometry()
  const roots=new Float32Array(n*4)
  const cols=Math.round(Math.sqrt(n))
  for(let i=0;i<n;i++){
    const key=3219*i+side*478
    roots[i*4]=((i%cols)+rand(key))/cols*side
    roots[i*4+1]=(Math.floor(i/cols)+rand(key+1))/cols*side
    roots[i*4+2]=rand(key+2)
    roots[i*4+3]=rand(key+3)
  }
  const p=[],id=[],faces=[]
  for(let i=0;i<leaves;i++){
    const o=p.length/3
    // Blades have a broad dark base, a bent knee and a tapered, sunlit tip.
    p.push(-1,0,0,1,0,0)
    if(detail){
      p.push(-.76,.58,.245,.76,.58,.245,0,1,1)
      faces.push(o,o+1,o+2,o+2,o+1,o+3,o+2,o+3,o+4)
    }else{
      p.push(0,1,1)
      faces.push(o,o+1,o+2)
    }
    for(let j=o;j<p.length/3;j++)id.push(i)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('leaf',new T.Float32BufferAttribute(id,1))
  g.setAttribute('root',new T.InstancedBufferAttribute(roots,4))
  g.setIndex(faces)
  g.instanceCount=n
  return g
}

// Small clusters of forbs, anchored to the same terrain and wind as the
// sward. Leaves, stem and a tilted flower head share a single instance.
function flowers(side,cols){
  const g=new T.InstancedBufferGeometry()
  const roots=[]
  for(let i=0;i<cols*cols;i++){
    const k=i*137+837
    const x=(i%cols+rand(k))*side/cols,z=(Math.floor(i/cols)+rand(k+1))*side/cols
    for(let j=0;j<3;j++){
      const key=k+9*j
      roots.push(x+.43*(rand(key+3)-.5),z+.43*(rand(key+4)-.5),rand(key+5),rand(k+2))
    }
  }
  const p=[],head=[],faces=[]
  function point(x,h,f,a,b,c){
    p.push(x,h,f)
    head.push(a,b,c)
  }
  for(const h of [0,.58,1]){
    point(-.29,h,h*h,0,0,0)
    point(.29,h,h*h,0,0,0)
  }
  faces.push(0,1,2,2,1,3,2,3,4,4,3,5)
  for(let i=0;i<3;i++){
    const angle=i*2.094,dx=Math.sin(angle),dz=Math.cos(angle)
    const n=p.length/3
    const blade=(u,v,h)=>point(0,h,.06,dx*u-dz*v,dz*u+dx*v,1)
    blade(0,0,.21);blade(.76,-.46,.26);blade(.76,.46,.26);blade(1.38,0,.33)
    faces.push(n,n+1,n+2,n+2,n+1,n+3)
  }
  const n=p.length/3
  point(0,1,1,0,0,2)
  for(let i=0;i<9;i++){
    const angle=i*Math.PI*2/9
    point(0,1,1,1.074*Math.cos(angle),1.074*Math.sin(angle),2)
    faces.push(n,n+i+1,n+(i+1)%9+1)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('bud',new T.Float32BufferAttribute(head,3))
  g.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(roots),4))
  g.setIndex(faces)
  g.instanceCount=roots.length/4
  return g
}

const vertex=`
  uniform vec3 sun;
  uniform vec3 airflow;
  uniform float clock,side;
  uniform sampler2D parks,elevation,fields,vapor;
  uniform vec4 front;
  uniform vec4 brush;
  uniform vec4 tracks[${pressLimit}];
  uniform vec2 heading;
  #ifdef FLOWERS
    attribute vec3 bud;
    varying vec4 petal;
    const float leaf=0.;
  #else
    attribute float leaf;
  #endif
  attribute vec4 root;
  varying vec3 world,dye;
  varying float backlight;
  ${pasture}
  float level(ivec2 coord,bool field){
    if(field)return texelFetch(fields,ivec2(coord.x%${across},coord.y),0).r;
    coord.x=coord.x%${columns};
    return texelFetch(elevation,coord,0).r;
  }
  // Interpolate the same diagonal as snowHeight(), including the world seam.
  float ground(vec2 p,out vec2 slope,bool field){
    float stepSize=field?${fieldStep}.:${grid}.;
    vec2 cell=vec2(mod(p.x,${block*count}.),p.y)/stepSize;
    ivec2 i=ivec2(floor(cell));
    vec2 a=fract(cell);
    bool upper=a.x+a.y>1.;
    float y=level(i+(upper?ivec2(1):ivec2(0)),field);
    vec2 slopes=vec2(level(i+ivec2(1,0),field),level(i+ivec2(0,1),field))-y;
    if(upper){slopes=-slopes.yx;a-=1.;}
    slope=slopes/stepSize;
    return y+dot(a,slopes);
  }
  void main(){
    gl_Position=vec4(3.,3.,3.,1.);
    vec2 p=root.xy+side*floor((cameraPosition.xz-root.xy)/side+.5);
    vec2 gap=cameraPosition.xz-p;
    float radius=side*.475, r=dot(gap,gap);
    if(r>radius*radius)return;
    float z=mod(p.y-${edge}.,${block*count}.);
    bool hill=z<${depth}.;
    float y,coverage=1.;
    vec2 slope=vec2(0.);
    if(z<${depth+length}.){
      y=ground(vec2(p.x,hill?z:z-${depth}.),slope,!hill);
      coverage=(1.-smoothstep(.55,.92,length(slope)))*(1.-smoothstep(21.,34.,y))*smoothstep(-9.23,-8.92,y);
    }else{
      if(textureLod(parks,p/${block*count}.,0.).r<.5)return;
      vec2 cell=abs(mod(p,${block}.)-${block*.5}.);
      float edge=min(min(cell.x,cell.y)-${pathHalf},${parkHalf}.-max(cell.x,cell.y));
      coverage=smoothstep(.048,.16,edge);
      y=${lawnY};
    }
    float d=length(vec3(gap,cameraPosition.y-y));
    if(d>=radius||coverage<.001)return;
    float fade=(1.-smoothstep(.53*radius,radius,d))*coverage*smoothstep(.135,.36,d);
    vec2 patchwork=pastureAt(p);
    float seed=fract(23.67*root.w+leaf*.618);
    float dryness=1.-patchwork.x;
    float tuftMix=patchwork.y*.76+.24*root.z;
    float bloom=smoothstep(.925,.998,root.z)*(.48+.52*dryness);
    float height=(hill?.116:.088)*(.54+tuftMix*.72+root.w*.39+.66*bloom)*(.63+.43*seed);
    float reed=(1.-smoothstep(-8.65,-7.64,y))*smoothstep(.38,.76,tuftMix);
    height=mix(height,.48+.37*root.w+.17*seed,reed);
    // When looking downhill the camera is almost level with the tips.
    // Keep an open window over the nearest blades on the chase axis.
    float tunnel=(1.-smoothstep(.4,1.05,d))*(1.-smoothstep(.03,.31,cameraPosition.y-y));
    height*=1.-.38*tunnel;
    #ifdef FLOWERS
      float cluster=patchwork.y*.64+root.w*.36;
      float edge=hill?.50:.61;
      if(cluster<=edge)return;
      fade*=smoothstep(edge,edge+.055,cluster);
      height=(hill?.182:.117)*(.69+root.z*.58)*(1.-.32*tunnel);
    #endif
    float h=position.y;
    float angle=root.z*6.283185+leaf*2.398;
    vec2 axis=vec2(cos(angle),sin(angle));
    vec2 blade=vec2(axis.y,-axis.x);
    float width=(1.+3.*reed)*(.00155+min(.0047,side*.00023))*(.82+seed*.42);
    // Outer blades lean out of each clump. The direction of a gust
    // follows the clouds but its phase is coherent across many roots.
    vec2 moving=p-airflow.xy*.46;
    float wind=sin(dot(moving,vec2(1.63,.74))+patchwork.y*3.1);
    wind+=.52*sin(dot(moving,vec2(2.18,-1.33))+clock*.72+root.w*.69);
    float lean=.11+.14*airflow.z+wind*(.093+.086*airflow.z);
    vec2 sway=axis*(.19+.56*(1.-seed)+.14*tuftMix)+vec2(.97,.41)*lean-slope*.29;
    sway*=1.-.58*reed;
    #ifdef FLOWERS
      sway*=.58;
    #endif
    vec2 delta=p-brush.xy;
    float trail=clamp(-dot(delta,heading),0.,3.6);
    vec2 lateral=delta+heading*trail;
    float clearance=brush.z-y;
    float downwash=(1.-smoothstep(.52,4.9,clearance))*brush.w;
    float bend=(1.-smoothstep(.07,.79+.16*trail,length(lateral)))*(1.-trail/3.6)*downwash;
    float foot=(1.-smoothstep(.063,.23,length(delta)))*(1.-smoothstep(.21,.49,clearance));
    if(tracks[0].w>0.&&dot(delta,delta)<4.){
      for(int j=0;j<${pressLimit};j++){
        vec4 mark=tracks[j];
        if(mark.w<=0.)break;
        foot=max(foot,mark.w*(1.-smoothstep(.029,.162,length(p-mark.xy)/mark.z)));
      }
    }
    sway+=bend*(lateral*1.49-heading*.51)-heading*foot*.55;
    vec2 rootOffset=blade*width*position.x*fade+axis*(.005+.013*seed);
    vec2 q=p+rootOffset+sway*height*position.z*fade;
    float rise=height*h*fade*(1.-.56*bend)*(1.-.83*foot)*(1.-.16*abs(lean));
    world=vec3(q.x,y+dot(slope,rootOffset)-.006+rise,q.y);
    float flax=clamp(.57*dryness+.46*seed+.31*root.z-.145,0.,1.);
    vec3 tip=mix(vec3(.119,.319,.13),vec3(.604,.712,.292),flax);
    tip=mix(tip,vec3(.95,.8,.443),bloom);
    float farBlade=smoothstep(1.38,5.65,d);
    float light=mix(.35+.41*farBlade,1.26-.126*farBlade,h);
    dye=tip*light*(.83+.34*root.w)*(1.-.45*foot-.15*front.w)*(1.+position.x*.145);
    backlight=.51*h*h*(.61+.39*dot(axis,sun.xz));
    #ifdef FLOWERS
      float size=(.011+.008*root.z)*fade*(1.-.56*foot);
      float head=step(1.5,bud.z);
      vec2 uv=bud.xy*size;
      world.xz+=axis*uv.x+blade*uv.y;
      world.y+=head*(uv.x*(root.z-.5)+uv.y*(lean-.25)+length(uv)*(.34-.21*front.w));
      petal=vec4(bud.xy,head,step(.789,root.w));
      dye=mix(vec3(.148,.319,.102),vec3(.453,.608,.179),h);
      if(bud.z==1.)dye=vec3(.152,.421,.092)*(.61+.55*length(bud.xy));
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`
const fragment=`
  uniform vec3 sun;
  #ifdef FLOWERS
    varying vec4 petal;
  #endif
  varying vec3 world,dye;
  varying float backlight;`+shadow+silhouette+`
  void main(){
    float beam=lit(world+vec3(0.,.21,0.));
    float glint=pow(max(0.,dot(normalize(world-cameraPosition),sun)),4.);
    vec3 pigment=dye;
    #ifdef FLOWERS
      if(petal.z>.5){
        float r=length(petal.xy);
        float phi=atan(petal.y,petal.x+.0001);
        float theta=phi*mix(13.,7.,petal.w)+sin(phi*3.)*.41;
        float lobes=abs(sin(theta*.5));
        float edge=.977-.073*lobes-.53*pow(lobes,11.)-.063*cos(5.*phi);
        if(r>edge)discard;
        vec3 shell=mix(vec3(.963,.927,.801),vec3(.986,.72,.083),petal.w);
        shell*=.71+.24*lobes+.075*sin(3.*theta)+.145*cos(phi);
        shell*=.81+.29*smoothstep(.26,.83,r);
        float pollen=sin(petal.x*47.)*cos(petal.y*53.);
        vec3 disk=mix(vec3(.992,.711,.07),vec3(.53,.213,.035),smoothstep(.06,.31,r))+.12*pollen;
        pigment=mix(disk,shell,smoothstep(.229,.301,r+.013*pollen));
      }
    #endif
    vec3 col=pigment*(vec3(.641,.704,.79)+vec3(.72,.548,.34)*beam*(.56+glint*backlight));
    col+=vec3(.98,.708,.304)*backlight*glint*(.08+.48*beam);
    gl_FragColor=vec4(surfaceLight(col,world)*wingShade(world,beam),1.);
  }
`

export function grass(scene,city,u){
  const mask=new Uint8Array(count*count),plots=[]
  for(let j=0;j<count;j++)for(let i=0;i<count;i++){
    const x=(i+.5)*block,z=(j+.5)*block
    if(!city.terrain(x,z).park)continue
    mask[j*count+i]=255
    plots.push([x,z])
  }
  const parks=new T.DataTexture(mask,count,count,T.RedFormat)
  parks.wrapS=parks.wrapT=T.RepeatWrapping;parks.needsUpdate=true
  const brush=new T.Vector4(),heading=new T.Vector2()
  const tracks=Array.from({length:pressLimit},()=>new T.Vector4())
  const bands=[[4,72,5,true],[8,86,5],[16,84,4],[32,72,4],[16,26,0]].map(([side,n,leaves,near])=>{
    const material=new T.ShaderMaterial({defines:leaves?{}:{FLOWERS:1},side:T.DoubleSide,vertexShader:vertex,fragmentShader:fragment,
      uniforms:{...u,parks:{value:parks},side:{value:side},tracks:{value:tracks},brush:{value:brush},heading:{value:heading}}})
    const mesh=new T.Mesh(leaves?tuft(side,n*n,leaves,near):flowers(side,n),material)
    mesh.frustumCulled=false
    mesh.renderOrder=1
    scene.add(mesh)
    return {mesh,reach:side*.5}
  })
  return (s,cam)=>{
    const {x,y,z}=cam.position
    let distance=Infinity
    if(y<49&&y>-10){
      const t=ridgeZ(z)
      const q=countryZ(z)
      distance=Math.max(-t,t-depth,y-34,0)
      if(distance>2&&q>=-16&&q<=length+16)distance=Math.min(distance,meadowGap(x,y,q))
      if(y<17&&distance>0)for(const [px,pz] of plots){
        const gap=Math.max(Math.abs(wrap(px-x)),Math.abs(wrap(pz-z)))-parkHalf
        distance=Math.min(distance,Math.max(gap,y-lawnY))
      }
    }
    for(const {mesh,reach} of bands)mesh.visible=distance<=reach
    if(distance>16)return
    brush.set(s.x,s.z,s.y,Math.min(1,s.speed/13))
    heading.set(Math.sin(s.heading),-Math.cos(s.heading))
    const prints=s.ambience.pressed
    for(let i=0;i<tracks.length;i++){
      const p=prints[i]
      if(!p||p.t>s.t){tracks[i].w=0;break}
      const load=1-T.MathUtils.smoothstep(s.t-p.t,.07,pressLife)
      tracks[i].set(x+wrap(p.x-x),z+wrap(p.z-z),p.size,load)
    }
  }
}
