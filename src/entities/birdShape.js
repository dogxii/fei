import {armature} from './wing.js'
import {skin} from '../core/mesh.js'
import {clamp,rand} from '../config/balance.js'
import {species} from './plumage.js'
const {sin,cos,PI,abs,max,min,pow}=Math
const lerp=(a,b,t)=>a+(b-a)*t
const sat=v=>clamp(v,0,1)
function smooth(a,b,v){
  const u=sat((v-a)/(b-a))
  return u*u*(3-2*u)
}
function curve(list,u){
  const f=sat(u)*(list.length-1),a=Math.floor(f),b=min(a+1,list.length-1)
  const x=f-a,L=list[a],R=list[b]
  const m=(R-list[max(a-1,0)])*.5,n=(list[min(list.length-1,b+1)]-L)*.5
  return lerp(L,R,x*x*(3-2*x))+x*(1-x)*(m*(1-x)-n*x)
}

// Bounds traced in atlas pixels. Use the same sections for the surrounding
// socket and the corneal rims. The eye must not slide as the neck turns.
function eyeShell(g,d,head,rails,side){
  const [cx,cy,rx,ry]=d.eye
  const range=rails[4]
  function sample(x){
    let lo=0,hi=(d.head.length-1)/(range.length-1)
    for(let n=0;n<16;n++){
      const mid=(lo+hi)*.5
      if(curve(range,mid)<x)lo=mid
      else hi=mid
    }
    return rails.map(row=>curve(row,(lo+hi)*.5))
  }
  // Project a small convex lens onto each side of the skull. The outside
  // annulus returns into the orbital groove and carries the coloured eye ring.
  g.surface(11,32,(u,t)=>{
    const angle=2*PI*u,r=.002+t*1.36
    const x=cos(angle)*r,y=sin(angle)*r
    const U=cx+x*rx,V=cy+y*ry
    const [z,h,w,b,,top,low]=sample(U)
    const a=(.5-(V-top)/(low-top))/.49
    const depth=d.scale*rx*(.37*max(0,1-r*r)+.155+.049*cos(17*r)*smooth(.88,1.1,r)-.33*smooth(1.12,1.36,r))
    g.vertex(side*(w*Math.sqrt(1-a*a)+depth),h+a*b,z,U,V,head)
    g.feather(3,0,x,y)
  },side>0)
}

function billSplit(d,tx,v){
  const line=d.gape
  for(let i=1;i<line.length;i++){
    if(line[i][0]<tx)continue
    const [a,y]=line[i-1],[b,z]=line[i]
    const seam=lerp(y,z,sat((tx-a)/(b-a)))
    return (1-smooth(0,6,abs(v-seam)))*(1-smooth(line.at(-1)[0]-14,line.at(-1)[0],tx))
  }
  return 0
}

