import {railZ} from './countryside.js'
import {railTop} from './transit.js'

// One span every 50 m. Dimensioned from the finished running surface.
// Use the same positions for the contact volumes, foot clearance and mesh.
export const railSide=5.12,wireY=railTop+5.35
export function viaduct(x,block,obstacle,line){
  const y=railTop
  block(x+50,y-1.29,railZ,100,1.72,2*railSide)
  for(const side of [-1,1]){
    block(x+50,y+.07,railZ+side*(railSide-.13),100,1.26,.24)
    for(const offset of [-.72,.72]){
      const track=railZ+side*2.19+offset
      line(x,y-.09,track,x+100,y-.09,track,.09)
    }
    line(x,wireY,railZ+side*2.19,x+100,wireY,railZ+side*2.19,.041)
    line(x,wireY+.87,railZ+side*2.19,x+100,wireY+.87,railZ+side*2.19,.031)
  }
  for(const dx of [25,75]){
    const px=x+dx
    block(px,5.47,railZ,2.78,11,3.9)
    block(px,10.57,railZ,3.72,1.53,7.3)
    block(px,.43,railZ,3.72,1.04,4.95)
    obstacle(px,railZ,1.86,2.475,0,11)
    for(const side of [-1,1]){
      const pz=railZ+side*4.51
      line(px,y-.66,pz,px,wireY+1.58,pz,.11)
      line(px,wireY+1.29,pz,px,wireY+.87,railZ+side*1.7,.065)
    }
  }
}
