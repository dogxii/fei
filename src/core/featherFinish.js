// Rest-space coordinates are carried through morphing and skinning. They
// keep a droplet on one vane even as the feather folds against the bird.
export const featherFinish=`
  uniform vec4 coat,windows;
  uniform vec3 tipWet, horizonTint, zenithTint;
  uniform float speciesId,clock;
  uniform mat4 wingMatrix;
  uniform sampler2D wingDepth;
  uniform float wingTexel;

  // Compare in metres so a falcon folding its wings doesn't acquire a
  // different shadow bias. Bilinear visibility keeps small edges stable.
  float featherShadow(vec3 p,vec3 n){
    vec3 q=(wingMatrix*vec4(p,1.)).xyz*.5+.5;
    if(max(abs(q.x-.5),abs(q.y-.5))>.496)return 1.;
    vec2 at=q.xy*vec2(textureSize(wingDepth,0))-.5;
    ivec2 i=ivec2(floor(at));
    vec2 f=fract(at);
    float cosine=abs(dot(n,sun));
    float bias=wingTexel*(.74+2.37*(1.-cosine));
    vec4 z=vec4(texelFetch(wingDepth,i,0).x,texelFetch(wingDepth,i+ivec2(1,0),0).x,
      texelFetch(wingDepth,i+ivec2(0,1),0).x,texelFetch(wingDepth,i+ivec2(1),0).x);
    vec4 vis=1.-smoothstep(vec4(bias),vec4(bias+.008+1.8*wingTexel),(q.z-z)*6.9);
    return mix(mix(vis.x,vis.y,f.x),mix(vis.z,vis.w,f.x),f.y);
  }

  // Follow the shaft after deformation. In particular a rolling wing must
  // carry its band of directional sheen through vertical and onto the back.
  vec3 vaneLight(vec3 rgb,vec3 p,vec3 n,vec3 eye,vec4 vane,float sunlit,float backlit){
    vec3 dx=dFdx(p),dy=dFdy(p);
    vec2 du=dFdx(vane.xy),dv=dFdy(vane.xy);
    vec2 pixel=abs(du)+abs(dv);
    vec3 axis=dy*du.x-dx*dv.x;
    vec3 halfWay=sun-eye;
    halfWay*=inversesqrt(max(.000001,dot(halfWay,halfWay)));
    float side=abs(vane.x);
    float along=vane.y;
    float grain=(along*mix(6.6,16.9,vane.z)-side*1.46+vane.w)*6.283185;
    float limit=1.-smoothstep(.93,3.1,fwidth(grain));
    if(vane.z<=.001)return rgb;
    axis*=inversesqrt(max(.00000000000001,dot(axis,axis)));
    float rachis=(1.-smoothstep(.009,.054+pixel.x,side))*.093/(.093+pixel.x);
    float groove=smoothstep(.68,.998,side)*(1.-smoothstep(.32,1.,pixel.x));
    float tip=smoothstep(.74,.98,along);
    float fibers=sin(grain+.19*sin(grain*2.11))*limit;
    float wet=max(coat.x,coat.w*.52);
    float hot=dot(halfWay,axis);
    float sheen=exp(-hot*hot*(13.+36.*wet))*max(.0,dot(n,halfWay));
    float direct=sunlit*directShare();
    float scatter=clamp(.33*tip+.51*groove+.19*side,0.,1.);
    // Thin barbs carry colour in transmission. The denser central ridge
    // stays legible through the glow and takes a narrower reflection.
    vec3 silk=mix(vec3(.91,.803,.61),vec3(.726,.84,.99),.55*cycleLight.x+.45*front.x);
    vec3 tint=discTint*mix(vec3(1.),vec3(1.,.72,.46),cycleLight.y);
    float daylight=cycleLight.x;
    float strength=vane.z*(1.-.55*coat.y);
    vec3 color=rgb*(1.-.26*groove+.067*fibers+.064*(vane.w-.5)-.10*rachis);
    color+=silk*rachis*(.026+.093*daylight+.075*sheen*direct);
    color+=discTint*sheen*(.023+.026*tip+.041*wet)*direct*(.74+.21*fibers);
    color+=tint*backlit*scatter*(.31+.44*cycleLight.y)*(1.-.71*rachis)*(1.-.61*wet);
    return mix(rgb,color,strength);
  }

  // The underside is a separate surface. Preserve the shaft pattern in
  // the atlas, with pale axillaries, barred coverts or a pale hand patch.
  vec3 underwing(vec3 pigment,vec3 p,vec2 uv){
    float reach=abs(p.x);
    float arm=smoothstep(.07,.23,reach)*(1.-smoothstep(.66,.94,reach));
    float value=dot(pigment,vec3(.28,.59,.13));
    if(speciesId<.5){
      return mix(pigment,vec3(.69,.732,.764)*(.67+.62*value),arm*.82);
    }
    float grain=texture2D(vapor,uv*13.71).r;
    if(speciesId<1.5){
      float shaft=fract(18.6*reach+uv.y*2.43);
      float phase=uv.y*123.+1.31*abs(shaft-.5)+1.92*grain+.92*cos(42.*reach);
      float bars=smoothstep(-.48,.54,cos(phase));
      float soft=1.-smoothstep(1.,3.6,fwidth(phase));
      vec3 cream=vec3(.49,.445,.371)*(.48+2.12*value+.37*grain);
      return mix(pigment,cream,arm*mix(.39,.267+.235*bars,soft));
    }
    float panel=smoothstep(.46,.68,reach)*(1.-smoothstep(.68,.88,reach));
    float window=smoothstep(.64,.86,uv.y+.08*grain);
    return pigment*(1.+.18*arm)+vec3(.35,.289,.184)*panel*window*(.29+2.*value+.36*grain);
  }

  // Local coordinates in the curved corneal cap. Keep the lids and textured
  // orbital rim, with a pupil which opens in low light and a reflected sky.
  vec3 cornea(vec3 original,vec2 q,vec3 reflected,float shade,float blink){
    float d=length(q);
    float bright=cycleLight.x*(1.-.59*front.x)*(.4+.6*shade);
    float falcon=1.-step(.5,abs(speciesId-1.));
    float gull=1.-step(.5,speciesId);
    float radius=.4+.16*falcon+.27*(1.-bright);
    float stream=atan(q.y,q.x);
    float rays=.081*sin(49.*stream+2.8*d)+.111*sin(23.*stream-d*5.)+.039*sin(81.*stream);
    vec3 pigment=mix(vec3(.372,.142,.026),vec3(.106,.041,.016),falcon);
    pigment=mix(pigment,vec3(.81,.631,.259),gull);
    pigment*=.63+rays+.3*max(.0,q.y);
    pigment*=.36+.64*smoothstep(.0,.17,d-radius+.035);
    pigment*=1.-.91*smoothstep(.76,.96,d);
    vec3 irisColor=mix(vec3(.0025,.002,.002),pigment,smoothstep(radius-.029,radius+.035,d));
    irisColor*=mix(vec3(.28,.39,.54),vec3(1.),.18+.82*bright);
    float glow=smoothstep(.01,.36,reflected.y);
    vec3 shine=mix(horizonTint,zenithTint,smoothstep(.01,.72,reflected.y));
    vec2 lamp=q-vec2(-.24+.27*reflected.x,-.33-.13*reflected.y);
    float glint=1.-smoothstep(.027,.112,length(lamp));
    float fleck=1.-smoothstep(.008,.042,length(lamp-vec2(.215,-.057)));
    float sunspot=pow(max(0.,dot(reflected,sun)),180.)*directShare()*shade;
    irisColor+=shine*shine*(.013+.076*glow)+vec3(.82,.92,1.)*(glint+.54*fleck)*(.64+.6*bright);
    irisColor+=discTint*(.72*sunspot+.007*glow);
    float lid=1.-smoothstep(-.16,.11,q.x+q.y*q.y*.23-blink*2.44+1.23);
    irisColor=mix(irisColor,vec3(.217,.263,.296)*(.26+.74*cycleLight.x),.91*lid);
    return mix(original,irisColor,1.-smoothstep(.93,1.046,d));
  }

  // One population of attached beads. Rain renews the smaller beads and
  // draws their tails back. After leaving cover or the water the remaining
  // highlights fade in place with the wetness of the affected side.
  vec2 droplets(vec2 uv,float amount,float fall){
    vec2 cell=floor(uv),f=fract(uv)-.5;
    vec2 rnd=textureLod(vapor,(cell+.5)/256.,0.).rg;
    float seed=fract(rnd.y*41.31+rnd.x*17.73);
    vec2 scatter=fract(vec2(173.21,28.33)*rnd.y+vec2(14.57,91.21)*rnd.x);
    float age=fract(clock*(.43+.28*rnd.y)+seed*7.46);
    float roll=smoothstep(.53,1.,age);
    f-=.72*(scatter-.5);
    f.y-=.159*roll*fall;
    vec2 p=f*vec2(1.,.87-.44*roll*fall);
    float size=(.055+.107*seed*seed)*(.4+.6*amount);
    float life=mix(.67,smoothstep(.0,.21,age)*(1.-smoothstep(.74,1.,age)),fall);
    float pixel=length(fwidth(uv));
    float alpha=life*smoothstep(.46,.8,rnd.y+amount*.026)*amount*(1.-smoothstep(.32,1.14,pixel));
    float aa=min(.195,.44*pixel)+.001;
    float dome=1.-smoothstep(size-aa,size+aa,length(p));
    float reflection=1.-smoothstep(size*.22,size*.65+aa,length(p+size*vec2(.22,.25)));
    float lip=1.-smoothstep(.0,.21*size+aa,abs(length(p)-size*.81));
    return vec2(dome,1.24*reflection+.39*lip*smoothstep(-.03,.087,p.y))*alpha;
  }

  vec3 plumageWeather(vec3 rgb,vec3 p,vec4 layer,vec3 reflection,float fringe,float warm){
    float wing=1.-step(.5,abs(layer.x-1.));
    float reach=abs(p.x);
    float end=smoothstep(.59,.958,reach)*wing;
    float tip=end*mix(tipWet.x,tipWet.y,step(0.,p.x));
    float powder=mix(coat.y,coat.z,wing);
    float wet=max(coat.x,tip);
    float drop=coat.w;
    if(max(powder,wet)<.002)return rgb;
    float face=1.-step(.5,layer.x);
    float up=layer.y;
    // Outer vanes fold down to the flanks. A small amount of snow also
    // remains in the grooves at the sides of the mantle.
    up*=mix(1.,1.-smoothstep(.05,.218,p.z)*.92,tipWet.z*wing);
    if(layer.x>1.5&&!gl_FrontFacing)up=0.;
    vec2 local=p.xz+vec2(p.y*.186,p.y*mix(-.35,.96,wing));
    vec2 grain=texture2D(vapor,local*3.71).rg;
    vec2 bands=texture2D(vapor,local*vec2(10.48,4.62)).rg;
    vec2 fine=texture2D(vapor,local*vec2(17.14,12.86)).rg;
    float day=cycleLight.x;
    if(wet>.003){
      float water=max(wet*(.31+.69*up),tip);
      float film=water*(1.-.42*face*layer.z);
      // Wet vanes absorb diffuse light and break the strip of reflected sky
      // into smaller highlights. Sky direction changes as the wrist banks.
      float slick=smoothstep(.26,.89,bands.x*.59+.41*grain.x);
      float sky=smoothstep(-.08,.86,reflection.y+.29*(bands.x-.45));
      // In a downpour the brightest part of the reflection is the open
      // horizon between dark buildings, not a point source behind clouds.
      vec3 blue=mix(horizonTint,zenithTint,sky*(1.-.74*front.x));
      float strip=1.-smoothstep(.0,.28,abs(reflection.y-.29+.18*(bands.x-.5)));
      float pearl=pow(max(0.,dot(reflection,sun)),41.)*warm*directShare();
      float gleam=(.18+fringe*.82)*(.15+.85*sky)*(.46+.70*slick);
      rgb*=1.-film*(.3+.23*slick);
      rgb+=film*(.183*blue*gleam+.51*pearl*discTint+vec3(.013,.027,.035)*slick*sky);
      rgb+=film*blue*(.033+.19*strip+.074*fringe)*(.18+.82*slick)*(.91-.41*day);
      if(water>.018){
        vec2 run=vec2(local.x-local.y*sign(local.x)*wing*.62,local.y);
        float skull=face*(1.-smoothstep(-.21,-.08,p.z));
        vec2 brow=vec2(.074*atan(p.x,p.y-.042),p.z-p.y*.29);
        run=mix(run,brow,skull)+.00146*(grain-.5);
        vec2 beads=droplets(run*vec2(39.,34.),water,drop);
        beads+=.45*droplets(run*vec2(81.,71.)+31.17,water,drop);
        rgb*=1.-.62*beads.x;
        rgb+=vec3(.76,.888,1.)*beads.y*(.31+.33*day+.093*sky)*(.67+.33*slick);
      }
    }
    if(powder*up>.001){
      float drift=grain.x*.31+bands.x*.43+fine.x*.26;
      float leading=1.-smoothstep(-.049,.141,p.z-.18*reach*reach*reach);
      float grip=mix(.84+.12*layer.w,mix(.44,1.12,leading),wing);
      if(layer.x>1.5)grip=.59;
      float pack=powder-.74*max(0.,powder-.57);
      float density=pack*up*grip*(1.-.45*end);
      float loose=smoothstep(.57,.803,drift+density*.63-.216);
      float crystals=smoothstep(.645,.85,fine.y*.6+bands.x*.4+drift*.157);
      float dust=clamp((.022+.59*loose+crystals*.38)*smoothstep(.02,.60,density),0.,.76);
      vec3 ice=mix(vec3(.319,.448,.652),vec3(.784,.862,.964),day);
      ice*=.62+.27*warm+.27*fine.x+.13*crystals;
      ice+=discTint*(.17*cycleLight.y*warm+.38*fringe*crystals);
      rgb=mix(rgb,ice,dust);
    }
    return rgb;
  }
`
