import {cityGlow} from './cityLights.js'
import {localLight,daylight,skyLight} from './daylight.js'
import {sunlight,airLight} from './air.js'
import {streetscape} from './streetscape.js'
import {quayside} from './quayside.js'
import {water} from './water.js'
import {turfShader} from './turf.js'
import {flightLight,silhouette} from './flightLight.js'
import * as T from '../lib/three.js'
export const common=`
  uniform vec3 sun;
  uniform sampler2D clouds;
  uniform float clock;
  uniform sampler2D summits;
  ${localLight}
  ${airLight}
  float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*.1031);
    a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  ${skyLight}
`
export const shadow=localLight+`
  uniform mat4 sunMatrix;
  uniform sampler2D shade;
  float lit(vec3 p) {
    vec3 uv=(sunMatrix*vec4(p,1.)).xyz*.5+.5;
    float fade=smoothstep(.38,.498,max(abs(uv.x-.5),abs(uv.y-.5)));
    if(fade>=1.)return .78;
    vec2 t=1./vec2(textureSize(shade,0));
    vec2 pt=uv.xy/t-.5,a=fract(pt),b=(floor(pt)+.5)*t;
    float z=uv.z-.00083;
    float q=mix(mix(step(z,texture2D(shade,b).x),step(z,texture2D(shade,b+vec2(t.x,0)).x),a.x),
      mix(step(z,texture2D(shade,b+vec2(0,t.y)).x),step(z,texture2D(shade,b+t).x),a.x),a.y);
    return mix(.694,mix(q,.78,fade),.084+.916*directShare());
  }
`
export function atmosphere(scene,renderer,clouds,summits){
  const sun=new T.Vector3(.287,.189,-1).normalize()
  summits.wrapS=clouds.wrapS=T.MirroredRepeatWrapping
  const size=innerWidth<700?1536:2048
  const map=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size)})
  const light=new T.OrthographicCamera(-350,350,350,-350,1,1380)
  const depth=new T.MeshBasicMaterial({colorWrite:false,side:T.BackSide})
  light.layers.set(1)
  const u={summits:{value:summits},sun:{value:sun},clock:{value:0},clouds:{value:clouds},sunMatrix:{value:new T.Matrix4()},shade:{value:map.depthTexture}}
  const illuminate=daylight(u)
  const beams=sunlight(renderer,u)
  const dome=new T.Mesh(new T.SphereGeometry(1440,32,18),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:u,
    vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:common+`varying vec3 ray;
    void main(){gl_FragColor=vec4(scatter(sky(normalize(ray)),normalize(ray),1200.),1.);}`}))
  dome.renderOrder=3
  scene.add(dome)
  const cast=flightLight(scene,renderer,u)
  const ocean=water(scene,renderer,u,common+shadow+silhouette)
  const prev=new T.Vector3(9000,9000,9000)
  // Quantize translations in the current light basis to reduce shimmer.
  const lastSun=new T.Vector3()
  const across=new T.Vector3().crossVectors(light.up,sun).normalize()
  const vertical=new T.Vector3().crossVectors(sun,across)
  const origin=new T.Vector3(),texel=(light.right-light.left)/size
  function snap(axis){
    const d=axis.dot(prev)
    origin.addScaledVector(axis,Math.round(d/texel)*texel-d)
  }
  function updateLight(cam){
    prev.copy(cam.position)
    lastSun.copy(sun)
    across.crossVectors(light.up,sun).normalize()
    vertical.crossVectors(sun,across)
    origin.copy(prev)
    snap(across);snap(vertical)
    light.position.copy(origin).addScaledVector(sun,630)
    light.lookAt(origin);light.updateMatrixWorld()
    u.sunMatrix.value.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
    scene.overrideMaterial=depth
    renderer.setRenderTarget(map);renderer.render(scene,light)
    scene.overrideMaterial=null
    // Firs cast cutout shadows. Draw their silhouettes into the same
    // map without replacing the buildings or the mountain depth.
    light.layers.set(5)
    renderer.autoClear=false
    renderer.render(scene,light)
    renderer.autoClear=true
    light.layers.set(1)
    renderer.setRenderTarget(null)
  }
  return {u,sun,cast,illuminate,update(cam,t,force,idle,s){
    u.clock.value=t
    dome.position.copy(cam.position)
    dome.updateMatrixWorld()
    if(force||prev.distanceToSquared(cam.position)>=8100||lastSun.distanceToSquared(sun)>.0000029)updateLight(cam)
    u.pixel.value.set(0,0)
    ocean(cam,idle,s)
    beams(cam,s.ambience.mountain,idle)
  }}
}
// Millimetre-scale aggregate for eye-level views. The broad road texture
// remains the only sample needed at flying altitude.
function aggregate(){
  const size=512,pixels=new Uint8Array(size*size)
  let seed=7917
  for(let i=0;i<pixels.length;i++){
    seed=Math.imul(1664525,seed)+1013904223|0
    pixels[i]=seed>>>24
  }
  const t=new T.DataTexture(pixels,size,size,T.RedFormat)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.anisotropy=4;t.generateMipmaps=true
  t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}
