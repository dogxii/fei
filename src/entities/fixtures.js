import {birds,clamp,dt,extent,wrap} from '../config/balance.js'
const {abs,min,max,floor,hypot,sqrt}=Math

// A wire is a capsule between two real mesh endpoints. A bounding box over
// a sloping cable would block the opening underneath it. Index the short
// segments once, including the 7 m look-ahead and the widest folded turn.
const width=25,dim=extent/width,margin=9
const mod=i=>(i%dim+dim)%dim
const key=(i,j)=>mod(i)*dim+mod(j)
export function fixtures(){
  const grid=new Array(dim*dim)
  function line(x,y,z,X,Y,Z,r){
    const length=hypot(X-x,Y-y,Z-z)
    const bar={x,y,z,r,length,ax:(X-x)/length,ay:(Y-y)/length,az:(Z-z)/length,
      bottom:min(y,Y)-margin,top:max(y,Y)+margin}
    const endX=floor((max(x,X)+margin)/width),endZ=floor((max(z,Z)+margin)/width)
    for(let i=floor((min(x,X)-margin)/width);i<=endX;i++){
      for(let j=floor((min(z,Z)-margin)/width);j<=endZ;j++){
        const cell=grid[key(i,j)]??(grid[key(i,j)]=[])
        cell.push(bar)
      }
    }
  }
  function pass(s,x,y,z){
    s.brace=max(0,s.brace-dt*3.6)
    if(s.mode==='ground'||s.perch||s.y<.52)return
    const cell=grid[key(floor(x/width),floor(z/width))]
    if(!cell)return
    const step=hypot(s.x-x,s.y-y,s.z-z)
    if(step<.00001)return
    const dx=(s.x-x)/step,dy=(s.y-y)/step,dz=(s.z-z)/step
    const look=clamp(step*26,1.2,7)
    const size=birds[s.bird].span*.5
    const spread=1-.76*s.rest
    let strongest=0,bx=0,by=0,bz=0
    for(const bar of cell){
      if(y>bar.top||y<bar.bottom)continue
      const {ax,ay,az,length}=bar
      const px=wrap(x-bar.x),py=y-bar.y,pz=wrap(z-bar.z)
      // Closest pair on the predicted path and the finite segment.
      const along=px*ax+py*ay+pz*az,forward=px*dx+py*dy+pz*dz
      const dot=dx*ax+dy*ay+dz*az
      let u=clamp((dot*along-forward)/max(.000001,1-dot*dot),0,look)
      let v=clamp(along+u*dot,0,length)
      u=clamp(dot*v-forward,0,look)
      v=clamp(along+u*dot,0,length)
      if(u<.00001)continue
      let nx=px+u*dx-v*ax,ny=py+u*dy-v*ay,nz=pz+u*dz-v*az
      const sq=nx*nx+ny*ny+nz*nz
      if(sq>1.96)continue
      const gap=sqrt(sq)
      let scale=gap
      if(gap<.001){
        nx=dy*az-dz*ay;ny=dz*ax-dx*az;nz=dx*ay-dy*ax
        scale=hypot(nx,ny,nz)
        if(scale<.0001){nx=1;ny=nz=0;scale=1}
      }
      nx/=scale;ny/=scale;nz/=scale
      const height=.34+.28*abs(s.bank)+.14*s.flap
      const reach=size*spread*sqrt(1-(1-height*height)*ny*ny)
      const overlap=bar.r+reach+.058-gap
      if(overlap<=0)continue
      // Ease one small slip across the flight path. Taking only the
      // strongest constraint avoids double impulses at a splice or clamp.
      const push=overlap*min(1,step*1.6/u)
      if(push>strongest){
        strongest=push;bx=nx;by=ny;bz=nz
      }
    }
    if(strongest){
      s.brace=max(s.brace,min(1,strongest/step*3.8))
      s.x+=bx*strongest;s.y+=by*strongest;s.z+=bz*strongest
    }
  }
  return {line,pass}
}
