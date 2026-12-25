import * as T from '../lib/three.js'
import {models} from '../entities/vehicles.js'
import {common,shadow} from './atmosphere.js'
import {silhouette} from './flightLight.js'

// Fascias, window seals, body seams and lamp optics are drawn in panel
// coordinates. Each class keeps the same trim and paint at all distances.
export function coachwork(id,u){
  const m=models[id]
  return new T.ShaderMaterial({
    uniforms:{...u,car:{value:new T.Vector4(m.width*.5,m.length*.5,m.deck,id)},
      cabin:{value:new T.Vector4(...m.glass)}},
    side:T.DoubleSide,
    vertexShader:`
      attribute vec4 panel;
      attribute vec3 vehicle;
      varying float lensGap;
      varying vec3 pos,n,paint,local;
      varying vec4 face;
      void main(){
        lensGap=vehicle.z;
        pos=(instanceMatrix*vec4(position,1.)).xyz;
        n=mat3(instanceMatrix)*normal;
        face=panel;
        if(panel.x==3.||panel.x==4.)face.w=vehicle.y;
        if(panel.x==6.){
          float spin=vehicle.x;
          float c=cos(spin),s=sin(spin);
          face.yz=mat2(c,s,-s,c)*panel.yz;
        }
        local=position;
        paint=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:common+shadow+silhouette+`
      uniform vec4 car,cabin;
      varying float lensGap;
      varying vec3 pos,n,paint,local;
      varying vec4 face;
      const vec3 seal=vec3(.048,.056,.069);
      const vec3 silver=vec3(.70,.75,.78);
      const vec3 white=vec3(1.,.98,.88);
      const vec3 red=vec3(1.,.065,.036);
      float rect(vec2 p,vec2 r,float roundness){
        vec2 d=abs(p)-r+roundness;
        return min(max(d.x,d.y),0.)+length(max(d,0.))-roundness;
      }
      // Reflected skyline uses the same sun and cloud panorama as the city.
      vec3 reflection(vec3 r){
        float az=atan(r.x,r.z)*4.5;
        float block=floor(az);
        float roof=.23+.57*hash(vec2(block,14.));
        float win=smoothstep(.0,.22,fract(az*5.))*smoothstep(.0,.25,fract(r.y*24.));
        vec3 wall=mix(vec3(.13,.18,.244),vec3(.41,.51,.616),win*.19+.52*hash(vec2(block,1.)));
        vec3 low=mix(vec3(.16,.167,.195),wall,smoothstep(-.2,.04,r.y));
        return mix(low,sky(r),smoothstep(roof-.06,roof+.06,r.y));
      }
      // The fascia stores a fixed six-digit fictional plate per car.
      bool digit(vec2 p,int value){
        const int masks[10]=int[10](63,6,91,79,102,109,125,7,127,111);
        int bits=masks[value];
        if(abs(p.x)>.31||abs(p.y)>.41)return false;
        int part=p.x<0.?(p.y>0.?32:16):(p.y>0.?2:4);
        if(abs(p.y)>.292)return (bits&(p.y>0.?1:8))!=0;
        if(abs(p.y)<.058&&abs(p.x)<.24)return (bits&64)!=0;
        return abs(p.x)>.182&&(bits&part)!=0;
      }
      // Four small strokes on the roof light are readable from both ends.
      float taxiSign(vec2 p){
        p=vec2(p.x*2.,p.y*3.65);
        float a=abs(p.y);
        float tx=abs(p.x+1.12),ax=abs(p.x+.368);
        bool T=tx<.09||(tx<.32&&p.y>.31);
        bool A=abs(ax-.19+.19*p.y)<.085||(abs(p.y+.058)<.075&&ax<.21);
        bool X=abs(abs(p.x-.368)-.55*a)<.102;
        bool I=abs(p.x-1.072)<.09;
        return a<.47&&(T||A||X||I)?1.:0.;
      }
      void main(){
        // Keep a rear impact from filling the chase lens with the inside
        // of a grille. Only clip fragments between the lens and the bird.
        if(gl_FragCoord.w*lensGap>1.)discard;
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
        vec3 eye=normalize(cameraPosition-pos);
        vec3 R=reflect(-eye,N);
        vec3 env=reflection(R);
        float sunlit=lit(pos+.4*N);
        float L=max(0.,dot(sun,N))*sunlit;
        float gleam=max(0.,dot(sun,R));
        float f=pow(1.-clamp(dot(eye,N),0.,1.),3.);
        float dist=length(cameraPosition-pos);
        float aa=clamp(dist*.00085,.0016,.014);
        vec3 base=paint;
        float shine=1.,metal=0.,glass=0.;
        vec3 glow=vec3(0.);
        float x=abs(local.x)/car.x,y=local.y,z=local.z/car.y;
        float i=face.x,s=face.y,t=face.z;
        bool suv=car.w==1.,mini=car.w==2.,taxi=car.w==3.;
        if(i<.5){
          // Shoulder crease, rocker moulding, circular wheel lips and door cuts.
          float split=suv?-.194:-.089;
          float a=z+.063*(1.-s);
          float line=min(abs(a-split),min(abs(a-cabin.w+.081),abs(z-cabin.x-.134*s)));
          base*=.79+.22*s+.08*smoothstep(.7,.73,s);
          base*=1.-.34*(1.-smoothstep(.001,.004+aa*.4,line));
          if(s<(suv?.154:.074)||t<(suv?.044:.009)){base=seal*1.75;shine=.24;}
          if(t<.005){base=seal;shine=.16;}
          if(taxi&&s>.595&&s<.712&&abs(z)<.55){
            base=mix(base,seal,step(1.,mod(floor(local.z*19.)+floor((s-.595)*17.),2.)));
          }
          float handle=rect(vec2(min(abs(z-split-.083),abs(z-cabin.x-.249))*car.y,y-car.z+.111),vec2(.091,.019),.015);
          if(handle<.011)base*=.57;
          if(handle<.0){base=silver;metal=.75;}
          if(z<-.847&&abs(y-car.z+.110-.05*(z+1.))<.054*(-z-.847)*6.5){
            base=vec3(.23,.016,.018);glow=red*(y>car.z-.11?.78:.36);
          }
          if(z>.886&&abs(y-car.z+.237)<.032*(z-.886)*8.){base=seal;glow=white*.47;}
        }else if(i<1.5){
          float w=abs(s);
          float rear=min(z-cabin.x-.025*w*w,cabin.y-z+.043*w*w);
          float front=min(z-cabin.z+.041*w*w,cabin.w-z-.058*w*w);
          float edge=min(max(rear,front),.927-w);
          if(edge>-.009)base=seal;
          if(edge>.016)glass=z<0.?.84:1.;
          if(car.w==0.||suv){
            float roof=rect(vec2(z-(suv?-.24:-.084),s),vec2(suv?.441:.23,.825),.053);
            if(roof<0.){base=seal;glass=roof<-.018?.66:0.;}
          }
          if(mini&&z>cabin.y&&z<cabin.z)base=seal;
          if(z>cabin.w-.022&&abs(w-.795+.047*z)<.006)base*=.49;
          if(z<cabin.x&&abs(w-.719)<.006)base*=.51;
          if(z<cabin.y&&abs(z-cabin.y+.048)<(suv?.004:.008)&&w<.234)glow=red*.58;
        }else if(i<2.5){
          float top=(1.-s)*t,bottom=s*t;
          float edge=min(min(bottom-.069,top-.098),min(z-cabin.x-.044,cabin.w-z-.058));
          if(mini&&t>.1)base=seal;
          if(edge>-.028)base=silver*.83;
          if(edge>-.011)base=seal;
          float pillar=abs(z-(suv?-.194:-.089)+.03*s);
          if(edge>.024&&pillar>.032&&(!suv||abs(z+.569)>.025)){
            glass=.91;
            if(z<-.15)glass*=.75;
          }
        }else if(i<4.5){
          bool front=i<3.5;
          float a=abs(s);
          float h=y-car.z;
          float blade=h+(front?.241:.112)-(a-.74)*(mini?.126:.065);
          float center=mini?.762:suv?.721:.681;
          float size=mini?.205:suv?.236:.289;
          float lamp=rect(vec2(a-center,blade),vec2(size,front?.051:(suv?.059:.064)),.029);
          if(front&&mini)lamp=length(vec2((a-.754)*.63,blade))-.082;
          if(front&&taxi)lamp=rect(vec2(a-.709,blade),vec2(.24,.065),.043);
          if(y<(front?.236:.255)+.044*a*a){base=seal*1.53;shine=.33;}
          if(front){
            float intake=rect(vec2(s,y-.355),vec2((mini?.39:.505)+.31*(.40-y),.075),.044);
            float grille=rect(vec2(s,blade+.049),vec2(mini?.57:.484,suv?.103:.045),.035);
            float vent=rect(vec2(a-.774+.145*(.4-y),y-.365),vec2(mini?.077:.133,.067),.031);
            if(min(vent,min(intake,grille))<.012){base=seal;shine=.23;}
            if(suv&&grille<.0){
              base+=.32*step(.79,fract(a*10.4));
              if(grille>-.012)base=silver*.86;
            }else if(min(intake,grille)<-.006)base+=.095*step(.71,fract(y*54.));
            if(vent<-.016&&abs(y-.346)<.009)glow=white*.57;
            if(!suv&&abs(blade+.019)<.009&&a<.47)base=silver*.75;
          }else{
            if(y<.349&&a>.59&&a<.846&&y>.321)glow=red*.49;
            if(y<.25&&abs(a-.72)<.105)base=silver*.39;
            if(abs(h+.218)<.007&&a<.8)base*=.53;
            if(abs(h+.114)<.009&&a<.5&&car.w==0.)glow=red*.65;
            if(suv&&a>.77&&a<.927&&blade>-.178&&blade<0.)lamp=-.017;
          }
          if(lamp<.009){
            base=seal;
            if(lamp<.0){
              float strip=step(.018,blade)*step(blade,.046);
              if(front){
                base=silver*(.19+.32*step(.0,sin(71.*a)));
                glow=white*(.14+strip*.74+.59*step(length(vec2(a-center,blade+.012)),.031));
                if(mini)glow=white*(.16+.75*step(-.018,lamp)+.57*step(lamp,-.055));
                if(suv&&a>.849)glow=white*.75;
              }else{
                base=vec3(.256,.013,.018);
                float edge=step(center+size-.059,a);
                float ring=step(-.042,blade)*step(blade,-.023);
                glow=red*(.21+strip*.73+edge*.45+ring*.44);
                if(mini||taxi)glow+=red*.22*step(0.,sin((a+.11*blade)*66.));
                if(blade<-.016&&a<center-.061)glow=white*.42;
              }
            }
          }
          if(length(vec2(s,(blade+.017)*1.24))<.047){base=silver;metal=1.;}
          float plateY=front?.416:car.z-.304;
          float plate=rect(vec2(s,y-plateY),vec2(.227,.066),.012);
          if(plate<.018)base=seal;
          if(plate<.0){
            base=vec3(.17,.43,.64);
            float cell=(front?s:-s)*15.+3.;
            if(cell>=0.&&cell<6.){
              float unit=pow(10.,5.-floor(cell));
              int number=int(mod(floor(floor(face.w+.5)/unit+.00001),10.));
              if(digit(vec2(fract(cell)-.5,(y-plateY)*10.2),number))base=white;
            }
          }
        }else if(i<5.5){
          base=vec3(.066,.071,.08)*(.92+.25*smoothstep(.73,.855,s));
          shine=.10;
        }else if(i<6.5){
          float radius=length(face.yz),theta=atan(t,s);
          float spoke=abs(fract(theta*(suv?1.27324:.795775)+.55+.118*radius)-.5)*2.;
          metal=1.;base=silver*.18;
          if(spoke<.39||radius<.213||radius>.859)base=silver*(.83+.3*sin(theta*2.));
          if(radius>.58&&radius<.67&&spoke>.4)base=seal;
          if(spoke<.152&&radius>.27&&radius<.84)base=silver*.49;
          if(radius<.095||radius>.975)base=seal;
        }else if(i<7.5){base=silver;metal=1.;
        }else if(i<8.5){
          if(t<.27||face.w<-.69)base=seal;
          if(face.w<-.69)glass=.9;
        }else if(i<9.5){base=seal;shine=.06;
        }else{
          base=vec3(1.,.807,.205);glow=base*.22;
          if(t<.21)base=seal;
          if(abs(face.w)>.76&&taxiSign(vec2(s*sign(face.w),t-.5))>.5){
            base=seal;glow*=0.;
          }
        }
        vec3 fill=vec3(.62,.693,.79)*(.88+N.y*.13);
        vec3 color=base*(fill+L*vec3(.71,.604,.46));
        float gloss=shine*(.126+.37*f+.17*metal);
        color=mix(color,env,gloss);
        color+=shine*(.21*pow(gleam,26.)+1.28*pow(gleam,185.))*sunlit*vec3(1.,.887,.69);
        if(glass>0.){
          float horizon=smoothstep(-.26,.82,R.y);
          vec3 tint=mix(vec3(.042,.074,.098),vec3(.105,.16,.19),horizon);
          color=(tint+env*(.4+f*.39))*glass;
          if(i<1.5&&z>0.)color*=.75+.22*smoothstep(.0,.5,z);
          color+=pow(gleam,170.)*sunlit*vec3(1.,.91,.77);
        }
        color*=.71+.29*smoothstep(.06,.47,y);
        gl_FragColor=vec4(airPath(surfaceLight(color,pos)*wingShade(pos,sunlit)+glow*(1.+cycleLight.z*.35),pos),1.);
      }`
  })
}

export function contactMaterial(u){
  return new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`
      uniform vec3 sun;
      varying vec2 st,rayOffset;
      varying vec3 pos;
      void main(){
        vec3 a=instanceMatrix[0].xyz,b=instanceMatrix[2].xyz;
        vec3 groundRay=sun*1.5/max(.32,dot(sun,instanceMatrix[1].xyz));
        rayOffset=vec2(dot(a,groundRay)/dot(a,a),dot(b,groundRay)/dot(b,b));
        st=position.xz*(vec2(1.86,2.59)+abs(rayOffset))-rayOffset*.5;
        pos=instanceMatrix[3].xyz+st.x*a+st.y*b;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:shadow+`
      varying vec2 st,rayOffset;
      varying vec3 pos;
      float footprint(vec2 p,vec2 size){
        vec2 d=abs(p)-size;
        return min(max(d.x,d.y),0.)+length(max(d,0.));
      }
      void main(){
        float edge=footprint(st,vec2(.385,.416));
        float contact=1.-smoothstep(-.075,.268,edge);
        float body=footprint(st+rayOffset*.35,vec2(.456,.414));
        float window=footprint(st+rayOffset*.67,vec2(.423,.343));
        float roof=footprint(st+rayOffset*.94,vec2(.352,.203));
        float projected=1.-smoothstep(.008,.11,min(min(body,window),roof));
        // Two soft pools of light follow the actual tyre plane, including
        // the sloped approaches to the bridge. Daylight washes them out.
        float visibility=lit(pos+vec3(0.,.23,0.));
        float dark=max(.75*contact,.43*projected*visibility);
        float forward=step(.0,st.y);
        float run=abs(st.y)-.472;
        float width=.099+max(.0,run)*.36;
        float transverse=(abs(st.x)-.31)/width;
        float beam=exp(-transverse*transverse);
        float range=mix(.37,.805,forward)+cycleLight.z*(.35+forward*.31);
        float fall=smoothstep(-.05,.061,run)*(1.-smoothstep(.0,range,run));
        float grit=fract(52.982*fract(dot(pos.xz,vec2(1.51374,1.23857))));
        float strength=beam*fall*(.64+.57*grit)*(1.-.79*visibility*(1.-cycleLight.z));
        strength*=1.+cycleLight.z*1.33+front.w*.53;
        strength*=mix(.237,.186,forward)*(1.-smoothstep(20.,64.,distance(cameraPosition,pos)));
        vec3 lamp=mix(vec3(.87,.095,.038),vec3(.927,.93,1.),forward);
        float alpha=dark+(1.-dark)*strength;
        vec3 tint=mix(vec3(.026,.035,.055),lamp,strength/max(.001,alpha));
        gl_FragColor=vec4(tint,alpha*(1.-smoothstep(84.,167.,distance(cameraPosition,pos))));
      }`
  })
}