export function cityMaterial(uniforms,road){
  return new T.ShaderMaterial({
    uniforms:{...uniforms,road:{value:road},chips:{value:aggregate()}},
    vertexShader:`
    attribute float typeId;
    varying vec3 pos,n,paint,dims;
    varying vec2 st;
    varying float kind;
    void main(){
      pos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      n=normalize(mat3(instanceMatrix)*normal);
      paint=instanceColor;kind=typeId;st=uv;
      dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader:common+shadow+silhouette+quayside+streetscape+cityGlow+turfShader+`
    uniform sampler2D tiles;
    uniform sampler2D road,chips;
    uniform float lensGap,supportY;
  // Meltwater gathers in the wheel paths and at the kerbs. The broad
  // sheen follows the open sky, while small pools catch the low sun.
  vec3 roadFilm(vec3 color,vec3 p,vec3 view,vec3 normal,float light,float dist,bool bridge){
    vec2 q=abs(mod(p.xz+50.,100.)-50.);
    vec2 lane=laneDistances(q,bridge);
    float x=lane.x,along=lane.y;
    if(x>9.)return color;
    vec2 axis=bridge||q.x<q.y?p.xz:p.zx;
    float close=1.-smoothstep(18.,54.,dist);
    float ground=noise(p.xz*.64+17.);
    float stria=noise(axis*vec2(2.74,.327));
    float grit=texture2D(chips,p.xz*.093).r-.5;
    float trough=abs(abs(mod(x,4.22)-2.11)-.82);
    float ruts=exp(-9.*trough*trough)*smoothstep(9.,17.,along);
    float damp=.43*ground+.41*stria+.16*noise(p.xz*5.)+.062*grit;
    damp+=.158*ruts+.264*smoothstep(7.68,8.91,x);
    float glossy=smoothstep(.514-.23*front.w,.78-.23*front.w,damp);
    float mirror=pow(clamp(1.+dot(view,normal),0.,1.),3.);
    float glint=max(0.,dot(reflect(view,normal),sun));
    float sheen=mirror*(.033+.228*glossy+.22*front.w);
    vec3 skyLight=mix(vec3(.44,.565,.696),vec3(.915,.771,.58),pow(glint,14.));
    vec3 asphalt=mix(color*(.98+.125*(ground-.5)+.09*grit-.21*glossy),skyLight,sheen);
    asphalt+=light*pow(glint,107.)*vec3(.59,.425,.302)*(.13+.71*glossy);
    asphalt*=1.-front.w*(.26-.11*ground);
    asphalt+=.32*rainRing(p.xz,dist);
    return mix(color,asphalt,close);
  }

    float paintBand(float offset,float width,float pixel){
      return clamp((width+pixel-offset)/(.00001+2.*pixel),0.,min(1.,width/pixel));
    }
    vec3 street(vec3 p,vec3 distant,float grit,float dist,bool bridge){
      vec2 lane=laneDistances(mod(p.xz+50.,100.)-50.,bridge);
      float u=lane.x,v=lane.y;
      float pixel=clamp(.58*fwidth(u),.004,2.);
      float along=bridge?bridgeStation(p.z):v-14.;
      float span=clamp(.55*fwidth(along),.005,3.4);
      if(u>9.){
        if(bridge){
          float curb=1.-smoothstep(.30,.39,u-9.);
          return mix(vec3(.507,.502,.488),vec3(.682,.667,.61),curb);
        }
        vec2 line=abs(fract(p.xz*1.25)-.5);
        return distant*(.84+.16*smoothstep(.0,.009,min(line.x,line.y)));
      }
      vec3 tar=vec3(.322,.322,.349);
      if(dist<75.)tar+=.044*(noise(p.xz*3.)-.5)*(1.-smoothstep(33.,75.,dist));
      float wear=grit*.032;
      float white=0.;
      if(v>14.){
        float center=paintBand(abs(u-.225)+wear,.065,pixel);
        tar=mix(tar,vec3(.849,.721,.447),center);
        // Leave the same short gap at both asphalt joins. The two halves
        // of the span and both approaches share a single dash phase.
        float dash=bridge?abs(mod(along,6.78)-3.39):abs(mod(along,6.81)-1.81);
        float ink=paintBand(dash,1.81,span);
        white=paintBand(abs(u-4.305)+wear,.075,pixel)*mix(ink,.532,smoothstep(.9,2.5,span));
      }
      bool crossing=v>10.1&&v<13.&&u<8.&&fract(u)>.43&&fract(u)<.965;
      if(v>11.)white=max(white,paintBand(abs(u-8.58)+wear,.074,pixel));
      return mix(tar,vec3(.768,.779,.739),crossing?1.:white);
    }
    varying vec3 pos,n,paint,dims;
    varying vec2 st;
    varying float kind;
    void main(){
      if(gl_FragCoord.w*lensGap>1.&&pos.y>supportY){
        // Clip all faces of a narrow arm or cable between bird and lens.
        // Keep broad top faces intact beneath the bird on roofs and roads.
        if(n.y<.5||dot(step(dims,vec3(1.12)),vec3(1.))>=2.)discard;
      }
      vec3 v=normalize(pos-cameraPosition);
      float d=length(pos-cameraPosition);
      float sunLight=lit(pos+n*.52);
      float light=max(dot(n,sun),0.)*sunLight;
      vec3 base=paint;
      vec3 refl=vec3(0.),glow=vec3(0.);float glass=0.;
      bool bridge=kind>8.5&&kind<9.5&&n.y>.9;
      bool asphalt=bridge||(kind>5.5&&kind<6.5&&n.y>.9);
      if(kind>0.5&&kind<5.5&&abs(n.y)<.5){
        vec2 span=vec2(abs(n.z)>.5?dims.x:dims.z,dims.y);
        vec2 q=st*max(vec2(1.),floor(span/vec2(kind<2.5?24.:29.,25.)+.5));
        vec2 start=vec2(mod(kind-1.,2.)>.5?.5:0.,kind<2.5?.5:0.);
        vec2 coords=start+.005+.49*fract(q);
        vec3 tex=textureGrad(tiles,coords,dFdx(q)*.49,dFdy(q)*.49).rgb;
        if(kind<4.5){
          base*=tex*1.12;
          if(cycleLight.z>.001)glow=roomLight(q,dims,kind,tex,d);
          glass=kind>3.5?.45:.18*(1.-smoothstep(.19,.42,tex.r));
          if(kind>3.5){
            vec2 panes=q*vec2(9.98,7.4);
            float windowLight=hash(floor(panes)+floor(dims.xz*19.));
            vec2 border=abs(fract(panes)-.5);
            float room=(1.-smoothstep(.31,.5,max(border.x,border.y)))*smoothstep(.888,.974,windowLight);
            glow+=vec3(.43,.244,.073)*room*(1.-.63*cycleLight.z);
            glass-=room*.17;
          }
        }else{
          office(v,n,st,span,dims,d,base,glass,glow);
        }
        vec3 ray=reflect(v,n);
        float band=noise(vec2(atan(ray.x,ray.z)*18.,1.));
        refl=mix((vec3(.18,.24,.29)+.13*tex)*surfaceTint,sky(ray),smoothstep(-.16,.01,ray.y+.13-band*.27));
        if(kind>=3.5&&d<215.){
          vec2 pane=st*max(vec2(1.),floor(span/vec2(2.5,3.6)+.5));
          vec2 bend=fract(pane)-.5;
          vec3 warping=vec3(n.z,0.,-n.x)*bend.x+vec3(0.,bend.y,0.);
          vec3 warped=normalize(ray+warping*.011);
          vec3 opposite=skyline(pos,n,warped,refl);
          refl=mix(opposite,refl,smoothstep(128.,215.,d));
        }
        refl+=pow(max(dot(ray,sun),0.),151.)*discTint*directShare()*(.57+.63*cycleLight.x);
        refl*=.82+.18*sunLight;
        base*=.78+.22*smoothstep(0.,12.,pos.y);
      }else if(kind>5.5&&kind<6.5&&n.y>.5){
        base=texture2D(road,st).rgb;
      }else if(kind>17.5){
        base=plantRoom(st,n,base,kind,d);
      }else if(kind>14.5){
        vec3 bulb=lamps(pos,n,st,kind,d,base);
        float bright=smoothstep(.58,.91,max(bulb.r,bulb.g));
        vec3 enamel=mix(surfaceLight(bulb,pos),bulb,bright);
        if(d<3.&&kind<15.5&&n.y>.8){
          vec2 cover=abs(st-.5);
          float rim=smoothstep(.446,.483,max(cover.x,cover.y));
          float vent=smoothstep(.65,.97,sin(st.x*171.))*smoothstep(.3,.37,cover.y);
          enamel*=.95+.16*noise(pos.xz*197.)-.28*rim-.15*vent;
          enamel*=wingShade(pos,sunLight);
        }
        gl_FragColor=vec4(airPath(enamel,pos),1.);
        return;
      }else if(kind>12.5){
        float pulse=kind>13.5?.83:mix(.24,1.6,smoothstep(.44,.98,cos(clock*2.65)));
        gl_FragColor=vec4(airPath(base*pulse+vec3(.19,.083,.041),pos),1.);
        return;
      }else if(kind>11.5){
        vec2 span=abs(n.y)>.5?dims.xz:vec2(abs(n.z)>.5?dims.x:dims.z,dims.y);
        base=paintedSteel(st,span,base,d);
        float lamp=abs(mod(pos.y-2.,26.)-14.);
        glow=vec3(.56,.124,.047)*exp(-lamp*.11)*cycleLight.z*(.71+.29*n.y);
      }else if(kind>10.5){
        base=concrete(pos,n,base,d);
      }else if(kind>9.5){
        base=n.y>.5?sward(pos.xz,0.,d):vec3(.26,.24,.171);
      }else if(bridge){
        base=street(pos,base,0.,d,true);
      }else if(kind>7.5){
        base*=.87+.13*noise(pos.xz*2.6);
        if(n.y>.5&&kind<8.5){
          vec2 grid=abs(fract(pos.xz*.54)-.5);
          base*=1.-.14*smoothstep(.455,.5,max(grid.x,grid.y))*(1.-smoothstep(43.,160.,d));
        }
      }
      if(kind>5.5&&(kind<9.5||kind>10.5)&&n.y>.9&&d<9.){
        vec2 p=pos.xz;
        float grit=texture2D(chips,p*.41).r-.5;
        float fine=texture2D(chips,p*1.36).r-.5;
        float strength=1.-smoothstep(2.5,9.,d);
        if(kind<6.5)base=mix(base,street(pos,base,grit,d,false),strength);
        base+=strength*(.238*grit+.195*fine+.093*(texture2D(chips,p*.084).r-.5));
        base*=1.+strength*.13*(noise(p*29.)-.5);
      }
      if(asphalt&&d<37.)base=paving(base,pos,d,bridge);
      vec3 illumination=vec3(.56,.648,.77)+n.y*.092+light*vec3(.68,.526,.344);
      vec3 col=base*illumination;
      if(asphalt&&d<54.)col=roadFilm(col,pos,v,n,sunLight,d,bridge);
      if(asphalt&&cycleLight.z>.0)glow+=bridge?bridgeLight(pos,v,d):streetLight(pos,v,d);
      col=mix(surfaceLight(col,pos),refl,glass*.77);
      col=col*wingShade(pos,sunLight)+glow;
      gl_FragColor=vec4(airPath(col,pos),1.);
    }`
  })
}
// Keep trunks upright at street level. At altitude turn the crowns up
// toward the observer; use this same basis when anchoring close foliage.
export const treeBasis=`
  // The same height is stored in the upper crown and on every
  // attached spray. It remains fixed even when a block wraps.
  vec3 season(float h){
    float k=fract(h*37.47);
    vec3 spring=mix(vec3(.724,.93,1.145),vec3(1.05,1.,.996),smoothstep(.0,.48,k));
    vec3 autumn=mix(vec3(1.53,1.08,.837),vec3(1.81,.69,.617),smoothstep(.79,.99,k));
    return mix(spring,autumn,smoothstep(.41,.72,k));
  }
  mat3 treeFrame(vec3 p,float h){
    vec3 eye=cameraPosition-p;
    vec3 side=length(eye.xz)>.001?normalize(vec3(eye.z,0.,-eye.x)):vec3(1.,0.,0.);
    float tilt=smoothstep(.48,1.62,eye.y/h);
    vec3 up=normalize(mix(vec3(0.,1.,0.),normalize(cross(eye+vec3(0.,0.,.0001),side)),tilt));
    return mat3(side,up,cross(side,up));
  }`
export function treeMaterial(uniforms){
  return new T.ShaderMaterial({uniforms,
    vertexShader:treeBasis+`varying vec2 st;varying vec3 pos;varying float crownDepth;varying vec3 hue;
    void main(){
      vec3 p=(modelMatrix*instanceMatrix[3]).xyz;
      float w=instanceMatrix[0].x;
      hue=season(w);
      crownDepth=-(viewMatrix*vec4(p,1.)).z;
      pos=p+w*treeFrame(p,w)*position;
      st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader:common+shadow+`
      varying vec3 pos;varying vec2 st;varying float crownDepth;varying vec3 hue;uniform sampler2D leaves;uniform float lensGap;
      void main(){
        vec4 leaf=texture2D(leaves,st);
        if(leaf.a<.43)discard;
        if(st.y<.295&&abs(st.x-.5)<.054&&length(pos-cameraPosition)<85.)discard;
        // Break up the near edge into small gaps rather than exposing a
        // straight clipping plane when a crown passes across the lens.
        float range=min(1./gl_FragCoord.w,crownDepth+.85)-lensGap;
        if(range<1.45){
          float edge=noise(st*31.)+.43*noise(st*89.);
          if(range<edge)discard;
        }
        vec3 c=leaf.rgb*hue*vec3(.89,.97,.91)*(.49+.55*lit(pos+sun*1.23));
        gl_FragColor=vec4(haze(c,pos),1.);
      }`})
}
