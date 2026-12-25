import {extent,wrap,clamp,rand} from '../config/balance.js'
import {streetY} from './bridge.js'

const {abs,floor,min,max,sin,cos}=Math
export const edge=400,depth=1000,grid=2,columns=extent/grid,rows=depth/grid
export const ridgeZ=z=>wrap(z-edge-depth*.5)+depth*.5
export const alpine=z=>abs(wrap(z-edge-depth*.5))<depth*.5
const ease=x=>x*x*(3-2*x)
export const smooth=x=>ease(clamp(x,0,1))
const mix=(a,b,x)=>a+(b-a)*x
// Integral periods around the east/west seam. A single field belongs to
// the whole world; the main pass, side cirques and cliffs aren't tiled.
const values=Float32Array.from({length:65536},(_,i)=>rand(i+32056))
function mountainX(x){
  const dx=wrap(x)
  return dx-Math.sign(dx)*max(0,abs(dx)-600)**2/2400
}
function noise(x,z,period){
  return mappedNoise(mountainX(x),z,period)
}
function mappedNoise(x,z,period){
  // Keep the surveyed pass intact. Stretch the two outer shoulders
  // to the new coastline with matching tangents at the wrap.
  const u=x*period/2400,v=z*period/2400
  const i=floor(u),j=floor(v),tx=ease(u-i),tz=ease(v-j)
  const a=i-period*floor(i/period),b=a===period-1?0:a+1
  const n=j*197
  return mix(mix(values[(n+a)&65535],values[(n+b)&65535],tx),
    mix(values[(n+a+197)&65535],values[(n+b+197)&65535],tx),tz)
}
function spine(t){
  // Shape the valley floor as a series of rolls with a hanging lip near
  // the upper bowl. Both ends meet the city at pavement height.
  const h=.329*t+3.18*sin(t*.034)+2.76*sin(t*.063)+1.2*cos(t*.094)
    +14*smooth((t-486)/48)-7*smooth((t-579)/76)
  return h*smooth(t/86)*(1-smooth((t-650)/347))
}
function carve(x,t,base,delta,local,broad,drift,grain){
  const side=delta<0?-1:1
  const warp=54*(drift-.5)+97*(broad-.5)
  const q=mountainX(x+warp),r=t+.52*warp
  const band=1-abs(2*mappedNoise(q,r,18)-1)
  const spur=1-abs(2*mappedNoise(q,r,39)-1)
  const coarse=mappedNoise(q,t,72)
  const weather=abs(noise(x+coarse*6,t,256)-.51)
  const stone=abs(2*noise(x+.27*warp,t+34*broad,92)-1)
  const ribs=abs(2*noise(x+warp*.18,t,178)-1)
  const peaks=9+115*band+89*spur+50*(broad-.5)
  const coast=smooth(t/183)*smooth((depth-t)/137)
  let cliffs=peaks,bank=1,accent=1
  // Away from the glacial bowls both blends have saturated. The gate,
  // shelf and path have exactly zero influence beyond the valley walls.
  if(abs(delta)<175){
    const west=side<0
    // Two glacial bowls, broken by offset spurs. Deliberately keep the
    // lower shoulder open toward the sun and the tall flank on the west.
    const gate=smooth((t-(west?340:388))/65)*(1-smooth((t-(west?437:470))/51))
    const lip=smooth((t-394)/99)*(1-smooth((t-637)/125))
    const bowl=smooth((t-102)/140)*(1-smooth((t-381)/107))
    const open=12+5*sin(t*.024+side)+6*drift+lip*24+bowl*(west?6:19)
    const path=max(0,abs(delta)-(open*(1-.87*gate)+4))
    bank=smooth((abs(delta)-4.5)/22)
    const wall=smooth((abs(delta)-22)/153)
    const slope=smooth(path/(22+25*broad+55*lip-15*gate))
    const shelf=(6+58*spur+30*broad)*(1-.6*lip)*(west?1:.7)
    const chasm=slope*(shelf+49*gate)*(1-.45*bowl)
    cliffs=mix(chasm,peaks,wall)
    accent=min(1,.82*slope+wall)
  }
  const erosion=23*(coarse-.5)+18*(stone-.41)+10*(ribs-.45)+7*(grain-.43)+6*(weather-.242)
  const ground=sin(local*(118*Math.PI/1200)+t*.071)*.21+grain*.21+coarse*.47
  const rocks=bank*(1.92*coarse+4.1*drift-1.8)+accent*erosion
  let y=base+max(-1,cliffs+rocks+ground)*coast
  const fractured=smooth((abs(delta)-4.5)/25)*smooth((cliffs-1)/24)
  y+=fractured*1.47*sin(y*1.09+.114*t+139*Math.PI/1200*local)*coast
  // Cap peaks gently, retaining their silhouette and a navigable high route.
  if(y>273)y=273+46*(1-1/(1+(y-273)/46))
  return max(0,y)+streetY
}
// These three noise layers sit on an unwarped grid. Their column
// indices and interpolation weights are shared by every row.
function layer(period,offset=0){
  const left=new Uint16Array(columns),right=new Uint16Array(columns)
  const alpha=new Float64Array(columns),row=new Float64Array(columns)
  for(let i=0;i<columns;i++){
    const u=mountainX(i*grid+offset)*period/2400,a=floor(u)
    left[i]=a-period*floor(a/period)
    right[i]=(left[i]+1)%period
    alpha[i]=ease(u-a)
  }
  return z=>{
    const v=z*period/2400,n=floor(v)*197,ty=ease(v-floor(v))
    for(let i=0;i<columns;i++){
      const a=n+left[i],b=n+right[i],u=alpha[i]
      row[i]=mix(mix(values[a&65535],values[b&65535],u),
        mix(values[(a+197)&65535],values[(b+197)&65535],u),ty)
    }
    return row
  }
}
let heights
export function field(){
  if(heights)return heights
  const map=new Float32Array((rows+1)*columns)
  const wide=layer(9,51),drift=layer(26),grain=layer(153)
  const x=Float64Array.from({length:columns},(_,i)=>wrap(i*grid))
  const local=x.map(mountainX)
  for(let j=0;j<=rows;j++){
    const t=j*grid,h=spine(t)
    const a=wide(t-19),b=drift(t),c=grain(t)
    for(let i=0;i<columns;i++)map[j*columns+i]=carve(i*grid,t,h,x[i],local[i],a[i],b[i],c[i])
  }
  heights=map
  return map
}
// Exact barycentric sampling of the same diagonal used by the near mesh.
// An optional normal avoids a second interpolation when a foot touches.
export function snowHeight(x,z,out){
  const t=ridgeZ(z)
  if(t<0||t>depth)return streetY
  const u=(x-extent*floor(x/extent))/grid,v=t/grid
  // The wrapped value for a tiny negative x can round up to extent.
  // Use the far edge of the final triangle, never the following row.
  const i=min(columns-1,floor(u)),j=min(rows-1,floor(v)),a=u-i,b=v-j
  const n=j*columns+i,m=i===columns-1?n-i:n+1
  const f=field()
  let y=f[n],dx=f[m]-y,dz=f[n+columns]-y
  if(a+b>1){
    const h=f[m+columns]
    dx=h-f[n+columns];dz=h-f[m];y=h-dx-dz
  }
  if(out){out.slope=dz/grid;out.crossSlope=dx/grid}
  return y+a*dx+b*dz
}
export function hillside(x,z){
  const p={slope:0,crossSlope:0}
  p.y=snowHeight(x,z,p)
  p.grade=Math.hypot(p.crossSlope,p.slope)
  p.kind=p.grade>1.04?'rock':p.y>38?'snow':'meadow'
  return p
}
// Place each trunk once. The sampler, near-branch sound, trunk collision,
// and all levels of detail read the same trees from the original city cell.
export function grove(x,z,seed,cell,line){
  const N=15
  for(let i=0;i<N*N;i++){
    const n=seed+i*293
    const px=x+100*((i%N)+.14+.72*rand(n+1))/N
    const pz=z+100*(floor(i/N)+.14+.72*rand(n+2))/N
    const t=ridgeZ(pz),span=abs(wrap(px))
    if(t<7||t>depth-9||span<3.9)continue
    const p=hillside(px,pz)
    if(p.grade>1.42||p.y>242)continue
    const belt=smooth((248-p.y)/75)
    const density=noise(px-70,pz,20)*.79+noise(px,pz,60)*.4
    if(span<22){
      // Stagger groups along the pass, with clearings between them.
      const density=.26+.47*smooth((532-t)/130)+.18*cos(.09*t)
      if(t>517||rand(n+7)>density)continue
    }else if(rand(n+7)>density*belt)continue
    // Tall stands on the shoulders frame the last descent. Keep the
    // central lane clear and let the forest thin below the snow lip.
    const stand=smooth((t-195)/27)*smooth((317-t)/57)*smooth((span-5)/9)*(1-smooth((span-24)/21))
    const h=(5.1+14.6*rand(n+3))*(.75+.25*belt)+stand*(4.2+6.7*rand(n+8))
    const tree={x:px,z:pz,h,base:p.y,fir:1+floor(rand(n+5)*3),angle:rand(n+6)*Math.PI}
    cell.trees.push(tree)
    const rad=.012*h
    cell.obstacles.push({x:px,z:pz,w:rad,d:rad,low:p.y-.45,high:p.y+h})
    line(px,p.y-.3,pz,px,p.y+.84*h,pz,rad)
  }
}
