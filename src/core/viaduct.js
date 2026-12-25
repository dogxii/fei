import * as T from '../lib/three.js'
import {wrap,extent} from '../config/balance.js'
import {railZ} from '../entities/countryside.js'
import {railSide,wireY} from '../entities/viaduct.js'
import {railTop} from '../entities/transit.js'
import {craft,coarse} from './craft.js'

function span(){
  const {box,beam,detail,build}=craft()
  const y=railTop
  const stone=0xb7ada1,cement=0xcec0ad,metal=0x52616b,dark=0x3b4043
  box(0,y-1.47,0,100,1.42,7.52,stone)
  box(0,y-.66,0,100,.54,railSide*2,cement)
  for(const x of [-25,25]){
    box(x,.46,0,3.72,.94,4.95,stone,4)
    box(x,5.45,0,2.78,10.87,3.9,cement)
    box(x,10.43,0,3.72,1.29,7.3,stone)
    for(const sign of [-1,1]){
      const z=sign*4.51
      box(x,9.02,sign*2.11,2.78,3.32,1.35,cement,0,sign*.769)
      box(x,16.62,z,.178,7.59,.17,metal)
      beam(x,wireY+1.29,z,x,wireY+.87,sign*1.70,.067,metal)
      beam(x,wireY+.06,z,x,wireY+.87,sign*1.9,.062,metal)
    }
  }
  for(const sign of [-1,1]){
    const track=sign*2.19,rail=sign*(railSide-.13)
    box(0,y-.238,track,100,.31,3.09,0x796e64,4)
    box(0,y-.31,rail,100,.59,.23,stone)
    box(0,y+.686,rail,100,.068,.072,metal)
    box(0,y-.86,sign*railSide,100,.113,.112,metal)
    box(0,y-2.125,sign*3.74,100,.136,.162,0x97877b)
    for(const offset of [-.72,.72])box(0,y-.079,track+offset,100,.158,.106,dark)
    for(const h of [wireY,wireY+.87])box(0,h,track,100,.027,.027,metal)
  }
  detail()
  for(const sign of [-1,1]){
    const track=sign*2.19,rail=sign*(railSide-.13)
    for(const offset of [-.72,.72])box(0,y-.007,track+offset,100,.018,.115,0xb8ae9f)
    for(const x of [-25,25]){
      for(let i=-2;i<=2;i++)box(x+i*.432,5.47,sign*1.948,.12,8.96,.024,0xa99e91)
      for(const side of [-1,1])box(x+side,11.18,sign*2.64,.77,.4,.86,dark)
      box(x,17.56,sign*4.51,.219,.352,.209,0xe4a04c)
      beam(x,wireY+.87,track,x,wireY,track,.034,metal)
    }
    for(let i=-50;i<50;i+=2){
      box(i,y+.335,rail,.054,.719,.054,metal)
      if(i%10===0)box(i,wireY+.42,track,.026,.88,.026,dark)
    }
    for(let i=0;i<126;i++)box((i+.5)*100/126-50,y-.154,track,.22,.165,2.38,0xa79781)
    box(0,y+.344,rail,100,.046,.048,metal)
  }
  return build()
}
export function viaduct(scene,paint){
  const near=span(),far=coarse(near)
  const spans=[]
  for(let x=50;x<extent;x+=100){
    const mesh=new T.Mesh(near,paint)
    mesh.layers.enable(1)
    scene.add(mesh)
    spans.push({x,mesh})
  }
  return s=>{
    const dz=wrap(railZ-s.z)
    for(const {x,mesh} of spans){
      const dx=wrap(x-s.x)
      const d2=dx*dx+dz*dz
      mesh.visible=d2<1032**2
      if(!mesh.visible)continue
      mesh.geometry=d2<178**2?near:far
      mesh.position.set(s.x+dx,0,s.z+dz)
    }
  }
}