// A single loft from the tip of the beak to the rump, with separate dorsal
// and ventral plumage projections. Keep the mask and eyes rigid on the skull.
function torso(g,base,d){
  const head=g.bone(base,0,.029,d.neck)
  const stations=d.head.map(([x,top,btm,w])=>[
    d.neck+(x-d.head.at(-1)[0])*d.scale,
    .066+(d.brow-(top+btm)*.5)*d.scale,
    w*.001,(btm-top)*d.scale*.5,x,top,btm
  ])
  const [C,D,W,H]=d.chest,[m,n,j,k]=d.mantle
  const r=d.span
  const nape=stations.at(-1).slice(4)
  stations.push(
    [-.097,.014,r*.96,.094,...nape],[-.031,.003,r*1.095,.107,...nape],
    [.047,-.006,r*1.035,.098,...nape],[.13,-.008,r*.82,.073,...nape],
    [.202,-.008,r*.60,.043,...nape],[.259,-.014,r*.375,.017,...nape],
    [.278,-.017,.001,.001,...nape]
  )
  const rails=stations[0].map((_,i)=>stations.map(row=>row[i]))
  const [ex,ey,rx,ry]=d.eye,[nx,ny,nw,nh]=d.nare
  const detailed=g.lod===1
  function patch(az,v,raise=0,a=0,edge=0,plume=0,spotX=0,spotY=0){
    const [z,y,w,h,tx,top,low]=rails.map(row=>curve(row,v))
    const x=sin(az),up=cos(az)
    const bridge=smooth(d.neck-.049,-.083,z)
    const back=smooth(-.21,.27,up)*smooth(d.neck-.066,-.096,z)*(1-smooth(d.rump-.036,d.rump+.035,z))
    const chest=sat((z+.162)/.423)
    const V=lerp(top,low,.5-.49*up)
    const beak=(1-smooth(nx+19,nx+62,tx))
    const nostril=Math.hypot((tx-nx)/nw,(V-ny)/nh)
    const eye=Math.hypot((tx-ex)/rx,(V-ey)/ry)
    const socket=smooth(.92,1.38,eye)*(1-smooth(1.38,2.65,eye))
    const brow=socket*smooth(-.4,.9,(ey-V)/ry)
    const jaw=billSplit(d,tx,V)
    const depth=raise+.0047*brow-.0029*(1-smooth(.9,1.39,eye))-
      .0025*(1-smooth(.45,1.26,nostril))-.00185*jaw
    const shadow=(1-.35*bridge*(1-smooth(.075,.20,z))*abs(x)**3)*(1-.27*jaw)*(1-.17*socket)
    // Reorient the ventral patch along the breast. Finer streaks tuck under
    // the bolder scapulars instead of smearing across the side of the neck.
    const X=x*(w+depth),Y=y+(h+depth)*up
    const albedo=shadow*(1-.16*chest)*(1+edge*(.077-.17*a*a))
    const longitudinal=sat((z+.189)/.45)
    const fan=1-.39*smooth(.62,1,chest)
    const girth=Math.asin(x)*(.636-.12*smooth(.52,1,chest))
    const band=1-Math.abs(2-4*longitudinal)
    g.vertex(X,Y,z,plume?C+W*spotX:tx,plume?D+H*spotY:V,head,base,smooth(d.neck-.055,d.neck+.102,z),
      albedo,m+j*x*fan,n+k*(2*chest-1),.001+.999*back,
      C+W*girth,D+H*band*.926,bridge*(1-plume))
    g.feather(0,smooth(-.27,.85,up)*(1-.87*beak),beak,edge)
    if(plume){
      // Follow the tangent of the breast instead of shading each edge
      // of a tiny feather as a hard ridge.
      const derivative=i=>curve(rails[i],v+.001)-curve(rails[i],v-.001)
      const nx=x*h,ny=up*w
      const nz=-(nx*x*derivative(2)+ny*(derivative(1)+up*derivative(3)))/derivative(0)
      g.blendNormal(nx,ny,nz,.68+.21*a*a)
    }
    if(edge){
      const open=edge*(.015-.009*a*a)*(plume?.47:1)
      g.loft(x*open,up*open,-.28*open)
    }
  }
  g.surface((stations.length-1)*(detailed?6:4),detailed?56:40,(u,v)=>patch(u*2*PI,v),true)
  if(detailed){
    for(const side of [-1,1])eyeShell(g,d,head,rails,side)
    // Stagger the narrow feathers behind the eyes. They belong to the
    // neck blend so a glance can part one side and compress the other.
    for(let row=0;row<4;row++){
      const count=13-row
      for(let i=0;i<count;i++){
        const key=row*547+i*37+6
        const axis=(2*(i+.5)/count-1)*1.49
        const start=d.head.length-2.48+.389*row+.093*rand(key)
        const length=.717+.296*rand(key+2)
        g.surface(4,5,(u,t)=>{
          const a=2*u-1
          const az=axis*(1-.072*t)+a*.158*(1-.38*t*t)+.069*(rand(key+5)-.5)
          const v=(start+length*t*(1-.27*a*a))/(stations.length-1)
          const lift=smooth(.15,.96,t)
          const rise=lerp(-.0018,.0023+.0014*rand(key+7)-.00153*a*a,lift)
          patch(az,v,rise,a,.36*lift)
          g.quill(a,t,.53*lift,rand(key+1))
        },true)
      }
    }
    // Short overlapping scapulars, from the nape down to the tail coverts.
    // Keep the roots under the contour and lift just the elastic ends.
    for(let row=0;row<6;row++){
      const count=row<2?9:row<4?8:7
      const start=(d.head.length-2.25+row*1.02)/(stations.length-1)
      for(let i=0;i<count;i++){
        const key=151*row+i*19.7
        const axis=2*(i+.5)/count-1
        const length=(1.54+.41*rand(key+5))/(stations.length-1)
        const height=.0033+.0027*rand(key+3)
        g.surface(5,6,(u,t)=>{
          const a=2*u-1
          const spread=1-.57*smooth(.60,1,t)
          const az=axis*(1.27-.18*t)+(.17+.014*row)*a*spread+.063*(rand(key)-.5)
          const v=start+length*(t*(1-.195*a*a)+.13*rand(key+2)+.11*abs(axis))
          const tip=smooth(0,.93,t)
          const rise=lerp(-.004,height*(1-.35*a*a),tip)+.00082*tip*(1-abs(a))
          patch(az,v,rise,a,tip)
          g.quill(a,t,tip*.61,rand(key+9))
        },true)
      }
    }
    // Throat streaks have a short grain. Give each bib feather its own
    // patch of breast plumage so a single streak never runs to the tail.
    for(let row=0;row<7;row++){
      const count=row<5?9:7
      for(let i=0;i<count;i++){
        const seed=97*row+17*i
        const axis=2*(i+.5)/count-1
        const root=d.head.length-1.1+.72*row+.11*rand(seed+2)
        const span=1.17+.29*rand(seed+3)
        const u0=-axis*.79+.174*(rand(seed+4)-.5)
        const v0=-.87+.66*rand(seed+5)
        g.surface(5,6,(u,t)=>{
          const a=2*u-1
          const end=t*(1-.19*a*a-.095*a**4)
          const az=PI+axis*(1.49-.087*t)+.238*a*(1-.41*t**4)
          const v=(root+span*end+.1*abs(axis))/(stations.length-1)
          const tip=smooth(.0,.86,t)
          const rise=lerp(-.0016,.0036+.001*rand(seed+1)-.0031*a*a,tip)
          // The base coordinates stay continuous. Only the centre of
          // each tuft samples fresh grain, fading back at its margins.
          const opacity=.001+.65*smooth(.0,.48,t)*(1-.89*t**6)*(1-a*a)
          patch(az,v,rise,a,tip*.56,opacity,u0-.118*a,v0+.96*end)
          g.quill(a,t,.56*tip,rand(seed+6))
        },true)
      }
    }
    // Small overlapping breeches wrap the folded legs. Their roots stay
    // in the flank as the feet extend on the approach to the ground.
    for(const side of [-1,1])for(let i=0;i<5;i++){
      const lane=(i-2)*.5,seed=rand(i+41*side)
      g.surface(6,6,(u,t)=>{
        const a=2*u-1,along=t*(1-.188*a*a)
        const fi=.495+.289*lane+.137*a*(1-.42*t*t)
        const v=(d.head.length+1.54+(1.84+.198*seed-.21*lane*lane)*along)/(stations.length-1)
        const lift=smooth(.06,.84,t)
        const rise=lerp(-.0024,.0176-.011*lane*lane-.004*abs(a),lift)
        patch(PI-side*fi,v,rise,a,.58*lift,.81,.53*side-.096*a,-.45+.84*along)
        g.quill(a,t,.64*lift,seed)
      },side<0)
    }
  }
  return head
}

