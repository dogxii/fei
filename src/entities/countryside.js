import {extent,wrap,rand} from '../config/balance.js'
import {seaY,streetY} from './bridge.js'
import {alpine,edge,depth,hillside,smooth,snowHeight} from './ridge.js'

// Between the far slope and the northern edge of the town. Place the
// lake across the map seam, so both halves share the same shore samples.
export const townEnd=-1000,railZ=-1144
export const start=edge+depth,length=extent+townEnd-start
export const fieldStep=5,across=extent/fieldStep,rows=length/fieldStep
const {sin,cos,abs,floor,max,min}=Math
export const countryZ=z=>wrap(z-start-length/2)+length/2
export const country=z=>abs(wrap(z-start-length/2))<length/2
export const wild=z=>alpine(z)||country(z)
export const lake={x:96,z:start+565,rx:546,rz:304}
function relief(x,t){
  const a=2*Math.PI*x/extent
  // Long wind-combed folds. The last field stays level under the viaduct.
  const fold=sin(8*a+.009*t)+.61*cos(16*a-.014*t)+.38*sin(23*a+.023*t)
  const dunes=4+.84*fold*fold+3.8*sin(t*.019+3*a)+3.1*cos(.007*t+6*a)+1.85*fold
  const dx=(wrap(x-lake.x)+27*sin(.026*t)+21*fold)/lake.rx
  const dz=(t+start-lake.z+33*cos(6*a)+24*sin(15*a-.012*t))/lake.rz
  const reef=dx*dx+dz*dz
  const shore=smooth((reef-.79)/.72)
  // A raised, off-centre spit divides the water into two coves.
  const rough=.096*sin(89*a+.054*t)+.086*sin(36*a-.086*t)+.11*cos(58*a+.037*t)
  const island=(1-smooth((dx-.36)**2*34+(dz+.16)**2*14-.18+rough))*(17+3.8*fold+3*rough)
  const back=smooth(t/118)*smooth((length-185-t)/129)
  return streetY+back*((dunes+14)*shore-14+island)
}
let data
export function fields(){
  if(data)return data
  data=new Float32Array(across*(rows+1))
  for(let j=0;j<=rows;j++)for(let i=0;i<across;i++){
    data[j*across+i]=relief(i*fieldStep,j*fieldStep)
  }
  return data
}
export function groundHeight(x,z,out){
  if(!country(z))return snowHeight(x,z,out)
  const u=(x-extent*floor(x/extent))/fieldStep,v=countryZ(z)/fieldStep
  const i=min(across-1,floor(u)),j=min(rows-1,max(0,floor(v))),a=u-i,b=v-j
  const n=j*across+i,m=i===across-1?n-i:n+1,f=fields()
  let y=f[n],dx=f[m]-y,dz=f[n+across]-y
  if(a+b>1){
    const h=f[m+across]
    dx=h-f[n+across];dz=h-f[m];y=h-dx-dz
  }
  if(out){out.slope=dz/fieldStep;out.crossSlope=dx/fieldStep}
  return y+a*dx+b*dz
}
export function groundPatch(x,z){
  if(!country(z))return hillside(x,z)
  const p={slope:0,crossSlope:0,kind:'meadow'}
  p.y=groundHeight(x,z,p)
  p.grade=Math.hypot(p.crossSlope,p.slope)
  if(p.y<seaY+.15)p.kind='water'
  else if(p.y<seaY+1.17)p.kind='shore'
  return p
}
// Sparse deciduous stands beside water, shelter belts along field edges.
// Keep the running line clear for the entire length of the train.
export function copses(x,z,seed,tree){
  for(let i=0;i<32;i++){
    const n=seed+i*181
    const px=x+3+rand(n+7)*94,pz=z+3+rand(n+6)*94
    if(abs(wrap(pz-railZ))<13)continue
    const y=groundHeight(px,pz)
    if(y<seaY+1.1)continue
    const a=px*(2*Math.PI/extent)
    const t=countryZ(pz)
    const stand=.54*sin(27*a+.025*t)+.47*cos(14*a-.034*t)+.22*sin(51*a+.065*t)
    if(stand+rand(n+5)*.5+(y<seaY+3?.4:0)<.92)continue
    tree(px,pz,(6+rand(n+3)*10)*(y<seaY+3?.75:1),y)
  }
}
