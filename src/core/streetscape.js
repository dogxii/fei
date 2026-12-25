import {extent} from '../config/balance.js'
import {riverCenter,halfSpan} from '../entities/bridge.js'

export const streetscape=`
  uniform vec2 phases;
  uniform sampler2D lots;
  // A first intersection with the opposite row of buildings. The height
  // and frontage are the generated lots, including gaps at parks and bays.
  vec3 skyline(vec3 origin,vec3 n,vec3 r,vec3 backdrop){
    vec2 axis=abs(n.xz),across=axis.yx,dir=r.xz;
    float angle=max(.02,dot(dir,n.xz));
    vec2 neighbor=floor(origin.xz*.02)+n.xz;
    vec2 centre=neighbor*50.+mix(vec2(31.),vec2(19.),mod(neighbor,2.));
    float plane=dot(centre-origin.xz,n.xz);
    float u=(plane-14.)/angle;
    vec2 lot=neighbor*axis+floor((origin.xz+u*dir)*.02)*across;
    vec4 extent=textureLod(lots,(lot+.5)/vec2(textureSize(lots,0)),0.)*255.;
    float range=(plane-dot(extent.xy,axis)*.125)/angle;
    vec2 offset=origin.xz+range*dir-(lot*50.+mix(vec2(31.),vec2(19.),mod(lot,2.)));
    float x=dot(offset,across),y=origin.y+range*r.y;
    float edge=dot(extent.xy,across)*.125-abs(x);
    float feather=clamp(range*.026,.29,3.4);
    float side=smoothstep(-feather,feather,min(extent.z/.89-y,edge));
    side*=step(.01,range)*step(.2,extent.z)*smoothstep(-.3,1.,y);
    vec2 pane=vec2(x,y)/vec2(2.59,3.47);
    float light=hash(floor(pane)+lot);
    vec2 frame=abs(fract(pane)-.5);
    float glass=1.-smoothstep(.407,.499,max(frame.x,frame.y));
    vec3 wall=mix(vec3(.372,.321,.277),vec3(.312,.374,.435),step(3.51,extent.a));
    wall*=.74+.47*light-.21*glass;
    wall*=surfaceTint;
    wall+=glass*smoothstep(.877-.23*cycleLight.z,.988-.19*cycleLight.z,light)*vec3(.456,.262,.11);
    wall=mix(wall,horizonTint,smoothstep(25.,172.,range)*.88);
    return mix(backdrop,wall,side*(1.-smoothstep(89.,198.,range))*.92);
  }

  vec3 lamps(vec3 p,vec3 n,vec2 uv,float kind,float distanceToEye,vec3 casing){
    if(kind<15.5){
      float diffuser=1.-smoothstep(.39,.51,max(abs(uv.x-.5),abs(uv.y-.5)));
      return n.y<-.7?mix(casing,vec3(1.,.917,.718),diffuser):casing;
    }
    bool along=kind<16.5;
    float side=mod((along?p.x:p.z)+50.,100.)-50.;
    if((along?n.z:-n.x)*sign(side)<.9){
      float stepBack=smoothstep(.025,.048,min(uv.x,1.-uv.x));
      float bracket=1.-smoothstep(.037,.05,abs(uv.y-.819));
      return casing*(1.33-.39*stepBack+bracket*.77+.74*max(n.y,0.));
    }
    vec2 local=(uv-.5)*vec2(.518,1.39);
    float lamp=clamp(floor(local.y/.413+1.5),0.,2.);
    vec2 disc=local-vec2(0.,(lamp-1.)*.413);
    float d=length(disc),aa=clamp(.0009*distanceToEye,.001,.11);
    float edge=1.-smoothstep(.161-aa,.161+aa,d);
    vec3 tint=lamp>1.5?vec3(1.,.078,.025):lamp>.5?vec3(1.,.607,.056):vec3(.036,.978,.649);
    bool on=lamp==(along?phases.x:phases.y);
    vec3 lens=on?tint*1.35+vec3(.032):vec3(.12,.139,.137)+tint*.097;
    float rim=1.-smoothstep(.01,.028+aa,abs(d-.178));
    vec3 color=mix(casing+rim*.13,lens,edge);
    color+=on?tint*.42*exp(-d*d*29.):vec3(0.);
    return color;
  }

  // Intersect a viewing ray with a small room behind a window. Blinds
  // remain on the glass while walls, ceiling strips and frames shift in depth.
  vec3 interior(vec2 pane,vec2 ray,float seed,bool lobby,float range){
    vec2 q=fract(pane);
    vec2 travel=mix(q,1.-q,step(vec2(0.),ray))/max(abs(ray),vec2(.0001));
    float end=min(travel.x,travel.y),depth=min(end,.82);
    vec2 wall=q+ray*depth;
    bool side=travel.x<travel.y;
    float y=side||end>=.82?wall.y:depth;
    float luma=end>=.82?.63:side?.81:wall.y>.5?1.04:.51;
    float trim=1.-smoothstep(.038,.061,abs(y-.095));
    float racks=1.-smoothstep(.045,.088,abs(fract((side?depth:wall.x)*4.)-.5));
    float line=(1.-smoothstep(.038,.083,abs(depth-.45)))*step(.999,wall.y);
    float shutter=seed<.32?smoothstep(.48+seed,.51+seed,q.y):0.;
    float slat=.86+.14*cos(q.y*149.)*(1.-smoothstep(12.,38.,range));
    vec3 walls=vec3(.392,.433,.471)*luma;
    if(lobby)walls+=vec3(.157,.094,.052)*(1.-.52*racks);
    walls*=1.-trim*.34-.15*racks*(1.-smoothstep(.1,.58,y));
    walls+=line*(lobby?.84:.31)*vec3(1.,.825,.578);
    return mix(walls,vec3(.49,.537,.56)*slat,shutter);
  }

  void office(vec3 v,vec3 n,vec2 uv,vec2 span,vec3 dims,float distanceToEye,
              inout vec3 panel,inout float glass,out vec3 glow){
    bool lobby=dims.y<4.;
    vec2 tiles=max(vec2(1.),floor(span/vec2(lobby?2.05:2.5,3.6)+.5));
    vec2 pane=uv*tiles;
    vec2 grid=fract(pane),edge=min(grid,1.-grid);
    float seed=hash(floor(pane)+floor(dims.xz*13.));
    float frame=smoothstep(.013,.036,edge.x)*smoothstep(.016,.051,edge.y);
    if(lobby)frame*=smoothstep(.006,.018,abs(grid.y-.76));
    frame=mix(frame,.89,smoothstep(90.,460.,distanceToEye));
    float building=hash(floor(dims.xz*13.));
    float litRoom=lobby?.05+.5*building+.21*seed:smoothstep(.851,.99,seed);
    vec3 room=vec3(.153,.227,.277)+seed*.074;
    float parallax=1.-smoothstep(48.,119.,distanceToEye);
    if(parallax>0.){
      vec2 ray=vec2(dot(v,vec3(n.z,0.,-n.x)),v.y)/max(.12,-dot(v,n));
      room=mix(room,interior(pane,ray*vec2(1.43,1.),seed,lobby,distanceToEye),parallax);
    }
    vec3 metal=lobby?vec3(.222,.243,.257):panel*.59;
    panel=mix(metal,room,frame);
    glass=frame*(.69+seed*.151-.34*litRoom);
    float band=hash(floor(pane*vec2(.23,1.))+floor(dims.xz*13.));
    float occupied=lobby?.54+.26*seed:smoothstep(.535,.734,.69*seed+.31*band);
    // Neighbours settle at different times. Only a handful of rooms
    // change during a pass and their transition takes several seconds.
    float routine=clock*.032+.6*band+seed*2.31;
    float awake=smoothstep(-.43,.06,sin(routine*6.283+band*2.4));
    if(!lobby)occupied*=mix(1.,awake,.94*smoothstep(.67,.84,seed)*smoothstep(.29,.72,band));
    float level=smoothstep(.08+.28*seed,.5+.32*seed,cycleLight.z);
    vec3 tone=mix(vec3(1.,.602,.273),vec3(1.,.835,.55),.57*building+.43*band);
    if(band>.924&&!lobby)tone=vec3(.621,.74,.873);
    // Two transoms, the shadow of a lowered blind and the light beyond
    // the desk break up large flat panes when flying close to an office.
    float shade=hash(floor(pane)+floor(dims.zx*9.7));
    float close=1.-smoothstep(112.,245.,distanceToEye);
    float slats=.89+.105*cos(grid.y*106.)*parallax;
    float curtain=mix(.19+.44*shade,1.,smoothstep(.36+.517*shade,.392+.517*shade,1.-grid.y));
    float transom=1.-smoothstep(.012,.045,abs(grid.y-.673));
    float jamb=1.-smoothstep(.012,.035,abs(grid.x-.5));
    float glowBar=(1.-smoothstep(.013,.149,abs(grid.y-.652)))*smoothstep(.027,.19,edge.x);
    vec3 field=room*.932+.129+glowBar*.38;
    field*=mix(1.,slats*(.67+.33*grid.y)*(.66+.34*curtain)*(1.-.51*transom-.25*jamb),close);
    field*=.83+shade*.37;
    float edgeGlow=level*.058*(1.-frame)*occupied;
    glow=frame*mix(litRoom*room*vec3(.85,.518,.184),tone*field*occupied*1.326,level)+tone*edgeGlow;
    if(lobby){
      vec2 door=abs((uv-vec2(.5,0.))*span);
      if(door.x<1.26&&door.y<2.74){
        if(door.x>1.19||door.x<.034||door.y>2.66||door.y<.22){
          panel=metal;glass=0.;glow=vec3(0.);
        }
        if(abs(door.x-.146)<.027&&abs(door.y-1.13)<.29){
          panel=vec3(.81,.79,.71);glass=.17;glow=vec3(.08);
        }
      }
    }
  }

  // Measure along a single continuous bridge. The grid streets below the
  // water must not appear as an intersection every hundred metres.
  float bridgeStation(float z){
    return mod(z+${extent/2-riverCenter}.,${extent}.)-${extent/2}.;
  }
  vec2 laneDistances(vec2 tile,bool bridge){
    vec2 q=abs(tile);
    return bridge?vec2(q.x,50.):vec2(min(q.x,q.y),max(q.x,q.y));
  }

  // Rust-dark rings, textured covers, tyre tracks and edge drainage come
  // into focus within the last few metres above the street.
  vec3 paving(vec3 base,vec3 p,float range,bool bridge){
    vec2 tile=mod(p.xz+50.,100.)-50.;
    vec2 lane=laneDistances(tile,bridge);
    float u=lane.x,v=lane.y;
    float fade=1.-smoothstep(11.,37.,range);
    if(u>9.){
      vec2 joint=abs(fract(p.xz*.79)-.5);
      float line=min(joint.x,joint.y);
      float mortar=1.-smoothstep(.0,.014+.001*range,line);
      float tone=hash(floor(p.xz*.79+.5))-.5;
      float kerb=1.-smoothstep(0.,.044,abs(u-9.27));
      return base*(1.+fade*(tone*.088-.14*mortar-.26*kerb));
    }
    float path=abs(abs(mod(u,4.22)-2.11)-.82);
    float polish=exp(-8.*path*path)*smoothstep(9.,19.,v);
    vec3 asphalt=base*(1.-.086*polish-.22*smoothstep(8.64,9.,u));
    // One cover per junction, and two inspection covers between blocks.
    float r=min(length(tile-vec2(2.2,-1.25)),length(vec2(u-2.13,v-32.)));
    if(!bridge&&r<.57){
      float rim=1.-smoothstep(.013,.028,abs(r-.406));
      float ridges=abs(fract(26.*r)-.5);
      vec2 diamond=abs(fract(vec2(p.x+p.z,p.x-p.z)*8.6)-.5);
      float knurl=step(.19,min(diamond.x,diamond.y));
      float metal=.24+.066*knurl+.067*step(.29,ridges);
      metal=mix(metal,.156,rim)+.065*(1.-smoothstep(.006,.019,abs(r-.445)));
      asphalt=mix(asphalt,vec3(.97,.94,.905)*metal,1.-smoothstep(.451,.464+.0011*range,r));
    }
    if(u>8.34&&v>14.){
      vec2 drain=vec2(u-8.74,mod((bridge?bridgeStation(p.z):v)+2.,16.)-8.);
      if(abs(drain.x)<.185&&abs(drain.y)<.44){
        float slot=step(.14,abs(drain.x))+step(.386,abs(drain.y));
        float gaps=1.-smoothstep(.11,.24,abs(fract(drain.y*12.)-.5));
        asphalt=vec3(.227,.25,.262)*(1.-.77*gaps*(1.-min(slot,1.)));
      }
    }
    if(bridge){
      // Rubber expansion seal with recessed steel lips at each grade break.
      float joint=abs(abs(bridgeStation(p.z))-${halfSpan}.);
      float blur=clamp(.55*fwidth(p.z),.004,.09);
      float bed=1.-smoothstep(.133-blur,.133+blur,joint);
      float lip=1.-smoothstep(.022-blur,.022+blur,abs(joint-.084));
      vec3 strip=mix(vec3(.089,.094,.105),vec3(.46,.458,.435),lip);
      asphalt=mix(asphalt,strip,bed*(1.-smoothstep(9.,28.,range)));
    }
    return mix(base,asphalt,fade);
  }

  vec3 plantRoom(vec2 uv,vec3 n,vec3 color,float kind,float range){
    vec2 p=uv-.5;
    if(kind<18.5){
      if(abs(n.y)>.5)return color;
      float intake=smoothstep(.019,.043,.47-max(abs(p.x),1.06*abs(p.y)));
      float slots=.5+.5*sin(uv.y*147.);
      float louver=.41+.34*slots*(1.-smoothstep(18.,59.,range));
      float joint=smoothstep(.006,.013,abs(p.x));
      return color*mix(.81,louver,intake*joint);
    }
    if(n.y<.5)return color*.72;
    float r=length(p);
    if(r>.478)return color;
    float support=1.-smoothstep(.009,.018,min(abs(p.x),abs(p.y)));
    float rings=1.-smoothstep(.008,.016,abs(fract(r*13.)-.5)*.077);
    float fan=sin(7.*(atan(p.y,p.x)+r-clock*2.1));
    vec3 blade=vec3(.102,.121,.134)+.179*smoothstep(-.16,.13,fan);
    float near=1.-smoothstep(12.,57.,range);
    vec3 metal=mix(blade,vec3(.472,.495,.518),max(max(rings,support),1.-smoothstep(.066,.078,r)));
    return mix(vec3(.247,.275,.29),metal,near);
  }
`