// A closed cambered section near the leading edge thins into individual
// flexible primary vanes. Outer bones bend progressively with the load.
function airfoil(g,base,d,sign,id){
  const rig=armature(g.bone,base,sign)
  const {shoulder,elbow,wrist,hand,tip}=rig
  const joints=[base,shoulder,elbow,wrist,hand,tip]
  const weights=[.025,.137,.309,.524,.753,.989]
  const [left,right,pivot,ratio]=d.wing
  function section(u,t,lower,pin=null,across=0,lane=0,raised=0,contrast=0){
    const x=.039+.966*u
    const f=curve(d.front,u),b=curve(d.rear,u)
    const pixelY=lerp(f,b,t)
    const q=sat(t)
    const angle=PI*q
    const free=pin?smooth(.62,.89,u):0
    // Elliptic nose radius, flatter at the last row of coverts.
    const camber=.034*sin(angle)**.89*(1-u*.51)
    const socket=smooth(.011,.111,u)
    const thickness=(.0295*(1-u)+.0036)*Math.sqrt(q)*(1-q)**3*5.4*(.34+.66*socket)
    const sweep=d.sweep*pow(u,2.7)
    const span=zArch(u,id)
    const fan=min(1,max(0,(u-d.tipSplit)/.32))
    const split=(q+.46*(1-u))*d.tipCount
    const quill=lerp(sin(PI*split)**2,1-across*across,free)
    const bar=.0018*sin(PI*(u*15+q*1.3))**2*sin(angle)
    const z=(pixelY-pivot)*ratio+sweep+.034*(1-socket)*(1-q)+free*(lane-.5)*(id===2?.020:.010)
    const rake=free*(.0037*across+.00165*(1-abs(across))-.0031*lane)
    const y=.03+span+camber+(lower?-1:1)*thickness-.041*q-(lower?.001*q:0)+bar+fan*quill*.005+rake+raised
    let bone=0
    while(bone<4&&weights[bone+1]<x)bone++
    const weight=smooth(weights[bone],weights[bone+1],x)
    const occlusion=1-.28*(1-smooth(.045,.204,x))
    const light=occlusion*(lower?.876:1.012)*(1+fan*.084*quill-free*.14*across**2+contrast)
    // Keep the rounded nose inside the feather patch, preserving the cutout
    // of the outermost primaries on the hand.
    const inset=(1-smooth(.69,.83,u))*(.65+3.7*Math.sqrt(q)*(1-q)**3)*(1-smooth(.052,.5,q))
    const mantle=(1-smooth(.021,.107,u))*(1-smooth(.43,.74,q))
    const [m,n,j,k]=d.mantle,[C,D,W,H]=d.chest
    const up=clamp((y-.008)*9.8,-1,1),lateral=sign*Math.sqrt(1-up*up)
    const dorsal=smooth(-.37,.155,up)
    const along=sat((z+.15)/.43)
    const belly=mantle*(1-dorsal)
    const joint=i=>pin?.parent===joints[i]?pin:joints[i]
    g.vertex(x*sign,y,z,lerp(left,right,max(.036,u)),pixelY+21*inset,
      joint(bone),joint(bone+1),weight,light,m+j*lateral,n+k*(2*along-1),mantle*dorsal,
      C+W*(.18+.76*up),D+H*(along*1.88-.94),belly)
    g.feather(1,lower?0:.08+.92*smooth(.0,.093,q),lower?q:across,free)
    g.blendNormal(lateral,up,-.35,mantle*.71,true)
    // The primaries lay along the tail. Coverts wrap round the outside
    // of the rib cage, with the two leading edges meeting on the back.
    const arc=.068+2.41*q
    const taper=(1-.87*smooth(.22,1,u))*(.18+.82*smooth(.018,.245,u))
    const shell=(lower?-.006:.003)*sin(angle)*taper+rake*.36+raised*.71
    // Lift the folded primaries with the rump, above the stepping feet.
    const alongBody=-.132+.538*u+.059*q*sin(PI*u)
    const radius=(d.span+.024)*taper+shell
    g.fold(sign*(.004+radius*sin(arc)+.005*fan*quill),
      .002+(id===0?.219:.229)*smooth(.39,1.08,u)+radius*.88*cos(arc)+.008*(1-smooth(0,.37,u)),alongBody)
  }
  if(g.lod>1){
    g.surface(80,92,(u,v)=>{
      const f=curve(d.front,u),r=curve(d.rear,u)
      const along=abs(2*v-1)
      section(u,(along*along*.81+.19*along)*((473-f)/(r-f)),v<.5)
    },sign>0)
    return rig
  }
  // Close the leading edge with a continuous forearm. At the hand the
  // traces diverge: each vane owns a curved dorsal and a ventral surface.
  const split=(630-left)/(right-left)
  g.surface(72,60,(v,p)=>{
    const u=v*(split+.003)
    const f=curve(d.front,u),r=curve(d.rear,u),q=abs(2*p-1)
    section(u,(q*q*.81+.19*q)*((462-f)/(r-f)),p<.5)
  },sign>0)
  // Two courses of overlapping coverts follow the airfoil and fold with
  // the arm. Only lift the free edge. The painted shaft stays continuous.
  for(const row of [0,1]){
    const count=row?14:17
    for(let i=0;i<count;i++){
      const seed=59.6*i+row*127.81+id
      const offset=(i+.5+.19*row)/count
      const chord=.248+.048*rand(seed+2)
      const start=.042+.173*row+.035*rand(seed)
      const tip=.0059+.0027*rand(seed+7)
      g.surface(5,6,(s,t)=>{
        const a=s*2-1
        const along=t*(1-.18*a*a)
        const taper=1-.44*smooth(.66,1,t)
        const u=.022+.551*offset+.386*a*taper/count+along*(.024+.023*offset)
        const q=start+chord*along
        const edge=smooth(.19,.946,t)
        const height=lerp(-.0024,tip*(1-.46*a*a),edge)+.00086*(1-abs(a))
        section(u,q,false,null,a,0,height,edge*(.113-.284*a*a))
        g.quill(a,t,.65*edge,rand(seed+1))
      },sign>0)
    }
  }
  // The long secondaries emerge from under the greater coverts. Fan the
  // roots towards the elbow, then follow each notch in the atlas. Leave
  // the continuous underside intact so light cannot leak through a fold.
  const cuts=d.secondaries
  for(let i=1;i<cuts.length;i++){
    const leftEdge=cuts[i-1],rightEdge=cuts[i]
    const mid=(leftEdge+rightEdge)*.5,seed=rand(79*i+id*543+sign)
    const bend=(mid-346)*.233
    g.surface(10,6,(s,t)=>{
      const a=2*s-1,along=t*(1-.057*a*a)
      const pixel=lerp(leftEdge-2.7,rightEdge+2.7,s)-bend*(1-along)
      const u=(pixel-left)/(right-left)
      const f=curve(d.front,u),b=curve(d.rear,u)
      const q=lerp(.393+.055*seed,min(1.098,(456-f)/(b-f)),along)
      const open=smooth(.11,.83,t)
      const arch=.0037*(1-a*a)+.00148*a+.00091*(1-abs(a))
      const raise=lerp(-.0031,.0028+.0029*seed+arch,open)
      section(u,q,false,null,a,0,raise,open*(.049-.183*a*a))
      g.quill(a,t,open,seed)
      g.loft(0,.006*open*(1-.52*a*a),.0027*open)
    },sign>0)
  }
  // Tertials fill the seam between the raised shoulder and the body.
  // In the folded morph these lie along the two flanks of the mantle.
  for(let i=0;i<5;i++){
    const seed=rand(235+i*19+sign)
    g.surface(7,6,(s,t)=>{
      const a=s*2-1,along=t*(1-.171*a*a)
      const u=.078+.022*i+.024*a*(1-.37*t*t)-along*(.06-.0054*i)
      const q=.21+along*(.776-.063*i)
      const open=smooth(.08,.73,t)
      const raise=lerp(-.004,(.024-.0032*i+.003*seed)*(1-.377*a*a),open)
      section(u,q,false,null,a,0,raise,open*(.074-.223*a*a))
      g.quill(a,t,.87*open,seed)
      g.loft(0,.007*open*(1-.52*a*a),.003*open)
    },sign>0)
  }
  function seam(row,x){
    const line=d.seams[row]
    return x<810?lerp(line[0],line[1],(x-630)/180):lerp(line[1],line[2],(x-810)/190)
  }
  const count=d.seams.length+1
  rig.pins=[]
  for(let j=0;j<count;j++){
    const seed=(j+.5)/count
    // The shortest inner vanes end before the tip influence begins.
    // Anchor these to the hand so every primary has a responsive shaft.
    const short=d.ends[j]<=820,anchor=short?.66:.82
    const at=lerp(curve(d.front,anchor),curve(d.rear,anchor),seed)
    const bone=g.bone(short?hand:tip,0,0,(at-pivot)*ratio+d.sweep*anchor**2.7+(short?.056:-.018))
    rig.pins.push(bone)
    // Terminate a blade just outside its painted tip. Extrapolating a
    // short inner quill past its end would sample the face below the wing.
    const last=(d.ends[j]-left)/(right-left)
    g.surface(16,Math.round(32*(last-split)/(1-split)),(v,p)=>{
      const u=lerp(split,last,v),x=lerp(left,right,u)
      const f=curve(d.front,u),b=curve(d.rear,u)
      const start=j?seam(j-1,x):f
      const end=j===count-1?449:seam(j,x)
      // The narrow overlap at the roots keeps folded feathers interleaved.
      const pad=4.2-2.35*smooth(706,942,x)
      const a=abs(2*p-1)
      const y=lerp(j?start-pad:start,min(452,max(start+1,end+pad)),j?a:a*a)
      section(u,(y-f)/(b-f),p<.5,bone,a*2-1,seed)
      g.quill(a*2-1,v,smooth(.03,.34,v),seed)
    },sign>0)
  }
  return rig
}

