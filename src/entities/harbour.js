import {wrap,rand} from '../config/balance.js'
export const lighthouse={x:218,z:-452,y:.56}
export const port={x:-250,z:-700}
export const cranes=[-32,28]
export function pierGap(x,z){
  const dx=Math.abs(wrap(x-lighthouse.x)),dz=wrap(z-lighthouse.z)
  return Math.min(Math.max(dx-9.15,Math.abs(dz)-9.15),Math.max(dx-3.64,Math.abs(dz-30.4)-21.6))
}
export function pier(x,z){
  const dx=Math.abs(wrap(x-lighthouse.x)),dz=wrap(z-lighthouse.z)
  return (dx<8.6&&Math.abs(dz)<8.6)||(dx<3.13&&dz>=8.6&&dz<=52.2)
}
export function cargo(place){
  for(let i=0;i<5;i++)for(let j=0;j<6;j++){
    const key=1123+i*274+j*197
    if(rand(key)<.16)continue
    const layers=1+Math.floor(rand(key+1)*3)
    place(-27+i*13.6,1.31*layers,-43-j*4.1,layers,key)
  }
}
// The gantry may be approached from below and the breakwater from the
// water. Only physical girders, columns and pads are blocking volumes.
export function harbour(i,j,block,line){
  if(i===2&&j===-5){
    const {x,y,z}=lighthouse
    block(x,y-6.3,z,18.3,12.6,18.3,9)
    block(x,y-6.3,z+30.4,7.28,12.6,43.2,9)
    for(const [level,h,d] of [[2.2,4.24,9.54],[9,9.5,8.19],[18.5,9.5,7.26],[28,9.5,6.32],
      [35.5,5.5,5.86],[39.17,2.44,8.08],[42.62,4.86,5.41],[46.11,2.36,5.67]]){
      block(x,y+level,z,d,h,d)
    }
    line(x,y+47,z,x,y+50.5,z,.122)
    for(const side of [-1,1]){
      line(x+side*3.37,y+1.01,z+9.3,x+side*3.37,y+1.01,z+50.9,.058)
    }
    return
  }
  if(i!==-3||j!==-8)return
  const {x,z}=port
  cargo((u,v,w,n)=>block(x+u,v,z+w,12.2,n*2.62,2.46))
  for(const u of cranes){
    for(const side of [-1,1]){
      const px=x+u+side*6
      for(const offset of [-31,-13]){
        block(px,12.8,z+offset,1.86,25.6,2.14)
        line(px,4,z+offset,x+u,24.5,z+offset,.42)
      }
      block(x+u+side*1.77,26.38,z,1.46,3.04,86)
      line(x+u+side*1.77,28,z-15,x+u+side*1.77,46,z-15,.72)
      for(const anchor of [-41,12,40])line(x+u+side*1.77,46,z-15,x+u+side*1.77,27.6,z+anchor,.152)
    }
    for(const offset of [-31,-13])block(x+u,24.88,z+offset,14.29,2.12,2.47)
    block(x+u,28.43,z-31,7.5,6.36,10.14)
    const load=u<0?28:9
    for(const side of [-1,1])line(x+u+side*2,24.9,z+load,x+u+side*2,17.54,z+load,.084)
    block(x+u,17.31,z+load,8.69,1.02,2.12)
    block(x+u,25.94,z+load,6,2.53,4.3)
  }
}
