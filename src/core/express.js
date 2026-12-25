import {carLength,coaches} from '../entities/transit.js'
import {craft} from './craft.js'

// Streamlined commuter set. The same cross sections taper into a
// driver's cab at either end. A lower skirt leaves the wheelsets visible.
export function express(){
  const {box,quad,beam,detail,build}=craft()
  const ivory=0xf4edda,liner=0xae361f,stripe=0xe55125,glass=0x1b2e3e
  const rubber=0x20272a,steel=0x706f6b,roof=0xc1c3bb,metal=0x485259
  const section=[[.4,1.18,metal],[.74,1.46,ivory],[1.24,1.514,liner],[1.46,1.526,stripe],
    [1.57,1.53,ivory],[1.85,1.54,glass],[2.97,1.503,ivory],[3.32,1.437,ivory],[3.58,1.19,roof],[3.71,0]]
  function center(i){return (i-(coaches-1)*.5)*carLength}
  for(let i=0;i<coaches;i++){
    const x=center(i),cab=i===0||i===coaches-1,dir=x<0?-1:1
    const forms=[[-9.31,1,1,0],[cab?5.48:9.31,1,1,0]]
    if(cab)forms.push([7.16,.978,.955,.016],[8.58,.906,.726,.091],[9.22,.755,.552,.135],[9.42,.47,.49,.147])
    for(const side of [-1,1]){
      function p(f,j){
        const [d,w,h,dy]=f,[y,z]=section[j]
        return [x+dir*d,(y-.41)*h+.41+dy,side*z*w]
      }
      for(let k=1;k<forms.length;k++){
        for(let j=1;j<section.length;j++){
          const a=forms[k-1],b=forms[k]
          const screen=cab&&k>=3&&k<5&&j>=7
          const paint=screen?0x153349:k>2&&j===6?ivory:section[j-1][2]
          quad(p(a,j-1),p(a,j),p(b,j),p(b,j-1),paint,screen?6:paint===glass?1:0)
        }
      }
      const z=side*1.54
      if(cab){
        const nose=x+dir*9.431
        if(side>0)box(nose,1.313,0,.06,1.41,1.32,ivory)
        if(side>0)box(x+dir*9.446,.99,0,.11,.47,1.32,metal)
        box(x+dir*9.32,1.559,side*.94,.199,.26,.54,metal,0,0,dir*side*.77)
        box(x+dir*9.39,1.572,side*.961,.162,.124,.415,dir>0?0xffefb5:0xff240e,2,0,dir*side*.77)
        if(side>0){
          beam(x+dir*7.14,3.602,0,x+dir*8.58,2.907,0,.037,metal)
          beam(x+dir*8.58,2.907,0,x+dir*9.23,2.377,0,.037,metal)
          box(nose,1.5,0,.098,.126,1.341,liner)
          box(nose,1.82,0,.098,.115,.314,metal)
        }
      }
      for(let j=0;j<=8;j++){
        const px=x+dir*(j*1.814-8.24)
        box(px,2.419,z,.134,1.13,.074,metal)
      }
      for(const d of [-7.24,4.22]){
        const px=x+dir*d
        box(px,1.975,z,1.154,2.51,.076,liner)
        box(px,2.372,z*1.02,.77,.908,.061,glass,1)
      }
    }
    box(x-(cab?dir*1.15:0),1.83,0,cab?16.28:18.58,2.19,2.42,metal)
    box(x,.69,0,17.02,1.02,2.18,rubber)
    box(x,3.76,0,5.1,.27,2.03,roof)
    if(i>0)box(x-9.5,2.02,0,.48,2.92,2.76,rubber)
  }
  detail()
  for(let i=0;i<coaches;i++){
    const x=center(i)
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        const cx=x+end*6.49
        box(cx,.42,side*.96,3.04,.45,.56,metal)
        for(const k of [-1,1]){
          beam(cx+k*.92,.419,side*.72,cx+k*.92,.419,side*.92,.418,rubber,0,10)
          beam(cx+k*.92,.419,side*.92,cx+k*.92,.419,side*1.01,.185,steel,0,8)
        }
      }
      for(let j=0;j<9;j++)box(x-2.18+.545*j,3.916,.586*side,.32,.046,.667,metal)
      for(let j=0;j<14;j++){
        const px=x-8+j*1.12
        box(px,1.989,side*1.54,.38,.24,.037,0x293e49)
      }
      const px=x-4.26
      beam(px,3.7,side*.41,px-1.27,4.39,side*.41,.042,metal)
      beam(px-1.27,4.39,side*.41,px+.51,5.28,side*.41,.042,metal)
      if(side>0)box(px+.51,5.295,0,.121,.087,1.77,steel)
    }
  }
  return build()
}