function zArch(t,id){
  if(id===0)return .054*sin(t*PI)-.028*smooth(.58,1,t)
  if(id===1)return .016*sin(t*PI)-.024*smooth(.67,1,t)
  return .023*sin(t*PI)+smooth(.675,1,t)*.086
}

function rudder(g,base,d,id){
  const tail=g.bone(base,0,-.008,.157)
  const [cx,start,end,width,length]=d.tail
  const vanes=[]
  function section(a,t,joint,gain,rib=0,tilt=0){
    const z=.145+t*length
    const x=a*width*(id===1?.397:.456)
    const y=-.026-.075*t+.015*sin(PI*t)-x*x*.79+rib
    const v=lerp(start,end,t)
    const limit=lerp(id===1?505:483,id===1?540:528,smooth(710,768,v))
    g.vertex(x,y,z,clamp(cx+a*(id===2?267:264),1,limit),v,tail,joint,
      gain,(.68+.34*smooth(.08,.45,t))*(1+tilt))
    g.feather(2,1,a,gain)
  }
  if(g.lod>1){
    const left=g.bone(tail,-.035,0,.045),right=g.bone(tail,.035,0,.045)
    g.surface(30,56,(u,t)=>{
      const a=u*2-1
      section(a,t,a>0?right:left,smooth(.05,.71,abs(a))*.85)
    },true)
    return
  }
  // Trace each fan from the shared rump. The tips follow the photograph's
  // rounded or forked outline. Slight overlap hides the roots during a flare.
  const across=id===2?267:264
  for(let i=1;i<d.fan.length;i++){
    const lo=d.fan[i-1],hi=d.fan[i]
    const lane=clamp((lo+hi)/(2*across),-1,1)
    const quill=g.bone(tail,.009*lane,0,.031)
    vanes.push({quill,lane})
    g.surface(22,6,(u,t)=>{
      const fan=.16+.84*t
      const pad=4.4+1.5*(1-t)
      const a=clamp(lerp(lo*fan-pad,hi*fan+pad,u)/across,-1,1)
      const v=2*u-1,side=v*Math.sign(lane)
      const gain=smooth(.012,.44,t)
      const ridge=(.0041*(1-v*v)+.0016*side-.0027*abs(lane))*gain
      section(a,t,quill,gain,ridge,gain*(.074-.166*v*v))
      g.quill(v,t,gain,rand(i+id*17))
    },true)
  }
  // Upper tail coverts bridge the round rump and the mobile fan. The short
  // roots are held by the pelvis while their tips follow tail trim.
  const [m,n,w,h]=d.mantle
  for(let i=0;i<9;i++){
    const lane=(i-4)*.25,seed=rand(603+i*5+id)
    g.surface(8,6,(u,t)=>{
      const a=u*2-1
      const q=t*(1-.146*a*a)
      const l=lane+a*(.214-.09*q*q)
      const x=l*(.057+.007*q)
      const z=.122+q*(.193+.021*seed-.056*lane*lane)
      const y=.065-.026*l*l-.105*q+.014*sin(PI*q)+.004*(1-a*a)*q
      const fold=smooth(.32,.99,t)
      const patch=clamp((z-.145)/length,0,1)
      const dorsal=id===0?.25:.79
      g.vertex(x,y,z,cx+l*93,lerp(start+69,end,patch*.78),base,tail,fold,
        (.88+.17*t)*(1-.156*a*a),m+l*w*.62,n+h*(.31+.66*q),dorsal)
      g.feather(0,1,0,t)
      g.quill(a,t,.78*smooth(.05,.68,t),seed)
      g.loft(0,.005*smooth(.21,1,t),0)
    },true)
  }
  return {tail,vanes}
}

export function birdShape(id,lod=1){
  const d=species[id],g=skin(lod),body=g.bone(null)
  const head=torso(g,body,d)
  const fan=rudder(g,body,d,id)
  const wings=[-1,1].map(side=>airfoil(g,body,d,side,id))
  return {g,body,head,fan,wings}
}
