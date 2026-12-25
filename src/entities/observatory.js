import {wrap,clamp,dt} from '../config/balance.js'
// Profile of the tide observatory on the far bank. Each band is
// [height, outside radius, finish]. 0 steel, 1 glazing, 2 light, 3 fins.
export const beacon={x:-31,z:-731}
export const profile=[
  [-.12,15,0],[3.7,15,1],[4.8,15.7,2],[5.14,15.7,0],[8.7,14.1,3],[14,11.2,0],
  [21,10.4,0],[53,7.35,0],[86,6.13,0],[125,5.32,0],[152,5.15,3],
  [158,6.7,0],[163,9.2,3],[168,15.4,0],[169,16.24,2],[169.46,16.24,0],
  [171,16.94,1],[176.6,17.66,0],[177,17.78,2],[177.42,17.81,0],
  [178,17.68,1],[182.7,17.02,0],[184,16.73,3],[188,14.1,0],[191.1,9.4,0],
  [192,6.38,3],[203,4.57,0],[207.4,4.9,2],[208,4.9,0],[209,2.4,3],
  [219,2.22,0],[223,1.32,0],[241,.969,3],[244,1.4,2],[245,1.41,0],
  [246,.57,0],[268,.37,2],[269,.38,0],[269.2,.001,0]
]
// Project onto the nearest segment in radius/height space. Adjacent
// rings never add their corrections or masquerade as separate roofs.
const hull=profile.map(([y,r])=>[y,r+(y>=14&&y<=163?1.26:y>=209&&y<242?.82:0)])
function distance(x,y,z,normal){
  const r=Math.hypot(x,z)
  let best=Infinity,u=0,v=0,inside=false
  for(let i=1;i<hull.length;i++){
    const [h,a]=hull[i-1],[H,b]=hull[i]
    const dh=H-h,dr=b-a
    if(y>=h&&y<=H&&r<a+dr*(y-h)/dh)inside=true
    if((y>H&&best<=(y-H)**2)||(y<h&&best<=(h-y)**2))continue
    const t=clamp(((r-a)*dr+(y-h)*dh)/(dr*dr+dh*dh),0,1)
    const dx=r-a-dr*t,dy=y-h-dh*t
    const d2=dx*dx+dy*dy
    if(d2<best){best=d2;u=dx;v=dy}
  }
  const d=Math.sqrt(best)*(inside?-1:1)
  if(normal){
    const radial=d?u/d:1
    normal.x=r?x/r*radial:radial;normal.y=d?v/d:0;normal.z=r?z/r*radial:0
  }
  return d
}
export function towerGap(x,y,z){
  const dx=wrap(x-beacon.x),dz=wrap(z-beacon.z)
  return Math.max(Math.abs(dx),Math.abs(dz))>23?Infinity:distance(dx,y,dz)
}
export function approachingTower(s,vx,vz,range){
  const x=wrap(s.x-beacon.x),z=wrap(s.z-beacon.z)
  if(Math.max(Math.abs(x),Math.abs(z))>range+20||s.y>270+range)return 1
  const vy=Math.sin(s.pitch)
  let advance=0
  for(let i=0;i<8&&advance<range;i++){
    const gap=distance(x+vx*advance,s.y+vy*advance,z+vz*advance)
    if(gap<1.58)return advance/range
    advance+=gap-1.24
  }
  return 1
}
export function skirtTower(s){
  if(s.mode==='ground'||s.y>271)return
  const x=wrap(s.x-beacon.x),z=wrap(s.z-beacon.z)
  if(Math.max(Math.abs(x),Math.abs(z))>20)return
  const normal={}
  const gap=distance(x,s.y,z,normal)
  const width=.38+.72*clamp((s.y-.3)/4,0,1)
  if(gap>=width)return
  const k=width-gap
  s.x+=normal.x*k;s.y+=normal.y*k;s.z+=normal.z*k
  if(normal.y*s.pitch<0)s.pitch*=.68
  if(s.mode!=='air')return
  s.assist=1;s.avoid=.26
  if(!s.turn)s.turn=Math.sign(x*Math.cos(s.heading)+z*Math.sin(s.heading))||1
  s.speed=Math.max(s.hover?0:8,s.speed-dt*39)
}
