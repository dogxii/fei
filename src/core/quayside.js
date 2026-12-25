import {seaY} from '../entities/bridge.js'

// Construction joints, salt deposits, anchor pockets and tide marks use
// world coordinates so the pattern continues across adjacent sections.
export const quayside=`
  vec3 concrete(vec3 p,vec3 normal,vec3 pigment,float d){
    vec2 q=vec2(abs(normal.x)>.5?p.z:p.x,p.y);
    float ripple=.08*sin(q.x*2.7+clock*3.8)+.09*noise(q*3.7);
    float level=p.y - `+seaY.toFixed(1)+`;
    float stain=noise(q*vec2(.74,.13))*.8+noise(q*vec2(3.1,.28))*.42;
    vec3 face=pigment*(.79+.27*stain+.10*(noise(q*5.)-.5));
    if(abs(normal.y)>.5)return face;
    vec2 joint=abs(fract(q/vec2(5.,1.82)+.5)-.5);
    vec2 aa=min(vec2(.08),fwidth(q)/vec2(5.,1.82));
    float grooves=min(smoothstep(.0,.009+aa.x,joint.x),smoothstep(.0,.016+aa.y,joint.y));
    float holes=length((abs(fract(q/vec2(2.5,1.82))-.5)-vec2(.36,.31))*vec2(2.5,1.82));
    float detail=1.-smoothstep(12.,86.,d);
    face*=1.-detail*(.27*(1.-grooves)+.31*(1.-smoothstep(.023,.058,holes)));
    float wet=1.-smoothstep(.85,1.51,level-.46*stain);
    face*=mix(1.,.64,wet);
    face=mix(face,vec3(.098,.164,.117)*(.71+.58*stain),.75*(1.-smoothstep(.33,.8,level-.44*stain)));
    face+=vec3(.15,.14,.11)*(1.-smoothstep(.0,.16,abs(level-1.51-.43*stain)));
    face=mix(face,vec3(.125,.16,.18),.58*(1.-smoothstep(.0,.45,level-ripple)));
    return face;
  }

  vec3 paintedSteel(vec2 uv,vec2 size,vec3 paint,float distanceToEye){
    vec2 q=uv*size;
    if(size.x>size.y){q=q.yx;size=size.yx;}
    float across=min(q.x,size.x-q.x);
    float plate=min(.26,size.x*.107);
    float edge=1.-smoothstep(plate-.014,plate+.014,across);
    float detail=1.-smoothstep(21.,90.,distanceToEye);
    float seam=abs(fract(q.y/3.6+.5)-.5)*3.6;
    vec2 bolt=vec2(across-plate*.56,mod(q.y,.32)-.16);
    float stud=1.-smoothstep(.019,.043,length(bolt));
    float value=.87+.25*edge-.18*(1.-smoothstep(.004,.062,abs(across-plate)));
    value+=detail*(.14*(1.-smoothstep(.018,.079,seam))-.21*(1.-smoothstep(0.,.012,seam))
      +stud*(.08+bolt.y*11.)+.1*(noise(q*vec2(5.,1.3))-.5));
    return paint*value;
  }
`
