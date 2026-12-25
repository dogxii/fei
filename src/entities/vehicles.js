import * as T from '../lib/three.js'
import {clamp} from '../config/balance.js'

// Local +Z is the nose. Dimensions are in metres. The four stations describe
// the base/top of the backlight, then the top/base of the windscreen.
export const models=[
  {name:'轿车',length:4.81,width:1.88,axle:1.43,tire:.34,deck:.925,rise:.525,glass:[-.785,-.38,.193,.568]},
  {name:'SUV',length:4.73,width:1.97,axle:1.40,tire:.385,deck:1.066,rise:.635,glass:[-.949,-.80,.254,.608]},
  {name:'两厢车',length:4.08,width:1.79,axle:1.284,tire:.32,deck:.931,rise:.577,glass:[-.924,-.688,.155,.629]},
  {name:'出租车',length:4.59,width:1.82,axle:1.36,tire:.337,deck:.953,rise:.548,glass:[-.759,-.445,.21,.597]}
]
const {sin,cos,abs,sqrt,PI,max,min,pow}=Math
const sat=x=>clamp(x,0,1)
const mix=(a,b,t)=>a+(b-a)*t
const arc=t=>sqrt(max(0,1-t*t))
const patch=(a,b,x)=>sat((x-a)/(b-a))

// Vertices share normals inside each panel. Close views resolve the flared
// wheel arches, curved window seals and tyre shoulders. Keep all paint,
// glass, wheels and trim on a single draw per instanced model.
function panels(){
  const positions=[],surface=[],indices=[]
  function grid(id,cols,rows,point){
    const start=positions.length/3
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows
      const [x,y,z,s=u,t=v,k=0]=point(u,v,i,j)
      positions.push(x,y,z);surface.push(id,s,t,k)
      if(i&&j){
        const d=start+j*(cols+1)+i,c=d-1,b=d-cols-1,a=b-1
        indices.push(a,b,c,b,d,c)
      }
    }
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('panel',new T.Float32BufferAttribute(surface,4))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }
  return {grid,finish}
}

function station(id,z){
  const {width:span,deck,rise,glass:[rear,back,front,nose]}=models[id]
  const end=patch(.858,1,abs(z))
  const width=span*.5*(.976+.024*sin(z*PI)**2-.144*(1-arc(end*.999)))
  const cabs=patch(rear,back,z)*patch(nose,front,z)
  const crown=sin(PI*cabs)*.049+.032*(1-pow(min(1,abs((z-(back+front)/2)/((front-back)/2))),2))
  const height=deck+.026-.039*z-.115*pow(max(0,z),5)-.033*pow(max(0,-z),8)
  const cab=cabs*rise+crown
  return {z,width,height,cab,top:width*.949-cab*(id===1?.27:.34)}
}
function roof(c,x,nose){
  const bow=.034*(1-x*x)+.014*(1-x**8)
  const crease=.017*Math.exp(-((abs(x)-.697)**2)/.003)*patch(nose,1,c.z)
  return c.height+c.cab+.017+bow+crease
}
// Sample the same bonnet, windscreens and roof profile as the body mesh.
export function vehicleTop(id,x,z){
  const model=models[id],v=z*2/model.length
  if(abs(v)>1)return null
  const c=station(id,v)
  if(abs(x)>c.top)return null
  if(id===3&&abs(x)<.315&&abs(z+.19)<.129)return model.deck+model.rise+.257
  return roof(c,x/c.top,model.glass[3])
}

