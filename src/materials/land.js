// These are albedo inputs. Light, snow accumulation, fog and weather are
// still evaluated in the original scene shaders at the bird's position.
import {summitLine} from '../core/skyline.js'
import {raster,field,random} from './field.js'

export function ground(kind){
  const n=384, grass=kind==='turf', frozen=kind==='snow'
  const grain=random(37)
  const rough=field(n,n,84,[[5,6,.42],[16,19,.29],[38,43,.21],[79,106,.12],[177,165,.09]])
  const strata=field(n,n,73,[[3,12,.4],[9,38,.34],[26,93,.19],[74,181,.09]])
  const fault=kind==='stone'&&field(n,n,12,[[6,5,.6],[15,12,.27],[43,37,.14],[90,83,.075],[164,166,.03]])
  return raster(n,n,rgba=>{
    for(let i=0;i<rough.length;i++){
      const j=i*4,r=rough[i],s=strata[i],v=grain()-.5
      if(frozen){
        const a=213+13*r+5*s+10*v
        rgba[j]=a-6
        rgba[j+1]=a
        rgba[j+2]=a+10
      }else if(grass){
        const blade=84*(grain()-.5)+31*Math.sin(i%n*2*Math.PI*131/n+s*7)
        const a=107+blade+68*r+32*s+41*v
        rgba[j]=a*.8+12*s
        rgba[j+1]=a+6
        rgba[j+2]=a*.44
      }else{
        const ridge=Math.abs(Math.sin(fault[i]*11+4*r+3*s))
        const crack=Math.max(0,1-9*Math.abs(.48*s-r+fault[i]*.6))
        const slope=fault[(i+1)%rough.length]-fault[(i+n)%rough.length]
        const a=82+44*r+23*s+29*v+ridge*16-27*crack+124*slope
        rgba[j]=a+7+11*s
        rgba[j+1]=a+3
        rgba[j+2]=a-7*s
      }
      rgba[j+3]=255
    }
  })
}

// The sampled skyline is also the sun's occlusion profile. Sweep a
// height field from the foreground towards that profile. Each column
// retains only its visible slopes, so spurs can hide a valley behind them.
export function mountains(){
  const w=1456,h=624, n=summitLine.length
  const peaks=new Float32Array(w)
  for(let x=0;x<w;x++){
    const t=(x+.5)*n/w-.5,j=Math.floor(t)
    const lo=summitLine[Math.max(0,j)],hi=summitLine[Math.min(n-1,j+1)]
    peaks[x]=132+lo+(hi-lo)*(t-j)
  }
  const depth=272,rng=random(118)
  const relief=field(w,depth,761,[[18,4,15],[42,11,9],[98,24,5.3],[197,57,3.5],[420,102,2.1],[774,213,1.3]])
  const gullies=field(w,depth,431,[[47,4,8],[124,9,6],[286,28,3.5],[511,85,1.9],[983,182,.9]])
  return raster(w,h,rgba=>{
    for(let y=0;y<h;y++){
      const a=Math.min(1,y/252)
      for(let j=4*y*w;j<4*(y+1)*w;j+=4){
        rgba[j]=116+132*a
        rgba[j+1]=153+56*a
        rgba[j+2]=199-10*a
        rgba[j+3]=255
      }
    }
    const wall=new Float32Array(w*depth)
    const top=new Uint16Array(w)
    for(let layer=0;layer<3;layer++){
      top.fill(h)
      for(let z=0;z<depth;z++){
        const growth=z/(z+14)
        for(let x=0;x<w;x++){
          const k=z*w+x
          const shift=Math.floor(x+z*(.42+.72*Math.sin(x*.017+layer*5))+relief[k]*.9)
          const side=gullies[z*w+Math.abs(shift)%w]
          const along=Math.abs(Math.floor(x-z*.63+relief[k]*.8+layer*381))%w
          const ridge=peaks[along]
          const base=layer===0?peaks[x]+growth*.69*(ridge-peaks[x]):243+layer*49+(ridge-248)*.44
          const q=relief[k]+Math.abs(side)*2.8
          const y=base+z*.87+growth*q
          wall[k]=layer===0?Math.max(peaks[x],y):y
        }
      }
      for(let z=depth-2;z>=0;z--)for(let x=0;x<w;x++){
        const k=z*w+x, floor=Math.max(0,Math.round(wall[k]))
        if(floor>=top[x])continue
        const slope=(wall[x<w-1?k+1:k]-wall[x?k-1:k])*.5
        const descent=wall[k+w]-wall[k]
        const gradient=Math.sqrt(.6+slope*slope+descent*descent)
        const light=(.62-.84*slope+.16*descent)/gradient
        const ice=Math.max(0,Math.min(1,2.2-(floor-220)*.006-.49*gradient-layer*1.2+relief[k]*.068))
        const tint=Math.min(1,Math.max(0,light*1.5))
        const falloff=Math.min(.94,Math.max(0,(floor-239)*.004+.09*(2-layer)))
        const brightness=74+31*tint+80*ice+44*ice*tint+relief[k]*.89
        for(let y=floor;y<top[x];y++){
          const j=4*(x+y*w),grain=8*(rng()-.5)
          const haze=Math.max(falloff,Math.min(1,(y-339)/126))
          rgba[j]=(brightness+44*tint-10+grain)*(1-haze)+159*haze
          rgba[j+1]=(brightness+9+10*tint+grain)*(1-haze)+166*haze
          rgba[j+2]=(brightness+39-27*tint+grain)*(1-haze)+185*haze
        }
        top[x]=floor
      }
    }
  })
}

export function cirrus(){
  const w=768,h=384
  const cloud=field(w,h,544,[[5,12,.54],[11,42,.28],[27,93,.19],[66,196,.09]])
  return raster(w,h,rgba=>{
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const t=Math.floor(y+12*Math.sin(2*Math.PI*x/w)+4*Math.cos(x*.062))
      const v=68+146*cloud[((t+h)%h)*w+x],i=4*(x+y*w)
      rgba[i]=v
      rgba[i+1]=v+31
      rgba[i+2]=v+67
      rgba[i+3]=255
    }
  })
}
