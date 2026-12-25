import {pier,lighthouse} from './harbour.js'
import {towerGap} from './observatory.js'
import {wild,groundPatch,railZ} from './countryside.js'
import {wrap} from '../config/balance.js'
import {roadHeight,riverCenter,halfSpan,streetY,bridgeOffset,rampRun} from './bridge.js'

export const parkHalf=38,pathHalf=1.9,lawnY=.265
// Signed clearance from the verge or either of the two paved paths.
export function lawnEdge(x,z){
  const u=Math.abs(x-100*Math.floor(x/100)-50),v=Math.abs(z-100*Math.floor(z/100)-50)
  return Math.min(parkHalf-Math.max(u,v),Math.min(u,v)-pathHalf)
}

// Ground queries use the actual slab, roof, path and kerb dimensions. The
// flight clearance envelope is deliberately larger than the walking one.
export function surface(city,x,z,ceiling){
  if(wild(z)){
    if(Math.abs(wrap(z-railZ))<5.7&&ceiling>10.41)return null
    const p=groundPatch(x,z)
    if(p.kind==='water'||p.y>ceiling+.03||p.grade>.77)return null
    for(const a of city.terrain(x,z).obstacles){
      if(Math.abs(wrap(x-a.x))<a.w+.32&&Math.abs(wrap(z-a.z))<a.d+.32)return null
    }
    return p
  }
  if(towerGap(x,.16,z)<.45)return null
  const river=Math.abs(wrap(z)-riverCenter)
  const bridge=river<halfSpan+rampRun&&bridgeOffset(x)<10.18
  const quay=river<halfSpan+.48&&pier(x,z)
  if(!bridge&&!quay&&river<halfSpan+.48)return null
  let y=quay?lighthouse.y:bridge?roadHeight(z):streetY,kind=quay?'quay':bridge?'bridge':'street'
  let obstruction=-Infinity
  city.near(x,z,(o,X,Z)=>{
    if(X<o.l-.44||X>o.r+.44||Z<o.a-.44||Z>o.b+.44||o.hi<=0||o.deck)return
    if(o.lo>ceiling+.55)return
    if(o.roof&&X>o.l+.62&&X<o.r-.62&&Z>o.a+.62&&Z<o.b-.62&&o.hi+.425<=ceiling+.03){
      if(o.hi+.425>y){y=o.hi+.425;kind='roof'}
    }else obstruction=Math.max(obstruction,o.hi)
  })
  if(obstruction>y+.03||y>ceiling+.03)return null
  const cell=city.terrain(x,z)
  const u=x-100*Math.floor(x/100),v=z-100*Math.floor(z/100)
  if(kind==='street'&&cell.park&&Math.max(Math.abs(u-50),Math.abs(v-50))<parkHalf){
    kind='park'
    y=lawnEdge(x,z)<0?.31:lawnY
  }
  for(const a of cell.obstacles){
    if(y<a.low-.35||y>a.high+.04)continue
    if(Math.abs(wrap(x-a.x))<a.w+.32&&Math.abs(wrap(z-a.z))<a.d+.32)return null
  }
  const slope=bridge?(roadHeight(z+.12)-roadHeight(z-.12))/.24:0
  return {kind,y,slope}
}