export function vehicleGeometry(id,lod){
  const {length,width,axle,tire,deck,rise,glass}=models[id]
  const L=length/2,W=width/2,high=lod===0,far=lod===2,suv=id===1
  const [rear,back,front,nose]=glass
  const {grid,finish}=panels()
  const radius=tire+.048,sill=suv?.202:.144
  // Station sampling is concentrated at changes in curvature and wheel lips.
  const stations=[-1,rear,back,front,nose,1]
  if(!far)stations.push(-.967,-.89,-.22,.004,.43,.858,.962)
  if(high)stations.push(-.989,-.934,-.822,-.618,-.475,.105,.319,.527,.683,.764,.915,.991,
    nose-.036,front+.038,back-.041,rear+.032)
  if(!far)for(const side of [-1,1]){
    const center=axle*side
    const segments=high?16:6
    stations.push((center-radius-.008)/L,(center+radius+.008)/L)
    for(let i=0;i<=segments;i++)stations.push((center-radius*cos(i*PI/segments))/L)
  }
  stations.sort((a,b)=>a-b)
  const cross=stations.map(z=>{
    const wheel=abs(abs(z*L)-axle)
    const arch=!far&&wheel<=radius+.0001
    const bottom=arch?tire+radius*arc(wheel/radius):sill
    const flare=1-patch(radius-.05,radius+.18,wheel)
    return {...station(id,z),bottom,flare,arch}
  })
  const n=cross.length-1
  // Side sections rise from the rocker to the shoulder, bending around each
  // tyre. Stations next to an arch descend vertically into the wheel well.
  const sideRows=high?[0,.055,.17,.34,.61,.74,.81,.92,1]:far?[0,1]:[0,.64,.86,1]
  function flank(c,t){
    const {height,width,bottom,flare}=c
    const y=mix(bottom,height,t)
    const h=(y-sill)/(height-sill)
    const f=.932+.067*sin(h*PI*.8)+.011*sin(h*4*PI)-.022*patch(.83,1,h)
    const w=width*(mix(f,.949,patch(.89,1,h))+.013*flare*(1-h))
    const lip=.074*patch(.84,1,abs(c.z))*(1-patch(.04,.36,h))
    return [w,y,h,lip]
  }
  for(const side of [-1,1]){
    grid(0,n,sideRows.length-1,(u,v,i,j)=>{
      const c=cross[i]
      const [w,y,h,lip]=flank(c,sideRows[j])
      const d=Math.hypot(Math.max(0,y-tire),abs(c.z*L)-axle)-radius
      return [side*w,y,(L-lip)*c.z,h,d,c.flare]
    })
    if(!far){
      grid(9,n,1,(u,v,i)=>{
        const c=cross[i],w=flank(c,0)[0]
        return [side*mix(w,w*.67,v),c.bottom-.016*v,L*c.z]
      })
    }
    // Glazing and pillars narrow as the shoulder flows into the roof.
    grid(2,n,high?4:1,(u,v,i)=>{
      const c=cross[i]
      const w=mix(c.width*.949,c.top,v)+sin(v*PI)*.042*c.cab
      return [side*w,c.height+v*(c.cab+.017),L*c.z,v,c.cab/rise]
    })
  }
  grid(1,high?16:far?2:6,n,(u,v,i,j)=>{
    const c=cross[j],x=u*2-1
    return [x*c.top,roof(c,x,nose),L*c.z,x,c.cab/rise]
  })
  for(const side of [-1,1]){
    const c=cross[side>0?n:0]
    const rows=[...sideRows,1.025]
    grid(side>0?3:4,high?16:far?2:6,rows.length-1,(u,v,i,j)=>{
      const upper=j===rows.length-1,x=2*u-1
      const [w,y,h,lip]=flank(c,min(1,rows[j]))
      const bow=upper?.017+.034*(1-x*x)+.014*(1-x**8):0
      const bulge=(1-x*x)*(.112+.018*sin(h*PI*3)-.083*pow(1-h,3))*(upper?0:1)
      return [x*w,y+bow,(L-lip+bulge)*side,x,h]
    })
  }
  // Rounded tyres and separate inset alloy faces, without a sliding texture
  // on the body. Only the spoke coordinates rotate with road distance.
  for(const sign of [-1,1])for(const a of [-axle,axle]){
    const segments=high?24:far?8:12
    const rim=W*(suv?.962:.967)
    if(!far)grid(9,segments,1,(u,v)=>{
      const phi=u*PI*2
      return [sign*W*.824,max(.02,tire+(radius+.024)*v*sin(phi)),a+(radius+.024)*v*cos(phi)]
    })
    const profile=high?[[.69,-.185],[.95,-.18],[1,-.128],[1,-.033],[.957,0],[.86,.016],[.716,.008],[.67,0]]:
      [[1,-.14],[1,0],[.69,.004]]
    grid(5,segments,profile.length-1,(u,v,i,j)=>{
      const [r,dx]=profile[j],theta=u*2*PI
      return [sign*(rim+dx),tire*(1+r*sin(theta)),a+tire*r*cos(theta),r,v]
    })
    grid(6,segments,1,(u,v)=>{
      const theta=u*PI*2,x=v*cos(theta),y=v*sin(theta)
      return [sign*(rim+.006),tire*(1+y*.707),a+tire*x*.707,x,y]
    })
  }
  if(!far){
    function pod(kind,x,y,z,w,h,d,taper){
      const rows=high?6:3,count=high?10:6
      grid(kind,count,rows,(u,v)=>{
        const t=(v-.5)*PI,p=cos(t)**.48,r=2*PI*u
        const q=p*(1-taper*v)
        const nx=Math.sign(cos(r))*abs(cos(r))**.6
        const nz=Math.sign(sin(r))*abs(sin(r))**.6
        return [x+w*q*nx,y+h*Math.sign(sin(t))*abs(sin(t))**.72,z+d*q*nz,nx,v,nz]
      })
    }
    for(const sign of [-1,1]){
      const z=(nose-.143)*L
      if(high)pod(9,sign*W*.946,deck+.067,z,.096,.043,.072,0)
      pod(8,sign*(W+.044),deck+.12,z,.129,.073,.088,.14)
      if(suv){
        pod(7,sign*.653,deck+rise+.119,-.613,.031,.03,1.016,0)
        if(high)for(const end of [-1,1])pod(9,sign*.647,deck+rise+.064,-.613+end*.89,.046,.065,.112,0)
      }
    }
    if(id===3)pod(10,0,deck+rise+.147,-.19,.315,.11,.129,.2)
    if(high&&id!==3)pod(8,0,deck+rise+.096,L*back+.214,.036,.073,.099,.41)
    if(suv||id===2)pod(8,0,deck+rise+.082,L*back-.049,W*.813,.038,.155,0)
  }
  return finish()
}
