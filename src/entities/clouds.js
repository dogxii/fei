import {smooth} from './ridge.js'
import {extent} from '../config/balance.js'
import {windX,windZ} from './weather.js'

// Periodic turbulence shared by the sky, moving patches of shade and the
// rippled wet ground. Build it once; no per-frame noise generation on the CPU.
let fieldData
export const cloudSize=256
export const cloudBase=208,cloudTop=354
export function vaporField(){
  if(fieldData)return fieldData
  const n=cloudSize,field=new Uint8Array(n*n*2),knots=new Float32Array(n*n)
  let state=793583
  for(let i=0;i<knots.length;i++){
    state=Math.imul(state,1664525)+1013904223|0
    knots[i]=(state>>>0)/4294967296
  }
  function sample(x,y,period){
    const ix=x|0,iy=y|0,rx=x-ix,ry=y-iy,mask=period-1
    const u=rx*rx*(3-2*rx),v=ry*ry*(3-2*ry)
    const left=ix&mask,right=(ix+1)&mask,a=(iy&mask)*n,b=((iy+1)&mask)*n
    return ((1-u)*knots[a+left]+u*knots[a+right])*(1-v)+((1-u)*knots[b+left]+u*knots[b+right])*v
  }
  for(let i=0;i<n*n;i++){
    const x=(i%n)/n,y=(i/n|0)/n
    let value=0,weight=.389
    for(let size=4;size<=128;size*=2){
      value+=weight*sample(x*size+size*.38,y*size+size*.63,size)
      weight*=.64
    }
    field[2*i]=Math.min(255,Math.max(0,128+(value-.495)*333))
    field[2*i+1]=knots[i]*255
  }
  fieldData=field
  return field
}

// Sample the same red channel, with the same half-texel offset and wrap,
// as the low resolution cloud pass. Neither the clock nor the camera owns it.
function mist(u,v){
  const data=vaporField(),mask=cloudSize-1
  const x=u*cloudSize-.5,y=v*cloudSize-.5
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  const l=(i&mask)*2,r=((i+1)&mask)*2
  const m=(j&mask)*cloudSize*2,n=((j+1)&mask)*cloudSize*2
  return ((data[m+l]*(1-a)+data[m+r]*a)*(1-b)+(data[n+l]*(1-a)+data[n+r]*a)*b)/255
}

// A drifting bank with rising lobes. Higher frequencies shear with
// altitude, so the top and bottom have different openings.
export function cloudDensity(x,y,z,w){
  if(y<cloudBase||y>cloudTop||w?.travel===undefined)return 0
  const u=(x-w.travel*windX)/extent,v=(z-w.travel*windZ)/extent
  const broad=mist(3*u+.37,3*v+.19)
  const curl=mist(9*u+.00091*y,9*v-.00163*y)
  const wisp=mist(23*u-.0014*y,23*v+.0028*y)
  const cell=.53*broad+.31*curl+.16*wisp
  const center=266+45*(broad-.44)+24*(curl-.5)+14*(wisp-.5)
  const width=10+14*w.cover+22*(cell-.43)
  const bank=smooth((cell+.25*w.cover-.432)/.189)
  return bank*smooth((width+3-Math.abs(y-center))/10)
}
