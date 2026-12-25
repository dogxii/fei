import {roostIndex} from './perch.js'
import {harbour,lighthouse} from './harbour.js'
import {viaduct} from './viaduct.js'
import {country,copses,railZ} from './countryside.js'
import {beacon} from './observatory.js'
import {alpine,grove} from './ridge.js'
import {routes} from './traffic.js'
import {block,count,rand} from '../config/balance.js'
import {riverCenter,halfSpan,deckY,ramp} from './bridge.js'
import {fixtures} from './fixtures.js'
import {parkHalf,pathHalf,lawnY} from './surfaces.js'
const half=count/2, mod=n=>((n+half)%count+count)%count-half
const key=(i,j)=>(mod(i)+half)*count+(mod(j)+half)
const docks=j=>j>=-7&&j<-4
export function makeCity(){
  const districts=[],cells=[],terrain=[]
  const {line,pass}=fixtures()
  const {bar,approach}=roostIndex()
  for(const side of [-1,1]){
    const x=lighthouse.x+3.37*side
    bar('rail',x,lighthouse.y+1.054,-442,x,lighthouse.y+1.054,-402)
  }
  // One texel per lot, shared by the simulated and reflected street.
  const lots=new Uint8Array(count*count*16)
  function frontage(x,z,w,d,h,kind){
    const size=count*2
    const n=4*((Math.floor(x/50)+size)%size+size*((Math.floor(z/50)+size)%size))
    lots.set([Math.round(w*4),Math.round(d*4),Math.round(h*.89),kind],n)
  }
  // Collision volumes and meshes are derived from the same building footprints.
  function district(u,v){
    const main=[],detail=[],trees=[],boughs=[],cx=(u+2)*block,cz=(v+2)*block
    districts.push({cx,cz,main,detail,trees,boughs})
    let cell,ground
    const obstruct=(x,z,w,d,low,high)=>ground.obstacles.push({x,z,w,d,low,high})
    const box=(list,x,y,z,w,h,d,tint,kind=0,tilt=0,pitch=0)=>{
      list.push([x-cx,y,z-cz,w,h,d,tint,kind,tilt,pitch])
    }
    const blockOut=(x,y,z,w,h,d,type=0,roof=false)=>{
      const bounds={x,z,l:x-w/2,r:x+w/2,a:z-d/2,b:z+d/2,lo:y-h/2,hi:y+h/2,
        deck:type===9,windows:type>=1&&type<=5,roof}
      cell.push(bounds)
      return bounds
    }
    const solid=(x,y,z,w,h,d,c,type=0,roof=false)=>{
      box(main,x,y,z,w,h,d,c,type)
      return blockOut(x,y,z,w,h,d,type,roof)
    }
    function tower(x,z,w,d,height,style,r){
      frontage(x,z,w,d,height,style)
      const pale=style===1||style===3
      const tones=[0xfaf3e8,0xe2d5c7,0xe4e3e1,0xabb7c0,0xf1e9df,0xd9d1b9]
      const c=tones[Math.floor(rand(r+73)*tones.length)]
      const trim=pale?0xc6b5a0:0x737d85
      let base=0
      const steps=height>142?3:height>79&&r%3===0?2:1
      for(let k=0;k<steps;k++){
        const top=steps===1?height:[.69,.89,1][k+(steps===2?1:0)]*height
        solid(x,(base+top)/2,z,w,top-base,d,c,style,k===steps-1)
        box(main,x,top+.09,z,w+.43,.48,d+.43,trim)
        if(style>=4){
          for(const m of [-1,1]){
            for(const n of [-1,1])box(detail,x+(w/2-.14)*m,(base+top)/2,z+(d/2-.14)*n,.65,top-base,.65,trim)
          }
          for(let y=base+13;y<top-1;y+=17)box(detail,x,y,z,w+.3,.45,d+.3,0x516171)
        }
        base=top
        if(k<steps-1){w*=.76;d*=.79}
      }
      box(detail,x,height+.36,z,w-.52,.13,d-.52,0x747778,8)
      for(const side of [-1,1]){
        box(detail,x+side*w*.5,height+.6,z,.31,.8,d,trim)
        box(detail,x,height+.6,z+side*d*.5,w,.8,.31,trim)
      }
      const high=height>140
      solid(x,height+(high?3:1.4),z,w*.36,high?6:2.8,d*.37,0x93999c,8)
      for(let i=-1;i<=1;i++){
        const px=x+w*.22*i,pz=z-d*.32
        obstruct(px,pz,1.45,1.4,height,height+1.91)
        box(detail,px,height+1.05,pz,2.9,1.51,2.8,0xb2b2ad,18)
        box(detail,px,height+1.84,pz,2,.14,1.9,0x55565c,19)
      }
      if(high||r%5===0){
        const a=high?21:7
        box(main,x,height+a*.5,z,.49,a,.49,0x5a626b)
        box(main,x,height+a,z,.47,1.2,.47,0xf73b25,13)
        line(x,height,z,x,height+a+.34,z,.29)
      }
      if(style===3||style===1){
        for(let i=4;i<height-2;i+=3.7)box(detail,x,i,z,w+.42,.29,d+.42,trim)
      }
      box(detail,x,1.83,z,w+.12,3.62,d+.12,0x676966,5)
      box(detail,x,3.64,z,w+1.25,.35,d+1.25,trim)
    }
    function bridge(x){
      const steel=0xa3462b,center=riverCenter
      solid(x,deckY/2,center,22,deckY,2*halfSpan,0x495363,9).crossing=true
      // The stringers and transverse members sit inside the clearance
      // allowed for the underside of the deck.
      for(let dz=-100;dz<=100;dz+=5){
        box(detail,x,-.19,center+dz,21.8,.38,.24,0x394654)
      }
      for(const ix of [-10.72,-5.5,0,5.5,10.72]){
        box(detail,x+ix,-.16,center,.22,.33,212,0x475768)
        box(detail,x+ix,-.35,center,.48,.08,212,0x627389)
      }
      for(const side of [-1,1]){
        solid(x,-5,center+side*128,22,10,44,0x858789,11).crossing=true
        const px=x+side*11
        solid(px,2.15,center,.54,1.7,300,steel,12)
        box(detail,px,3.02,center,.67,.09,300,0xd68158,12)
        for(let i=-9;i<10;i++){
          if(Math.abs(i)===7||i===-8||i===6)continue
          const z=center+i*10
          bar('rail',px,3.065,z+1.1,px,3.065,z+8.9)
        }
        for(const dir of [-1,1]){
          bar('cable',px,12.37,center+.85*dir,px,12.59,center+4.62*dir)
        }
        for(let dz=-144;dz<=144;dz+=8){
          box(detail,px,2.52,center+dz,.61,1.04,.22,0x813821)
          box(detail,px-side*.32,2.7,center+dz,.04,.085,.135,0xffdf99,14)
        }
        for(const z of [-625,-475]){
          solid(px,31,z,3.48,98,5.1,steel,12)
          solid(px,-8,z,8,11,14,0x8b8277,11)
          box(detail,px,-2.75,z,8.26,.56,14.28,0xb3aba2,11)
          box(detail,px,-2.29,z,5.48,.46,7.12,0x5c5f5f,11)
          box(main,px,80.35,z,.44,.7,.44,0xb33225,13)
          for(const a of [-1,1])for(const b of [-1,1]){
            box(detail,px+1.68*a,38.85,z+2.47*b,.34,82.04,.34,0xb64c2d)
          }
          for(const y of [16,42,68,78]){
            box(main,px,y,z,4.2,1.05,5.82,steel,12)
            if(side===1&&y!==42){
              solid(x,y,z,21,2,3,steel,12)
              const toe=9.82,head=1.75,drop=4.73
              for(const m of [-1,1]){
                box(main,x+m*(toe+head)*.5,y-drop*.5,z,1,Math.hypot(toe-head,drop),1,
                  steel,12,m*Math.atan2(toe-head,drop))
                line(x+m*toe,y-drop,z,x+m*head,y,z,.51)
              }
            }
          }
        }
        // Feed the backstays into steel sockets on the abutment. Both
        // the drawn cable and the clearance curve use these endpoints.
        const span=halfSpan-5
        const height=z=>Math.abs(z)>75?79-(Math.abs(z)-75)*75/(span-75):12+67*(z/75)**2
        for(const bank of [-1,1]){
          const end=center+bank*span
          solid(px,-2.81,end+bank,2.58,14.38,4.66,0xa49b8d,11)
          box(detail,px,.15,end+bank,2.75,.44,4.84,0x908d87,11)
          box(main,px,4.39,end+.27*bank,1.79,.83,2.91,steel,12)
          box(detail,px,4.81,end-.71*bank,1.12,1.77,1.13,0x64352d,12,0,-bank*.751)
        }
        for(let z=-span;z<span;z+=5){
          const a=height(z),b=height(z+5)
          box(main,px,(a+b)*.5,center+z+2.5,.63,Math.hypot(5,b-a)+.18,.63,steel,12,0,Math.atan2(5,b-a))
          line(px,a,center+z,px,b,center+z+5,.33)
          if(z%10===0){
            box(main,px,.5*a+1,center+z,.14,a-2,.14,steel)
            line(px,deckY,center+z,px,a,center+z,.081)
            box(detail,px,a,center+z,.83,.54,.81,0x733a30,12)
          }
        }
      }
    }
    for(let i=u;i<u+4;i++)for(let j=v;j<v+4;j++){
      const id=key(i,j),x=i*100,z=j*100
      // The original boroughs retain their addresses when the coast grows.
      const lot=i>=-12&&i<12&&j>=-10&&j<14?(i+12)*24+(j+12)%24:576+id
      const n=lot*1103+137
      cell=cells[id]=[]
      ground=terrain[id]={park:false,obstacles:[],trees:[]}
      if(alpine(z+50)){grove(x,z,n,ground,line);continue}
      const tree=(tx,tz,h,base=ground.park?lawnY:.01)=>{
        const r=h*.029
        trees.push([tx-cx,tz-cz,h,base])
        ground.trees.push({x:tx,z:tz,h,base})
        line(tx,base,tz,tx,base+h*.55,tz,r)
        obstruct(tx,tz,r,r,base,base+h)
        if(ground.park&&h>8&&Math.abs(tx-x-50)<33&&Math.abs(tz-z-50)<33){
          const sign=tx>x+50?-1:1,y=base+.332*h
          boughs.push([tx-cx,y,tz-cz,sign])
          line(tx,y-.175,tz,tx+sign*3.24,y+.175,tz,.09)
          bar('branch',tx+sign*1.66,y+.121,tz,tx+sign*2.99,y+.202,tz)
        }
      }
      if(country(z+50)){
        if(z<=railZ&&railZ<z+100)viaduct(x,blockOut,obstruct,line)
        copses(x,z,n,tree)
        continue
      }
      harbour(i,j,blockOut,line)
      if(docks(j)){
        if(j===-6&&i%6===0)bridge(x)
        continue
      }
      box(main,x+50,-.24,z+50,100,.5,100,0xffffff,6)
      if(j===-4||j===-8){
        const p=j===-4?z:z+100
        box(main,x+50,-7,p,100,14,2,0x837f77,11)
        const out=j===-4?-1:1
        box(main,x+50,-.27,p+out*.71,100,.44,1.18,0xb4b2a7)
        for(let k=0;k<5;k++){
          const px=x+10+k*20
          box(detail,px,-4.9,p+out*1.06,.62,8.96,.42,0x353b3b)
          for(const y of [-1.2,-2.5,-5.4,-7.9])box(detail,px,y,p+out*1.25,.74,.19,.16,0x616669)
        }
        for(const a of [-1,1])box(detail,x+40+a*.32,-4.68,p+out*1.22,.073,9.2,.09,0xcc8e45)
        for(let k=0;k<24;k++)box(detail,x+40,-.57-.346*k,p+out*1.22,.67,.047,.055,0xcd995b)
        if(i%6===0){
          const a=ramp(j===-4?1:-1)
          box(main,x,a.y,a.z,22,a.height,a.length,0x495363,9,0,a.pitch)
        }
      }
      if(j===-8&&i===-3)continue
      const outer=Math.abs(i+.5)>12
      const park=(rand(n)<(outer?.43:.095)&&Math.abs(i+j)>2)||(i===0&&j===-3)
      ground.park=park
      if(park){
        box(main,x+50,lawnY-.115,z+50,parkHalf*2,.23,parkHalf*2,0x638448,10)
        box(detail,x+50,.28,z+50,parkHalf*2,.06,pathHalf*2,0xd4ccb9,8)
        box(detail,x+50,.28,z+50,pathHalf*2,.06,parkHalf*2,0xd4ccb9,8)
        for(let l=0;l<34;l++)tree(x+14+rand(n+l)*72,z+14+rand(n+141+l)*72,7+rand(n-l)*9)
      }else{
        const center=Math.exp(-((i-1)**2+(j+1)**2)/9)+Math.exp(-((i+2)**2+(j+10)**2)/8)
        const dense=(Math.sin(i*1.53)+Math.cos(j*1.27))*.15
        for(let a=0;a<2;a++)for(let b=0;b<2;b++){
          const r=n+a*77+b*53
          const px=x+31+a*38,pz=z+31+b*38
          if(px===beacon.x&&pz===beacon.z){
            frontage(px,pz,16,16,192,5)
            continue
          }
          let height=12+rand(r+12)**1.4*(45+Math.max(0,center*110+dense*125))
          if(outer)height=7+height*.29
          if(i===-1&&a===1&&j===-1)height=b?40:94
          if(i===0&&a===0&&j===-1)height=b?51:76
          if(i===-1&&a===1&&j===-2)height=b?134:45
          if(i===0&&a===0&&j===-2)height=b?56:90
          if(i===1&&j===-3&&a===0&&b===1)height=227
          if(i===-2&&j===-3&&a===1&&b===0)height=172
          const style=height>64?4+(r%2):1+Math.floor(rand(r+100)*4)
          tower(px,pz,24+rand(r+18)*10,23+rand(r+31)*11,Math.round(height/3.4)*3.4,style,r)
        }
      }
      for(const a of [10.9,89.1])for(let l=0;l<5;l++){
        const b=17+l*16.5
        tree(x+a,z+b,6.4+rand(n+a+l)*4.1)
        tree(x+b,z+a,5.7+rand(n+b+l)*4)
      }
      for(const a of [10,90])for(const b of [13,53,87]){
        obstruct(x+a,z+b,.095,.095,0,6.7)
        const dx=Math.sign(50-a),dz=Math.sign(50-b)
        const px=x+a,pz=z+b
        box(detail,px,3.34,pz,.128,6.68,.128,0x445464)
        box(detail,px,.38,pz,.223,.76,.223,0x384958)
        box(detail,px-.97*dx,6.62,pz,2.04,.082,.086,0x849198)
        box(detail,px-2.09*dx,6.59,pz,.92,.163,.374,0x606b75,15)
        line(px,0,pz,px,6.65,pz,.081)
        bar('lamp',px-dx*1.36,6.661,pz,px-dx*2.36,6.672,pz)
        line(px,6.62,pz,px-1.78*dx,6.62,pz,.057)
        line(px-1.78*dx,6.59,pz,px-2.4*dx,6.59,pz,.193)
        if(b===53||Math.abs(pz-dz*13-riverCenter)<=halfSpan)continue
        // Use the existing corner poles. Alternate the cantilever axis
        // so each traffic direction sees a light over its two lanes.
        const along=dx!==dz
        const ax=along?-dx:0,az=along?0:-dz
        const arm=along?5.78:8.78
        box(detail,px+ax*arm*.5,5.98,pz+az*arm*.5,
          along?arm:.124,.142,along?.124:arm,0x55606a)
        box(detail,px+ax*arm,5.52,pz+az*arm,along?.518:.38,1.39,
          along?.38:.518,0x1a2024,along?16:17)
        line(px,5.98,pz,px+ax*arm,5.98,pz+az*arm,.082)
        line(px+ax*arm,5.02,pz+az*arm,px+ax*arm,6.02,pz+az*arm,.268)
      }
    }
  }
  for(let u=-half;u<half;u+=4)for(let v=-half;v<half;v+=4)district(u,v)
  return {districts,lots,pass,approach,drive:routes(),terrain:(x,z)=>terrain[key(Math.floor(x/block),Math.floor(z/block))],near(x,z,fn){
    const i=Math.floor(x/block),j=Math.floor(z/block)
    for(let a=i-1;a<=i+1;a++)for(let b=j-2;b<=j+2;b++){
      const dx=(a-mod(a))*block,dz=(b-mod(b))*block
      for(const box of cells[key(a,b)])fn(box,x-dx,z-dz)
    }
  }}
}
